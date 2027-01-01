"""Seed a clean isolated SQLite database for Playwright full-stack E2E tests."""
from decimal import Decimal
import os
import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_ROOT))

DB_PATH = BACKEND_ROOT / "e2e_test.db"
os.environ["DATABASE_URL"] = f"sqlite:///{DB_PATH}"

from sqlalchemy import create_engine  # noqa: E402
from sqlalchemy.orm import sessionmaker  # noqa: E402

import app.models  # noqa: E402, F401
from app.core.security import get_password_hash  # noqa: E402
from app.db.base import Base  # noqa: E402
from app.models.branch import Branch  # noqa: E402
from app.models.category import Category  # noqa: E402
from app.models.hrm import HrmHolidayType, HrmRoleLeaveQuota, HrmRolePolicy, HrmShift  # noqa: E402
from app.models.menu import Menu, MenuItem  # noqa: E402
from app.models.product import Product  # noqa: E402
from app.models.rbac import Permission, Role, RolePermission  # noqa: E402
from app.models.restaurant import Restaurant  # noqa: E402
from app.models.user import User  # noqa: E402
from app.services.rbac_seed_service import sync_rbac_seed  # noqa: E402
from datetime import time  # noqa: E402


def main() -> None:
    if DB_PATH.exists():
        DB_PATH.unlink()

    engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
    Base.metadata.create_all(bind=engine)
    SessionLocal = sessionmaker(bind=engine)
    db = SessionLocal()

    try:
        sync_rbac_seed(db)

        super_admin = User(
            name="E2E Super Admin",
            email="e2e_superadmin@test.com",
            password_hash=get_password_hash("Password123!"),
            role="SUPER_ADMIN",
            status="ACTIVE",
            restaurant_id=None,
        )
        db.add(super_admin)

        owner = User(
            name="E2E Owner",
            email="e2e_owner@test.com",
            phone="0770001000",
            password_hash=get_password_hash("Password123!"),
            role="RESTAURANT_OWNER",
            status="ACTIVE",
        )
        db.add(owner)
        db.flush()

        rest = Restaurant(name="E2E Bistro", owner_id=owner.id, status="ACTIVE")
        db.add(rest)
        db.flush()
        owner.restaurant_id = rest.id

        branch = Branch(
            restaurant_id=rest.id,
            name="E2E Main Branch",
            address="100 Test Ave",
            phone="0770002000",
            service_charge_percent=Decimal("10.00"),
        )
        db.add(branch)
        db.flush()

        pos_perm = db.query(Permission).filter(Permission.area == "pos.access").one()

        waiter_role = Role(
            restaurant_id=rest.id,
            name="Waiter",
            description="Floor waiter staff",
        )
        db.add(waiter_role)
        db.flush()

        db.add(RolePermission(role_id=waiter_role.id, permission_id=pos_perm.id))
        db.flush()

        for uname, label in (("waiter1", "Waiter One"), ("waiter2", "Waiter Two")):
            db.add(
                User(
                    name=label,
                    email=uname,
                    password_hash=get_password_hash("Password123!"),
                    role="STAFF",
                    role_id=waiter_role.id,
                    restaurant_id=rest.id,
                    status="ACTIVE",
                )
            )

        morning = HrmShift(
            restaurant_id=rest.id,
            branch_id=branch.id,
            name="Morning",
            start_time=time(8, 0),
            end_time=time(16, 0),
            break_minutes=30,
        )
        evening = HrmShift(
            restaurant_id=rest.id,
            branch_id=branch.id,
            name="Evening",
            start_time=time(16, 0),
            end_time=time(23, 0),
            break_minutes=30,
        )
        db.add_all([morning, evening])
        db.flush()

        weekly_off = HrmHolidayType(
            restaurant_id=rest.id,
            name="Weekly Off",
            is_paid=True,
            allow_half_day=True,
            counts_toward_quota=True,
        )
        casual = HrmHolidayType(
            restaurant_id=rest.id,
            name="Casual Leave",
            is_paid=True,
            allow_half_day=True,
            counts_toward_quota=True,
        )
        db.add_all([weekly_off, casual])
        db.flush()

        db.add(
            HrmRolePolicy(
                restaurant_id=rest.id,
                role_id=waiter_role.id,
                monthly_off_days=Decimal("4.0"),
                annual_leave_days=Decimal("14.0"),
                default_shift_id=morning.id,
                grace_minutes=10,
                max_weekly_hours=Decimal("48.0"),
                overtime_eligible=True,
            )
        )
        db.add(
            HrmRoleLeaveQuota(
                restaurant_id=rest.id,
                role_id=waiter_role.id,
                holiday_type_id=casual.id,
                monthly_allowance=Decimal("2.0"),
                annual_allowance=Decimal("12.0"),
                max_consecutive_days=2,
            )
        )

        cat = Category(restaurant_id=rest.id, branch_id=branch.id, name="Mains", category_type="FOOD")
        db.add(cat)
        db.flush()
        prod = Product(restaurant_id=rest.id, branch_id=branch.id, category_id=cat.id, name="Grilled Chicken", product_type="FOOD")
        db.add(prod)
        db.flush()
        menu = Menu(
            restaurant_id=rest.id,
            branch_id=branch.id,
            name="Dine-In Standard",
            is_base_menu=True,
            apply_service_charge=True,
        )
        db.add(menu)
        db.flush()
        db.add(MenuItem(menu_id=menu.id, product_id=prod.id, price=Decimal("1500.00"), available=True))

        db.commit()
        print(f"Seeded E2E database at {DB_PATH}")
    finally:
        db.close()


if __name__ == "__main__":
    main()
