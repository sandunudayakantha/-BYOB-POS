from datetime import date, time
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.booking import VenueBooking, VenueSpace
from app.models.branch import Branch
from app.models.finance import FinanceCategory, FinanceEntry
from app.models.pos import Customer
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_tenant(db: Session, suffix: str = "pg"):
    owner = User(
        name=f"Page Owner {suffix}",
        email=f"page_owner_{suffix}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Page Bistro {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name="Main",
        address="100 Main St",
        phone="0771001000",
    )
    db.add(branch)
    db.commit()
    return owner, rest, branch


def _headers(client, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_finance_entries_pagination_returns_all_records_without_capping(client, db: Session):
    owner, rest, branch = _setup_tenant(db, "fin")
    h = _headers(client, owner.email)

    cat = FinanceCategory(restaurant_id=rest.id, name="Utilities", entry_type="EXPENSE")
    db.add(cat)
    db.flush()

    for i in range(25):
        db.add(
            FinanceEntry(
                restaurant_id=rest.id,
                branch_id=branch.id,
                category_id=cat.id,
                entry_type="EXPENSE",
                title=f"Expense {i}",
                amount=Decimal("100.00"),
                amount_paid=Decimal("100.00"),
                payment_method="CASH",
                payment_status="PAID",
                entry_date=date.today(),
                created_by_id=owner.id,
            )
        )
    db.commit()

    p1 = client.get("/api/v1/finance/entries?skip=0&limit=10", headers=h).json()["data"]
    p2 = client.get("/api/v1/finance/entries?skip=10&limit=10", headers=h).json()["data"]
    p3 = client.get("/api/v1/finance/entries?skip=20&limit=10", headers=h).json()["data"]

    assert p1["total"] == 25 and len(p1["items"]) == 10
    assert p2["total"] == 25 and len(p2["items"]) == 10
    assert p3["total"] == 25 and len(p3["items"]) == 5

    all_ids = [r["id"] for r in p1["items"] + p2["items"] + p3["items"]]
    assert len(set(all_ids)) == 25

    # Backward compatible when limit is omitted
    legacy = client.get("/api/v1/finance/entries", headers=h).json()["data"]
    assert isinstance(legacy, list) and len(legacy) == 25


def test_bookings_pagination_returns_all_records_without_capping(client, db: Session):
    owner, rest, branch = _setup_tenant(db, "bk")
    h = _headers(client, owner.email)

    space = VenueSpace(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Main Floor",
        space_type="FLOOR",
        capacity=50,
    )
    db.add(space)
    db.flush()

    for i in range(15):
        db.add(
            VenueBooking(
                restaurant_id=rest.id,
                branch_id=branch.id,
                space_id=space.id,
                booking_code=f"BK-PG-{i:03d}",
                customer_name=f"Guest {i}",
                customer_phone=f"077200{i:04d}",
                guest_count=2,
                booking_date=date.today(),
                start_time=time(8 + (i % 10), 0),
                end_time=time(9 + (i % 10), 0),
                status="CONFIRMED",
                created_by_id=owner.id,
            )
        )
    db.commit()

    p1 = client.get("/api/v1/bookings?skip=0&limit=6", headers=h).json()["data"]
    p2 = client.get("/api/v1/bookings?skip=6&limit=6", headers=h).json()["data"]
    p3 = client.get("/api/v1/bookings?skip=12&limit=6", headers=h).json()["data"]

    assert p1["total"] == 15 and len(p1["items"]) == 6
    assert p2["total"] == 15 and len(p2["items"]) == 6
    assert p3["total"] == 15 and len(p3["items"]) == 3
    all_ids = [r["id"] for r in p1["items"] + p2["items"] + p3["items"]]
    assert len(set(all_ids)) == 15

    legacy = client.get("/api/v1/bookings", headers=h).json()["data"]
    assert isinstance(legacy, list) and len(legacy) == 15


def test_customers_pagination_and_search_across_all_records(client, db: Session):
    owner, rest, branch = _setup_tenant(db, "cust")
    h = _headers(client, owner.email)

    for i in range(22):
        db.add(
            Customer(
                restaurant_id=rest.id,
                branch_id=branch.id,
                name="VIP Special" if i == 0 else f"Customer {i}",
                phone=f"077300{i:04d}",
            )
        )
    db.commit()

    p1 = client.get("/api/v1/pos/customers?skip=0&limit=10", headers=h).json()["data"]
    p2 = client.get("/api/v1/pos/customers?skip=10&limit=10", headers=h).json()["data"]
    p3 = client.get("/api/v1/pos/customers?skip=20&limit=10", headers=h).json()["data"]

    assert p1["total"] == 22 and len(p1["items"]) == 10
    assert p2["total"] == 22 and len(p2["items"]) == 10
    assert p3["total"] == 22 and len(p3["items"]) == 2
    assert len({r["id"] for r in p1["items"] + p2["items"] + p3["items"]}) == 22

    # Search finds the oldest record across ALL pages before paginating
    found = client.get("/api/v1/pos/customers?search=VIP&skip=0&limit=10", headers=h).json()["data"]
    assert found["total"] == 1
    assert found["items"][0]["name"] == "VIP Special"
