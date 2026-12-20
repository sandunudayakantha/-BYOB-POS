from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.finance import FinanceEntry
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_restaurant_and_users(db: Session, suffix: str = "A"):
    owner = User(
        name=f"Owner {suffix}",
        email=f"owner_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Bistro {suffix}", owner_id=owner.id)
    db.add(rest)
    db.flush()

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}1",
        address="123 Main St",
        phone="0770000000",
    )
    db.add(branch)
    db.flush()

    owner.restaurant_id = rest.id

    pos_user = User(
        name=f"POS {suffix}",
        email=f"pos_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="POS_USER",
        status="ACTIVE",
        restaurant_id=rest.id,
    )
    db.add(pos_user)
    db.commit()
    db.refresh(rest)
    db.refresh(branch)
    db.refresh(owner)
    db.refresh(pos_user)
    return rest, branch, owner, pos_user


def _login(client, email: str) -> dict:
    r = client.post(
        "/api/v1/auth/login", json={"username": email, "password": "Password123!"}
    )
    assert r.status_code == 200
    token = r.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_space_crud_and_role_guards(client, db: Session):
    _, branch, owner, pos_user = _setup_restaurant_and_users(db, "Space")
    owner_headers = _login(client, owner.email)
    pos_headers = _login(client, pos_user.email)

    # POS user cannot create spaces
    r_forbidden = client.post(
        "/api/v1/bookings/spaces",
        headers=pos_headers,
        json={
            "branch_id": branch.id,
            "name": "VIP 1",
            "space_type": "VIP_ROOM",
            "capacity": 8,
            "condition": "AC",
            "features": ["TV", "Karaoke"],
        },
    )
    assert r_forbidden.status_code == 403

    # Owner creates VIP Room & Floor
    r_create = client.post(
        "/api/v1/bookings/spaces",
        headers=owner_headers,
        json={
            "branch_id": branch.id,
            "name": "Royal VIP Suite",
            "space_type": "VIP_ROOM",
            "capacity": 12,
            "condition": "AC",
            "features": ["TV", "Karaoke", "Shisha", "TV"],
            "minimum_spend": 25000,
            "description": "Private suite with karaoke",
        },
    )
    assert r_create.status_code == 201
    space = r_create.json()["data"]
    assert space["features"] == ["TV", "Karaoke", "Shisha"]
    assert space["capacity"] == 12

    # POS user can list spaces
    r_list = client.get("/api/v1/bookings/spaces", headers=pos_headers)
    assert r_list.status_code == 200
    assert len(r_list.json()["data"]) == 1

    # Owner updates space
    r_patch = client.patch(
        f"/api/v1/bookings/spaces/{space['id']}",
        headers=owner_headers,
        json={"capacity": 14, "condition": "NON_AC"},
    )
    assert r_patch.status_code == 200
    assert r_patch.json()["data"]["capacity"] == 14
    assert r_patch.json()["data"]["condition"] == "NON_AC"

    # Owner deletes space
    r_del = client.delete(
        f"/api/v1/bookings/spaces/{space['id']}", headers=owner_headers
    )
    assert r_del.status_code == 200
    r_list_after = client.get("/api/v1/bookings/spaces", headers=owner_headers)
    assert len(r_list_after.json()["data"]) == 0


