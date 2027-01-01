from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_booking_tenant(db: Session, suffix: str):
    owner = User(
        name=f"BK Owner {suffix}",
        email=f"bk_edge_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()
    rest = Restaurant(name=f"Venue {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id
    branch = Branch(restaurant_id=rest.id, name=f"Hall {suffix}", address="1 Rd", phone="0771230000")
    db.add(branch)
    db.commit()
    return rest, branch, owner


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_booking_boundary_times_siblings_cancellation_and_invalid_windows(client, db: Session):
    _, branch, owner = _setup_booking_tenant(db, "Edge")
    h = _login(client, owner.email)

    # Cannot create orphan Area, Room, or Table without parent Floor
    for space_type in ("AREA", "ROOM", "VIP_ROOM", "TABLE"):
        r_bad = client.post(
            "/api/v1/bookings/spaces",
            headers=h,
            json={"branch_id": branch.id, "name": f"Bad {space_type}", "space_type": space_type, "capacity": 4},
        )
        assert r_bad.status_code == 400

    # Create Floor -> Area -> Table 1 & Table 2, plus Floor -> VIP Room
    floor = client.post(
        "/api/v1/bookings/spaces",
        headers=h,
        json={"branch_id": branch.id, "name": "Ground Floor", "space_type": "FLOOR", "capacity": 60, "images": ["https://example.com/floor.jpg"]},
    ).json()["data"]
    area = client.post(
        "/api/v1/bookings/spaces",
        headers=h,
        json={"branch_id": branch.id, "parent_id": floor["id"], "name": "Main Dining", "space_type": "AREA", "capacity": 30},
    ).json()["data"]
    t1 = client.post(
        "/api/v1/bookings/spaces",
        headers=h,
        json={"branch_id": branch.id, "parent_id": area["id"], "name": "Table 1", "space_type": "TABLE", "capacity": 4},
    ).json()["data"]
    t2 = client.post(
        "/api/v1/bookings/spaces",
        headers=h,
        json={"branch_id": branch.id, "parent_id": area["id"], "name": "Table 2", "space_type": "TABLE", "capacity": 4},
    ).json()["data"]
    vip = client.post(
        "/api/v1/bookings/spaces",
        headers=h,
        json={"branch_id": branch.id, "parent_id": floor["id"], "name": "VIP Suite", "space_type": "VIP_ROOM", "capacity": 10},
    ).json()["data"]

    listed_spaces = client.get(f"/api/v1/bookings/spaces?branchId={branch.id}", headers=h).json()["data"]
    t1_listed = next(s for s in listed_spaces if s["id"] == t1["id"])
    assert t1_listed["breadcrumb"] == "Ground Floor › Main Dining › Table 1"

    target_date = (date.today() + timedelta(days=2)).isoformat()

    # Invalid time window (end <= start)
    r_inv = client.post(
        "/api/v1/bookings",
        headers=h,
        json={
            "branch_id": branch.id,
            "space_id": t1["id"],
            "customer_name": "Bad Time",
            "customer_phone": "0770000000",
            "guest_count": 2,
            "booking_date": target_date,
            "start_time": "20:00",
            "end_time": "18:00",
        },
    )
    assert r_inv.status_code in (400, 422)

    # Book Table 1 (19:00-22:00)
    b1 = client.post(
        "/api/v1/bookings",
        headers=h,
        json={
            "branch_id": branch.id,
            "space_id": t1["id"],
            "customer_name": "Alice",
            "customer_phone": "0771111111",
            "guest_count": 4,
            "booking_date": target_date,
            "start_time": "19:00",
            "end_time": "22:00",
        },
    )
    assert b1.status_code == 201
    b1_id = b1.json()["data"]["id"]

    # Overlapping Area & Floor blocked (409)
    for blocked_id in (area["id"], floor["id"]):
        r_blk = client.post(
            "/api/v1/bookings",
            headers=h,
            json={
                "branch_id": branch.id,
                "space_id": blocked_id,
                "customer_name": "Bob",
                "customer_phone": "0772222222",
                "guest_count": 10,
                "booking_date": target_date,
                "start_time": "19:30",
                "end_time": "21:00",
            },
        )
        assert r_blk.status_code == 409

    # Sibling Table 2 and sibling VIP Room ALLOWED simultaneously!
    for ok_id in (t2["id"], vip["id"]):
        r_ok = client.post(
            "/api/v1/bookings",
            headers=h,
            json={
                "branch_id": branch.id,
                "space_id": ok_id,
                "customer_name": "Sibling Guest",
                "customer_phone": "0773333333",
                "guest_count": 4,
                "booking_date": target_date,
                "start_time": "19:00",
                "end_time": "22:00",
            },
        )
        assert r_ok.status_code == 201

    # Back-to-back non-overlapping slot right after (22:00-23:30) ALLOWED!
    r_adj = client.post(
        "/api/v1/bookings",
        headers=h,
        json={
            "branch_id": branch.id,
            "space_id": t1["id"],
            "customer_name": "Late Guest",
            "customer_phone": "0774444444",
            "guest_count": 2,
            "booking_date": target_date,
            "start_time": "22:00",
            "end_time": "23:30",
        },
    )
    assert r_adj.status_code == 201

    # Cancel Alice's booking -> slot immediately freed
    r_cancel = client.patch(f"/api/v1/bookings/{b1_id}", headers=h, json={"status": "CANCELLED"})
    assert r_cancel.status_code == 200
    r_rebook = client.post(
        "/api/v1/bookings",
        headers=h,
        json={
            "branch_id": branch.id,
            "space_id": t1["id"],
            "customer_name": "Rebook Guest",
            "customer_phone": "0775555555",
            "guest_count": 4,
            "booking_date": target_date,
            "start_time": "19:00",
            "end_time": "22:00",
        },
    )
    assert r_rebook.status_code == 201
