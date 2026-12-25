from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.branch import Branch
from app.models.restaurant import Restaurant
from app.models.user import User


def _setup_tenant(db: Session, suffix: str):
    owner = User(
        name=f"Catalog Owner {suffix.upper()}",
        email=f"catalog_owner_{suffix}@test.com",
        password_hash=get_password_hash("Password123!"),
        role="RESTAURANT_OWNER",
        status="ACTIVE",
    )
    db.add(owner)
    db.flush()

    rest = Restaurant(name=f"Catalog Bistro {suffix.upper()}", owner_id=owner.id, status="ACTIVE")
    db.add(rest)
    db.flush()
    owner.restaurant_id = rest.id

    branch = Branch(
        restaurant_id=rest.id,
        name=f"Catalog Branch {suffix.upper()}",
        address="100 Union Place, Colombo 02",
        phone="0771234560",
    )
    db.add(branch)
    db.commit()
    return owner, rest, branch


def _auth_headers(client, email: str, password: str = "Password123!") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": email, "password": password})
    assert res.status_code == 200, res.text
    return {"Authorization": f"Bearer {res.json()['data']['access_token']}"}


def test_full_catalog_menu_pricing_featured_qr_and_public_menu_lifecycle(client, db: Session):
    owner, _, branch = _setup_tenant(db, "main")
    headers = _auth_headers(client, owner.email)
    branch_id = branch.id

    # 1. Create Food & Beverage categories
    r_food_cat = client.post(
        "/api/v1/categories",
        headers=headers,
        json={"branch_id": branch_id, "name": "Signature Mains", "category_type": "FOOD", "sort_order": 1},
    )
    assert r_food_cat.status_code == 201, r_food_cat.text
    food_cat_id = r_food_cat.json()["data"]["id"]

    r_bev_cat = client.post(
        "/api/v1/categories",
        headers=headers,
        json={"branch_id": branch_id, "name": "Fresh Drinks", "category_type": "BEVERAGE", "sort_order": 2},
    )
    assert r_bev_cat.status_code == 201, r_bev_cat.text
    bev_cat_id = r_bev_cat.json()["data"]["id"]

    # 2. Create available Food, available Beverage, and UNAVAILABLE Food products
    r_p1 = client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "branch_id": branch_id,
            "category_id": food_cat_id,
            "name": "Devilled Prawns",
            "product_type": "FOOD",
            "description": "Spicy coastal prawns",
            "available": True,
        },
    )
    assert r_p1.status_code == 201, r_p1.text
    p_food_id = r_p1.json()["data"]["id"]

    r_p2 = client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "branch_id": branch_id,
            "category_id": bev_cat_id,
            "name": "Passion Cooler",
            "product_type": "BEVERAGE",
            "description": "Chilled passion fruit mocktail",
            "available": True,
        },
    )
    assert r_p2.status_code == 201, r_p2.text
    p_bev_id = r_p2.json()["data"]["id"]

    r_p3 = client.post(
        "/api/v1/products",
        headers=headers,
        json={
            "branch_id": branch_id,
            "category_id": food_cat_id,
            "name": "Sold Out Lobster",
            "product_type": "FOOD",
            "available": False,
        },
    )
    assert r_p3.status_code == 201, r_p3.text
    p_hidden_id = r_p3.json()["data"]["id"]

    # 3. Create Base Menu ("Dine-In") and populate items
    r_m1 = client.post(
        "/api/v1/menus",
        headers=headers,
        json={"branch_id": branch_id, "name": "Dine-In", "is_base_menu": True, "apply_service_charge": True},
    )
    assert r_m1.status_code == 201, r_m1.text
    base_menu_id = r_m1.json()["data"]["id"]

    mi1 = client.post(
        "/api/v1/menu-items",
        headers=headers,
        json={"menu_id": base_menu_id, "product_id": p_food_id, "price": 2000, "sort_order": 1},
    )
    mi2 = client.post(
        "/api/v1/menu-items",
        headers=headers,
        json={"menu_id": base_menu_id, "product_id": p_bev_id, "price": 600, "sort_order": 2},
    )
    mi3 = client.post(
        "/api/v1/menu-items",
        headers=headers,
        json={"menu_id": base_menu_id, "product_id": p_hidden_id, "price": 5000, "sort_order": 3},
    )
    assert mi1.status_code == 201 and mi2.status_code == 201 and mi3.status_code == 201

    # Reorder menu items so Passion Cooler comes first
    r_reorder = client.put(
        "/api/v1/menu-items/reorder",
        headers=headers,
        json={
            "items": [
                {"id": mi2.json()["data"]["id"], "sort_order": 1},
                {"id": mi1.json()["data"]["id"], "sort_order": 2},
            ]
        },
    )
    assert r_reorder.status_code == 200, r_reorder.text

    # 4. Create Delivery Menu, fill missing items from Base Menu at +10%, then adjust prices
    r_m2 = client.post(
        "/api/v1/menus",
        headers=headers,
        json={"branch_id": branch_id, "name": "Delivery", "is_base_menu": False, "apply_service_charge": False},
    )
    assert r_m2.status_code == 201, r_m2.text
    deliv_menu_id = r_m2.json()["data"]["id"]

    r_fill = client.post(
        f"/api/v1/menus/{deliv_menu_id}/fill-missing",
        headers=headers,
        json={"percentage": 10.0, "overwriteExisting": False},
    )
    assert r_fill.status_code == 200, r_fill.text

    deliv_items = client.get(f"/api/v1/menu-items?menuId={deliv_menu_id}", headers=headers).json()["data"]
    deliv_by_prod = {it["product_id"]: float(it["price"]) for it in deliv_items}
    assert deliv_by_prod[p_food_id] == 2200.0
    assert deliv_by_prod[p_bev_id] == 660.0

    # Price matrix returns both menus
    r_matrix = client.get(f"/api/v1/menus/price-matrix?branchId={branch_id}", headers=headers)
    assert r_matrix.status_code == 200, r_matrix.text
    assert len(r_matrix.json()["data"]["menus"]) == 2

    # 5. Create active Featured Section containing both available and unavailable products
    now = datetime.now(timezone.utc)
    r_feat = client.post(
        "/api/v1/featured",
        headers=headers,
        json={
            "branch_id": branch_id,
            "title": "Chef's Picks",
            "description": "Best sellers tonight",
            "start_date": (now - timedelta(days=1)).isoformat(),
            "end_date": (now + timedelta(days=7)).isoformat(),
            "is_active": True,
            "product_ids": [p_food_id, p_hidden_id],
        },
    )
    assert r_feat.status_code == 201, r_feat.text

    # 6. Create QR Code linked to Dine-In menu
    r_qr = client.post(
        "/api/v1/qr",
        headers=headers,
        json={"branch_id": branch_id, "menu_id": base_menu_id, "table_name": "Table #7", "is_active": True},
    )
    assert r_qr.status_code == 201, r_qr.text
    qr_id = r_qr.json()["data"]["id"]
    token = r_qr.json()["data"]["token"]
    assert token

    # 7. Public Digital Menu (NO auth header!)
    r_pub = client.get(f"/api/v1/public/menu/{token}")
    assert r_pub.status_code == 200, r_pub.text
    pub = r_pub.json()["data"]
    assert pub["tableName"] == "Table #7"
    assert pub["restaurant"]["name"] == "Catalog Bistro MAIN"
    assert pub["branch"]["name"] == "Catalog Branch MAIN"
    assert pub["menu"]["name"] == "Dine-In"

    # Unavailable product must be hidden from both menuItems & featuredSections
    pub_item_names = [it["product"]["name"] for it in pub["menuItems"]]
    assert pub_item_names == ["Passion Cooler", "Devilled Prawns"]
    assert "Sold Out Lobster" not in pub_item_names

    assert len(pub["featuredSections"]) == 1
    feat_names = [p["name"] for p in pub["featuredSections"][0]["products"]]
    assert feat_names == ["Devilled Prawns"]

    # Public filters: productType, categoryId, search, pagination
    r_bev_only = client.get(f"/api/v1/public/menu/{token}?productType=BEVERAGE")
    assert [it["product"]["name"] for it in r_bev_only.json()["data"]["menuItems"]] == ["Passion Cooler"]

    r_cat_only = client.get(f"/api/v1/public/menu/{token}?categoryId={food_cat_id}")
    assert [it["product"]["name"] for it in r_cat_only.json()["data"]["menuItems"]] == ["Devilled Prawns"]

    r_search = client.get(f"/api/v1/public/menu/{token}?search=prawns")
    assert [it["product"]["name"] for it in r_search.json()["data"]["menuItems"]] == ["Devilled Prawns"]

    r_page = client.get(f"/api/v1/public/menu/{token}?page=1&limit=1")
    assert len(r_page.json()["data"]["menuItems"]) == 1
    assert r_page.json()["data"]["meta"]["hasMore"] is True
    assert r_page.json()["data"]["meta"]["total"] == 2

    # 8. Deactivate QR -> public endpoint returns 404; reactivate -> 200; delete -> 404
    r_deact = client.patch(f"/api/v1/qr/{qr_id}/status", headers=headers, json={"is_active": False})
    assert r_deact.status_code == 200
    assert client.get(f"/api/v1/public/menu/{token}").status_code == 404

    r_react = client.patch(f"/api/v1/qr/{qr_id}/status", headers=headers, json={"is_active": True})
    assert r_react.status_code == 200
    assert client.get(f"/api/v1/public/menu/{token}").status_code == 200

    assert client.delete(f"/api/v1/qr/{qr_id}", headers=headers).status_code == 200
    assert client.get(f"/api/v1/public/menu/{token}").status_code == 404


