from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_hrm_owner(db: Session, suffix: str = "Hrm"):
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


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_hrm_shifts_holidays_role_policies_and_roster(client, db: Session):
    _, branch, owner = _setup_hrm_owner(db, "Full")
    headers = _login(client, owner.email)

    # 1. Create Shifts
    s1 = client.post(
        "/api/v1/hrm/shifts",
        headers=headers,
        json={
            "branch_id": branch.id,
            "name": "Morning Shift",
            "start_time": "08:00",
            "end_time": "16:00",
            "break_minutes": 30,
            "color": "#3B82F6",
        },
    ).json()["data"]
    assert s1["start_time"] == "08:00"
    assert s1["end_time"] == "16:00"

    # 2. Holiday types auto-seeded + create custom
    ht_list = client.get("/api/v1/hrm/holiday-types", headers=headers).json()["data"]
    weekly_off = next(h for h in ht_list if h["name"] == "Weekly Off")
    pub_holiday = next(h for h in ht_list if h["name"] == "Public Holiday")

    # 3. Create custom role & staff users
    role = client.post(
        "/api/v1/rbac/roles",
        headers=headers,
        json={"name": "Kitchen Crew", "permission_areas": ["inventory.manage"]},
    ).json()["data"]

    u1 = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={"name": "Chef Kamal", "username": "kamal", "password": "Password123!", "role_id": role["id"]},
    ).json()["data"]
    u2 = client.post(
        "/api/v1/pos/users",
        headers=headers,
        json={"name": "Sous Chef", "username": "sous_chef", "password": "Password123!", "role_id": role["id"]},
    ).json()["data"]

    # 4. Define Role Policy: 3 off-days/month + default Morning Shift
    r_pol = client.put(
        "/api/v1/hrm/role-policies",
        headers=headers,
        json={
            "role_id": role["id"],
            "monthly_off_days": 3.0,
            "annual_leave_days": 14.0,
            "default_shift_id": s1["id"],
        },
    )
    assert r_pol.status_code == 200
    assert r_pol.json()["data"]["monthly_off_days"] == 3.0
    assert r_pol.json()["data"]["default_shift_name"] == "Morning Shift"

    # 5. Bulk assign Morning Shift to u1 & u2 for 2 days
    d1 = date.today().replace(day=1)
    d2 = d1 + timedelta(days=1)
    d3 = d1 + timedelta(days=2)
    d4 = d1 + timedelta(days=3)

    r_bulk = client.post(
        "/api/v1/hrm/roster/bulk",
        headers=headers,
        json={
            "user_ids": [u1["id"], u2["id"]],
            "dates": [d1.isoformat(), d2.isoformat()],
            "branch_id": branch.id,
            "entry_kind": "SHIFT",
            "shift_id": s1["id"],
        },
    )
    assert r_bulk.status_code == 200
    assert r_bulk.json()["data"]["updated_count"] == 4

    # 6. Public Holiday rejects HALF_DAY_AM
    r_bad_half = client.put(
        "/api/v1/hrm/roster",
        headers=headers,
        json={
            "user_id": u1["id"],
            "roster_date": d3.isoformat(),
            "entry_kind": "OFF",
            "holiday_type_id": pub_holiday["id"],
            "day_portion": "HALF_DAY_AM",
        },
    )
    assert r_bad_half.status_code == 400

    # 7. Assign Full Day Weekly Off (1.0) + Half Day Weekly Off (0.5) + Public Holiday (0.0 quota) to u1
    assert (
        client.put(
            "/api/v1/hrm/roster",
            headers=headers,
            json={
                "user_id": u1["id"],
                "roster_date": d2.isoformat(),
                "entry_kind": "OFF",
                "holiday_type_id": weekly_off["id"],
                "day_portion": "FULL_DAY",
            },
        ).status_code
        == 200
    )
    assert (
        client.put(
            "/api/v1/hrm/roster",
            headers=headers,
            json={
                "user_id": u1["id"],
                "roster_date": d3.isoformat(),
                "entry_kind": "OFF",
                "holiday_type_id": weekly_off["id"],
                "day_portion": "HALF_DAY_AM",
                "shift_id": s1["id"],
            },
        ).status_code
        == 200
    )
    assert (
        client.put(
            "/api/v1/hrm/roster",
            headers=headers,
            json={
                "user_id": u1["id"],
                "roster_date": d4.isoformat(),
                "entry_kind": "OFF",
                "holiday_type_id": pub_holiday["id"],
                "day_portion": "FULL_DAY",
            },
        ).status_code
        == 200
    )

    # 8. Check Leave Balances: u1 used 1.5 of 3.0 -> 1.5 remaining
    balances = client.get(
        f"/api/v1/hrm/leave-balances?monthDate={d1.isoformat()}",
        headers=headers,
    ).json()["data"]
    b_u1 = next(b for b in balances if b["user_id"] == u1["id"])
    assert b_u1["monthly_off_allowed"] == 3.0
    assert b_u1["monthly_off_used"] == 1.5
    assert b_u1["monthly_off_remaining"] == 1.5

    # 9. Copy Week Roster
    next_week = d1 + timedelta(days=7)
    r_copy = client.post(
        "/api/v1/hrm/roster/copy-week",
        headers=headers,
        json={"source_week_start": d1.isoformat(), "target_week_start": next_week.isoformat()},
    )
    assert r_copy.status_code == 200
    assert r_copy.json()["data"]["copied_count"] >= 4
