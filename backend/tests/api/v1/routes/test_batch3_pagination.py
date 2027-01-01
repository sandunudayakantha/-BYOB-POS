from datetime import date
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.hrm import HrmOffSwapRequest
from app.models.rbac import Role
from app.models.restaurant import Restaurant
from app.models.user import User


def _headers(client, username: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": "Password123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_admin_restaurants_pagination_and_search(client, db: Session):
    sa = User(
        name="SA Batch3",
        email="sa_b3@test.com",
        password_hash=get_password_hash("Password123!"),
        role="SUPER_ADMIN",
        status="ACTIVE",
    )
    db.add(sa)
    db.flush()

    for i in range(12):
        owner = User(
            name=f"Owner {i}",
            email=f"b3_owner_{i}@test.com",
            password_hash=get_password_hash("Password123!"),
            role="RESTAURANT_OWNER",
            status="ACTIVE",
        )
        db.add(owner)
        db.flush()
        db.add(
            Restaurant(
                name="Golden Lotus" if i == 0 else f"Tenant Rest {i}",
                owner_id=owner.id,
                status="ACTIVE",
            )
        )
    db.commit()

    h = _headers(client, sa.email)
    p1 = client.get("/api/v1/admin/restaurants?skip=0&limit=5", headers=h).json()["data"]
    p2 = client.get("/api/v1/admin/restaurants?skip=5&limit=5", headers=h).json()["data"]
    p3 = client.get("/api/v1/admin/restaurants?skip=10&limit=5", headers=h).json()["data"]

    assert p1["total"] == 12 and len(p1["items"]) == 5
    assert p2["total"] == 12 and len(p2["items"]) == 5
    assert p3["total"] == 12 and len(p3["items"]) == 2
    assert len({r["id"] for r in p1["items"] + p2["items"] + p3["items"]}) == 12

    found = client.get("/api/v1/admin/restaurants?search=Golden&skip=0&limit=5", headers=h).json()["data"]
    assert found["total"] == 1 and found["items"][0]["name"] == "Golden Lotus"

    legacy = client.get("/api/v1/admin/restaurants", headers=h).json()["data"]
    assert isinstance(legacy, list) and len(legacy) == 12


def test_staff_users_and_hrm_swaps_pagination(client, db: Session):
    owner = User(
        name="B3 Owner",
        email="b3_staff_owner@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()
    rest = Restaurant(name="B3 Staff Bistro", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    role = Role(restaurant_id=rest.id, name="WaiterB3", description="Waiter")
    db.add(role)
    db.flush()

    staff_users = []
    for i in range(11):
        u = User(
            name="Special Cashier" if i == 0 else f"Staff {i}",
            email=f"b3_staff_{i}",
            password_hash=get_password_hash("Password123!"),
            role="STAFF",
            role_id=role.id,
            restaurant_id=rest.id,
            status="ACTIVE",
        )
        db.add(u)
        staff_users.append(u)
    db.flush()

    for i in range(7):
        db.add(
            HrmOffSwapRequest(
                restaurant_id=rest.id,
                role_id=role.id,
                requester_user_id=staff_users[0].id,
                requester_date=date(2026, 12, 1 + i),
                target_user_id=staff_users[1].id,
                target_date=date(2026, 12, 15 + i),
                status="PENDING",
            )
        )
    db.commit()

    h = _headers(client, owner.email)

    # Staff users: 1 owner + 11 staff = 12 total
    u1 = client.get("/api/v1/pos/users?skip=0&limit=5", headers=h).json()["data"]
    u2 = client.get("/api/v1/pos/users?skip=5&limit=5", headers=h).json()["data"]
    u3 = client.get("/api/v1/pos/users?skip=10&limit=5", headers=h).json()["data"]
    assert u1["total"] == 12 and len(u1["items"]) == 5
    assert u2["total"] == 12 and len(u2["items"]) == 5
    assert u3["total"] == 12 and len(u3["items"]) == 2
    assert len({u["id"] for u in u1["items"] + u2["items"] + u3["items"]}) == 12

    u_search = client.get("/api/v1/pos/users?search=Special&skip=0&limit=5", headers=h).json()["data"]
    assert u_search["total"] == 1 and u_search["items"][0]["name"] == "Special Cashier"

    # HRM swaps pagination
    s1 = client.get("/api/v1/hrm/swaps/all?skip=0&limit=4", headers=h).json()["data"]
    s2 = client.get("/api/v1/hrm/swaps/all?skip=4&limit=4", headers=h).json()["data"]
    assert s1["total"] == 7 and len(s1["items"]) == 4
    assert s2["total"] == 7 and len(s2["items"]) == 3
    assert len({s["id"] for s in s1["items"] + s2["items"]}) == 7

    s_legacy = client.get("/api/v1/hrm/swaps/all", headers=h).json()["data"]
    assert isinstance(s_legacy, list) and len(s_legacy) == 7
