from datetime import date
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.finance import FinanceEntry
from app.models.inventory import InventoryItem, ProductRecipeItem, RawInventoryBatch, UnitOfMeasure
from app.models.menu import Menu, MenuItem
from app.models.pos import DiscountApprovalRequest
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.pos_service import _hash_otp


def _setup_pos_sc_branch(db: Session):
    owner = User(
        name="SC Owner",
        email="sc_owner@test.com",
        phone="0779998888",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Service Charge Bistro", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name="City Branch",
        address="42 Galle Rd",
        phone="0771112233",
        service_charge_percent=Decimal("10.00"),
    )
    db.add(branch)
    db.flush()

    uom = UnitOfMeasure(restaurant_id=rest.id, name="Piece", symbol="pcs", uom_type="COUNT")
    db.add(uom)
    db.flush()

    cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Mains", category_type="FOOD")
    db.add(cat)
    db.flush()

    prod = Product(restaurant_id=rest.id, branch_id=branch.id, category_id=cat.id, name="Burger", product_type="FOOD")
    db.add(prod)
    db.flush()

    inv = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        uom_id=uom.id,
        name="Patty",
        current_stock=Decimal("20.000"),
        unit_cost=Decimal("200.00"),
    )
    db.add(inv)
    db.flush()

    batch = RawInventoryBatch(
        inventory_item_id=inv.id,
        branch_id=branch.id,
        batch_number="BAT-001",
        quantity_received=Decimal("20.000"),
        quantity_remaining=Decimal("20.000"),
        unit_cost=Decimal("200.00"),
        received_date=date.today(),
    )
    db.add(batch)
    db.flush()

    recipe = ProductRecipeItem(product_id=prod.id, inventory_item_id=inv.id, uom_id=uom.id, quantity=Decimal("1.000"))
    db.add(recipe)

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
        MenuItem(menu_id=dine_in.id, product_id=prod.id, price=Decimal("1000.00"), available=True),
        MenuItem(menu_id=take_away.id, product_id=prod.id, price=Decimal("1000.00"), available=True),
    ])
    db.commit()
    return rest, branch, owner, dine_in, take_away, prod, inv, batch


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_menu_service_charge_defaults_and_per_bill_overrides(client, db: Session):
    _, branch, owner, dine_in, take_away, prod, _, _ = _setup_pos_sc_branch(db)
    h = _login(client, owner.email)

    # Catalog exposes apply_service_charge per menu
    cat_res = client.get(f"/api/v1/pos/catalog?branchId={branch.id}", headers=h)
    assert cat_res.status_code == 200
    menus = {m["id"]: m for m in cat_res.json()["data"]["menus"]}
    assert menus[dine_in.id]["apply_service_charge"] is True
    assert menus[take_away.id]["apply_service_charge"] is False

    # Dine-In default -> 10% SC
    co_di = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={"branch_id": branch.id, "menu_id": dine_in.id, "payment_method": "CASH", "items": [{"product_id": prod.id, "quantity": 1}]},
    ).json()["data"]
    assert co_di["service_charge_percent"] == 10.0
    assert co_di["service_charge_amount"] == 100.0
    assert co_di["total_amount"] == 1100.0

    # Take-Away default -> 0% SC
    co_ta = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={"branch_id": branch.id, "menu_id": take_away.id, "payment_method": "CASH", "items": [{"product_id": prod.id, "quantity": 1}]},
    ).json()["data"]
    assert co_ta["service_charge_percent"] == 0.0
    assert co_ta["service_charge_amount"] == 0.0
    assert co_ta["total_amount"] == 1000.0

    # Per-bill override: remove SC on Dine-In
    co_di_off = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": dine_in.id,
            "payment_method": "CARD",
            "apply_service_charge": False,
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    ).json()["data"]
    assert co_di_off["service_charge_amount"] == 0.0
    assert co_di_off["total_amount"] == 1000.0

    # Per-bill override: add SC on Take-Away
    co_ta_on = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": take_away.id,
            "payment_method": "CASH",
            "apply_service_charge": True,
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    ).json()["data"]
    assert co_ta_on["service_charge_amount"] == 100.0
    assert co_ta_on["total_amount"] == 1100.0

    # Hold order respects override too
    held = client.post(
        "/api/v1/pos/orders/hold",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": dine_in.id,
            "table_label": "T-1",
            "apply_service_charge": False,
            "items": [{"product_id": prod.id, "quantity": 2}],
        },
    ).json()["data"]
    assert held["service_charge_amount"] == 0.0
    assert held["total_amount"] == 2000.0


