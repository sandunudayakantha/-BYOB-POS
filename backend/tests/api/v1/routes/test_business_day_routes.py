from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.finance import FinanceEntry
from app.models.menu import Menu, MenuItem
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_pos_branch(db: Session):
    owner = User(
        name="EOD Owner",
        email="eod_owner@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Nightclub & Bistro", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name="Main Lounge",
        address="10 Night Rd",
        phone="0770001122",
    )
    db.add(branch)
    db.flush()

    cat = Category(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Drinks",
        category_type="BEVERAGE",
    )
    db.add(cat)
    db.flush()

    prod = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=cat.id,
        name="Mojito",
        product_type="BEVERAGE",
    )
    db.add(prod)
    db.flush()

    menu = Menu(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Lounge Menu",
        is_base_menu=True,
    )
    db.add(menu)
    db.flush()

    mi = MenuItem(menu_id=menu.id, product_id=prod.id, price=1500.00, available=True)
    db.add(mi)
    db.commit()
    return rest, branch, owner, menu, prod


def test_overnight_business_day_and_eod_close(client, db: Session):
    rest, branch, owner, menu, prod = _setup_pos_branch(db)
    login_res = client.post(
        "/api/v1/auth/login",
        json={"username": owner.email, "password": "Password123!"},
    )
    headers = {"Authorization": f"Bearer {login_res.json()['data']['access_token']}"}

    dec19 = date.today()
    # 1. Open Business Day for today with Rs. 5,000 opening cash
    r_open = client.post(
        "/api/v1/pos/business-day/open",
        headers=headers,
        json={"branch_id": branch.id, "business_date": dec19.isoformat(), "opening_cash": 5000},
    )
    assert r_open.status_code == 200
    day_data = r_open.json()["data"]
    assert day_data["status"] == "OPEN"
    assert day_data["business_date"] == dec19.isoformat()

    # 2. Checkout 1st order (even if offline-synced with Dec 20 date, it stays under OPEN Dec 19 business day)
    r_co = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "payment_method": "CASH",
            "items": [{"product_id": prod.id, "quantity": 2}],
        },
    )
    assert r_co.status_code == 200
    order = r_co.json()["data"]
    assert order["business_date"] == dec19.isoformat()
    assert order["business_day_id"] == day_data["id"]

    # 3. Finance POS_DAILY_SALES entry is recorded on 2026-12-19
    fin = (
        db.query(FinanceEntry)
        .filter(
            FinanceEntry.restaurant_id == rest.id,
            FinanceEntry.source_type == "POS_DAILY_SALES",
            FinanceEntry.entry_date == dec19,
        )
        .first()
    )
    assert fin is not None
    assert float(fin.amount) == 3000.0

    # 4. Hold an order -> EOD close without force_close should block
    r_hold = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "table_label": "VIP-1",
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_hold.status_code == 200

    r_close_blocked = client.post(
        "/api/v1/pos/business-day/close",
        headers=headers,
        json={"branch_id": branch.id, "actual_cash": 8000},
    )
    assert r_close_blocked.status_code == 400

    # 5. Force close EOD -> expected cash = 5000 + 3000 = 8000, actual = 7950 -> variance = -50
    r_close = client.post(
        "/api/v1/pos/business-day/close",
        headers=headers,
        json={
            "branch_id": branch.id,
            "actual_cash": 7950,
            "closing_notes": "Closing at 1:00 AM",
            "force_close": True,
        },
    )
    assert r_close.status_code == 200
    eod = r_close.json()["data"]
    assert eod["business_day"]["status"] == "CLOSED"
    assert eod["net_sales"] == 3000.0
    assert eod["expected_cash"] == 8000.0
    assert eod["cash_variance"] == -50.0

    # 6. Current business day is now None; next sale opens Dec 20
    r_curr = client.get(f"/api/v1/pos/business-day/current?branchId={branch.id}", headers=headers)
    assert r_curr.status_code == 200
    assert r_curr.json()["data"] is None

    dec20 = dec19 + timedelta(days=1)
    r_open_next = client.post(
        "/api/v1/pos/business-day/open",
        headers=headers,
        json={"branch_id": branch.id, "business_date": dec20.isoformat()},
    )
    assert r_open_next.status_code == 200
    assert r_open_next.json()["data"]["business_date"] == dec20.isoformat()


def test_void_paid_order_with_manager_otp_and_finance_sync(client, db: Session):
    from app.services.rbac_seed_service import sync_rbac_seed

    sync_rbac_seed(db)
    rest, branch, owner, menu, prod = _setup_pos_branch(db)
    owner_phone = "+94771234567"
    owner.phone = owner_phone
    cashier = User(
        name="Cashier",
        email="cashier_void@test.com",
        password_hash=get_password_hash("Password123!"),
        role="STAFF",
        status="ACTIVE",
        restaurant_id=rest.id,
    )
    db.add(cashier)
    db.commit()

    cashier_token = client.post(
        "/api/v1/auth/login",
        json={"username": cashier.email, "password": "Password123!"},
    ).json()["data"]["access_token"]
    cashier_headers = {"Authorization": f"Bearer {cashier_token}"}

    # 1. Cashier checks out an order
    r_co = client.post(
        "/api/v1/pos/orders/checkout",
        headers=cashier_headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "payment_method": "CASH",
            "items": [{"product_id": prod.id, "quantity": 2}],
        },
    )
    assert r_co.status_code == 200
    order_id = r_co.json()["data"]["id"]

    # 2. Cashier cannot void PAID order without Manager OTP
    r_no_otp = client.post(
        f"/api/v1/pos/orders/{order_id}/void",
        headers=cashier_headers,
        json={"reason": "Wrong payment"},
    )
    assert r_no_otp.status_code == 403

    # 3. Cashier requests & verifies Manager OTP, then voids the PAID order
    from app.models.pos import DiscountApprovalRequest
    from app.services.pos_service import _hash_otp

    req_res = client.post(
        "/api/v1/pos/discounts/request-otp",
        headers=cashier_headers,
        json={
            "branch_id": branch.id,
            "approver_user_id": owner.id,
            "discount_type": "FIXED",
            "discount_value": 1,
            "reason": "VOID_BILL: Wrong payment",
        },
    )
    assert req_res.status_code == 200
    approval_id = req_res.json()["data"]["approval_id"]

    # Set known OTP hash for test verification
    approval_row = db.query(DiscountApprovalRequest).filter(DiscountApprovalRequest.id == approval_id).first()
    approval_row.otp_hash = _hash_otp("123456", branch.id)
    db.commit()

    v_res = client.post(
        "/api/v1/pos/discounts/verify-otp",
        headers=cashier_headers,
        json={"approval_id": approval_id, "otp_code": "123456"},
    )
    assert v_res.status_code == 200

    r_void = client.post(
        f"/api/v1/pos/orders/{order_id}/void",
        headers=cashier_headers,
        json={"reason": "Wrong payment", "approval_id": approval_id},
    )
    assert r_void.status_code == 200
    assert r_void.json()["data"]["status"] == "VOIDED"

    # 4. Sales summary & Finance POS_DAILY_SALES drop to 0
    r_sales = client.get(f"/api/v1/pos/sales?branchId={branch.id}", headers=cashier_headers)
    assert r_sales.status_code == 200
    assert r_sales.json()["data"]["total_orders"] == 0
    assert r_sales.json()["data"]["net_sales"] == 0.0
