from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_owner(db: Session, suffix: str = "Rbac"):
    owner = User(
        name=f"Owner {suffix}",
        email=f"owner_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Rest {suffix}", owner_id=owner.id)
    db.add(rest)
    db.flush()

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}",
        address="123 Main St",
        phone="0770000000",
    )
    db.add(branch)
    db.flush()

    owner.restaurant_id = rest.id
    db.commit()
    db.refresh(rest)
    db.refresh(branch)
    db.refresh(owner)
    return rest, branch, owner


def _login(client, email: str, password: str = "Password123!") -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": password})
    assert r.status_code == 200
    return r.json()["data"]


def test_custom_roles_permissions_and_staff_assignment(client, db: Session):
    _, _, owner = _setup_owner(db, "Custom")
    owner_login = _login(client, owner.email)
    owner_headers = {"Authorization": f"Bearer {owner_login['access_token']}"}
    assert "finance.manage" in owner_login["user"]["permissions"]
    assert "system.settings" not in owner_login["user"]["permissions"]

    # 1. List assignable permissions (excludes system.settings)
    r_perms = client.get("/api/v1/rbac/permissions", headers=owner_headers)
    assert r_perms.status_code == 200
    areas = {p["area"] for p in r_perms.json()["data"]}
    assert "finance.manage" in areas
    assert "users.manage" in areas
    assert "system.settings" not in areas

    # 2. Owner creates custom Accountant role
    r_role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_headers,
        json={
            "name": "Accountant",
            "description": "Manages finance and views dashboard",
            "permission_areas": ["dashboard.view", "finance.manage"],
        },
    )
    assert r_role.status_code == 201
    role_data = r_role.json()["data"]
    assert role_data["name"] == "Accountant"
    assert role_data["is_system"] is False
    assert set(role_data["permission_areas"]) == {"dashboard.view", "finance.manage"}

    # 3. Assign Accountant role to a new user
    r_user = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Nimali",
            "email": "nimali@test.com",
            "password": "Password123!",
            "role_id": role_data["id"],
        },
    )
    assert r_user.status_code == 201
    u_data = r_user.json()["data"]
    assert u_data["role_id"] == role_data["id"]
    assert u_data["role_name"] == "Accountant"

    # 4. Cannot delete role while assigned to a user
    r_del_fail = client.delete(f"/api/v1/rbac/roles/{role_data['id']}", headers=owner_headers)
    assert r_del_fail.status_code == 409

    # 5. Accountant logs in and receives exact role permissions, and can access finance
    acc_login = _login(client, "nimali@test.com")
    acc_headers = {"Authorization": f"Bearer {acc_login['access_token']}"}
    assert set(acc_login["user"]["permissions"]) == {"dashboard.view", "finance.manage"}

    # Accountant cannot manage roles/users (missing users.manage)
    r_acc_roles = client.get("/api/v1/rbac/roles", headers=acc_headers)
    assert r_acc_roles.status_code == 403

    # 6. Owner updates Accountant role to also grant users.manage
    r_patch = client.patch(
        f"/api/v1/rbac/roles/{role_data['id']}",
        headers=owner_headers,
        json={"permission_areas": ["dashboard.view", "finance.manage", "users.manage"]},
    )
    assert r_patch.status_code == 200
    assert set(r_patch.json()["data"]["permission_areas"]) == {
        "dashboard.view",
        "finance.manage",
        "users.manage",
    }

    # Now Accountant /me reflects updated permissions & can list roles
    r_me = client.get("/api/v1/auth/me", headers=acc_headers)
    assert r_me.status_code == 200
    assert "users.manage" in r_me.json()["data"]["permissions"]
    assert client.get("/api/v1/rbac/roles", headers=acc_headers).status_code == 200


def test_rbac_tenant_isolation(client, db: Session):
    _, _, owner_a = _setup_owner(db, "RbacA")
    _, _, owner_b = _setup_owner(db, "RbacB")
    headers_a = {"Authorization": f"Bearer {_login(client, owner_a.email)['access_token']}"}
    headers_b = {"Authorization": f"Bearer {_login(client, owner_b.email)['access_token']}"}

    role_a = client.post(
        "/api/v1/rbac/roles",
        headers=headers_a,
        json={"name": "Cashier", "permission_areas": ["pos.access"]},
    ).json()["data"]

    # Tenant B can also create a role named Cashier without collision
    r_b = client.post(
        "/api/v1/rbac/roles",
        headers=headers_b,
        json={"name": "Cashier", "permission_areas": ["pos.access"]},
    )
    assert r_b.status_code == 201

    # Tenant B cannot edit or delete Tenant A's role
    assert (
        client.patch(
            f"/api/v1/rbac/roles/{role_a['id']}",
            headers=headers_b,
            json={"name": "Hacked"},
        ).status_code
        == 404
    )
    assert client.delete(f"/api/v1/rbac/roles/{role_a['id']}", headers=headers_b).status_code == 404


