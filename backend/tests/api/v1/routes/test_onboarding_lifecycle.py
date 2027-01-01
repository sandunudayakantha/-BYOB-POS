from datetime import date
from sqlalchemy.orm import Session

from app.core.security import get_password_hash
from app.models.user import User


def _create_super_admin(db: Session, email: str = "superadmin_onboard@test.com") -> User:
    admin = User(
        name="Platform Super Admin",
        email=email,
        password_hash=get_password_hash("Password123!"),
        role="SUPER_ADMIN",
        status="ACTIVE",
        restaurant_id=None,
    )
    db.add(admin)
    db.commit()
    db.refresh(admin)
    return admin


def _auth_headers(client, username: str, password: str = "Password123!") -> dict[str, str]:
    res = client.post("/api/v1/auth/login", json={"username": username, "password": password})
    assert res.status_code == 200, f"Login failed for {username}: {res.text}"
    token = res.json()["data"]["access_token"]
    return {"Authorization": f"Bearer {token}"}


def test_full_onboarding_lifecycle_from_super_admin_to_first_pos_sale(client, db: Session):
    _create_super_admin(db, "sa_lifecycle@test.com")
    sa_headers = _auth_headers(client, "sa_lifecycle@test.com")

    # 1. Super Admin provisions a brand-new Restaurant & Owner
    r_create = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Ceylon Spice House",
            "owner_name": "Nimal Perera",
            "owner_email": "nimal@ceylonspice.com",
            "owner_password": "Password123!",
            "max_branches": 2,
        },
    )
    assert r_create.status_code == 201, r_create.text
    rest_data = r_create.json()["data"]
    assert rest_data["status"] == "ACTIVE"
    assert rest_data["branch_count"] == 1
    assert rest_data["owner"]["email"] == "nimal@ceylonspice.com"

    # 2. Newly created Owner logs in
    owner_headers = _auth_headers(client, "nimal@ceylonspice.com")

    # 3. Default "Main Branch" is already created
    r_branches = client.get("/api/v1/branches", headers=owner_headers)
    assert r_branches.status_code == 200, r_branches.text
    assert r_branches.json()["data"]["total"] == 1
    assert r_branches.json()["data"]["items"][0]["name"] == "Main Branch"

    # 4. Owner creates a 2nd branch (up to max_branches=2)
    r_b2 = client.post(
        "/api/v1/branches",
        headers=owner_headers,
        json={
            "name": "Colombo Flagship",
            "address": "45 Galle Road, Colombo 03",
            "phone": "+94771234567",
            "service_charge_percent": 10,
        },
    )
    assert r_b2.status_code == 201, r_b2.text
    branch2_id = r_b2.json()["data"]["id"]

    # 5. Attempting a 3rd branch exceeds max_branches=2 quota
    r_b3 = client.post(
        "/api/v1/branches",
        headers=owner_headers,
        json={
            "name": "Kandy Branch",
            "address": "12 Temple Road, Kandy",
            "phone": "+94771234568",
            "service_charge_percent": 10,
        },
    )
    assert r_b3.status_code in (400, 403), r_b3.text

    # 6. Owner creates Category, Product, Base Menu & MenuItem
    r_cat = client.post(
        "/api/v1/categories",
        headers=owner_headers,
        json={"branch_id": branch2_id, "name": "Rice & Curry", "category_type": "FOOD"},
    )
    assert r_cat.status_code == 201, r_cat.text
    cat_id = r_cat.json()["data"]["id"]

    r_prod = client.post(
        "/api/v1/products",
        headers=owner_headers,
        json={
            "branch_id": branch2_id,
            "category_id": cat_id,
            "name": "Chicken Lamprais",
            "product_type": "FOOD",
        },
    )
    assert r_prod.status_code == 201, r_prod.text
    prod_id = r_prod.json()["data"]["id"]

    r_menu = client.post(
        "/api/v1/menus",
        headers=owner_headers,
        json={
            "branch_id": branch2_id,
            "name": "Dine-In Menu",
            "is_base_menu": True,
            "apply_service_charge": True,
        },
    )
    assert r_menu.status_code == 201, r_menu.text
    menu_id = r_menu.json()["data"]["id"]

    r_mi = client.post(
        "/api/v1/menu-items",
        headers=owner_headers,
        json={"menu_id": menu_id, "product_id": prod_id, "price": 1800},
    )
    assert r_mi.status_code == 201, r_mi.text

    # 7. Owner creates a Custom Role & Staff user
    r_role = client.post(
        "/api/v1/rbac/roles",
        headers=owner_headers,
        json={
            "name": "Floor Cashier",
            "description": "POS and bookings",
            "permission_areas": ["dashboard.view", "pos.access", "bookings.manage"],
        },
    )
    assert r_role.status_code == 201, r_role.text
    custom_role_id = r_role.json()["data"]["id"]

    r_staff = client.post(
        "/api/v1/pos/users",
        headers=owner_headers,
        json={
            "name": "Kamal Silva",
            "email": "kamal_cashier",
            "password": "Password123!",
            "role_id": custom_role_id,
        },
    )
    assert r_staff.status_code == 201, r_staff.text

    # 8. Newly created Staff user logs in & verifies RBAC boundaries
    staff_headers = _auth_headers(client, "kamal_cashier")

    assert client.get(f"/api/v1/pos/catalog?branchId={branch2_id}", headers=staff_headers).status_code == 200
    current_month = date.today().strftime("%Y-%m")
    assert client.get(f"/api/v1/hrm/my-roster?month={current_month}", headers=staff_headers).status_code == 200
    assert client.get("/api/v1/finance/entries", headers=staff_headers).status_code == 403
    assert client.get("/api/v1/pos/users", headers=staff_headers).status_code == 403
    assert (
        client.post(
            "/api/v1/admin/restaurants",
            headers=staff_headers,
            json={
                "name": "Rogue Cafe",
                "owner_name": "Bad Actor",
                "owner_email": "rogue@cafe.com",
                "owner_password": "Password123!",
            },
        ).status_code
        == 403
    )

    # 9. Open business day and complete first POS checkout as Staff
    r_open = client.post(
        "/api/v1/pos/business-day/open",
        headers=staff_headers,
        json={
            "branch_id": branch2_id,
            "business_date": date.today().isoformat(),
            "opening_cash": 5000,
        },
    )
    assert r_open.status_code == 200, r_open.text

    r_checkout = client.post(
        "/api/v1/pos/orders/checkout",
        headers=staff_headers,
        json={
            "branch_id": branch2_id,
            "menu_id": menu_id,
            "payment_method": "CASH",
            "items": [{"product_id": prod_id, "quantity": 2}],
        },
    )
    assert r_checkout.status_code == 200, r_checkout.text
    order = r_checkout.json()["data"]
    assert order["subtotal"] == 3600
    assert order["service_charge_amount"] == 360
    assert order["total_amount"] == 3960


