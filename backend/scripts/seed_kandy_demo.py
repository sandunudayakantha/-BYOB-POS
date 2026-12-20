"""Idempotent demo dataset seeder for Palace Gourmet Bistro - Kandy Hilltop Branch (branch_id=2).

Seeds:
- Suppliers
- Kitchen Raw Materials + Batches
- Bar Beverages (ml pouring) + Retail Direct Resale items + Batches
- Kitchen Prep Definitions + Sample Prep Batches
- Global Bar Dispense Rules (including Custom Shots)
- Food Categories & Beverage Categories
- Food Dishes, Mocktails, Cocktails, Shots, and Direct Sale Beverages with full Recipes
- MenuItem prices on Main Menu and vip
"""

import os
import sys
from datetime import date, timedelta
from decimal import Decimal

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))

from sqlalchemy.orm import Session
from app.db.session import SessionLocal
from app.models.enums import (
    BatchStatus,
    CategoryType,
    GeneralStatus,
    InventoryItemType,
    PrepBatchStatus,
    ProductType,
)
from app.models.user import User
from app.models.branch import Branch
from app.models.category import Category
from app.models.product import Product
from app.models.menu import Menu, MenuItem
from app.models.inventory import (
    BarDispenseRule,
    InventoryItem,
    KitchenPrepBatch,
    KitchenPrepDefinition,
    ProductRecipeItem,
    RawInventoryBatch,
    Supplier,
    UnitOfMeasure,
)


