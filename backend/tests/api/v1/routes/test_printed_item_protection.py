from datetime import datetime, timedelta, timezone
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.enums import UserRole, UserStatus
from app.models.menu import Menu, MenuItem
from app.models.pos import DiscountApprovalRequest
from app.models.product import Product
from app.models.rbac import Permission, Role, RolePermission
from app.models.restaurant import Restaurant
from app.models.user import User, UserBranch
from app.services.rbac_seed_service import sync_rbac_seed


def _setup_env(db: Session):
    sync_rbac_seed(db)
    owner = User(
        name="Owner",
        email="owner_prot@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.RESTAURANT_OWNER.value,
        status=UserStatus.ACTIVE.value,
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Prot House", owner_id=owner.id)
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(restaurant_id=rest.id, name="Main", address="Colombo", phone="0771234567")
    db.add(branch)
    db.flush()

    pos_perm = db.query(Permission).filter(Permission.area == "pos.access").first()
    staff_role = Role(restaurant_id=rest.id, name="CASHIER_PROT", description="Cashier")
    db.add(staff_role)
    db.flush()
    if pos_perm:
        db.add(RolePermission(role_id=staff_role.id, permission_id=pos_perm.id))
        db.flush()

    staff = User(
        name="Cashier",
        email="cashier_prot@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=staff_role.name,
        role_id=staff_role.id,
        status=UserStatus.ACTIVE.value,
        restaurant_id=rest.id,
    )
    db.add(staff)
    db.flush()
    db.add(UserBranch(user_id=staff.id, branch_id=branch.id))

    cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Food", category_type="FOOD")
    db.add(cat)
    db.flush()

    prod = Product(restaurant_id=rest.id, branch_id=branch.id, category_id=cat.id, name="Chicken Kottu", product_type="FOOD")
    db.add(prod)
    db.flush()

    menu = Menu(restaurant_id=rest.id, branch_id=branch.id, name="Main", is_base_menu=True, apply_service_charge=False)
    db.add(menu)
    db.flush()
    db.add(MenuItem(menu_id=menu.id, product_id=prod.id, price=Decimal("1000.00"), available=True))
    db.commit()
    return rest, branch, owner, staff, menu, prod


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def _make_approved_otp(db: Session, rest_id: int, branch_id: int, requester_id: int, approver_id: int, reason: str) -> DiscountApprovalRequest:
    req = DiscountApprovalRequest(
        restaurant_id=rest_id,
        branch_id=branch_id,
        requested_by_id=requester_id,
        approver_user_id=approver_id,
        otp_hash="approved-hash",
        discount_type="FIXED",
        discount_value=Decimal("1.00"),
        reason=reason,
        status="APPROVED",
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=10),
        approved_at=datetime.now(timezone.utc),
    )
    db.add(req)
    db.commit()
    db.refresh(req)
    return req


def test_printed_held_item_reduction_requires_otp_for_staff_but_not_owner(client, db: Session):
    rest, branch, owner, staff, menu, prod = _setup_env(db)
    staff_headers = _login(client, staff.email)
    owner_headers = _login(client, owner.email)

    # 1. Staff holds order with 2x Chicken Kottu and marks printed
    r_hold = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={"branch_id": branch.id, "menu_id": menu.id, "items": [{"product_id": prod.id, "quantity": 2}]},
    )
    assert r_hold.status_code == 200
    order_id = r_hold.json()["data"]["id"]
    assert client.post(f"/api/v1/pos/orders/{order_id}/mark-printed", headers=staff_headers).status_code == 200

    # 2. Increasing qty 2 -> 3 is allowed freely without OTP
    r_inc = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod.id, "quantity": 3}],
        },
    )
    assert r_inc.status_code == 200
    # Unprinted extra (3 -> 2) is also allowed freely
    r_dec_unprinted = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod.id, "quantity": 2}],
        },
    )
    assert r_dec_unprinted.status_code == 200

    # 3. Reducing printed qty 2 -> 1 without OTP is blocked (403)
    r_block_hold = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_block_hold.status_code == 403

    # 4. Editing note on printed line without OTP is blocked (403)
    r_block_note = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod.id, "quantity": 2, "notes": "less spicy"}],
        },
    )
    assert r_block_note.status_code == 403

    # 5. Reducing on checkout without OTP is blocked (403)
    r_block_co = client.post(
        "/api/v1/pos/orders/checkout",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "payment_method": "CASH",
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_block_co.status_code == 403

    # 6. Voiding printed held bill without OTP is blocked (403)
    r_block_void = client.post(
        f"/api/v1/pos/orders/{order_id}/void",
        headers=staff_headers,
        json={"reason": "Customer left"},
    )
    assert r_block_void.status_code == 403

    # 7. Staff with approved REDUCE_PRINTED_ITEM OTP succeeds and OTP is consumed
    approval = _make_approved_otp(db, rest.id, branch.id, staff.id, owner.id, "REDUCE_PRINTED_ITEM:Guest changed mind")
    r_ok_otp = client.post(
        "/api/v1/pos/orders/hold",
        headers=staff_headers,
        json={
            "order_id": order_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "reduction_approval_id": approval.id,
            "reduction_reason": "Guest changed mind",
            "items": [{"product_id": prod.id, "quantity": 1}],
        },
    )
    assert r_ok_otp.status_code == 200
    db.refresh(approval)
    assert approval.status == "USED"

    # 8. Privileged OWNER can reduce 1 -> 1? (test mark printed then remove item freely)
    assert client.post(f"/api/v1/pos/orders/{order_id}/mark-printed", headers=owner_headers).status_code == 200
    r_owner_void = client.post(
        f"/api/v1/pos/orders/{order_id}/void",
        headers=owner_headers,
        json={"reason": "Owner cancelled"},
    )
    assert r_owner_void.status_code == 200