def test_booking_lifecycle_overlap_and_finance_advance(client, db: Session):
    rest, branch, owner, pos_user = _setup_restaurant_and_users(db, "Book")
    owner_headers = _login(client, owner.email)
    pos_headers = _login(client, pos_user.email)

    s_res = client.post(
        "/api/v1/bookings/spaces",
        headers=owner_headers,
        json={
            "branch_id": branch.id,
            "name": "Rooftop Shisha Lounge",
            "space_type": "LOUNGE",
            "capacity": 8,
            "condition": "NON_AC",
            "features": ["Shisha", "TV"],
            "minimum_spend": 10000,
        },
    )
    space_id = s_res.json()["data"]["id"]
    target_date = (date.today() + timedelta(days=1)).isoformat()

    # Capacity overflow rejected
    r_cap = client.post(
        "/api/v1/bookings",
        headers=pos_headers,
        json={
            "branch_id": branch.id,
            "space_id": space_id,
            "customer_name": "Big Group",
            "customer_phone": "0771112222",
            "guest_count": 12,
            "booking_date": target_date,
            "start_time": "18:00",
            "end_time": "21:00",
        },
    )
    assert r_cap.status_code == 400

    # POS user creates booking with advance payment
    r_bk = client.post(
        "/api/v1/bookings",
        headers=pos_headers,
        json={
            "branch_id": branch.id,
            "space_id": space_id,
            "customer_name": "Nimal Perera",
            "customer_phone": "0771234567",
            "guest_count": 6,
            "booking_date": target_date,
            "start_time": "18:00",
            "end_time": "21:00",
            "advance_paid": 5000,
            "advance_payment_method": "CARD",
            "notes": "Birthday setup",
        },
    )
    assert r_bk.status_code == 201
    bk = r_bk.json()["data"]
    assert bk["status"] == "CONFIRMED"
    assert bk["advance_paid"] == 5000.0
    assert bk["created_by_name"] == pos_user.name

    # FinanceEntry auto-created for advance payment
    fin = (
        db.query(FinanceEntry)
        .filter(
            FinanceEntry.restaurant_id == rest.id,
            FinanceEntry.source_type == "BOOKING_ADVANCE",
            FinanceEntry.source_id == bk["id"],
        )
        .first()
    )
    assert fin is not None
    assert fin.entry_type == "INCOME"
    assert float(fin.amount) == 5000.0
    assert fin.payment_method == "CARD"

    # Overlapping booking rejected with 409
    r_conflict = client.post(
        "/api/v1/bookings",
        headers=pos_headers,
        json={
            "branch_id": branch.id,
            "space_id": space_id,
            "customer_name": "Overlap Guest",
            "customer_phone": "0779998888",
            "guest_count": 4,
            "booking_date": target_date,
            "start_time": "19:30",
            "end_time": "22:00",
        },
    )
    assert r_conflict.status_code == 409

    # Availability check shows unavailable for 19:00-20:00, available for 14:00-16:00
    r_avail_busy = client.get(
        f"/api/v1/bookings/availability?bookingDate={target_date}&startTime=19:00&endTime=20:00&feature=Shisha",
        headers=pos_headers,
    )
    assert r_avail_busy.status_code == 200
    assert r_avail_busy.json()["data"][0]["is_available"] is False
    assert len(r_avail_busy.json()["data"][0]["conflicting_bookings"]) == 1

    r_avail_free = client.get(
        f"/api/v1/bookings/availability?bookingDate={target_date}&startTime=14:00&endTime=16:00",
        headers=pos_headers,
    )
    assert r_avail_free.status_code == 200
    assert r_avail_free.json()["data"][0]["is_available"] is True

    # Status transition: CHECKED_IN -> COMPLETED
    r_checkin = client.patch(
        f"/api/v1/bookings/{bk['id']}",
        headers=pos_headers,
        json={"status": "CHECKED_IN"},
    )
    assert r_checkin.status_code == 200
    assert r_checkin.json()["data"]["status"] == "CHECKED_IN"

    r_cancel = client.patch(
        f"/api/v1/bookings/{bk['id']}",
        headers=pos_headers,
        json={"status": "CANCELLED"},
    )
    assert r_cancel.status_code == 200
    assert r_cancel.json()["data"]["status"] == "CANCELLED"

    # After cancellation, the 19:30-22:00 slot is now available!
    r_rebook = client.post(
        "/api/v1/bookings",
        headers=pos_headers,
        json={
            "branch_id": branch.id,
            "space_id": space_id,
            "customer_name": "Second Guest",
            "customer_phone": "0775554444",
            "guest_count": 4,
            "booking_date": target_date,
            "start_time": "19:30",
            "end_time": "22:00",
        },
    )
    assert r_rebook.status_code == 201