def test_catalog_and_qr_worst_cases_and_tenant_isolation(client, db: Session):
    owner_a, _, branch_a = _setup_tenant(db, "iso_a")
    owner_b, _, _ = _setup_tenant(db, "iso_b")
    headers_a = _auth_headers(client, owner_a.email)
    headers_b = _auth_headers(client, owner_b.email)

    # Unknown QR token -> 404
    assert client.get("/api/v1/public/menu/NONEXISTENT_TOKEN_999").status_code == 404

    # Featured section with end_date < start_date -> 422
    now = datetime.now(timezone.utc)
    r_bad_dates = client.post(
        "/api/v1/featured",
        headers=headers_a,
        json={
            "branch_id": branch_a.id,
            "title": "Invalid Range",
            "start_date": (now + timedelta(days=5)).isoformat(),
            "end_date": (now + timedelta(days=1)).isoformat(),
        },
    )
    assert r_bad_dates.status_code == 422

    # Create Category, Menu, Featured & QR under Tenant A
    cat_a = client.post(
        "/api/v1/categories",
        headers=headers_a,
        json={"branch_id": branch_a.id, "name": "Secret A Cat", "category_type": "FOOD"},
    ).json()["data"]["id"]
    menu_a = client.post(
        "/api/v1/menus",
        headers=headers_a,
        json={"branch_id": branch_a.id, "name": "Secret A Menu"},
    ).json()["data"]["id"]
    feat_a = client.post(
        "/api/v1/featured",
        headers=headers_a,
        json={"branch_id": branch_a.id, "title": "Secret A Banner"},
    ).json()["data"]["id"]
    qr_a = client.post(
        "/api/v1/qr",
        headers=headers_a,
        json={"branch_id": branch_a.id, "menu_id": menu_a, "table_name": "Secret Table"},
    ).json()["data"]["id"]

    # Tenant B cannot read, update, or delete Tenant A's catalog/featured/QR resources
    assert client.get(f"/api/v1/categories/{cat_a}", headers=headers_b).status_code in (403, 404)
    assert client.delete(f"/api/v1/categories/{cat_a}", headers=headers_b).status_code in (403, 404)
    assert client.get(f"/api/v1/menus/{menu_a}", headers=headers_b).status_code in (403, 404)
    assert client.delete(f"/api/v1/menus/{menu_a}", headers=headers_b).status_code in (403, 404)
    assert client.get(f"/api/v1/featured/{feat_a}", headers=headers_b).status_code in (403, 404)
    assert client.delete(f"/api/v1/featured/{feat_a}", headers=headers_b).status_code in (403, 404)
    assert client.get(f"/api/v1/qr/{qr_a}", headers=headers_b).status_code in (403, 404)
    assert client.delete(f"/api/v1/qr/{qr_a}", headers=headers_b).status_code in (403, 404)
