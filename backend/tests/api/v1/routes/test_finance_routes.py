from datetime import date, datetime, timezone
from decimal import Decimal
import pytest
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.enums import InventoryItemType, InventoryTransactionType, UOMType
from app.models.inventory import InventoryItem, InventoryTransaction, UnitOfMeasure
from app.models.pos import PosOrder, PosOrderItem
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_restaurant_and_owner(db: Session, suffix: str = "A"):
    owner = User(
        name=f"Owner {suffix}",
        email=f"owner_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Bistro {suffix}", owner_id=owner.id)
    db.add(rest)
    db.flush()

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}1",
        address="123 Main St",
        phone="0770000000",
    )
    db.add(branch)
    db.flush()

    owner.restaurant_id = rest.id
    owner.branch_id = branch.id
    db.commit()
    db.refresh(rest)
    db.refresh(branch)
    db.refresh(owner)
    return rest, branch, owner


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    token = r.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_finance_categories_crud_and_guards(client, db: Session):
    _, _, owner = _setup_restaurant_and_owner(db, "Cat")
    headers = _login(client, owner.email)

    # Create expense and income categories
    r1 = client.post(
        "/api/v1/finance/categories",
        json={"name": "Rent", "entry_type": "EXPENSE"},
        headers=headers,
    )
    assert r1.status_code == 201
    rent_id = r1.json()["data"]["id"]

    # Duplicate name returns same category
    r_dup = client.post(
        "/api/v1/finance/categories",
        json={"name": "rent", "entry_type": "EXPENSE"},
        headers=headers,
    )
    assert r_dup.status_code == 201
    assert r_dup.json()["data"]["id"] == rent_id

    r2 = client.post(
        "/api/v1/finance/categories",
        json={"name": "Event Booking", "entry_type": "INCOME"},
        headers=headers,
    )
    assert r2.status_code == 201
    event_id = r2.json()["data"]["id"]

    # List filtered
    r_list = client.get("/api/v1/finance/categories?entryType=EXPENSE", headers=headers)
    assert r_list.status_code == 200
    assert len(r_list.json()["data"]) == 1

    # Mismatched category type rejected
    r_bad = client.post(
        "/api/v1/finance/entries",
        json={
            "category_id": rent_id,
            "entry_type": "INCOME",
            "title": "Wrong type",
            "amount": 100,
            "payment_method": "CASH",
            "entry_date": date.today().isoformat(),
        },
        headers=headers,
    )
    assert r_bad.status_code == 400

    # Delete unused category
    r_del = client.delete(f"/api/v1/finance/categories/{event_id}", headers=headers)
    assert r_del.status_code == 200


