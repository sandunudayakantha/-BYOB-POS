from datetime import date, timedelta
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.hrm import HrmRosterEntry
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_tenant(db: Session, suffix: str):
    owner = User(
        name=f"Owner {suffix}",
        email=f"owner_hrmp_{suffix.lower()}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Rest HRMP {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Branch {suffix}",
        address="1 Main St",
        phone="0770000001",
    )
    db.add(branch)
    db.commit()
    db.refresh(rest)
    db.refresh(branch)
    db.refresh(owner)
    return rest, branch, owner


def _login(client, username: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": username, "password": "Password123!"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def _next_month_dates() -> tuple[str, date, date]:
    today = date.today()
    if today.month == 12:
        nm_start = date(today.year + 1, 1, 1)
    else:
        nm_start = date(today.year, today.month + 1, 1)
    return nm_start.strftime("%Y-%m"), nm_start, nm_start + timedelta(days=1)


def _prev_month_str() -> str:
    today = date.today()
    if today.month == 1:
        return f"{today.year - 1}-12"
    return f"{today.year}-{today.month - 1:02d}"


def test_role_rules_and_per_holiday_type_quotas(client, db: Session):
    _, branch, owner = _setup_tenant(db, "Rules")
    headers = _login(client, owner.email)

    shift = client.post(
        "/api/v1/hrm/shifts",
        headers=headers,
        json={"branch_id": branch.id, "name": "Morning", "start_time": "08:00", "end_time": "16:00", "break_minutes": 30},
    ).json()["data"]

    role = client.post(
        "/api/v1/rbac/roles",
        headers=headers,
        json={"name": "Waiter", "permission_areas": ["pos.access"]},
    ).json()["data"]

    ht_list = client.get("/api/v1/hrm/holiday-types", headers=headers).json()["data"]
    casual = next(h for h in ht_list if "Casual" in h["name"])

    r = client.put(
        "/api/v1/hrm/role-policies",
        headers=headers,
        json={
            "role_id": role["id"],
            "monthly_off_days": 4.0,
            "annual_leave_days": 14.0,
            "default_shift_id": shift["id"],
            "grace_minutes": 15,
            "max_weekly_hours": 40.0,
            "overtime_eligible": False,
            "leave_quotas": [
                {
                    "holiday_type_id": casual["id"],
                    "monthly_allowance": 2.0,
                    "annual_allowance": 10.0,
                    "max_consecutive_days": 2,
                    "notes": "Requires notice",
                }
            ],
        },
    )
    assert r.status_code == 200, r.text
    pol = r.json()["data"]
    assert pol["grace_minutes"] == 15
    assert pol["max_weekly_hours"] == 40.0
    assert pol["overtime_eligible"] is False
    q = next(x for x in pol["leave_quotas"] if x["holiday_type_id"] == casual["id"])
    assert q["monthly_allowance"] == 2.0
    assert q["annual_allowance"] == 10.0
    assert q["max_consecutive_days"] == 2

    # Persisted on GET
    listed = client.get("/api/v1/hrm/role-policies", headers=headers).json()["data"]
    waiter_pol = next(x for x in listed if x["role_id"] == role["id"])
    assert waiter_pol["grace_minutes"] == 15
    assert waiter_pol["overtime_eligible"] is False


def test_monthly_roster_lifecycle_delete_recreate_and_self_service_worst_cases(client, db: Session):
    _, branch, owner = _setup_tenant(db, "Life")
    owner_h = _login(client, owner.email)

    shift = client.post(
        "/api/v1/hrm/shifts",
        headers=headers_ref(owner_h),
        json={"branch_id": branch.id, "name": "Evening", "start_time": "14:00", "end_time": "22:00", "break_minutes": 0},
    ).json()["data"]

    # Holiday type disallowing half day
    no_half_ht = client.post(
        "/api/v1/hrm/holiday-types",
        headers=owner_h,
        json={"name": "Strict Leave", "is_paid": True, "allow_half_day": False, "counts_toward_quota": True},
    ).json()["data"]

    ht_list = client.get("/api/v1/hrm/holiday-types", headers=owner_h).json()["data"]
    casual = next(h for h in ht_list if "Casual" in h["name"])

    role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_h,
        json={"name": "Floor Staff", "permission_areas": ["pos.access"]},
    ).json()["data"]

    client.put(
        "/api/v1/hrm/role-policies",
        headers=owner_h,
        json={
            "role_id": role["id"],
            "monthly_off_days": 3.0,
            "annual_leave_days": 14.0,
            "default_shift_id": shift["id"],
            "leave_quotas": [
                {
                    "holiday_type_id": casual["id"],
                    "monthly_allowance": 2.0,
                    "annual_allowance": 12.0,
                    "max_consecutive_days": 1,
                }
            ],
        },
    )

    u1 = client.post(
        "/api/v1/pos/users",
        headers=owner_h,
        json={"name": "Staff One", "username": "staff_one_hrm", "password": "Password123!", "role_id": role["id"]},
    ).json()["data"]
    u2 = client.post(
        "/api/v1/pos/users",
        headers=owner_h,
        json={"name": "Staff Two", "username": "staff_two_hrm", "password": "Password123!", "role_id": role["id"]},
    ).json()["data"]
    u1_h = _login(client, "staff_one_hrm")
    u2_h = _login(client, "staff_two_hrm")

    nm_str, d1, d2 = _next_month_dates()
    d3 = d1 + timedelta(days=2)
    d5 = d1 + timedelta(days=4)
    d7 = d1 + timedelta(days=6)
    d9 = d1 + timedelta(days=8)

    # Worst case: cannot open past month or set past deadline
    r_past_m = client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={"month_year": _prev_month_str(), "branch_id": branch.id, "status": "OPEN"},
    )
    assert r_past_m.status_code == 400

    r_past_dl = client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={
            "month_year": nm_str,
            "branch_id": branch.id,
            "status": "OPEN",
            "submission_deadline": (date.today() - timedelta(days=1)).isoformat(),
        },
    )
    assert r_past_dl.status_code == 400

    # Create as DRAFT -> staff marking must be rejected
    mr = client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={"month_year": nm_str, "branch_id": branch.id, "status": "DRAFT"},
    ).json()["data"]

    r_draft = client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d1.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    )
    assert r_draft.status_code == 400

    # Delete and recreate SAME month (regression test for uq_hrm_monthly_roster_scope)
    r_del = client.delete(f"/api/v1/hrm/monthly-rosters/{mr['id']}", headers=owner_h)
    assert r_del.status_code == 200

    r_recreate = client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={
            "month_year": nm_str,
            "branch_id": branch.id,
            "status": "OPEN",
            "submission_deadline": (date.today() + timedelta(days=15)).isoformat(),
        },
    )
    assert r_recreate.status_code == 200, r_recreate.text
    mr_id = r_recreate.json()["data"]["id"]

    # Staff sees open month in /my-roster/months
    visible = client.get(f"/api/v1/hrm/my-roster/months?branchId={branch.id}", headers=u1_h).json()["data"]
    assert any(m["month_year"] == nm_str and m["status"] == "OPEN" for m in visible)

    # Worst case: past date and date outside month
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": (date.today() - timedelta(days=1)).isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 400

    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": (d1 - timedelta(days=5)).isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 400

    # Worst case: half day disallowed on Strict Leave
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={
            "month_year": nm_str,
            "branch_id": branch.id,
            "roster_date": d1.isoformat(),
            "request_kind": "OFF",
            "holiday_type_id": no_half_ht["id"],
            "day_portion": "HALF_DAY_AM",
        },
    ).status_code == 400

    # Valid Casual OFF on d1
    req1 = client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d1.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    )
    assert req1.status_code == 201, req1.text
    req1_id = req1.json()["data"]["id"]

    # Duplicate marking on same date -> 409
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d1.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 409

    # Consecutive limit (max 1) blocks d2 for Casual Leave -> 400
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d2.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 400

    # Non-consecutive Casual Leave on d3 succeeds (now 2/2 casual monthly used)
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d3.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 201

    # 3rd Casual Leave in month exceeds monthly_allowance=2 -> 400
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d5.isoformat(), "request_kind": "OFF", "holiday_type_id": casual["id"]},
    ).status_code == 400

    # Different holiday type on d5 uses total quota (now 3/3)
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d5.isoformat(), "request_kind": "OFF", "holiday_type_id": no_half_ht["id"]},
    ).status_code == 201

    # Exceeding total monthly_off_days=3 -> 400
    assert client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d7.isoformat(), "request_kind": "OFF", "holiday_type_id": no_half_ht["id"]},
    ).status_code == 400

    # PREFERRED_SHIFT does NOT consume off-day quota!
    r_pref = client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=u1_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d9.isoformat(), "request_kind": "PREFERRED_SHIFT", "shift_id": shift["id"]},
    )
    assert r_pref.status_code == 201

    # Staff Two cannot delete Staff One's marking -> 404
    assert client.delete(f"/api/v1/hrm/my-roster/requests/{req1_id}", headers=u2_h).status_code == 404

    # Lock month -> deleting own marking fails (400)
    client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={"month_year": nm_str, "branch_id": branch.id, "status": "LOCKED"},
    )
    assert client.delete(f"/api/v1/hrm/my-roster/requests/{req1_id}", headers=u1_h).status_code == 400

    # Verify admin can still fetch requests
    all_reqs = client.get(f"/api/v1/hrm/monthly-rosters/{mr_id}/requests", headers=owner_h)
    assert all_reqs.status_code == 200
    assert len(all_reqs.json()["data"]) == 4

    # Clean check: unused vars silenced
    assert u1["id"] != u2["id"]