def seed_kandy_demo():
    db: Session = SessionLocal()
    try:
        branch = db.query(Branch).filter(Branch.id == 2).first()
        if not branch:
            raise RuntimeError("Branch ID 2 (Kandy Hilltop Branch) not found.")

        restaurant_id = branch.restaurant_id
        branch_id = branch.id
        owner = db.query(User).filter(User.restaurant_id == restaurant_id).first()
        if not owner:
            raise RuntimeError(f"No user found for restaurant_id={restaurant_id}")

        # 1. Map UOMs
        uoms = db.query(UnitOfMeasure).filter(
            UnitOfMeasure.restaurant_id == restaurant_id,
            UnitOfMeasure.is_deleted == False,
        ).all()
        uom_map = {u.symbol.lower(): u for u in uoms}

        # 2. Suppliers
        suppliers_spec = [
            ("Lanka Fresh Meats & Poultry", "Kamal Perera", "+94 81 223 4455", "orders@lankafresh.lk"),
            ("Ceylon Beverage Distributors", "Nalin Silva", "+94 11 268 9900", "bar@ceylonbev.lk"),
            ("Kandy Spice & Produce Co.", "Samanthi Jayawardena", "+94 81 249 1122", "produce@kandyspice.lk"),
        ]
        sup_map: dict[str, Supplier] = {}
        for sname, contact, phone, email in suppliers_spec:
            sup = db.query(Supplier).filter(
                Supplier.branch_id == branch_id,
                Supplier.name == sname,
                Supplier.is_deleted == False,
            ).first()
            if not sup:
                sup = Supplier(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    name=sname,
                    contact_person=contact,
                    phone=phone,
                    email=email,
                    is_active=True,
                )
                db.add(sup)
                db.commit()
                db.refresh(sup)
            sup_map[sname] = sup

        # 3. Inventory Items (Raw Materials, Bar Beverages w/ ml pouring, Direct Resale)
        inv_spec = [
            # Kitchen Raw Materials
            ("Basmati Rice", "RAW-RICE-01", InventoryItemType.RAW_MATERIAL.value, "kg", None, None, Decimal("50.000"), Decimal("10.000"), Decimal("380.00"), "Kandy Spice & Produce Co.", True),
            ("Chicken Breast", "RAW-CHK-01", InventoryItemType.RAW_MATERIAL.value, "kg", None, None, Decimal("25.000"), Decimal("5.000"), Decimal("1450.00"), "Lanka Fresh Meats & Poultry", True),
            ("Pork Belly", "RAW-PRK-01", InventoryItemType.RAW_MATERIAL.value, "kg", None, None, Decimal("18.000"), Decimal("4.000"), Decimal("1950.00"), "Lanka Fresh Meats & Poultry", True),
            ("Mozzarella Cheese", "RAW-CHZ-01", InventoryItemType.RAW_MATERIAL.value, "kg", None, None, Decimal("10.000"), Decimal("2.000"), Decimal("2600.00"), "Lanka Fresh Meats & Poultry", False),
            ("Fresh Lime", "RAW-LIME-01", InventoryItemType.RAW_MATERIAL.value, "kg", None, None, Decimal("8.000"), Decimal("2.000"), Decimal("450.00"), "Kandy Spice & Produce Co.", True),
            ("Fresh Mint Leaves", "RAW-MINT-01", InventoryItemType.RAW_MATERIAL.value, "g", None, None, Decimal("1500.000"), Decimal("250.000"), Decimal("2.50"), "Kandy Spice & Produce Co.", False),

            # Bar Beverages (ml pouring)
            ("Bacardi White Rum 750ml", "BAR-RUM-750", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("750.000"), "ml", Decimal("12.000"), Decimal("3.000"), Decimal("5800.00"), "Ceylon Beverage Distributors", False),
            ("Absolut Vodka 750ml", "BAR-VOD-750", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("750.000"), "ml", Decimal("10.000"), Decimal("2.000"), Decimal("6400.00"), "Ceylon Beverage Distributors", False),
            ("Old Arrack 750ml", "BAR-ARR-750", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("750.000"), "ml", Decimal("15.000"), Decimal("3.000"), Decimal("3900.00"), "Ceylon Beverage Distributors", False),
            ("Blue Curacao Syrup 750ml", "BAR-SYR-750", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("750.000"), "ml", Decimal("6.000"), Decimal("2.000"), Decimal("2800.00"), "Ceylon Beverage Distributors", False),
            ("Sprite 1L", "BAR-SPR-1L", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("1000.000"), "ml", Decimal("24.000"), Decimal("6.000"), Decimal("320.00"), "Ceylon Beverage Distributors", False),
            ("Soda Water 500ml", "BAR-SOD-500", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("500.000"), "ml", Decimal("30.000"), Decimal("8.000"), Decimal("140.00"), "Ceylon Beverage Distributors", False),
            ("Ginger Beer 330ml", "BAR-GBR-330", InventoryItemType.BAR_BEVERAGE.value, "btl", Decimal("330.000"), "ml", Decimal("36.000"), Decimal("8.000"), Decimal("180.00"), "Ceylon Beverage Distributors", False),

            # Direct Resale (whole unit)
            ("Lion Lager 330ml Can", "RTL-LION-330", InventoryItemType.DIRECT_RESALE.value, "btl", None, None, Decimal("48.000"), Decimal("12.000"), Decimal("380.00"), "Ceylon Beverage Distributors", False),
            ("Mineral Water 500ml", "RTL-WTR-500", InventoryItemType.DIRECT_RESALE.value, "btl", None, None, Decimal("60.000"), Decimal("12.000"), Decimal("70.00"), "Ceylon Beverage Distributors", False),
        ]

        item_map: dict[str, InventoryItem] = {}
        for name, sku, itype, uom_sym, pack_size, disp_sym, stock, reorder, cost, sup_name, can_prep in inv_spec:
            inv = db.query(InventoryItem).filter(
                InventoryItem.branch_id == branch_id,
                InventoryItem.name == name,
                InventoryItem.is_deleted == False,
            ).first()
            if not inv:
                inv = InventoryItem(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    supplier_id=sup_map[sup_name].id if sup_name in sup_map else None,
                    uom_id=uom_map[uom_sym].id,
                    name=name,
                    sku=sku,
                    item_type=itype,
                    pack_size=pack_size,
                    dispense_uom_id=uom_map[disp_sym].id if disp_sym and disp_sym in uom_map else None,
                    current_stock=stock,
                    reorder_threshold=reorder,
                    unit_cost=cost,
                    is_active=True,
                    can_make_preps=can_prep,
                )
                db.add(inv)
                db.commit()
                db.refresh(inv)

                batch = RawInventoryBatch(
                    inventory_item_id=inv.id,
                    branch_id=branch_id,
                    supplier_id=inv.supplier_id,
                    batch_number=f"DEMO-{inv.id:03d}",
                    quantity_received=stock,
                    quantity_remaining=stock,
                    unit_cost=cost,
                    received_date=date.today() - timedelta(days=1),
                    expiry_date=date.today() + timedelta(days=90),
                    status=BatchStatus.ACTIVE.value,
                    notes="Demo seed stock",
                )
                db.add(batch)
                db.commit()
            item_map[name] = inv

        # 4. Kitchen Preps + Batches
        preps_spec = [
            (
                "Marinated Chicken Cubes",
                "Diced chicken breast marinated with Kandy spices, garlic & ginger.",
                "Chicken Breast",
                "kg",
                Decimal("5.000"),
                Decimal("1620.00"),
                Decimal("94.00"),
                Decimal("0.200"),
                "kg",
                Decimal("5.000"),
                Decimal("4.700"),
                Decimal("0.300"),
                "Trimming fat & marinade moisture loss",
            ),
            (
                "House Devilled Sauce Base",
                "Spicy tomato, chili paste & soy glaze reduction for devilled dishes.",
                "Basmati Rice",
                "kg",
                Decimal("3.000"),
                Decimal("650.00"),
                Decimal("90.00"),
                Decimal("0.100"),
                "kg",
                Decimal("3.000"),
                Decimal("2.700"),
                Decimal("0.300"),
                "Simmer evaporation loss",
            ),
            (
                "Fresh Lime Juice Prep",
                "Freshly squeezed strained lime juice for bar mocktails & cocktails.",
                "Fresh Lime",
                "ml",
                Decimal("1500.000"),
                Decimal("1.10"),
                Decimal("45.00"),
                Decimal("30.000"),
                "ml",
                Decimal("3.000"),
                Decimal("1350.000"),
                Decimal("1.650"),
                "Peel & pulp waste after juicing",
            ),
        ]
        for pname, pdesc, base_name, uom_sym, stock, cost, yield_pct, portion_val, portion_uom_sym, raw_in, act_yield, waste_qty, waste_reason in preps_spec:
            pdef = db.query(KitchenPrepDefinition).filter(
                KitchenPrepDefinition.branch_id == branch_id,
                KitchenPrepDefinition.name == pname,
                KitchenPrepDefinition.is_deleted == False,
            ).first()
            if not pdef:
                pdef = KitchenPrepDefinition(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    name=pname,
                    description=pdesc,
                    base_raw_item_id=item_map[base_name].id,
                    uom_id=uom_map[uom_sym].id,
                    current_stock=stock,
                    unit_cost=cost,
                    expected_yield_percent=yield_pct,
                    portion_size_value=portion_val,
                    portion_size_uom_id=uom_map[portion_uom_sym].id,
                    track_wastage=True,
                )
                db.add(pdef)
                db.commit()
                db.refresh(pdef)

                pbatch = KitchenPrepBatch(
                    prep_definition_id=pdef.id,
                    branch_id=branch_id,
                    prepared_by_user_id=owner.id,
                    raw_input_quantity=raw_in,
                    actual_yield_quantity=act_yield,
                    wastage_quantity=waste_qty,
                    wastage_reason=waste_reason,
                    calculated_unit_cost=cost,
                    status=PrepBatchStatus.COMPLETED.value,
                )
                db.add(pbatch)
                db.commit()

        # 5. Global Bar Dispense Rules (with Custom Shots)
        rules_spec = [
            (
                "Bacardi White Rum",
                "rum_bacardi",
                "Bacardi White Rum 750ml",
                Decimal("25.00"),
                Decimal("50.00"),
                [{"name": "Neat", "volume_ml": 30}, {"name": "Large", "volume_ml": 60}],
                "Standard rail white rum for mojitos & daiquiris",
            ),
            (
                "Absolut Vodka",
                "vodka_absolut",
                "Absolut Vodka 750ml",
                Decimal("25.00"),
                Decimal("50.00"),
                [{"name": "Large", "volume_ml": 60}, {"name": "Carafe", "volume_ml": 250}],
                "Keep chilled in speed well",
            ),
            (
                "Old Arrack",
                "arrack_ceylon",
                "Old Arrack 750ml",
                Decimal("25.00"),
                Decimal("50.00"),
                [{"name": "Quarter", "volume_ml": 180}, {"name": "Half", "volume_ml": 375}],
                "Local arrack pouring & bottle fractions",
            ),
            (
                "Sprite Mixer",
                "mixer_sprite",
                "Sprite 1L",
                Decimal("100.00"),
                Decimal("200.00"),
                [{"name": "Top-up", "volume_ml": 150}],
                "1L bottle prioritized for mocktail/cocktail pouring",
            ),
        ]
        for bname, bgroup, primary_name, single_ml, double_ml, custom_shots, rnotes in rules_spec:
            existing_rule = db.query(BarDispenseRule).filter(
                BarDispenseRule.branch_id == branch_id,
                BarDispenseRule.beverage_name == bname,
                BarDispenseRule.is_deleted == False,
            ).first()
            if not existing_rule:
                rule = BarDispenseRule(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    beverage_name=bname,
                    brand_group=bgroup,
                    primary_inventory_item_id=item_map[primary_name].id,
                    shot_single_ml=single_ml,
                    shot_double_ml=double_ml,
                    custom_shots=custom_shots,
                    notes=rnotes,
                    is_active=True,
                )
                db.add(rule)
                db.commit()

        # 6. Categories (Food & Beverage)
        cats_spec = [
            ("Rice", CategoryType.FOOD.value, 1),
            ("Kottu", CategoryType.FOOD.value, 2),
            ("Devilled", CategoryType.FOOD.value, 3),
            ("Burgers & Grills", CategoryType.FOOD.value, 4),
            ("Mocktails", CategoryType.BEVERAGE.value, 5),
            ("Cocktails", CategoryType.BEVERAGE.value, 6),
            ("Shots & Spirits", CategoryType.BEVERAGE.value, 7),
            ("Soft Drinks & Beers", CategoryType.BEVERAGE.value, 8),
        ]
        cat_map: dict[str, Category] = {}
        for cname, ctype, sorder in cats_spec:
            cat = db.query(Category).filter(
                Category.branch_id == branch_id,
                Category.name == cname,
                Category.is_deleted == False,
            ).first()
            if not cat:
                cat = Category(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    name=cname,
                    category_type=ctype,
                    sort_order=sorder,
                    status=GeneralStatus.ACTIVE.value,
                )
                db.add(cat)
                db.commit()
                db.refresh(cat)
            elif cat.category_type == CategoryType.BOTH.value:
                cat.category_type = ctype
                db.commit()
            cat_map[cname] = cat

        # 7. Products + Recipes + Menu Prices
        products_spec = [
            # Food Dishes
            (
                "Chicken Fried Rice",
                "Rice",
                ProductType.FOOD.value,
                "Wok-tossed basmati rice with marinated chicken, egg & spring onions.",
                "15-20 mins",
                Decimal("1450.00"),
                Decimal("1750.00"),
                [("Basmati Rice", "kg", Decimal("0.250")), ("Chicken Breast", "kg", Decimal("0.200"))],
            ),
            (
                "Spicy Chicken Kottu",
                "Kottu",
                ProductType.FOOD.value,
                "Shredded godamba roti stir-fried with spicy chicken & aromatic curry.",
                "15-20 mins",
                Decimal("1550.00"),
                Decimal("1850.00"),
                [("Chicken Breast", "kg", Decimal("0.220"))],
            ),
            (
                "Devilled Pork",
                "Devilled",
                ProductType.FOOD.value,
                "Crispy pork belly glazed in fiery chili-tomato devilled sauce with capsicum.",
                "20-25 mins",
                Decimal("2100.00"),
                Decimal("2450.00"),
                [("Pork Belly", "kg", Decimal("0.300"))],
            ),
            (
                "Cheesy Chicken Grill",
                "Burgers & Grills",
                ProductType.FOOD.value,
                "Chargrilled chicken breast topped with melted mozzarella cheese.",
                "20 mins",
                Decimal("1850.00"),
                Decimal("2200.00"),
                [("Chicken Breast", "kg", Decimal("0.250")), ("Mozzarella Cheese", "kg", Decimal("0.080"))],
            ),
            # Mocktails
            (
                "Classic Virgin Mojito",
                "Mocktails",
                ProductType.BEVERAGE.value,
                "Refreshing muddled mint, fresh lime & Sprite over crushed ice.",
                "5 mins",
                Decimal("850.00"),
                Decimal("1050.00"),
                [("Sprite 1L", "ml", Decimal("150.000")), ("Soda Water 500ml", "ml", Decimal("100.000")), ("Fresh Mint Leaves", "g", Decimal("10.000"))],
            ),
            (
                "Blue Lagoon Mocktail",
                "Mocktails",
                ProductType.BEVERAGE.value,
                "Vibrant citrus Blue Curacao layered with chilled Sprite & lime.",
                "5 mins",
                Decimal("950.00"),
                Decimal("1150.00"),
                [("Blue Curacao Syrup 750ml", "ml", Decimal("40.000")), ("Sprite 1L", "ml", Decimal("200.000"))],
            ),
            (
                "Ginger Mint Cooler",
                "Mocktails",
                ProductType.BEVERAGE.value,
                "Zesty Ceylon ginger beer muddled with garden mint leaves.",
                "5 mins",
                Decimal("780.00"),
                Decimal("950.00"),
                [("Ginger Beer 330ml", "ml", Decimal("200.000")), ("Fresh Mint Leaves", "g", Decimal("8.000"))],
            ),
            # Cocktails
            (
                "Classic Bacardi Mojito",
                "Cocktails",
                ProductType.BEVERAGE.value,
                "Bacardi White Rum shaken with fresh mint, lime & sparkling soda.",
                "5-8 mins",
                Decimal("1650.00"),
                Decimal("1950.00"),
                [("Bacardi White Rum 750ml", "ml", Decimal("50.000")), ("Soda Water 500ml", "ml", Decimal("120.000")), ("Fresh Mint Leaves", "g", Decimal("10.000"))],
            ),
            (
                "Vodka Blue Lagoon",
                "Cocktails",
                ProductType.BEVERAGE.value,
                "Absolut Vodka, Blue Curacao & crisp Sprite served over ice.",
                "5 mins",
                Decimal("1850.00"),
                Decimal("2200.00"),
                [("Absolut Vodka 750ml", "ml", Decimal("50.000")), ("Blue Curacao Syrup 750ml", "ml", Decimal("30.000")), ("Sprite 1L", "ml", Decimal("150.000"))],
            ),
            (
                "Ceylon Arrack Ginger Mule",
                "Cocktails",
                ProductType.BEVERAGE.value,
                "Double Old Arrack paired with spicy ginger beer & lime.",
                "5 mins",
                Decimal("1550.00"),
                Decimal("1850.00"),
                [("Old Arrack 750ml", "ml", Decimal("50.000")), ("Ginger Beer 330ml", "ml", Decimal("180.000"))],
            ),
            # Shots & Spirits
            (
                "Absolut Vodka Shot (50ml)",
                "Shots & Spirits",
                ProductType.BEVERAGE.value,
                "Chilled double pour of Absolut Vodka.",
                "2 mins",
                Decimal("1100.00"),
                Decimal("1300.00"),
                [("Absolut Vodka 750ml", "ml", Decimal("50.000"))],
            ),
            (
                "Old Arrack Double (50ml)",
                "Shots & Spirits",
                ProductType.BEVERAGE.value,
                "Double pour (50ml) of aged Ceylon Old Arrack.",
                "2 mins",
                Decimal("750.00"),
                Decimal("900.00"),
                [("Old Arrack 750ml", "ml", Decimal("50.000"))],
            ),
            # Direct Sale Bottles / Cans
            (
                "Lion Lager 330ml Can",
                "Soft Drinks & Beers",
                ProductType.BEVERAGE.value,
                "Chilled 330ml Lion Lager Beer can.",
                "2 mins",
                Decimal("650.00"),
                Decimal("800.00"),
                [("Lion Lager 330ml Can", "btl", Decimal("1.000"))],
            ),
            (
                "Sprite 1L Bottle",
                "Soft Drinks & Beers",
                ProductType.BEVERAGE.value,
                "Chilled 1L Sprite bottle for table service.",
                "2 mins",
                Decimal("550.00"),
                Decimal("650.00"),
                [("Sprite 1L", "btl", Decimal("1.000"))],
            ),
        ]

        main_menu = db.query(Menu).filter(Menu.branch_id == branch_id, Menu.name == "Main Menu").first()
        vip_menu = db.query(Menu).filter(Menu.branch_id == branch_id, Menu.name == "vip").first()

        for pname, cname, ptype, pdesc, ptime, main_price, vip_price, recipe_list in products_spec:
            prod = db.query(Product).filter(
                Product.branch_id == branch_id,
                Product.name == pname,
                Product.is_deleted == False,
            ).first()
            if not prod:
                prod = Product(
                    restaurant_id=restaurant_id,
                    branch_id=branch_id,
                    category_id=cat_map[cname].id,
                    name=pname,
                    description=pdesc,
                    prep_time=ptime,
                    product_type=ptype,
                    available=True,
                )
                db.add(prod)
                db.commit()
                db.refresh(prod)

            # Ensure recipe items exist
            existing_recipes = db.query(ProductRecipeItem).filter(
                ProductRecipeItem.product_id == prod.id,
                ProductRecipeItem.is_deleted == False,
            ).count()
            if existing_recipes == 0:
                for r_item_name, r_uom_sym, r_qty in recipe_list:
                    db.add(
                        ProductRecipeItem(
                            product_id=prod.id,
                            inventory_item_id=item_map[r_item_name].id,
                            uom_id=uom_map[r_uom_sym].id,
                            quantity=r_qty,
                            wastage_factor_percent=Decimal("0.00"),
                        )
                    )
                db.commit()

            # Ensure MenuItem prices on Main Menu and vip
            for menu_obj, price_val in ((main_menu, main_price), (vip_menu, vip_price)):
                if not menu_obj:
                    continue
                mitem = db.query(MenuItem).filter(
                    MenuItem.menu_id == menu_obj.id,
                    MenuItem.product_id == prod.id,
                ).first()
                if not mitem:
                    db.add(
                        MenuItem(
                            menu_id=menu_obj.id,
                            product_id=prod.id,
                            price=price_val,
                            available=True,
                        )
                    )
                    db.commit()

        print("Demo data seeded successfully for Kandy Hilltop Branch (branch_id=2)!")
    finally:
        db.close()


if __name__ == "__main__":
    seed_kandy_demo()