def test_payment_methods_credit_cheque_settle_and_filters(client, db: Session):
    _, branch, owner = _setup_restaurant_and_owner(db, "Pay")
    headers = _login(client, owner.email)

    cat_exp = client.post(
        "/api/v1/finance/categories",
        json={"name": "Utilities", "entry_type": "EXPENSE"},
        headers=headers,
    ).json()["data"]["id"]

    today_str = date.today().isoformat()

    # 1. CASH -> PAID immediately
    e_cash = client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": cat_exp,
            "entry_type": "EXPENSE",
            "title": "Water Bill",
            "amount": 500,
            "payment_method": "CASH",
            "entry_date": today_str,
        },
        headers=headers,
    ).json()["data"]
    assert e_cash["payment_status"] == "PAID"

    # 2. CREDIT -> UNPAID
    e_credit = client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": cat_exp,
            "entry_type": "EXPENSE",
            "title": "Electricity Credit",
            "amount": 1200,
            "payment_method": "CREDIT",
            "entry_date": today_str,
            "due_date": today_str,
        },
        headers=headers,
    ).json()["data"]
    assert e_credit["payment_status"] == "UNPAID"

    # 3. CHEQUE -> PENDING
    e_cheque = client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": cat_exp,
            "entry_type": "EXPENSE",
            "title": "Internet Cheque",
            "amount": 800,
            "payment_method": "CHEQUE",
            "entry_date": today_str,
            "cheque_no": "CHQ-991",
            "due_date": today_str,
        },
        headers=headers,
    ).json()["data"]
    assert e_cheque["payment_status"] == "PENDING"
    assert e_cheque["cheque_no"] == "CHQ-991"

    # Filter by paymentStatus=UNPAID
    r_unpaid = client.get("/api/v1/finance/entries?paymentStatus=UNPAID", headers=headers)
    assert len(r_unpaid.json()["data"]) == 1
    assert r_unpaid.json()["data"][0]["id"] == e_credit["id"]

    # Cannot delete category in use
    r_del_cat = client.delete(f"/api/v1/finance/categories/{cat_exp}", headers=headers)
    assert r_del_cat.status_code == 400

    # Settle CREDIT via partial CASH first, then remaining via BANK_TRANSFER
    r_partial = client.post(
        f"/api/v1/finance/entries/{e_credit['id']}/settle",
        json={"settled_method": "CASH", "amount": 500, "reference_no": "RCPT-01"},
        headers=headers,
    )
    assert r_partial.status_code == 200
    assert r_partial.json()["data"]["payment_status"] == "PARTIAL"
    assert r_partial.json()["data"]["amount_paid"] == 500.0
    assert r_partial.json()["data"]["remaining_amount"] == 700.0

    r_settle = client.post(
        f"/api/v1/finance/entries/{e_credit['id']}/settle",
        json={"settled_method": "CASH", "reference_no": "RCPT-02"},
        headers=headers,
    )
    assert r_settle.status_code == 200
    assert r_settle.json()["data"]["payment_status"] == "PAID"
    assert r_settle.json()["data"]["remaining_amount"] == 0.0
    assert r_settle.json()["data"]["settled_method"] == "CASH"

    # Mark CHEQUE as BOUNCED first, then clear via BANK_TRANSFER
    r_bounce = client.post(
        f"/api/v1/finance/entries/{e_cheque['id']}/settle",
        json={"action": "BOUNCE", "notes": "Insufficient funds"},
        headers=headers,
    )
    assert r_bounce.status_code == 200
    assert r_bounce.json()["data"]["payment_status"] == "BOUNCED"

    r_clear = client.post(
        f"/api/v1/finance/entries/{e_cheque['id']}/settle",
        json={"settled_method": "BANK_TRANSFER", "reference_no": "TX-778"},
        headers=headers,
    )
    assert r_clear.status_code == 200
    assert r_clear.json()["data"]["payment_status"] == "PAID"