def headers_ref(h: dict) -> dict:
    return h


def test_auto_fill_conflict_flagging_and_gaps(client, db: Session):
    _, branch, owner = _setup_tenant(db, "Auto")
    owner_h = _login(client, owner.email)

    shift = client.post(
        "/api/v1/hrm/shifts",
        headers=owner_h,
        json={"branch_id": branch.id, "name": "Day", "start_time": "09:00", "end_time": "17:00", "break_minutes": 0},
    ).json()["data"]

    role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_h,
        json={"name": "Barista", "permission_areas": ["pos.access"]},
    ).json()["data"]

    ht_list = client.get("/api/v1/hrm/holiday-types", headers=owner_h).json()["data"]
    weekly_off = next(h for h in ht_list if "Weekly" in h["name"])

    client.post(
        "/api/v1/pos/users",
        headers=owner_h,
        json={"name": "Barista A", "username": "barista_a", "password": "Password123!", "role_id": role["id"]},
    )
    client.post(
        "/api/v1/pos/users",
        headers=owner_h,
        json={"name": "Barista B", "username": "barista_b", "password": "Password123!", "role_id": role["id"]},
    )
    ba_h = _login(client, "barista_a")
    bb_h = _login(client, "barista_b")

    nm_str, d1, d2 = _next_month_dates()
    override_date = d1 + timedelta(days=5)

    # Require 1 Barista on d1's weekday, and override requiring 3 on override_date (guaranteed gap with 2 staff)
    client.post(
        "/api/v1/hrm/staffing-requirements",
        headers=owner_h,
        json={"branch_id": branch.id, "role_id": role["id"], "shift_id": shift["id"], "day_of_week": d1.weekday(), "required_count": 1},
    )
    client.post(
        "/api/v1/hrm/staffing-requirements",
        headers=owner_h,
        json={"branch_id": branch.id, "role_id": role["id"], "shift_id": shift["id"], "specific_date": override_date.isoformat(), "required_count": 3},
    )

    mr = client.put(
        "/api/v1/hrm/monthly-rosters",
        headers=owner_h,
        json={"month_year": nm_str, "branch_id": branch.id, "status": "OPEN"},
    ).json()["data"]

    # Both Baristas request d1 OFF (leaves 0 for 1 needed -> MUST flag conflict!)
    client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=ba_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d1.isoformat(), "request_kind": "OFF", "holiday_type_id": weekly_off["id"]},
    )
    client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=bb_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d1.isoformat(), "request_kind": "OFF", "holiday_type_id": weekly_off["id"]},
    )
    # Only Barista A requests d2 OFF (no conflict if weekday rule exists or not)
    client.post(
        "/api/v1/hrm/my-roster/requests",
        headers=ba_h,
        json={"month_year": nm_str, "branch_id": branch.id, "roster_date": d2.isoformat(), "request_kind": "OFF", "holiday_type_id": weekly_off["id"]},
    )

    r_fill = client.post(f"/api/v1/hrm/monthly-rosters/{mr['id']}/auto-fill", headers=owner_h)
    assert r_fill.status_code == 200, r_fill.text
    res = r_fill.json()["data"]
    assert res["approved_off_count"] == 1
    assert any(c["roster_date"] == d1.isoformat() for c in res["conflicts"])
    assert any(g["roster_date"] == override_date.isoformat() and g["gap"] >= 1 for g in res["gaps"])


