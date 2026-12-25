from datetime import date
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.inventory import (
    InventoryItem,
    ProductRecipeItem,
    RawInventoryBatch,
    UnitOfMeasure,
)
from app.models.menu import Menu, MenuItem
from app.models.pos import DiscountApprovalRequest
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.pos_service import _hash_otp


def _setup_sales_tenant(db: Session, suffix: str = "a"):
    owner = User(
        name=f"Sales Owner {suffix.upper()}",
        email=f"sales_owner_{suffix}@test.com",
        phone="0771002000",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Sales Bistro {suffix.upper()}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Main Branch {suffix.upper()}",
        address="10 Galle Road, Colombo 03",
        phone="0771112200",
        service_charge_percent=Decimal("10.00"),
    )
    db.add(branch)
    db.flush()

    uom = UnitOfMeasure(restaurant_id=rest.id, name="Piece", symbol="pcs", uom_type="COUNT")
    db.add(uom)
    db.flush()

    food_cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Mains", category_type="FOOD")
    bev_cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Drinks", category_type="BEVERAGE")
    db.add_all([food_cat, bev_cat])
    db.flush()

    burger = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=food_cat.id,
        name="Grilled Burger",
        product_type="FOOD",
    )
    mojito = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=bev_cat.id,
        name="Mint Mojito",
        product_type="BEVERAGE",
    )
    db.add_all([burger, mojito])
    db.flush()

    patty = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        uom_id=uom.id,
        name="Beef Patty",
        current_stock=Decimal("20.000"),
        unit_cost=Decimal("250.00"),
    )
    db.add(patty)
    db.flush()

    db.add(
        RawInventoryBatch(
            inventory_item_id=patty.id,
            branch_id=branch.id,
            batch_number=f"BAT-SALES-{suffix}",
            quantity_received=Decimal("20.000"),
            quantity_remaining=Decimal("20.000"),
            unit_cost=Decimal("250.00"),
            received_date=date.today(),
        )
    )
    db.add(
        ProductRecipeItem(
            product_id=burger.id,
            inventory_item_id=patty.id,
            uom_id=uom.id,
            quantity=Decimal("1.000"),
        )
    )

    dine_in = Menu(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Dine-In Menu",
        is_base_menu=True,
        apply_service_charge=True,
    )
    take_away = Menu(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Take-Away Menu",
        is_base_menu=False,
        apply_service_charge=False,
    )
    db.add_all([dine_in, take_away])
    db.flush()

    db.add_all([
        MenuItem(menu_id=dine_in.id, product_id=burger.id, price=Decimal("1000.00"), available=True),
        MenuItem(menu_id=dine_in.id, product_id=mojito.id, price=Decimal("500.00"), available=True),
        MenuItem(menu_id=take_away.id, product_id=burger.id, price=Decimal("1000.00"), available=True),
    ])
    db.commit()
    return {
        "owner": owner,
        "rest": rest,
        "branch": branch,
        "food_cat": food_cat,
        "bev_cat": bev_cat,
        "burger": burger,
        "mojito": mojito,
        "patty": patty,
        "dine_in": dine_in,
        "take_away": take_away,
    }


def _login_headers(client, username: str, password: str = "Password123!") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def _issue_verified_approval(client, db: Session, headers: dict[str, str], branch_id: int, approver_id: int, discount_type: str = "PERCENT", discount_value: float = 10.0, reason: str = "VIP"):
    r_req = client.post(
        "/api/v1/pos/discounts/request-otp",
        headers=headers,
        json={
            "branch_id": branch_id,
            "approver_user_id": approver_id,
            "discount_type": discount_type,
            "discount_value": discount_value,
            "reason": reason,
        },
    )
    assert r_req.status_code == 200, r_req.text
    approval_id = r_req.json()["data"]["approval_id"]

    # Overwrite hashed OTP with known code for deterministic verification
    known_otp = "123456"
    row = db.query(DiscountApprovalRequest).filter(DiscountApprovalRequest.id == approval_id).one()
    row.otp_hash = _hash_otp(known_otp, branch_id)
    db.commit()

    r_ver = client.post(
        "/api/v1/pos/discounts/verify-otp",
        headers=headers,
        json={"approval_id": approval_id, "otp_code": known_otp},
    )
    assert r_ver.status_code == 200, r_ver.text
    return approval_id


