from unittest.mock import patch
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.enums import UserRole, UserStatus
from app.models.pos import Customer
from app.models.rbac import Permission, Role, RolePermission
from app.models.restaurant import Restaurant
from app.models.user import User, UserBranch
from app.services.rbac_seed_service import sync_rbac_seed
from app.services.sms_service import detect_sms_type, normalize_lk_phone


def _setup_campaign_env(db: Session):
    sync_rbac_seed(db)
    owner = User(
        name="Owner",
        email="owner_camp@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.RESTAURANT_OWNER.value,
        status=UserStatus.ACTIVE.value,
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Promo House", owner_id=owner.id)
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch_a = Branch(restaurant_id=rest.id, name="Branch A", address="Colombo", phone="0771111111")
    branch_b = Branch(restaurant_id=rest.id, name="Branch B", address="Kandy", phone="0772222222")
    db.add_all([branch_a, branch_b])
    db.flush()

    pos_perm = db.query(Permission).filter(Permission.area == "pos.access").first()
    staff_role = Role(restaurant_id=rest.id, name="STAFF_NO_CAMP", description="Cashier")
    db.add(staff_role)
    db.flush()
    if pos_perm:
        db.add(RolePermission(role_id=staff_role.id, permission_id=pos_perm.id))

    staff = User(
        name="Cashier",
        email="cashier_camp@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=staff_role.name,
        role_id=staff_role.id,
        status=UserStatus.ACTIVE.value,
        restaurant_id=rest.id,
    )
    db.add(staff)
    db.flush()
    db.add(UserBranch(user_id=staff.id, branch_id=branch_a.id))

    # Branch A customers: 2 unique opted-in (+ 1 duplicate phone), 1 opted-out, 1 inactive
    c1 = Customer(restaurant_id=rest.id, branch_id=branch_a.id, name="Kamal", phone="0771234567", sms_opt_in=True, is_active=True)
    c2 = Customer(restaurant_id=rest.id, branch_id=branch_a.id, name="Kamal Dup", phone="+94771234567", sms_opt_in=True, is_active=True)
    c3 = Customer(restaurant_id=rest.id, branch_id=branch_a.id, name="Nimal", phone="711234567", sms_opt_in=True, is_active=True)
    c_optout = Customer(restaurant_id=rest.id, branch_id=branch_a.id, name="NoAds", phone="0779999999", sms_opt_in=False, is_active=True)
    c_inactive = Customer(restaurant_id=rest.id, branch_id=branch_a.id, name="Inactive", phone="0778888888", sms_opt_in=True, is_active=False)
    # Branch B customer (must NOT appear in Branch A audience)
    c_other = Customer(restaurant_id=rest.id, branch_id=branch_b.id, name="OtherBranch", phone="0775555555", sms_opt_in=True, is_active=True)
    db.add_all([c1, c2, c3, c_optout, c_inactive, c_other])
    db.commit()
    return rest, branch_a, branch_b, owner, staff, [c1, c2, c3]


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_normalize_lk_phone():
    assert normalize_lk_phone("0771234567") == "94771234567"
    assert normalize_lk_phone("+94 77 123 4567") == "94771234567"
    assert normalize_lk_phone("771234567") == "94771234567"
    assert normalize_lk_phone("94771234567") == "94771234567"
    assert normalize_lk_phone("") is None


def test_detect_sms_type():
    assert detect_sms_type("Weekend 15% off Kottu! https://byob.lk/menu") == "plain"
    assert detect_sms_type("Offer ^ ~ € [now]") == "plain"
    assert detect_sms_type("Hot Kottu 🔥 today!") == "unicode"
    assert detect_sms_type("විශේෂ දීමනාවක්") == "unicode"


def test_campaigns_lifecycle_rbac_branch_filter_and_dedup(client, db: Session):
    rest, branch_a, branch_b, owner, staff, branch_a_opted = _setup_campaign_env(db)
    owner_headers = _login(client, owner.email)
    staff_headers = _login(client, staff.email)

    # 1. STAFF without campaigns.manage is forbidden
    r_forbid = client.get(f"/api/v1/campaigns?branchId={branch_a.id}", headers=staff_headers)
    assert r_forbid.status_code == 403

    # 1b. Unconfigured tenant MUST NOT silently send via platform sender ID
    r_unconf = client.post(
        "/api/v1/campaigns",
        headers=owner_headers,
        json={
            "branch_id": branch_a.id,
            "name": "Blocked Promo",
            "message": "Should block until configured",
            "send_to_all_opted_in": True,
            "send_now": True,
        },
    )
    assert r_unconf.status_code == 400

    # 1c. Owner cannot toggle allow_platform_sms_fallback (Super Admin only)
    r_fallback_denied = client.put(
        "/api/v1/campaigns/settings",
        headers=owner_headers,
        json={"sms_sender_id": "PromoHouse", "allow_platform_sms_fallback": True},
    )
    assert r_fallback_denied.status_code == 403

    # 1d. Owner saves own Text.lk Sender ID & API token (encrypted at rest, masked on read)
    r_cfg = client.put(
        "/api/v1/campaigns/settings",
        headers=owner_headers,
        json={"sms_sender_id": "PromoHouse", "sms_api_token": "secret-tenant-token-99887"},
    )
    assert r_cfg.status_code == 200
    cfg_data = r_cfg.json()["data"]
    assert cfg_data["mode"] == "tenant"
    assert cfg_data["has_api_token"] is True
    assert "secret-tenant-token" not in cfg_data["masked_api_token"]
    assert cfg_data["masked_api_token"].endswith("99887")

    # 2. Audience returns only active + opted-in customers for Branch A
    r_aud = client.get(f"/api/v1/campaigns/audience?branchId={branch_a.id}", headers=owner_headers)
    assert r_aud.status_code == 200
    aud_names = {c["name"] for c in r_aud.json()["data"]["items"]}
    assert aud_names == {"Kamal", "Kamal Dup", "Nimal"}

    # 3. Create & send bulk campaign deduplicates Kamal/Kamal Dup -> 2 unique numbers sent
    with patch("app.services.campaign_service.sms_service.send_bulk_sms") as mock_send:
        mock_send.return_value = {"ok": True, "data": {"uid": "tx-123"}, "error": None, "simulated": False}
        r_create = client.post(
            "/api/v1/campaigns",
            headers=owner_headers,
            json={
                "branch_id": branch_a.id,
                "name": "Weekend Kottu Promo",
                "message": "15% off Kottu this weekend!",
                "send_to_all_opted_in": True,
                "send_now": True,
            },
        )
        assert r_create.status_code == 200, r_create.text
        camp = r_create.json()["data"]
        assert camp["status"] == "SENT"
        assert camp["recipient_count"] == 2
        assert camp["sent_count"] == 2
        assert camp["failed_count"] == 0
        mock_send.assert_called_once()
        sent_phones = set(mock_send.call_args.args[0])
        assert sent_phones == {"94771234567", "94711234567"}

    # 4. Save draft -> manual send
    r_draft = client.post(
        "/api/v1/campaigns",
        headers=owner_headers,
        json={
            "branch_id": branch_a.id,
            "name": "Draft Promo",
            "message": "Hello from Branch A",
            "send_to_all_opted_in": False,
            "customer_ids": [branch_a_opted[0].id],
            "send_now": False,
        },
    )
    assert r_draft.status_code == 200
    draft_id = r_draft.json()["data"]["id"]
    assert r_draft.json()["data"]["status"] == "DRAFT"

    with patch("app.services.campaign_service.sms_service.send_bulk_sms") as mock_send2:
        mock_send2.return_value = {"ok": False, "data": None, "error": "Insufficient balance", "simulated": False}
        r_fail = client.post(f"/api/v1/campaigns/{draft_id}/send", headers=owner_headers)
        assert r_fail.status_code == 200
        assert r_fail.json()["data"]["status"] == "FAILED"
        assert r_fail.json()["data"]["failed_count"] == 1
        assert r_fail.json()["data"]["recipients"][0]["error_message"] == "Insufficient balance"

    # 5. Balance endpoint
    with patch("app.services.campaign_service.sms_service.get_balance") as mock_bal:
        mock_bal.return_value = {"configured": True, "remaining_units": "450", "sender_id": "PalaceB", "error": None}
        r_bal = client.get("/api/v1/campaigns/balance", headers=owner_headers)
        assert r_bal.status_code == 200
        assert r_bal.json()["data"]["remaining_units"] == "450"


def test_super_admin_platform_sms_mode_and_quota_refill(client, db: Session):
    rest, branch_a, branch_b, owner, staff, branch_a_opted = _setup_campaign_env(db)
    sa = User(
        name="Super Admin",
        email="sa_camp@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.SUPER_ADMIN.value,
        status=UserStatus.ACTIVE.value,
    )
    db.add(sa)
    db.commit()

    sa_headers = _login(client, sa.email)
    owner_headers = _login(client, owner.email)

    # 1. Super Admin switches restaurant to PLATFORM mode with assigned Sender ID
    with patch("app.services.campaign_service.sms_service.get_platform_token", return_value="platform-master-token"):
        r_set = client.put(
            f"/api/v1/admin/restaurants/{rest.id}/sms-settings",
            headers=sa_headers,
            json={"sms_mode": "PLATFORM", "sms_sender_id": "ManagedID", "allow_platform_sms_fallback": False},
        )
        assert r_set.status_code == 200, r_set.text
        assert r_set.json()["data"]["sms_mode"] == "PLATFORM"
        assert r_set.json()["data"]["mode"] == "platform_managed"
        assert r_set.json()["data"]["platform_sms_quota"] == 0

        # 2. Owner cannot overwrite settings while locked to PLATFORM mode
        r_owner_edit = client.put(
            "/api/v1/campaigns/settings",
            headers=owner_headers,
            json={"sms_sender_id": "HackedID", "sms_api_token": "abc"},
        )
        assert r_owner_edit.status_code == 403

        # 3. Sending fails when quota is 0 (needs 2 units for 2 unique recipients)
        r_no_quota = client.post(
            "/api/v1/campaigns",
            headers=owner_headers,
            json={
                "branch_id": branch_a.id,
                "name": "No Quota Campaign",
                "message": "Hello customers",
                "send_to_all_opted_in": True,
                "send_now": False,
            },
        )
        assert r_no_quota.status_code == 200
        camp_id = r_no_quota.json()["data"]["id"]
        r_blocked = client.post(f"/api/v1/campaigns/{camp_id}/send", headers=owner_headers)
        assert r_blocked.status_code == 400
        assert "Insufficient SMS quota" in r_blocked.text

        # 4. Super Admin refills +5 units
        r_refill = client.post(
            f"/api/v1/admin/restaurants/{rest.id}/sms-settings/refill",
            headers=sa_headers,
            json={"units": 5},
        )
        assert r_refill.status_code == 200
        assert r_refill.json()["data"]["platform_sms_quota"] == 5

        # Balance endpoint returns tenant's own quota (5), not master token balance
        r_bal = client.get("/api/v1/campaigns/balance", headers=owner_headers)
        assert r_bal.status_code == 200
        assert r_bal.json()["data"]["remaining_units"] == "5"
        assert r_bal.json()["data"]["mode"] == "platform_managed"

        # 5. Send succeeds and deducts 2 units (5 -> 3, used -> 2)
        with patch("app.services.campaign_service.sms_service.send_bulk_sms") as mock_send:
            mock_send.return_value = {"ok": True, "data": {"uid": "plat-1"}, "error": None, "simulated": False}
            r_sent = client.post(f"/api/v1/campaigns/{camp_id}/send", headers=owner_headers)
            assert r_sent.status_code == 200
            assert r_sent.json()["data"]["status"] == "SENT"

        r_after = client.get(f"/api/v1/admin/restaurants/{rest.id}/sms-settings", headers=sa_headers)
        assert r_after.json()["data"]["platform_sms_quota"] == 3
        assert r_after.json()["data"]["platform_sms_used"] == 2