def test_mutual_same_role_off_swaps_and_tenant_isolation(client, db: Session):
    rest_a, branch_a, owner_a = _setup_tenant(db, "SwapA")
    _, _, owner_b = _setup_tenant(db, "SwapB")
    owner_a_h = _login(client, owner_a.email)
    owner_b_h = _login(client, owner_b.email)

    shift = client.post(
        "/api/v1/hrm/shifts",
        headers=owner_a_h,
        json={"branch_id": branch_a.id, "name": "AM", "start_time": "08:00", "end_time": "16:00"},
    ).json()["data"]
    role_waiter = client.post(
        "/api/v1/rbac/roles", headers=owner_a_h, json={"name": "WaiterX", "permission_areas": ["pos.access"]}
    ).json()["data"]
    role_chef = client.post(
        "/api/v1/rbac/roles", headers=owner_a_h, json={"name": "ChefX", "permission_areas": ["inventory.manage"]}
    ).json()["data"]

    ht_list = client.get("/api/v1/hrm/holiday-types", headers=owner_a_h).json()["data"]
    weekly_off = next(h for h in ht_list if "Weekly" in h["name"])

    wa = client.post("/api/v1/pos/users", headers=owner_a_h, json={"name": "Waiter A", "username": "waiter_a_sw", "password": "Password123!", "role_id": role_waiter["id"]}).json()["data"]
    wb = client.post("/api/v1/pos/users", headers=owner_a_h, json={"name": "Waiter B", "username": "waiter_b_sw", "password": "Password123!", "role_id": role_waiter["id"]}).json()["data"]
    cc = client.post("/api/v1/pos/users", headers=owner_a_h, json={"name": "Chef C", "username": "chef_c_sw", "password": "Password123!", "role_id": role_chef["id"]}).json()["data"]

    wa_h = _login(client, "waiter_a_sw")
    wb_h = _login(client, "waiter_b_sw")

    d1 = date.today() + timedelta(days=3)
    d2 = date.today() + timedelta(days=5)

    # Seed published roster entries: WA OFF on d1, SHIFT on d2; WB SHIFT on d1, OFF on d2
    client.put("/api/v1/hrm/roster", headers=owner_a_h, json={"user_id": wa["id"], "roster_date": d1.isoformat(), "entry_kind": "OFF", "holiday_type_id": weekly_off["id"]})
    client.put("/api/v1/hrm/roster", headers=owner_a_h, json={"user_id": wa["id"], "roster_date": d2.isoformat(), "entry_kind": "SHIFT", "shift_id": shift["id"]})
    client.put("/api/v1/hrm/roster", headers=owner_a_h, json={"user_id": wb["id"], "roster_date": d1.isoformat(), "entry_kind": "SHIFT", "shift_id": shift["id"]})
    client.put("/api/v1/hrm/roster", headers=owner_a_h, json={"user_id": wb["id"], "roster_date": d2.isoformat(), "entry_kind": "OFF", "holiday_type_id": weekly_off["id"]})

    # Worst cases: self swap, past date, different role
    assert client.post("/api/v1/hrm/swaps", headers=wa_h, json={"requester_date": d1.isoformat(), "target_user_id": wa["id"], "target_date": d2.isoformat()}).status_code == 400
    assert client.post("/api/v1/hrm/swaps", headers=wa_h, json={"requester_date": (date.today() - timedelta(days=1)).isoformat(), "target_user_id": wb["id"], "target_date": d2.isoformat()}).status_code == 400
    assert client.post("/api/v1/hrm/swaps", headers=wa_h, json={"requester_date": d1.isoformat(), "target_user_id": cc["id"], "target_date": d2.isoformat()}).status_code == 400

    # Valid swap request WA -> WB
    swap = client.post(
        "/api/v1/hrm/swaps",
        headers=wa_h,
        json={"branch_id": branch_a.id, "requester_date": d1.isoformat(), "target_user_id": wb["id"], "target_date": d2.isoformat(), "reason": "Wedding"},
    )
    assert swap.status_code == 201, swap.text
    swap_id = swap.json()["data"]["id"]
    assert swap.json()["data"]["status"] == "PENDING_PEER"

    # Requester cannot accept own swap; non-admin cannot approve
    assert client.post(f"/api/v1/hrm/swaps/{swap_id}/respond", headers=wa_h, json={"action": "ACCEPT"}).status_code == 403
    assert client.post(f"/api/v1/hrm/swaps/{swap_id}/review", headers=wb_h, json={"action": "APPROVE"}).status_code == 403

    # Tenant B cannot see or approve Tenant A's swap
    b_swaps = client.get("/api/v1/hrm/swaps/all", headers=owner_b_h).json()["data"]
    assert all(s["id"] != swap_id for s in b_swaps)
    assert client.post(f"/api/v1/hrm/swaps/{swap_id}/review", headers=owner_b_h, json={"action": "APPROVE"}).status_code == 404

    # Peer accepts -> PENDING_ADMIN
    r_acc = client.post(f"/api/v1/hrm/swaps/{swap_id}/respond", headers=wb_h, json={"action": "ACCEPT"})
    assert r_acc.status_code == 200
    assert r_acc.json()["data"]["status"] == "PENDING_ADMIN"

    # Admin approves -> APPROVED and roster entries atomically swapped
    r_app = client.post(f"/api/v1/hrm/swaps/{swap_id}/review", headers=owner_a_h, json={"action": "APPROVE", "admin_note": "OK"})
    assert r_app.status_code == 200
    assert r_app.json()["data"]["status"] == "APPROVED"

    wa_d1 = db.query(HrmRosterEntry).filter(HrmRosterEntry.restaurant_id == rest_a.id, HrmRosterEntry.user_id == wa["id"], HrmRosterEntry.roster_date == d1).first()
    wb_d1 = db.query(HrmRosterEntry).filter(HrmRosterEntry.restaurant_id == rest_a.id, HrmRosterEntry.user_id == wb["id"], HrmRosterEntry.roster_date == d1).first()
    assert wa_d1.entry_kind == "SHIFT"
    assert wb_d1.entry_kind == "OFF"

    # Peer decline flow and cannot re-accept
    swap2 = client.post(
        "/api/v1/hrm/swaps",
        headers=wa_h,
        json={"branch_id": branch_a.id, "requester_date": d2.isoformat(), "target_user_id": wb["id"], "target_date": d1.isoformat()},
    ).json()["data"]
    assert client.post(f"/api/v1/hrm/swaps/{swap2['id']}/respond", headers=wb_h, json={"action": "REJECT"}).json()["data"]["status"] == "REJECTED"
    assert client.post(f"/api/v1/hrm/swaps/{swap2['id']}/respond", headers=wb_h, json={"action": "ACCEPT"}).status_code == 400