def test_full_sales_lifecycle_hold_print_discount_checkout_void_profit_and_eod(client, db: Session):
    ctx = _setup_sales_tenant(db, "main")
    headers = _login_headers(client, ctx["owner"].email)
    branch_id = ctx["branch"].id
    today = date.today()

    # 1. Open Business Day with Rs. 5,000 opening float
    r_open = client.post(
        "/api/v1/pos/business-day/open",
        headers=headers,
        json={"branch_id": branch_id, "business_date": today.isoformat(), "opening_cash": 5000},
    )
    assert r_open.status_code == 200, r_open.text
    assert r_open.json()["data"]["status"] == "OPEN"

    # 2. Register Customer & Print Stations
    r_cust = client.post(
        "/api/v1/pos/customers",
        headers=headers,
        json={"branch_id": branch_id, "name": "Saman Silva", "phone": "0779876543"},
    )
    assert r_cust.status_code == 201, r_cust.text
    customer_id = r_cust.json()["data"]["id"]

    r_kitchen = client.post(
        "/api/v1/pos/print-stations",
        headers=headers,
        json={"branch_id": branch_id, "code": "KITCHEN", "name": "Kitchen Printer"},
    )
    assert r_kitchen.status_code == 201, r_kitchen.text
    r_route = client.put(
        f"/api/v1/pos/print-routing/category/{ctx['food_cat'].id}",
        headers=headers,
        json={"print_stations": ["KITCHEN"]},
    )
    assert r_route.status_code == 200, r_route.text

    # 3. Hold Dine-In Order (2x Burger = 2000) and verify pending_print_quantity == 2
    r_hold1 = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "branch_id": branch_id,
            "menu_id": ctx["dine_in"].id,
            "customer_id": customer_id,
            "table_label": "Table #4",
            "items": [{"product_id": ctx["burger"].id, "quantity": 2}],
        },
    )
    assert r_hold1.status_code == 200, r_hold1.text
    order1_id = r_hold1.json()["data"]["id"]
    assert r_hold1.json()["data"]["status"] == "HELD"
    assert r_hold1.json()["data"]["items"][0]["pending_print_quantity"] == 2

    held_list = client.get(f"/api/v1/pos/orders/held?branchId={branch_id}", headers=headers).json()["data"]
    assert any(o["id"] == order1_id for o in held_list)

    # 4. Mark Order Printed -> pending_print_quantity becomes 0
    r_printed = client.post(f"/api/v1/pos/orders/{order1_id}/mark-printed", headers=headers)
    assert r_printed.status_code == 200, r_printed.text
    assert r_printed.json()["data"]["items"][0]["printed_quantity"] == 2
    assert r_printed.json()["data"]["items"][0]["pending_print_quantity"] == 0

    # 5. Re-hold same order adding 1x Mint Mojito (500) -> only new item is pending print
    r_hold2 = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "order_id": order1_id,
            "branch_id": branch_id,
            "menu_id": ctx["dine_in"].id,
            "customer_id": customer_id,
            "table_label": "Table #4",
            "items": [
                {"product_id": ctx["burger"].id, "quantity": 2},
                {"product_id": ctx["mojito"].id, "quantity": 1},
            ],
        },
    )
    assert r_hold2.status_code == 200, r_hold2.text
    items_by_prod = {it["product_id"]: it for it in r_hold2.json()["data"]["items"]}
    assert items_by_prod[ctx["burger"].id]["pending_print_quantity"] == 0
    assert items_by_prod[ctx["mojito"].id]["pending_print_quantity"] == 1

    # 6. Manager OTP 10% discount -> Checkout Order 1 (CASH)
    # Subtotal = 2500, Discount = 250 (10%), After discount = 2250, SC (10% of 2250 or 2500 depending on rule)
    approval_id = _issue_verified_approval(client, db, headers, branch_id, ctx["owner"].id, "PERCENT", 10.0)

    r_co1 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "order_id": order1_id,
            "branch_id": branch_id,
            "menu_id": ctx["dine_in"].id,
            "customer_id": customer_id,
            "table_label": "Table #4",
            "payment_method": "CASH",
            "discount_approval_id": approval_id,
            "items": [
                {"product_id": ctx["burger"].id, "quantity": 2},
                {"product_id": ctx["mojito"].id, "quantity": 1},
            ],
        },
    )
    assert r_co1.status_code == 200, r_co1.text
    co1 = r_co1.json()["data"]
    assert co1["status"] == "PAID"
    assert co1["subtotal"] == 2500.0
    assert co1["discount_amount"] == 250.0
    assert co1["service_charge_amount"] > 0
    assert co1["total_amount"] == round(2500.0 - 250.0 + co1["service_charge_amount"], 2)

    # Stock deducted: 20 - 2 = 18
    db.refresh(ctx["patty"])
    assert ctx["patty"].current_stock == Decimal("18.000")

    # 7. Take-Away Order 2 (CARD, 1x Burger = 1000, NO service charge)
    r_co2 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "branch_id": branch_id,
            "menu_id": ctx["take_away"].id,
            "payment_method": "CARD",
            "items": [{"product_id": ctx["burger"].id, "quantity": 1}],
        },
    )
    assert r_co2.status_code == 200, r_co2.text
    co2 = r_co2.json()["data"]
    assert co2["service_charge_amount"] == 0.0
    assert co2["total_amount"] == 1000.0
    db.refresh(ctx["patty"])
    assert ctx["patty"].current_stock == Decimal("17.000")

    # 8. Order 3 (CASH, 3x Burger) -> Void with OTP -> Stock restored (14 -> 17)
    r_co3 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "branch_id": branch_id,
            "menu_id": ctx["take_away"].id,
            "payment_method": "CASH",
            "items": [{"product_id": ctx["burger"].id, "quantity": 3}],
        },
    )
    assert r_co3.status_code == 200, r_co3.text
    co3_id = r_co3.json()["data"]["id"]
    db.refresh(ctx["patty"])
    assert ctx["patty"].current_stock == Decimal("14.000")

    void_approval = _issue_verified_approval(client, db, headers, branch_id, ctx["owner"].id, "FIXED", 1.0, "Void Order 3")
    r_void = client.post(
        f"/api/v1/pos/orders/{co3_id}/void",
        headers=headers,
        json={"reason": "Customer cancelled", "approval_id": void_approval},
    )
    assert r_void.status_code == 200, r_void.text
    assert r_void.json()["data"]["status"] == "VOIDED"

    db.refresh(ctx["patty"])
    assert ctx["patty"].current_stock == Decimal("17.000")

    # 9. Sales Summary excludes voided order and splits cash/card & food/beverage
    r_sales = client.get(
        f"/api/v1/pos/sales?branchId={branch_id}&dateFrom={today.isoformat()}&dateTo={today.isoformat()}",
        headers=headers,
    )
    assert r_sales.status_code == 200, r_sales.text
    sales = r_sales.json()["data"]
    assert sales["total_orders"] == 2
    assert sales["held_orders"] == 0
    assert sales["cash_sales"] == co1["total_amount"]
    assert sales["card_sales"] == 1000.0
    assert sales["total_discounts"] == 250.0
    assert sales["net_sales"] == round(co1["total_amount"] + 1000.0, 2)
    assert sales["food_sales"] == 3000.0
    assert sales["beverage_sales"] == 500.0

    # 10. Profit Report matches settled orders, service charges, and COGS (3 patties * 250 = 750)
    r_profit = client.get(
        f"/api/v1/finance/profit-report?branchId={branch_id}&dateFrom={today.isoformat()}&dateTo={today.isoformat()}",
        headers=headers,
    )
    assert r_profit.status_code == 200, r_profit.text
    profit = r_profit.json()["data"]
    assert profit["total_orders"] == 2
    assert profit["pos_net_sales"] == sales["net_sales"]
    assert profit["pos_service_charges"] == co1["service_charge_amount"]
    assert profit["cogs"] == 750.0
    assert profit["gross_profit"] == round(sales["net_sales"] - 750.0, 2)

    # 11. Close Business Day (EOD) & verify cash drawer variance
    expected_cash = round(5000.0 + co1["total_amount"], 2)
    actual_cash = round(expected_cash - 50.0, 2)
    r_close = client.post(
        "/api/v1/pos/business-day/close",
        headers=headers,
        json={"branch_id": branch_id, "actual_cash": actual_cash, "closing_notes": "Short Rs.50"},
    )
    assert r_close.status_code == 200, r_close.text
    eod = r_close.json()["data"]
    assert eod["business_day"]["status"] == "CLOSED"
    assert eod["business_day"]["expected_cash"] == expected_cash
    assert eod["business_day"]["actual_cash"] == actual_cash
    assert eod["business_day"]["cash_variance"] == -50.0
    assert eod["total_orders"] == 2

    # History lists closed day
    r_hist = client.get(f"/api/v1/pos/business-days?branchId={branch_id}", headers=headers)
    assert r_hist.status_code == 200, r_hist.text
    assert r_hist.json()["data"][0]["status"] == "CLOSED"