def test_booking_tenant_isolation(client, db: Session):
    _, branch_a, owner_a, _ = _setup_restaurant_and_users(db, "IsoA")
    _, branch_b, owner_b, _ = _setup_restaurant_and_users(db, "IsoB")
    headers_a = _login(client, owner_a.email)
    headers_b = _login(client, owner_b.email)

    s_a = client.post(
        "/api/v1/bookings/spaces",
        headers=headers_a,
        json={
            "branch_id": branch_a.id,
            "name": "A VIP",
            "space_type": "VIP_ROOM",
            "capacity": 6,
            "condition": "AC",
            "features": ["TV"],
        },
    ).json()["data"]

    # Tenant B cannot see Tenant A's space or book it
    r_b_spaces = client.get("/api/v1/bookings/spaces", headers=headers_b)
    assert r_b_spaces.json()["data"] == []

    r_b_book = client.post(
        "/api/v1/bookings",
        headers=headers_b,
        json={
            "branch_id": branch_b.id,
            "space_id": s_a["id"],
            "customer_name": "Intruder",
            "customer_phone": "0770001111",
            "guest_count": 2,
            "booking_date": date.today().isoformat(),
            "start_time": "12:00",
            "end_time": "14:00",
        },
    )
    assert r_b_book.status_code == 404


def test_custom_space_options_conditions_and_functions(client, db: Session):
    _, branch, owner, pos_user = _setup_restaurant_and_users(db, "Opts")
    owner_headers = _login(client, owner.email)
    pos_headers = _login(client, pos_user.email)

    # Defaults are auto-seeded
    r_list = client.get("/api/v1/bookings/options", headers=owner_headers)
    assert r_list.status_code == 200
    opts = r_list.json()["data"]
    assert any(o["option_type"] == "CONDITION" and o["name"] == "AC" for o in opts)
    assert any(o["option_type"] == "FUNCTION" and o["name"] == "Karaoke" for o in opts)

    # POS user cannot create options
    r_pos_forbid = client.post(
        "/api/v1/bookings/options",
        headers=pos_headers,
        json={"option_type": "CONDITION", "name": "Semi-Outdoor"},
    )
    assert r_pos_forbid.status_code == 403

    # Owner creates custom condition & function
    r_cond = client.post(
        "/api/v1/bookings/options",
        headers=owner_headers,
        json={"option_type": "CONDITION", "name": "Semi-Outdoor"},
    )
    assert r_cond.status_code == 201
    cond_id = r_cond.json()["data"]["id"]

    r_func = client.post(
        "/api/v1/bookings/options",
        headers=owner_headers,
        json={"option_type": "FUNCTION", "name": "PS5"},
    )
    assert r_func.status_code == 201

    # Duplicate rejected
    r_dup = client.post(
        "/api/v1/bookings/options",
        headers=owner_headers,
        json={"option_type": "FUNCTION", "name": "ps5"},
    )
    assert r_dup.status_code == 409

    # Space can be created with custom condition & custom function
    r_space = client.post(
        "/api/v1/bookings/spaces",
        headers=owner_headers,
        json={
            "branch_id": branch.id,
            "name": "Gaming Terrace",
            "space_type": "LOUNGE",
            "capacity": 6,
            "condition": "Semi-Outdoor",
            "features": ["PS5", "TV"],
        },
    )
    assert r_space.status_code == 201
    assert r_space.json()["data"]["condition"] == "Semi-Outdoor"

    # Delete custom condition
    r_del = client.delete(f"/api/v1/bookings/options/{cond_id}", headers=owner_headers)
    assert r_del.status_code == 200