def test_idempotency_void_stock_restore_otp_reuse_pagination_and_eod_block(client, db: Session):
    rest, branch, owner, dine_in, _, prod, inv, batch = _setup_pos_sc_branch(db)
    h = _login(client, owner.email)

    # 1. Idempotency key prevents duplicate order and double stock deduction
    r1 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": dine_in.id,
            "payment_method": "CASH",
            "idempotency_key": "idem-unique-001",
            "items": [{"product_id": prod.id, "quantity": 3}],
        },
    )
    assert r1.status_code == 200
    oid = r1.json()["data"]["id"]

    r2 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": dine_in.id,
            "payment_method": "CASH",
            "idempotency_key": "idem-unique-001",
            "items": [{"product_id": prod.id, "quantity": 3}],
        },
    )
    assert r2.status_code == 200
    assert r2.json()["data"]["id"] == oid
    db.refresh(batch)
    assert float(batch.quantity_remaining) == 17.0

    # 2. Void restores batch stock and zeroes POS_DAILY_SALES
    r_void = client.post(
        f"/api/v1/pos/orders/{oid}/void",
        headers=h,
        json={"reason": "Customer cancelled"},
    )
    assert r_void.status_code == 200
    assert r_void.json()["data"]["status"] == "VOIDED"
    db.refresh(batch)
    assert float(batch.quantity_remaining) == 20.0

    fin = (
        db.query(FinanceEntry)
        .filter(
            FinanceEntry.restaurant_id == rest.id,
            FinanceEntry.source_type == "POS_DAILY_SALES",
            FinanceEntry.is_deleted == False,
        )
        .first()
    )
    assert fin is None or float(fin.amount) == 0.0

    # 3. Double void rejected and must NOT double-restore stock
    r_double = client.post(
        f"/api/v1/pos/orders/{oid}/void",
        headers=h,
        json={"reason": "Second void attempt"},
    )
    assert r_double.status_code == 400
    db.refresh(batch)
    assert float(batch.quantity_remaining) == 20.0

    # 4. Second paid order + voided HELD order to test pagination & includeHeld
    o2 = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={"branch_id": branch.id, "menu_id": dine_in.id, "payment_method": "CASH", "items": [{"product_id": prod.id, "quantity": 1}]},
    ).json()["data"]
    client.post(f"/api/v1/pos/orders/{o2['id']}/void", headers=h, json={"reason": "Duplicate"})

    held = client.post(
        "/api/v1/pos/orders/hold",
        headers=h,
        json={"branch_id": branch.id, "menu_id": dine_in.id, "table_label": "T-9", "items": [{"product_id": prod.id, "quantity": 1}]},
    ).json()["data"]
    client.post(f"/api/v1/pos/orders/{held['id']}/void", headers=h, json={"reason": "Abandoned"})

    p_no_held = client.get(f"/api/v1/pos/orders/voided?branchId={branch.id}&skip=0&limit=1&includeHeld=false", headers=h).json()["data"]
    assert p_no_held["total"] == 2
    assert len(p_no_held["items"]) == 1

    p_with_held = client.get(f"/api/v1/pos/orders/voided?branchId={branch.id}&skip=0&limit=10&includeHeld=true", headers=h).json()["data"]
    assert p_with_held["total"] == 3

    # 5. VOID_BILL OTP cannot be reused as checkout discount
    req_otp = client.post(
        "/api/v1/pos/discounts/request-otp",
        headers=h,
        json={
            "branch_id": branch.id,
            "approver_user_id": owner.id,
            "discount_type": "FIXED",
            "discount_value": 1,
            "reason": "VOID_BILL: test block",
        },
    ).json()["data"]
    approval = db.query(DiscountApprovalRequest).filter(DiscountApprovalRequest.id == req_otp["approval_id"]).first()
    approval.otp_hash = _hash_otp("654321", branch.id)
    db.commit()
    client.post("/api/v1/pos/discounts/verify-otp", headers=h, json={"approval_id": approval.id, "otp_code": "654321"})

    r_abuse = client.post(
        "/api/v1/pos/orders/checkout",
        headers=h,
        json={
            "branch_id": branch.id,
            "menu_id": dine_in.id,
            "payment_method": "CASH",
            "discount_approval_id": approval.id,
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_abuse.status_code == 403

    # 6. EOD close blocked when active HELD order exists unless force_close=True
    client.post(
        "/api/v1/pos/orders/hold",
        headers=h,
        json={"branch_id": branch.id, "menu_id": dine_in.id, "table_label": "OPEN-T", "items": [{"product_id": prod.id, "quantity": 1}]},
    )
    r_eod_blocked = client.post(
        "/api/v1/pos/business-day/close",
        headers=h,
        json={"branch_id": branch.id, "actual_cash": 0, "force_close": False},
    )
    assert r_eod_blocked.status_code == 400

    r_eod_forced = client.post(
        "/api/v1/pos/business-day/close",
        headers=h,
        json={"branch_id": branch.id, "actual_cash": 0, "force_close": True},
    )
    assert r_eod_forced.status_code == 200
    assert inv.id > 0