def test_sales_lifecycle_worst_cases_and_tenant_isolation(client, db: Session):
    ctx_a = _setup_sales_tenant(db, "iso_a")
    ctx_b = _setup_sales_tenant(db, "iso_b")
    headers_a = _login_headers(client, ctx_a["owner"].email)
    headers_b = _login_headers(client, ctx_b["owner"].email)
    branch_a_id = ctx_a["branch"].id

    # Invalid checkout payloads -> 422
    assert (
        client.post(
            "/api/v1/pos/orders/checkout",
            headers=headers_a,
            json={"branch_id": branch_a_id, "menu_id": ctx_a["dine_in"].id, "items": []},
        ).status_code
        == 422
    )
    assert (
        client.post(
            "/api/v1/pos/orders/checkout",
            headers=headers_a,
            json={
                "branch_id": branch_a_id,
                "menu_id": ctx_a["dine_in"].id,
                "payment_method": "CRYPTO",
                "items": [{"product_id": ctx_a["burger"].id, "quantity": 1}],
            },
        ).status_code
        == 422
    )

    # Wrong OTP code rejected
    r_req = client.post(
        "/api/v1/pos/discounts/request-otp",
        headers=headers_a,
        json={
            "branch_id": branch_a_id,
            "approver_user_id": ctx_a["owner"].id,
            "discount_type": "PERCENT",
            "discount_value": 15,
            "reason": "Test wrong OTP",
        },
    )
    assert r_req.status_code == 200
    approval_id = r_req.json()["data"]["approval_id"]
    r_bad_otp = client.post(
        "/api/v1/pos/discounts/verify-otp",
        headers=headers_a,
        json={"approval_id": approval_id, "otp_code": "000000"},
    )
    assert r_bad_otp.status_code in (400, 401, 403)

    # Checkout & void twice -> second void fails
    r_co = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers_a,
        json={
            "branch_id": branch_a_id,
            "menu_id": ctx_a["take_away"].id,
            "payment_method": "CASH",
            "items": [{"product_id": ctx_a["burger"].id, "quantity": 1}],
        },
    )
    assert r_co.status_code == 200
    order_id = r_co.json()["data"]["id"]

    # Reuse the same pending approval with the right OTP to void Order
    row = db.query(DiscountApprovalRequest).filter(DiscountApprovalRequest.id == approval_id).one()
    row.otp_hash = _hash_otp("654321", branch_a_id)
    db.commit()
    assert (
        client.post(
            "/api/v1/pos/discounts/verify-otp",
            headers=headers_a,
            json={"approval_id": approval_id, "otp_code": "654321"},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/pos/orders/{order_id}/void",
            headers=headers_a,
            json={"reason": "First void", "approval_id": approval_id},
        ).status_code
        == 200
    )
    assert (
        client.post(
            f"/api/v1/pos/orders/{order_id}/void",
            headers=headers_a,
            json={"reason": "Second void", "approval_id": approval_id},
        ).status_code
        in (400, 409)
    )

    # Cross-tenant isolation: Tenant B cannot access Tenant A's held orders, sales, or close day
    assert client.get(f"/api/v1/pos/orders/held?branchId={branch_a_id}", headers=headers_b).status_code in (403, 404)
    assert client.get(f"/api/v1/pos/sales?branchId={branch_a_id}", headers=headers_b).status_code in (403, 404)
    assert (
        client.post(
            "/api/v1/pos/business-day/close",
            headers=headers_b,
            json={"branch_id": branch_a_id, "actual_cash": 0},
        ).status_code
        in (403, 404)
    )
    assert (
        client.get(f"/api/v1/pos/orders/voided?branchId={branch_a_id}", headers=headers_b).status_code
        in (403, 404)
    )