def test_edit_builtin_role_permissions_per_tenant(client, db: Session):
    _, _, owner_a = _setup_owner(db, "BuiltInA")
    _, _, owner_b = _setup_owner(db, "BuiltInB")
    headers_a = {"Authorization": f"Bearer {_login(client, owner_a.email)['access_token']}"}
    headers_b = {"Authorization": f"Bearer {_login(client, owner_b.email)['access_token']}"}

    roles_a = client.get("/api/v1/rbac/roles", headers=headers_a).json()["data"]
    staff_a = next(r for r in roles_a if r["name"] == "STAFF")

    # Owner A customizes STAFF role to only have pos.access
    r_upd = client.patch(
        f"/api/v1/rbac/roles/{staff_a['id']}",
        headers=headers_a,
        json={"permission_areas": ["pos.access"]},
    )
    assert r_upd.status_code == 200
    assert r_upd.json()["data"]["permission_areas"] == ["pos.access"]

    # Owner A sees updated STAFF permissions, Owner B still sees default STAFF permissions
    roles_a_after = client.get("/api/v1/rbac/roles", headers=headers_a).json()["data"]
    assert len([r for r in roles_a_after if r["name"] == "STAFF"]) == 1
    assert next(r for r in roles_a_after if r["name"] == "STAFF")["permission_areas"] == ["pos.access"]

    roles_b = client.get("/api/v1/rbac/roles", headers=headers_b).json()["data"]
    assert "dashboard.view" in next(r for r in roles_b if r["name"] == "STAFF")["permission_areas"]


def test_bulk_role_assignment(client, db: Session):
    _, _, owner = _setup_owner(db, "Bulk")
    headers = {"Authorization": f"Bearer {_login(client, owner.email)['access_token']}"}

    role = client.post(
        "/api/v1/rbac/roles",
        headers=headers,
        json={"name": "Floor Host", "permission_areas": ["bookings.manage"]},
    ).json()["data"]

    u1 = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={"name": "User 1", "email": "u1_bulk@test.com", "password": "Password123!", "role": "STAFF"},
    ).json()["data"]
    u2 = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={"name": "User 2", "email": "u2_bulk@test.com", "password": "Password123!", "role": "STAFF"},
    ).json()["data"]

    r_bulk = client.post(
        "/api/v1/pos/users/bulk-role",
        headers=headers,
        json={"user_ids": [u1["id"], u2["id"]], "role_id": role["id"]},
    )
    assert r_bulk.status_code == 200
    assert r_bulk.json()["data"]["updated_count"] == 2

    users = client.get("/api/v1/pos/users", headers=headers).json()["data"]
    by_id = {u["id"]: u for u in users}
    assert by_id[u1["id"]]["role_id"] == role["id"]
    assert by_id[u1["id"]]["role_name"] == "Floor Host"
    assert by_id[u2["id"]]["role_id"] == role["id"]


def test_staff_user_login_with_plain_username(client, db: Session):
    _, _, owner = _setup_owner(db, "UserName")
    headers = {"Authorization": f"Bearer {_login(client, owner.email)['access_token']}"}

    r_create = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={
            "name": "Kasun Perera",
            "username": "kasun_cashier",
            "password": "Password123!",
            "role": "STAFF",
        },
    )
    assert r_create.status_code == 201
    assert r_create.json()["data"]["email"] == "kasun_cashier"

    # Log in using plain username (no @ required)
    login_data = _login(client, "kasun_cashier")
    assert login_data["user"]["email"] == "kasun_cashier"
    me = client.get(
        "/api/v1/auth/me",
        headers={"Authorization": f"Bearer {login_data['access_token']}"},
    )
    assert me.status_code == 200
    assert me.json()["data"]["email"] == "kasun_cashier"

    # Delete user and recreate with the exact same username
    user_id = r_create.json()["data"]["id"]
    assert client.delete(f"/api/v1/pos/users/{user_id}", headers=headers).status_code == 200
    r_recreate = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={
            "name": "Kasun Perera",
            "username": "kasun_cashier",
            "password": "Password123!",
            "role": "STAFF",
        },
    )
    assert r_recreate.status_code == 201
    assert r_recreate.json()["data"]["id"] != user_id
