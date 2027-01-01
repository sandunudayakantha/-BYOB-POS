from decimal import Decimal
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.category import Category
from app.models.enums import InventoryItemType, UOMType, UserRole, UserStatus
from app.models.inventory import InventoryItem, ProductRecipeItem, UnitOfMeasure
from app.models.menu import Menu, MenuItem
from app.models.product import Product
from app.models.restaurant import Restaurant
from app.models.user import User
from app.services.rbac_seed_service import sync_rbac_seed


def _setup_modifier_env(db: Session):
    sync_rbac_seed(db)
    owner = User(
        name="Owner",
        email="owner_mod@testmail.com",
        password_hash=get_password_hash("Password123!"),
        role=UserRole.RESTAURANT_OWNER.value,
        status=UserStatus.ACTIVE.value,
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name="Kottu House", owner_id=owner.id)
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(restaurant_id=rest.id, name="Main", address="Colombo", phone="0771234567", service_charge_percent=Decimal("0"))
    db.add(branch)
    db.flush()

    uom_g = UnitOfMeasure(restaurant_id=rest.id, name="Gram", symbol="g", uom_type=UOMType.WEIGHT.value)
    db.add(uom_g)
    db.flush()

    inv_chicken = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Chicken Raw",
        item_type=InventoryItemType.RAW_MATERIAL.value,
        uom_id=uom_g.id,
        current_stock=Decimal("1000.000"),
        unit_cost=Decimal("2.00"),
    )
    inv_cheese = InventoryItem(
        restaurant_id=rest.id,
        branch_id=branch.id,
        name="Mozzarella Cheese",
        item_type=InventoryItemType.RAW_MATERIAL.value,
        uom_id=uom_g.id,
        current_stock=Decimal("500.000"),
        unit_cost=Decimal("3.00"),
    )
    db.add_all([inv_chicken, inv_cheese])
    db.flush()

    cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Kottu", category_type="FOOD")
    db.add(cat)
    db.flush()

    prod_kottu = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=cat.id,
        name="Chicken Kottu",
        product_type="FOOD",
    )
    prod_drink = Product(
        restaurant_id=rest.id,
        branch_id=branch.id,
        category_id=cat.id,
        name="Ginger Beer",
        product_type="BEVERAGE",
    )
    db.add_all([prod_kottu, prod_drink])
    db.flush()

    # Base recipe: Chicken Kottu uses 100g chicken
    db.add(
        ProductRecipeItem(
            product_id=prod_kottu.id,
            inventory_item_id=inv_chicken.id,
            uom_id=uom_g.id,
            quantity=Decimal("100.000"),
            wastage_factor_percent=Decimal("0.00"),
        )
    )

    menu = Menu(restaurant_id=rest.id, branch_id=branch.id, name="Dine In", is_base_menu=True, apply_service_charge=False)
    db.add(menu)
    db.flush()

    db.add(MenuItem(menu_id=menu.id, product_id=prod_kottu.id, price=Decimal("1200.00"), available=True))
    db.add(MenuItem(menu_id=menu.id, product_id=prod_drink.id, price=Decimal("300.00"), available=True))
    db.commit()

    return rest, branch, owner, menu, prod_kottu, prod_drink, uom_g, inv_chicken, inv_cheese


def _login(client, email: str) -> dict:
    r = client.post("/api/v1/auth/login", json={"username": email, "password": "Password123!"})
    assert r.status_code == 200
    return {"Authorization": f"Bearer {r.json()['data']['access_token']}"}


