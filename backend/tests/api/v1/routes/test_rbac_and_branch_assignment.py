from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_multi_branch_tenant(db: Session, suffix: str = "mb"):
    owner = User(
        name=f"MB Owner {suffix}",
        email=f"mb_owner_{suffix}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"MB Bistro {suffix}", owner_id=owner.id, max_branches=5, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    b1 = Branch(restaurant_id=rest.id, name="Colombo", address="1 Galle Rd", phone="0771110001", is_main=True)
    b2 = Branch(restaurant_id=rest.id, name="Kandy", address="2 Temple St", phone="0771110002")
    b3 = Branch(restaurant_id=rest.id, name="Galle", address="3 Fort Rd", phone="0771110003")
    db.add_all([b1, b2, b3])
    db.commit()
    return owner, rest, [b1, b2, b3]


def _login_headers(client, username: str, password: str = "Password123!") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_single_multi_and_all_branch_assignment_and_pos_rbac(client, db: Session):
    owner, _, (b1, b2, b3) = _setup_multi_branch_tenant(db, "main")
    owner_headers = _login_headers(client, owner.email)

    # Create a custom role WITH pos.access + branch.manage
    r_pos_role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_headers,
        json={
            "name": "POS Manager",
            "permission_areas": ["dashboard.view", "pos.access", "branch.manage"],
        },
    )
    assert r_pos_role.status_code == 201, r_pos_role.text
    pos_role_id = r_pos_role.json()["data"]["id"]

    # Create a custom role WITHOUT pos.access
    r_kitchen_role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_headers,
        json={"name": "Kitchen Only", "permission_areas": ["dashboard.view", "inventory.manage"]},
    )
    assert r_kitchen_role.status_code == 201, r_kitchen_role.text
    kitchen_role_id = r_kitchen_role.json()["data"]["id"]

    # 1. Single-branch cashier (assigned ONLY to Colombo b1)
    r_cashier = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Single Branch Cashier",
            "email": "cashier_b1",
            "password": "Password123!",
            "role_id": pos_role_id,
            "branch_ids": [b1.id],
        },
    )
    assert r_cashier.status_code == 201, r_cashier.text
    assert r_cashier.json()["data"]["branch_ids"] == [b1.id]

    c_headers = _login_headers(client, "cashier_b1")
    me = client.get("/api/v1/auth/me", headers=c_headers).json()["data"]
    assert me["branch_ids"] == [b1.id]
    assert me["branch_names"] == ["Colombo"]

    # Sees only Colombo in /branches
    c_branches = client.get("/api/v1/branches", headers=c_headers).json()["data"]["items"]
    assert [b["id"] for b in c_branches] == [b1.id]

    # Allowed on b1, forbidden on b2
    assert client.get(f"/api/v1/pos/catalog?branchId={b1.id}", headers=c_headers).status_code == 200
    assert client.get(f"/api/v1/pos/catalog?branchId={b2.id}", headers=c_headers).status_code == 403

    # 2. Multi-branch manager (assigned to Colombo b1 + Kandy b2, NOT Galle b3)
    r_mgr = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Regional Manager",
            "email": "mgr_b1_b2",
            "password": "Password123!",
            "role_id": pos_role_id,
            "branch_ids": [b1.id, b2.id],
        },
    )
    assert r_mgr.status_code == 201, r_mgr.text
    m_headers = _login_headers(client, "mgr_b1_b2")
    m_branches = client.get("/api/v1/branches", headers=m_headers).json()["data"]["items"]
    assert sorted(b["id"] for b in m_branches) == sorted([b1.id, b2.id])

    assert client.get(f"/api/v1/pos/catalog?branchId={b1.id}", headers=m_headers).status_code == 200
    assert client.get(f"/api/v1/pos/catalog?branchId={b2.id}", headers=m_headers).status_code == 200
    assert client.get(f"/api/v1/pos/catalog?branchId={b3.id}", headers=m_headers).status_code == 403

    # 3. Unassigned staff (0 branches = backward-compatible all branches)
    r_all = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "All Branch Staff",
            "email": "staff_all",
            "password": "Password123!",
            "role_id": pos_role_id,
            "branch_ids": [],
        },
    )
    assert r_all.status_code == 201
    a_headers = _login_headers(client, "staff_all")
    a_branches = client.get("/api/v1/branches", headers=a_headers).json()["data"]["items"]
    assert len(a_branches) == 3

    # 4. User WITHOUT pos.access is blocked from POS endpoints (403)
    r_kit = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Kitchen Staff",
            "email": "kitchen_only",
            "password": "Password123!",
            "role_id": kitchen_role_id,
            "branch_ids": [b1.id],
        },
    )
    assert r_kit.status_code == 201
    k_headers = _login_headers(client, "kitchen_only")
    assert client.get(f"/api/v1/pos/catalog?branchId={b1.id}", headers=k_headers).status_code == 403
    assert client.get(f"/api/v1/pos/orders/held?branchId={b1.id}", headers=k_headers).status_code == 403
    assert client.get(f"/api/v1/pos/sales?branchId={b1.id}", headers=k_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/pos/business-day/open",
            headers=k_headers,
            json={"branch_id": b1.id},
        ).status_code
        == 403
    )


def test_cross_tenant_branch_assignment_rejected(client, db: Session):
    owner_a, _, _ = _setup_multi_branch_tenant(db, "xt_a")
    _, _, (other_branch, _, _) = _setup_multi_branch_tenant(db, "xt_b")
    owner_a_headers = _login_headers(client, owner_a.email)

    r_bad = client.post(
        "/api/v1/pos/users",
        headers=owner_a_headers,
        json={
            "name": "Cross Tenant",
            "email": "cross_tenant_user",
            "password": "Password123!",
            "role": "STAFF",
            "branch_ids": [other_branch.id],
        },
    )
    assert r_bad.status_code == 400