def test_inventory_purchase_auto_creates_finance_expense_and_profit_report(client, db: Session):
    rest, branch, owner = _setup_restaurant_and_owner(db, "PnL")
    headers = _login(client, owner.email)

    # Setup UOM & Inventory Item
    uom = UnitOfMeasure(
        restaurant_id=rest.id,
        name="Bottle",
        symbol="btl",
        uom_type=UOMType.PIECE_COUNT.value,
    )
    db.add(uom)
    db.flush()

    inv_item = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Vodka 750ml",
        sku="VOD-750",
        item_type=InventoryItemType.BAR_BEVERAGE.value,
        uom_id=uom.id,
        current_stock=Decimal("0"),
        unit_cost=Decimal("0"),
    )
    db.add(inv_item)

    # Setup Category & Products for POS orders
    cat_food = Category(restaurant_id=rest.id, branch_id=branch.id, name="Mains", category_type="FOOD")
    cat_bev = Category(restaurant_id=rest.id, branch_id=branch.id, name="Drinks", category_type="BEVERAGE")
    db.add_all([cat_food, cat_bev])
    db.flush()

    p_food = Product(restaurant_id=rest.id, branch_id=branch.id, category_id=cat_food.id, name="Fried Rice", product_type="FOOD")
    p_bev = Product(restaurant_id=rest.id, branch_id=branch.id, category_id=cat_bev.id, name="Vodka Shot", product_type="BEVERAGE")
    db.add_all([p_food, p_bev])
    db.flush()

    now = datetime.now(timezone.utc)
    today_str = date.today().isoformat()

    # Paid POS Order 1 (CASH, Food 1500 - 200 discount = 1300)
    o1 = PosOrder(
        order_number="ORD-001",
        restaurant_id=rest.id,
        branch_id=branch.id,
        table_label="T1",
        status="PAID",
        subtotal=Decimal("1500.00"),
        discount_amount=Decimal("200.00"),
        total_amount=Decimal("1300.00"),
        payment_method="CASH",
        paid_at=now,
    )
    db.add(o1)
    db.flush()
    db.add(
        PosOrderItem(
            order_id=o1.id,
            product_id=p_food.id,
            product_name_snapshot="Fried Rice",
            product_type_snapshot="FOOD",
            print_station_snapshot="KOT",
            unit_price=Decimal("1500.00"),
            quantity=1,
        )
    )

    # Paid POS Order 2 (CARD, Beverage 2000)
    o2 = PosOrder(
        order_number="ORD-002",
        restaurant_id=rest.id,
        branch_id=branch.id,
        table_label="T2",
        status="PAID",
        subtotal=Decimal("2000.00"),
        discount_amount=Decimal("0.00"),
        total_amount=Decimal("2000.00"),
        payment_method="CARD",
        paid_at=now,
    )
    db.add(o2)
    db.flush()
    db.add(
        PosOrderItem(
            order_id=o2.id,
            product_id=p_bev.id,
            product_name_snapshot="Vodka Shot",
            product_type_snapshot="BEVERAGE",
            print_station_snapshot="BOT",
            unit_price=Decimal("1000.00"),
            quantity=2,
        )
    )

    # Held & Voided orders MUST NOT count in revenue
    db.add(
        PosOrder(
            order_number="ORD-HELD",
            restaurant_id=rest.id,
            branch_id=branch.id,
            status="HELD",
            subtotal=Decimal("999.00"),
            total_amount=Decimal("999.00"),
            paid_at=now,
        )
    )
    db.add(
        PosOrder(
            order_number="ORD-VOID",
            restaurant_id=rest.id,
            branch_id=branch.id,
            status="VOIDED",
            subtotal=Decimal("888.00"),
            total_amount=Decimal("888.00"),
            paid_at=now,
        )
    )

    # COGS sale deduction (2 units * 400 = 800)
    db.add(
        InventoryTransaction(
            inventory_item_id=inv_item.id,
            branch_id=branch.id,
            transaction_type=InventoryTransactionType.SALE_DEDUCTION.value,
            quantity_delta=Decimal("-2.000"),
            unit_cost_at_time=Decimal("400.00"),
            reference_id="ORD-002",
        )
    )
    db.commit()

    # Receive inventory stock on CREDIT (10 * 100 = 1000) -> auto-records UNPAID expense
    r_batch = client.post(
        f"/api/v1/inventory/items/{inv_item.id}/batches?branchId={branch.id}",
        json={
            "quantity": 10,
            "unit_cost": 100,
            "received_date": today_str,
            "payment_method": "CREDIT",
            "due_date": today_str,
        },
        headers=headers,
    )
    assert r_batch.status_code == 201

    # Add manual CASH Income (+500) and manual CASH Expense (-300) + PENDING Cheque Expense (-400)
    inc_cat = client.post(
        "/api/v1/finance/categories",
        json={"name": "Corkage", "entry_type": "INCOME"},
        headers=headers,
    ).json()["data"]["id"]
    exp_cat = client.post(
        "/api/v1/finance/categories",
        json={"name": "Staff Wages", "entry_type": "EXPENSE"},
        headers=headers,
    ).json()["data"]["id"]

    client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": inc_cat,
            "entry_type": "INCOME",
            "title": "BYOB Corkage",
            "amount": 500,
            "payment_method": "CASH",
            "entry_date": today_str,
        },
        headers=headers,
    )
    client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": exp_cat,
            "entry_type": "EXPENSE",
            "title": "Daily Helper",
            "amount": 300,
            "payment_method": "CASH",
            "entry_date": today_str,
        },
        headers=headers,
    )
    client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch.id,
            "category_id": exp_cat,
            "entry_type": "EXPENSE",
            "title": "Chef Cheque",
            "amount": 400,
            "payment_method": "CHEQUE",
            "cheque_no": "CHQ-101",
            "entry_date": today_str,
        },
        headers=headers,
    )

    # Fetch Profit Report
    r_rep = client.get(
        f"/api/v1/finance/profit-report?branchId={branch.id}&dateFrom={today_str}&dateTo={today_str}",
        headers=headers,
    )
    assert r_rep.status_code == 200
    rep = r_rep.json()["data"]

    assert rep["total_orders"] == 2
    assert rep["pos_gross_sales"] == 3500.0
    assert rep["pos_discounts"] == 200.0
    assert rep["pos_net_sales"] == 3300.0
    assert rep["food_sales"] == 1500.0
    assert rep["beverage_sales"] == 2000.0
    assert rep["other_income"] == 500.0
    assert rep["total_revenue"] == 3800.0

    # Inventory purchases (1000) + Operating expenses (300 + 400 = 700) = 1700 total expenses
    assert rep["inventory_purchases"] == 1000.0
    assert rep["operating_expenses"] == 700.0
    assert rep["total_expenses"] == 1700.0
    assert rep["cogs"] == 800.0
    assert rep["net_profit"] == 2100.0  # 3800 - 1700

    # Cash Flow: cash_sales (1300) + cash_other_income (500) - cash_expenses (300) = 1500
    # Unpaid credit (1000) and pending cheque (400) excluded from cash_expenses
    assert rep["cash_sales"] == 1300.0
    assert rep["card_sales"] == 2000.0
    assert rep["cash_other_income"] == 500.0
    assert rep["cash_expenses"] == 300.0
    assert rep["net_cash_flow"] == 1500.0
    assert rep["outstanding_payables"] == 1000.0
    assert rep["pending_cheques"] == 400.0
    assert len(rep["daily_series"]) == 1


