from datetime import date, datetime, timezone
from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.inventory import InventoryItem, RawInventoryBatch, UnitOfMeasure
from app.models.pos import PosOrder
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_tenant(db: Session, suffix: str = "b2"):
    owner = User(
        name=f"B2 Owner {suffix}",
        email=f"b2_owner_{suffix}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"B2 Bistro {suffix}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name="Main",
        address="100 Main St",
        phone="0771002000",
    )
    db.add(branch)
    db.commit()
    return owner, rest, branch


def _headers(client, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_pos_sales_orders_pagination_preserves_full_kpi_totals(client, db: Session):
    owner, rest, branch = _setup_tenant(db, "sales")
    h = _headers(client, owner.email)
    today = date.today()

    for i in range(15):
        db.add(
            PosOrder(
                restaurant_id=rest.id,
                branch_id=branch.id,
                business_date=today,
                order_number=f"ORD-PG-{i:03d}",
                status="PAID",
                subtotal=Decimal("500.00"),
                discount_value=Decimal("0.00"),
                discount_amount=Decimal("0.00"),
                total_amount=Decimal("500.00"),
                payment_method="CASH" if i % 2 == 0 else "CARD",
                paid_at=datetime.now(timezone.utc),
            )
        )
    db.commit()

    p1 = client.get(
        f"/api/v1/pos/sales?branchId={branch.id}&dateFrom={today}&dateTo={today}&skip=0&limit=6",
        headers=h,
    ).json()["data"]
    p2 = client.get(
        f"/api/v1/pos/sales?branchId={branch.id}&dateFrom={today}&dateTo={today}&skip=6&limit=6",
        headers=h,
    ).json()["data"]
    p3 = client.get(
        f"/api/v1/pos/sales?branchId={branch.id}&dateFrom={today}&dateTo={today}&skip=12&limit=6",
        headers=h,
    ).json()["data"]

    # KPI totals ALWAYS reflect all 15 orders (15 * 500 = 7500), never just the current page
    for page_data in (p1, p2, p3):
        assert page_data["total_orders"] == 15
        assert page_data["net_sales"] == 7500.0
        assert page_data["cash_sales"] == 4000.0  # 8 even indexes
        assert page_data["card_sales"] == 3500.0  # 7 odd indexes

    assert len(p1["orders"]) == 6
    assert len(p2["orders"]) == 6
    assert len(p3["orders"]) == 3
    all_ids = [o["id"] for o in p1["orders"] + p2["orders"] + p3["orders"]]
    assert len(set(all_ids)) == 15


def test_raw_item_batches_pagination_returns_all_records(client, db: Session):
    owner, rest, branch = _setup_tenant(db, "batch")
    h = _headers(client, owner.email)

    uom = UnitOfMeasure(restaurant_id=rest.id, name="Kg", symbol="kg", uom_type="WEIGHT")
    db.add(uom)
    db.flush()

    item = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        uom_id=uom.id,
        name="Basmati Rice",
        current_stock=Decimal("100.000"),
        unit_cost=Decimal("300.00"),
    )
    db.add(item)
    db.flush()

    for i in range(13):
        db.add(
            RawInventoryBatch(
                inventory_item_id=item.id,
                branch_id=branch.id,
                batch_number=f"BAT-PG-{i:03d}",
                quantity_received=Decimal("10.000"),
                quantity_remaining=Decimal("10.000"),
                unit_cost=Decimal("300.00"),
                received_date=date.today(),
            )
        )
    db.commit()

    p1 = client.get(f"/api/v1/inventory/items/{item.id}/batches?skip=0&limit=5", headers=h).json()["data"]
    p2 = client.get(f"/api/v1/inventory/items/{item.id}/batches?skip=5&limit=5", headers=h).json()["data"]
    p3 = client.get(f"/api/v1/inventory/items/{item.id}/batches?skip=10&limit=5", headers=h).json()["data"]

    assert p1["total"] == 13 and len(p1["items"]) == 5
    assert p2["total"] == 13 and len(p2["items"]) == 5
    assert p3["total"] == 13 and len(p3["items"]) == 3
    assert len({b["id"] for b in p1["items"] + p2["items"] + p3["items"]}) == 13

    # Backward-compatible plain list when limit omitted
    legacy = client.get(f"/api/v1/inventory/items/{item.id}/batches", headers=h).json()["data"]
    assert isinstance(legacy, list) and len(legacy) == 13