def test_onboarding_worst_cases_and_tenant_isolation(client, db: Session):
    _create_super_admin(db, "sa_worst@test.com")
    sa_headers = _auth_headers(client, "sa_worst@test.com")

    # Create Tenant A
    r_a = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Tenant A Bistro",
            "owner_name": "Owner A",
            "owner_email": "owner_a@tenant.com",
            "owner_password": "Password123!",
            "max_branches": 3,
        },
    )
    assert r_a.status_code == 201, r_a.text
    rest_a_id = r_a.json()["data"]["id"]

    owner_a_headers = _auth_headers(client, "owner_a@tenant.com")

    # Non-Super-Admin attempting to create a restaurant -> 403
    r_forbidden = client.post(
        "/api/v1/admin/restaurants",
        headers=owner_a_headers,
        json={
            "name": "Unauthorized Rest",
            "owner_name": "Evil Owner",
            "owner_email": "evil@tenant.com",
            "owner_password": "Password123!",
        },
    )
    assert r_forbidden.status_code == 403

    # Duplicate owner email (case-insensitive) -> 409
    r_dup = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Duplicate Email Rest",
            "owner_name": "Owner Dup",
            "owner_email": "OWNER_A@TENANT.COM",
            "owner_password": "Password123!",
        },
    )
    assert r_dup.status_code == 409

    # Weak password -> 422
    r_weak = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Weak Pass Rest",
            "owner_name": "Weak Owner",
            "owner_email": "weak@tenant.com",
            "owner_password": "short",
        },
    )
    assert r_weak.status_code == 422

    # Invalid email -> 422
    r_bad_email = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Bad Email Rest",
            "owner_name": "Bad Owner",
            "owner_email": "not-an-email",
            "owner_password": "Password123!",
        },
    )
    assert r_bad_email.status_code == 422

    # Suspend Tenant A -> Owner cannot log in
    r_suspend = client.patch(
        f"/api/v1/admin/restaurants/{rest_a_id}/status",
        headers=sa_headers,
        json={"status": "SUSPENDED"},
    )
    assert r_suspend.status_code == 200, r_suspend.text
    r_login_susp = client.post(
        "/api/v1/auth/login",
        json={"username": "owner_a@tenant.com", "password": "Password123!"},
    )
    assert r_login_susp.status_code in (401, 403)

    # Reactivate Tenant A and reset Owner password
    r_reactivate = client.patch(
        f"/api/v1/admin/restaurants/{rest_a_id}/status",
        headers=sa_headers,
        json={"status": "ACTIVE"},
    )
    assert r_reactivate.status_code == 200

    r_reset = client.post(
        f"/api/v1/admin/restaurants/{rest_a_id}/reset-password",
        headers=sa_headers,
        json={"new_password": "NewPassword456!"},
    )
    assert r_reset.status_code == 200, r_reset.text

    r_old_pw = client.post(
        "/api/v1/auth/login",
        json={"username": "owner_a@tenant.com", "password": "Password123!"},
    )
    assert r_old_pw.status_code == 401
    owner_a_headers = _auth_headers(client, "owner_a@tenant.com", "NewPassword456!")

    # Create Tenant B and populate branch/category/product/staff
    r_b = client.post(
        "/api/v1/admin/restaurants",
        headers=sa_headers,
        json={
            "name": "Tenant B Cafe",
            "owner_name": "Owner B",
            "owner_email": "owner_b@tenant.com",
            "owner_password": "Password123!",
            "max_branches": 3,
        },
    )
    assert r_b.status_code == 201, r_b.text
    owner_b_headers = _auth_headers(client, "owner_b@tenant.com")

    b_branches = client.get("/api/v1/branches", headers=owner_b_headers).json()["data"]["items"]
    assert len(b_branches) == 1
    tenant_b_branch_id = b_branches[0]["id"]

    r_b_cat = client.post(
        "/api/v1/categories",
        headers=owner_b_headers,
        json={"branch_id": tenant_b_branch_id, "name": "Tenant B Secret Cat", "category_type": "FOOD"},
    )
    assert r_b_cat.status_code == 201
    r_b_prod = client.post(
        "/api/v1/products",
        headers=owner_b_headers,
        json={
            "branch_id": tenant_b_branch_id,
            "category_id": r_b_cat.json()["data"]["id"],
            "name": "Tenant B Secret Dish",
            "product_type": "FOOD",
        },
    )
    assert r_b_prod.status_code == 201
    r_b_staff = client.post(
        "/api/v1/pos/users",
        headers=owner_b_headers,
        json={
            "name": "Tenant B Staff",
            "email": "tenant_b_staff",
            "password": "Password123!",
            "role": "STAFF",
        },
    )
    assert r_b_staff.status_code == 201

    # Tenant A cannot see Tenant B's branches, categories, products, or staff
    a_branches = client.get("/api/v1/branches", headers=owner_a_headers).json()["data"]["items"]
    assert all(b["id"] != tenant_b_branch_id for b in a_branches)

    assert client.get(f"/api/v1/branches/{tenant_b_branch_id}", headers=owner_a_headers).status_code in (403, 404)

    a_cats = client.get("/api/v1/categories", headers=owner_a_headers).json()["data"]["items"]
    assert all(c["name"] != "Tenant B Secret Cat" for c in a_cats)

    a_prods = client.get("/api/v1/products", headers=owner_a_headers).json()["data"]["items"]
    assert all(p["name"] != "Tenant B Secret Dish" for p in a_prods)

    a_staff = client.get("/api/v1/pos/users", headers=owner_a_headers).json()["data"]
    assert all(u["email"] != "tenant_b_staff" for u in a_staff)
