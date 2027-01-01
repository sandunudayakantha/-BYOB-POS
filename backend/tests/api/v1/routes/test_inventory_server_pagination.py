from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.inventory import InventoryItem, KitchenPrepDefinition, UnitOfMeasure
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup(db: Session):
    owner = User(
        name="Inv Page Owner",
        email="inv_pg_owner@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Inv Page Bistro", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(restaurant_id=rest.id, name="Main", address="1 Rd", phone="0771009000")
    db.add(branch)
    db.flush()

    uom = UnitOfMeasure(restaurant_id=rest.id, name="Kg", symbol="kg", uom_type="WEIGHT")
    db.add(uom)
    db.commit()
    return owner, rest, branch, uom


def _headers(client, email: str) -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_inventory_items_and_prep_definitions_server_pagination(client, db: Session):
    owner, rest, branch, uom = _setup(db)
    h = _headers(client, owner.email)

    raw_items = []
    for i in range(18):
        it = InventoryItem(
            restaurant_id=rest.id,
            branch_id=branch.id,
            uom_id=uom.id,
            name="Special Saffron" if i == 0 else f"Raw Item {i:02d}",
            item_type="RAW_MATERIAL",
            current_stock=Decimal("10.000"),
            unit_cost=Decimal("100.00"),
        )
        db.add(it)
        raw_items.append(it)
    db.flush()

    for i in range(11):
        db.add(
            KitchenPrepDefinition(
                restaurant_id=rest.id,
                branch_id=branch.id,
                base_raw_item_id=raw_items[0].id,
                name="Special Sauce" if i == 0 else f"Prep Def {i:02d}",
                uom_id=uom.id,
                expected_yield_percent=Decimal("90.0"),
            )
        )
    db.commit()

    # Inventory items pagination with excludePrepared=true
    p1 = client.get(f"/api/v1/inventory/items?branchId={branch.id}&excludePrepared=true&skip=0&limit=7", headers=h).json()["data"]
    p2 = client.get(f"/api/v1/inventory/items?branchId={branch.id}&excludePrepared=true&skip=7&limit=7", headers=h).json()["data"]
    p3 = client.get(f"/api/v1/inventory/items?branchId={branch.id}&excludePrepared=true&skip=14&limit=7", headers=h).json()["data"]
    assert p1["total"] == 18 and len(p1["items"]) == 7
    assert p2["total"] == 18 and len(p2["items"]) == 7
    assert p3["total"] == 18 and len(p3["items"]) == 4
    assert len({x["id"] for x in p1["items"] + p2["items"] + p3["items"]}) == 18

    # Server-side search finds item across all pages
    found_item = client.get(
        f"/api/v1/inventory/items?branchId={branch.id}&excludePrepared=true&search=Saffron&skip=0&limit=7",
        headers=h,
    ).json()["data"]
    assert found_item["total"] == 1 and found_item["items"][0]["name"] == "Special Saffron"

    # Prep definitions pagination + search
    d1 = client.get(f"/api/v1/inventory/preps/definitions?branchId={branch.id}&skip=0&limit=5", headers=h).json()["data"]
    d2 = client.get(f"/api/v1/inventory/preps/definitions?branchId={branch.id}&skip=5&limit=5", headers=h).json()["data"]
    d3 = client.get(f"/api/v1/inventory/preps/definitions?branchId={branch.id}&skip=10&limit=5", headers=h).json()["data"]
    assert d1["total"] == 11 and len(d1["items"]) == 5
    assert d2["total"] == 11 and len(d2["items"]) == 5
    assert d3["total"] == 11 and len(d3["items"]) == 1
    assert len({x["id"] for x in d1["items"] + d2["items"] + d3["items"]}) == 11

    found_prep = client.get(
        f"/api/v1/inventory/preps/definitions?branchId={branch.id}&search=Sauce&skip=0&limit=5",
        headers=h,
    ).json()["data"]
    assert found_prep["total"] == 1 and found_prep["items"][0]["name"] == "Special Sauce"