def test_finance_tenant_isolation_and_rbac(client, db: Session):
    _, branch_a, owner_a = _setup_restaurant_and_owner(db, "IsoA")
    _, _, owner_b = _setup_restaurant_and_owner(db, "IsoB")

    headers_a = _login(client, owner_a.email)
    headers_b = _login(client, owner_b.email)

    cat_a = client.post(
        "/api/v1/finance/categories",
        json={"name": "Rent A", "entry_type": "EXPENSE"},
        headers=headers_a,
    ).json()["data"]["id"]

    entry_a = client.post(
        "/api/v1/finance/entries",
        json={
            "branch_id": branch_a.id,
            "category_id": cat_a,
            "entry_type": "EXPENSE",
            "title": "Secret Rent",
            "amount": 5000,
            "payment_method": "CREDIT",
            "entry_date": date.today().isoformat(),
        },
        headers=headers_a,
    ).json()["data"]["id"]

    # Owner B sees 0 entries and cannot access/settle/delete Owner A's entry
    assert client.get("/api/v1/finance/entries", headers=headers_b).json()["data"] == []
    assert (
        client.post(
            f"/api/v1/finance/entries/{entry_a}/settle",
            json={"settled_method": "CASH"},
            headers=headers_b,
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/finance/entries/{entry_a}", headers=headers_b).status_code == 404

    # Unauthenticated rejected
    assert client.get("/api/v1/finance/profit-report").status_code == 401


def test_pos_checkout_auto_upserts_daily_sales_without_double_counting(client, db: Session):
    from app.models.menu import Menu, MenuItem

    rest, branch, owner = _setup_restaurant_and_owner(db, "PosDaily")
    headers = _login(client, owner.email)

    cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Mains")
    db.add(cat)
    db.flush()

    prod = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=cat.id,
        name="Kottu",
        product_type="FOOD",
    )
    db.add(prod)
    db.flush()

    menu = Menu(restaurant_id=rest.id, branch_id=branch.id, name="Main Menu")
    db.add(menu)
    db.flush()

    db.add(MenuItem(menu_id=menu.id, product_id=prod.id, price=Decimal("1000.00"), available=True))
    db.commit()

    # Two CASH checkouts + one CARD checkout
    for method in ("CASH", "CASH", "CARD"):
        r = client.post(
            "/api/v1/pos/orders/checkout",
            headers=headers,
            json={
                "branch_id": branch.id,
                "menu_id": menu.id,
                "payment_method": method,
                "items": [{"product_id": prod.id, "quantity": 1}],
            },
        )
        assert r.status_code == 200

    # Expenses & Incomes ledger should have exactly 2 summary rows (Cash=2000, Card=1000)
    entries = client.get("/api/v1/finance/entries", headers=headers).json()["data"]
    pos_entries = [e for e in entries if e["source_type"] == "POS_DAILY_SALES"]
    assert len(pos_entries) == 2
    by_method = {e["payment_method"]: e for e in pos_entries}
    assert by_method["CASH"]["amount"] == 2000.0
    assert "2 paid POS order" in by_method["CASH"]["notes"]
    assert by_method["CARD"]["amount"] == 1000.0

    # Profit & Loss Report must NOT double-count POS_DAILY_SALES in other_income or cash_other_income
    today_str = date.today().isoformat()
    report = client.get(
        f"/api/v1/finance/profit-report?dateFrom={today_str}&dateTo={today_str}&branchId={branch.id}",
        headers=headers,
    ).json()["data"]
    assert report["pos_net_sales"] == 3000.0
    assert report["other_income"] == 0.0
    assert report["total_revenue"] == 3000.0
    assert report["cash_sales"] == 2000.0
    assert report["card_sales"] == 1000.0
    assert report["cash_other_income"] == 0.0
    assert report["net_cash_flow"] == 2000.0


def test_service_charge_applied_on_hold_and_checkout(client, db: Session):
    from app.models.menu import Menu, MenuItem

    rest, branch, owner = _setup_restaurant_and_owner(db, "SvcChg")
    headers = _login(client, owner.email)

    # Set 10% service charge on branch
    r_upd = client.put(
        f"/api/v1/branches/{branch.id}",
        headers=headers,
        json={"service_charge_percent": 10},
    )
    assert r_upd.status_code == 200
    assert r_upd.json()["data"]["service_charge_percent"] == 10.0

    cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Grill")
    db.add(cat)
    db.flush()

    prod = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=cat.id,
        name="Steak",
        product_type="FOOD",
    )
    db.add(prod)
    db.flush()

    menu = Menu(restaurant_id=rest.id, branch_id=branch.id, name="Main")
    db.add(menu)
    db.flush()
    db.add(MenuItem(menu_id=menu.id, product_id=prod.id, price=Decimal("1000.00"), available=True))
    db.commit()

    # Catalog includes branch service_charge_percent
    r_cat = client.get(f"/api/v1/pos/catalog?branchId={branch.id}", headers=headers)
    assert r_cat.status_code == 200
    assert r_cat.json()["data"]["service_charge_percent"] == 10.0

    # Hold order includes 10% service charge
    r_hold = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_hold.status_code == 200
    held = r_hold.json()["data"]
    assert held["subtotal"] == 1000.0
    assert held["service_charge_percent"] == 10.0
    assert held["service_charge_amount"] == 100.0
    assert held["total_amount"] == 1100.0

    # Checkout includes 10% service charge
    r_chk = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "order_id": held["id"],
            "branch_id": branch.id,
            "menu_id": menu.id,
            "payment_method": "CASH",
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_chk.status_code == 200
    paid = r_chk.json()["data"]
    assert paid["service_charge_percent"] == 10.0
    assert paid["service_charge_amount"] == 100.0
    assert paid["total_amount"] == 1100.0

    # Profit report aggregates total service charges
    today_str = date.today().isoformat()
    rep = client.get(
        f"/api/v1/finance/profit-report?dateFrom={today_str}&dateTo={today_str}&branchId={branch.id}",
        headers=headers,
    ).json()["data"]
    assert rep["pos_service_charges"] == 100.0
    assert rep["pos_net_sales"] == 1100.0
