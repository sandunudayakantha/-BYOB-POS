from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.rbac_seed_service import sync_rbac_seed


def _create_tenant(db: Session, suffix: str):
    sync_rbac_seed(db)
    owner = User(
        name=f"Owner {suffix}",
        email=f"sec_owner_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Tenant {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()

    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}",
        address="100 Main Rd",
        phone="+1 555-010-9999",
    )
    db.add(branch)
    db.commit()
    db.refresh(owner)
    db.refresh(rest)
    db.refresh(branch)
    return rest, branch, owner


def _login_tokens(client, username: str, password: str = "Password123!") -> dict:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return res.json()["data"]


def test_refresh_token_rejected_as_bearer_and_logout_disables_grace_replay(client, db: Session):
    _, _, owner = _create_tenant(db, "JwtType")
    tokens = _login_tokens(client, owner.email)
    access_token = tokens["access_token"]
    refresh_token = tokens["refresh_token"]

    # SEC-BE-04: Refresh JWT must NEVER authenticate API calls as a Bearer access token
    r_confused = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {refresh_token}"},
    )
    assert r_confused.status_code == 401

    # SEC-BE-06: Explicit logout must immediately invalidate refresh token without 60s grace replay
    r_logout = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {access_token}"},
    )
    assert r_logout.status_code == 200

    r_replay = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert r_replay.status_code == 401


def test_cross_tenant_idor_and_branch_filter_isolation(client, db: Session):
    rest_a, branch_a, owner_a = _create_tenant(db, "IsoA")
    rest_b, branch_b, owner_b = _create_tenant(db, "IsoB")

    headers_a = {"Authorization": f"Bearer {_login_tokens(client, owner_a.email)['access_token']}"}
    headers_b = {"Authorization": f"Bearer {_login_tokens(client, owner_b.email)['access_token']}"}

    cat_a = client.post(
        "/api/v1/categories",
        headers=headers_a,
        json={"branch_id": branch_a.id, "name": "Secret A Category"},
    ).json()["data"]
    prod_a = client.post(
        "/api/v1/products",
        headers=headers_a,
        json={
            "branch_id": branch_a.id,
            "category_id": cat_a["id"],
            "name": "Secret A Dish",
        },
    ).json()["data"]
    menu_a = client.post(
        "/api/v1/menus",
        headers=headers_a,
        json={"branch_id": branch_a.id, "name": "Secret A Menu"},
    ).json()["data"]
    mi_a = client.post(
        "/api/v1/menu-items",
        headers=headers_a,
        json={"menu_id": menu_a["id"], "product_id": prod_a["id"], "price": 100.0},
    ).json()["data"]

    # SEC-BE-02: Direct GET/PUT/DELETE/adjust-prices across tenants must return 404
    assert client.get(f"/api/v1/branches/{branch_a.id}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/branches/{branch_a.id}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/categories/{cat_a['id']}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/products/{prod_a['id']}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/products/{prod_a['id']}", headers=headers_b).status_code == 404
    assert client.get(f"/api/v1/menus/{menu_a['id']}", headers=headers_b).status_code == 404
    assert (
        client.post(
            f"/api/v1/menus/{menu_a['id']}/adjust-prices",
            headers=headers_b,
            json={"percentage": 50},
        ).status_code
        == 404
    )
    assert client.get(f"/api/v1/menu-items?menuId={menu_a['id']}", headers=headers_b).status_code == 404
    assert client.delete(f"/api/v1/menu-items/{mi_a['id']}", headers=headers_b).status_code == 404

    # SEC-BE-02: Spoofing restaurant_id + branch_id on create must be blocked
    r_spoof = client.post(
        "/api/v1/categories",
        headers=headers_b,
        json={"restaurant_id": rest_a.id, "branch_id": branch_a.id, "name": "Injected"},
    )
    assert r_spoof.status_code == 403

    # SEC-BE-03: Passing ?branchId=<Tenant A branch> as Tenant B must be blocked (403)
    assert client.get(f"/api/v1/products?branchId={branch_a.id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/categories?branchId={branch_a.id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/menus?branchId={branch_a.id}", headers=headers_b).status_code == 403


def test_staff_cannot_escalate_to_owner_or_take_over_owner(client, db: Session):
    _, _, owner = _create_tenant(db, "PrivEsc")
    owner_headers = {"Authorization": f"Bearer {_login_tokens(client, owner.email)['access_token']}"}

    # SEC-BE-11: Weak staff password rejected
    r_weak = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={"name": "Weak", "username": "weak_mgr", "password": "123456", "role": "BRANCH_MANAGER"},
    )
    assert r_weak.status_code == 422

    # Create a BRANCH_MANAGER (has users.manage by default)
    mgr = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Manager",
            "username": "branch_mgr_sec",
            "password": "Password123!",
            "role": "BRANCH_MANAGER",
        },
    ).json()["data"]

    mgr_headers = {"Authorization": f"Bearer {_login_tokens(client, 'branch_mgr_sec')['access_token']}"}

    # SEC-BE-05: Manager cannot escalate themselves or a new user to RESTAURANT_OWNER
    r_esc_new = client.post(
        "/api/v1/pos/users",
        headers=mgr_headers,
        json={
            "name": "Rogue Owner",
            "username": "rogue_owner",
            "password": "Password123!",
            "role": "RESTAURANT_OWNER",
        },
    )
    assert r_esc_new.status_code == 403

    r_esc_self = client.put(
        f"/api/v1/pos/users/{mgr['id']}",
        headers=mgr_headers,
        json={"role": "RESTAURANT_OWNER"},
    )
    assert r_esc_self.status_code == 403

    # Manager cannot reset password of or delete the actual Restaurant Owner
    r_hijack = client.put(
        f"/api/v1/pos/users/{owner.id}",
        headers=mgr_headers,
        json={"password": "HackedPassword123!"},
    )
    assert r_hijack.status_code == 403

    r_del_owner = client.delete(f"/api/v1/pos/users/{owner.id}", headers=mgr_headers)
    assert r_del_owner.status_code == 403


def test_csp_header_and_menu_price_bounds(client, db: Session):
    _, branch, owner = _create_tenant(db, "Bounds")
    headers = {"Authorization": f"Bearer {_login_tokens(client, owner.email)['access_token']}"}

    r_health = client.get("/api/v1/health")
    assert "content-security-policy" in r_health.headers
    assert "frame-ancestors 'none'" in r_health.headers["content-security-policy"]

    menu = client.post(
        "/api/v1/menus",
        headers=headers,
        json={"branch_id": branch.id, "name": "Main Menu"},
    ).json()["data"]

    r_bad_pct = client.post(
        f"/api/v1/menus/{menu['id']}/adjust-prices",
        headers=headers,
        json={"percentage": 999999},
    )
    assert r_bad_pct.status_code == 422
