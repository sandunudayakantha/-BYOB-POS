from decimal import Decimal
from unittest.mock import patch

from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.campaign import RestaurantSmsSettings
from app.models.enums import GeneralStatus, UserRole, UserStatus
from app.models.pos import DiscountApprovalRequest
from app.models.rbac import Permission, Role, RolePermission
from app.models.restaurant import Restaurant
from app.models.user import User, UserBranch
from app.services.pos_service import _hash_otp
from app.services.rbac_seed_service import sync_rbac_seed


def _setup_tenant(db: Session):
    sync_rbac_seed(db)
    owner = User(
        name="OTP Owner",
        email="otp-owner@test.local",
        phone="0771111111",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.RESTAURANT_OWNER.value,
        status=UserStatus.ACTIVE.value,
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="OTP Bistro", owner_id=owner.id, status=GeneralStatus.ACTIVE.value)
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch_a = Branch(
        restaurant_id=rest.id,
        name="Branch A",
        address="1 Main St",
        phone="0112223333",
        is_main=True,
        status=GeneralStatus.ACTIVE.value,
    )
    branch_b = Branch(
        restaurant_id=rest.id,
        name="Branch B",
        address="2 Side St",
        phone="0114445555",
        is_main=False,
        status=GeneralStatus.ACTIVE.value,
    )
    db.add_all([branch_a, branch_b])
    db.flush()

    sup_role = Role(restaurant_id=rest.id, name="Shift Supervisor", description="Can approve OTP")
    db.add(sup_role)
    db.flush()
    perm = db.query(Permission).filter(Permission.area == "pos.approve_otp").first()
    assert perm is not None
    db.add(RolePermission(role_id=sup_role.id, permission_id=perm.id))

    supervisor = User(
        name="Shift Sup",
        email="sup@test.local",
        phone="0772222222",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.STAFF.value,
        role_id=sup_role.id,
        restaurant_id=rest.id,
        status=UserStatus.ACTIVE.value,
    )
    db.add(supervisor)
    db.flush()
    db.add(UserBranch(user_id=supervisor.id, branch_id=branch_a.id))

    db.add(
        RestaurantSmsSettings(
            restaurant_id=rest.id,
            sms_provider="TEXTLK",
            sms_mode="PLATFORM",
            sms_sender_id="OTPBistro",
            platform_sms_quota=5,
            platform_sms_used=0,
        )
    )
    db.commit()
    return owner, rest, branch_a, branch_b, supervisor


def _login_headers(client, email: str):
    res = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_otp_approvers_role_phone_action_and_platform_quota(client, db: Session):
    owner, rest, branch_a, branch_b, supervisor = _setup_tenant(db)
    headers = _login_headers(client, owner.email)

    # 1. Create a PHONE approver on Branch A allowed ONLY for DISCOUNT
    r_create = client.post(
        "/api/v1/pos/otp-approvers",
        headers=headers,
        json={
            "branch_id": branch_a.id,
            "target_type": "PHONE",
            "label": "Owner Duty Phone",
            "phone": "0779998888",
            "allow_discount": True,
            "allow_void": False,
            "allow_reduce_printed": False,
        },
    )
    assert r_create.status_code == 200, r_create.text
    cfg_id = r_create.json()["data"]["id"]

    # 2. Branch A discount approvers includes PHONE, owner, and role-based Shift Supervisor
    r_list_disc = client.get(
        f"/api/v1/pos/discount-approvers?branchId={branch_a.id}&action=DISCOUNT",
        headers=headers,
    )
    assert r_list_disc.status_code == 200
    items = r_list_disc.json()["data"]
    assert any(x["source_type"] == "PHONE" and x["config_id"] == cfg_id and x["id"] == -cfg_id for x in items)
    assert any(x["id"] == supervisor.id and x["source_type"] == "ROLE" for x in items)

    # 3. Branch A VOID_BILL approvers excludes the DISCOUNT-only PHONE approver
    r_list_void = client.get(
        f"/api/v1/pos/discount-approvers?branchId={branch_a.id}&action=VOID_BILL",
        headers=headers,
    )
    assert not any(x["config_id"] == cfg_id for x in r_list_void.json()["data"])

    # 4. Branch B does NOT include Branch A's PHONE approver or Shift Supervisor
    r_list_b = client.get(
        f"/api/v1/pos/discount-approvers?branchId={branch_b.id}&action=DISCOUNT",
        headers=headers,
    )
    items_b = r_list_b.json()["data"]
    assert not any(x["config_id"] == cfg_id for x in items_b)
    assert not any(x["id"] == supervisor.id for x in items_b)

    # 5. Requesting VOID_BILL OTP on DISCOUNT-only PHONE approver is rejected (403)
    r_denied = client.post(
        "/api/v1/pos/discounts/request-otp",
        headers=headers,
        json={
            "branch_id": branch_a.id,
            "approver_config_id": cfg_id,
            "discount_type": "FIXED",
            "discount_value": 1,
            "reason": "VOID_BILL:mistake",
        },
    )
    assert r_denied.status_code == 403, r_denied.text

    # 6. Requesting DISCOUNT OTP uses platform SMS settings & deducts 1 quota unit
    with patch("app.services.sms_service.settings.TEXTLK_API_TOKEN", "plat-token-test"), patch(
        "app.services.pos_service.sms_service.send_bulk_sms"
    ) as mock_send:
        mock_send.return_value = {"ok": True, "data": {"uid": "otp-1"}, "error": None, "simulated": False}
        r_req = client.post(
            "/api/v1/pos/discounts/request-otp",
            headers=headers,
            json={
                "branch_id": branch_a.id,
                "approver_config_id": cfg_id,
                "discount_type": "PERCENT",
                "discount_value": 10,
                "reason": "VIP guest",
            },
        )
        assert r_req.status_code == 200, r_req.text
        mock_send.assert_called_once()
        _, kwargs = mock_send.call_args
        assert kwargs["sender_id"] == "OTPBistro"
        assert kwargs["token"] == "plat-token-test"

    db.expire_all()
    sms_cfg = (
        db.query(RestaurantSmsSettings)
        .filter(RestaurantSmsSettings.restaurant_id == rest.id)
        .one()
    )
    assert sms_cfg.platform_sms_quota == 4
    assert sms_cfg.platform_sms_used == 1

    # 7. Verify OTP succeeds for custom PHONE approver (nullable approver_user_id)
    approval_id = r_req.json()["data"]["approval_id"]
    req_row = db.query(DiscountApprovalRequest).filter(DiscountApprovalRequest.id == approval_id).one()
    req_row.otp_hash = _hash_otp("654321", branch_a.id)
    db.commit()

    r_ver = client.post(
        "/api/v1/pos/discounts/verify-otp",
        headers=headers,
        json={"approval_id": approval_id, "otp_code": "654321"},
    )
    assert r_ver.status_code == 200, r_ver.text
    assert r_ver.json()["data"]["approved_by_name"] == "Owner Duty Phone"