def test_modifier_full_lifecycle_checkout_deduction_void_and_kot(client, db: Session):
    rest, branch, owner, menu, prod_kottu, prod_drink, uom_g, inv_chicken, inv_cheese = _setup_modifier_env(db)
    headers = _login(client, owner.email)

    # 1. Create reusable modifier group with paid+stock and free+non-stock options
    r_grp = client.post(
        "/api/v1/modifiers/groups",
        headers=headers,
        json={
            "branch_id": branch.id,
            "name": "Kottu Add-ons",
            "selection_type": "MULTIPLE",
            "min_select": 0,
            "options": [
                {
                    "name": "Extra Cheese",
                    "price_delta": 250,
                    "inventory_item_id": inv_cheese.id,
                    "uom_id": uom_g.id,
                    "quantity": 50,
                },
                {
                    "name": "Extra Chicken",
                    "price_delta": 350,
                    "inventory_item_id": inv_chicken.id,
                    "uom_id": uom_g.id,
                    "quantity": 80,
                },
                {
                    "name": "Less Spicy",
                    "price_delta": 0,
                },
            ],
        },
    )
    assert r_grp.status_code == 200, r_grp.text
    grp = r_grp.json()["data"]
    opt_cheese = next(o for o in grp["options"] if o["name"] == "Extra Cheese")
    opt_chicken = next(o for o in grp["options"] if o["name"] == "Extra Chicken")
    opt_spicy = next(o for o in grp["options"] if o["name"] == "Less Spicy")

    # 2. Assign group to Chicken Kottu
    r_assign = client.put(
        f"/api/v1/modifiers/products/{prod_kottu.id}",
        headers=headers,
        json={"modifier_group_ids": [grp["id"]]},
    )
    assert r_assign.status_code == 200
    assert len(r_assign.json()["data"]) == 1

    # 3. Verify catalog exposes modifier_groups on Chicken Kottu only
    r_cat = client.get(f"/api/v1/pos/catalog?branchId={branch.id}&menuId={menu.id}", headers=headers)
    assert r_cat.status_code == 200
    cat_items = {it["product_id"]: it for it in r_cat.json()["data"]["items"]}
    assert len(cat_items[prod_kottu.id]["modifier_groups"]) == 1
    assert len(cat_items[prod_drink.id]["modifier_groups"]) == 0

    # 4. Reject modifier attached to wrong product
    r_bad = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [
                {
                    "product_id": prod_drink.id,
                    "quantity": 1,
                    "modifiers": [{"modifier_option_id": opt_cheese["id"], "quantity": 1}],
                }
            ],
        },
    )
    assert r_bad.status_code == 400

    # 5. Checkout: 1x plain Chicken Kottu (1200) + 1x Chicken Kottu with Extra Cheese (250) + 2x Extra Chicken (700) + Less Spicy (0)
    # Expected total: 1200 + (1200 + 250 + 700) = 3350
    r_co = client.post(
        "/api/v1/pos/orders/checkout",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "payment_method": "CASH",
            "items": [
                {"product_id": prod_kottu.id, "quantity": 1},
                {
                    "product_id": prod_kottu.id,
                    "quantity": 1,
                    "modifiers": [
                        {"modifier_option_id": opt_cheese["id"], "quantity": 1},
                        {"modifier_option_id": opt_chicken["id"], "quantity": 2},
                        {"modifier_option_id": opt_spicy["id"], "quantity": 1},
                    ],
                },
            ],
        },
    )
    assert r_co.status_code == 200, r_co.text
    order = r_co.json()["data"]
    assert order["subtotal"] == 3350.0
    assert order["total_amount"] == 3350.0
    assert len(order["items"]) == 2

    # Inventory check:
    # Chicken: 1000 - (100 base + 100 base + 2*80 extra) = 640
    # Cheese: 500 - 50 = 450
    db.refresh(inv_chicken)
    db.refresh(inv_cheese)
    assert inv_chicken.current_stock == Decimal("640.000")
    assert inv_cheese.current_stock == Decimal("450.000")

    # 6. Void restores BOTH base recipe and modifier inventory
    r_void = client.post(
        f"/api/v1/pos/orders/{order['id']}/void",
        headers=headers,
        json={"reason": "Customer cancelled"},
    )
    assert r_void.status_code == 200, r_void.text
    db.refresh(inv_chicken)
    db.refresh(inv_cheese)
    assert inv_chicken.current_stock == Decimal("1000.000")
    assert inv_cheese.current_stock == Decimal("500.000")

    # 7. Held order KOT print signature: adding modified line keeps plain line already printed
    r_hold1 = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [{"product_id": prod_kottu.id, "quantity": 1}],
        },
    )
    assert r_hold1.status_code == 200
    held_id = r_hold1.json()["data"]["id"]
    assert client.post(f"/api/v1/pos/orders/{held_id}/mark-printed", headers=headers).status_code == 200

    r_hold2 = client.post(
        "/api/v1/pos/orders/hold",
        headers=headers,
        json={
            "order_id": held_id,
            "branch_id": branch.id,
            "menu_id": menu.id,
            "items": [
                {"product_id": prod_kottu.id, "quantity": 1},
                {
                    "product_id": prod_kottu.id,
                    "quantity": 1,
                    "modifiers": [{"modifier_option_id": opt_cheese["id"], "quantity": 1}],
                },
            ],
        },
    )
    assert r_hold2.status_code == 200
    items_after = r_hold2.json()["data"]["items"]
    plain_line = next(i for i in items_after if len(i["modifiers"]) == 0)
    mod_line = next(i for i in items_after if len(i["modifiers"]) == 1)
    assert plain_line["pending_print_quantity"] == 0
    assert mod_line["pending_print_quantity"] == 1
