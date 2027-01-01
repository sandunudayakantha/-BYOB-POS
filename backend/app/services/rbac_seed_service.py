import logging
from sqlalchemy.orm import Session
from app.api.permissions import (
    ALL_PERMISSION_AREAS,
    BOOKINGS_MANAGE,
    BRANCH_MANAGE,
    CATEGORY_MANAGE,
    DASHBOARD_VIEW,
    FEATURED_MANAGE,
    FINANCE_MANAGE,
    HRM_MANAGE,
    INVENTORY_MANAGE,
    MENU_MANAGE,
    POS_ACCESS,
    POS_APPROVE_OTP,
    PRINT_ROUTING_MANAGE,
    PRODUCT_MANAGE,
    QR_MANAGE,
    RESTAURANT_MANAGE,
    TENANT_PERMISSION_AREAS,
    CAMPAIGNS_MANAGE,
    USERS_MANAGE,
)
from app.models.rbac import Permission, Role, RolePermission
from app.repositories.base import BaseRepository

logger = logging.getLogger(__name__)

DEFAULT_ROLE_PERMISSIONS: dict[str, list[str]] = {
    "SUPER_ADMIN": list(ALL_PERMISSION_AREAS),
    "RESTAURANT_OWNER": list(TENANT_PERMISSION_AREAS),
    "BRANCH_MANAGER": [
        DASHBOARD_VIEW,
        POS_ACCESS,
        POS_APPROVE_OTP,
        FINANCE_MANAGE,
        BOOKINGS_MANAGE,
        INVENTORY_MANAGE,
        BRANCH_MANAGE,
        MENU_MANAGE,
        PRODUCT_MANAGE,
        CATEGORY_MANAGE,
        QR_MANAGE,
        FEATURED_MANAGE,
        PRINT_ROUTING_MANAGE,
        HRM_MANAGE,
        USERS_MANAGE,
        CAMPAIGNS_MANAGE,
    ],
    "STAFF": [
        DASHBOARD_VIEW,
        POS_ACCESS,
        BOOKINGS_MANAGE,
    ],
}


def sync_rbac_seed(db: Session) -> None:
    role_repo = BaseRepository(Role)
    perm_repo = BaseRepository(Permission)
    try:
        # 1. Seed all permissions
        perm_map: dict[str, Permission] = {}
        for area in sorted(ALL_PERMISSION_AREAS):
            perm = db.query(Permission).filter(Permission.area == area).first()
            if not perm:
                human_name = area.replace(".", " ").replace("_", " ").title()
                perm = perm_repo.create(
                    db,
                    {
                        "area": area,
                        "name": human_name,
                        "description": f"Permission for {human_name}",
                    },
                )
            perm_map[area] = perm

        # 2. Seed system roles and role_permissions
        for r_name, perm_areas in DEFAULT_ROLE_PERMISSIONS.items():
            role = (
                db.query(Role)
                .filter(Role.name == r_name, Role.restaurant_id.is_(None))
                .first()
            )
            if not role:
                role = role_repo.create(
                    db, {"name": r_name, "description": f"{r_name} system role", "restaurant_id": None}
                )

            for area in perm_areas:
                target_perm = perm_map.get(area)
                if not target_perm:
                    continue
                existing_link = (
                    db.query(RolePermission)
                    .filter(
                        RolePermission.role_id == role.id,
                        RolePermission.permission_id == target_perm.id,
                        RolePermission.is_deleted.is_(False),
                    )
                    .first()
                )
                if not existing_link:
                    db.add(RolePermission(role_id=role.id, permission_id=target_perm.id))

        db.commit()
        logger.info("rbac_seed_completed")
    except Exception as e:
        db.rollback()
        logger.warning(f"rbac_seed_skipped_or_failed: {e}")
