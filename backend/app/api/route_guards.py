from fastapi import Depends
from sqlalchemy.orm import Session
from app.api.deps import (
    _check_user_permission,
    get_current_user,
    get_db,
    require_any_permission,
    require_exact_permission,
)
from app.api.permissions import (
    BOOKINGS_MANAGE,
    BRANCH_MANAGE,
    CAMPAIGNS_MANAGE,
    CATEGORY_MANAGE,
    DASHBOARD_VIEW,
    FEATURED_MANAGE,
    FINANCE_MANAGE,
    INVENTORY_MANAGE,
    MENU_MANAGE,
    POS_ACCESS,
    PRODUCT_MANAGE,
    QR_MANAGE,
    RESTAURANT_MANAGE,
    SYSTEM_SETTINGS,
    USERS_MANAGE,
)
from app.core.exceptions import AuthorizationException
from app.models.user import User

require_dashboard_view = require_exact_permission(DASHBOARD_VIEW)
require_finance_manage = require_exact_permission(FINANCE_MANAGE)
require_inventory_manage = require_exact_permission(INVENTORY_MANAGE)
require_restaurant_manage = require_exact_permission(RESTAURANT_MANAGE)
require_branch_manage = require_exact_permission(BRANCH_MANAGE)
require_menu_manage = require_exact_permission(MENU_MANAGE)
require_product_manage = require_exact_permission(PRODUCT_MANAGE)
require_category_manage = require_exact_permission(CATEGORY_MANAGE)
require_qr_manage = require_exact_permission(QR_MANAGE)
require_featured_manage = require_exact_permission(FEATURED_MANAGE)
require_users_manage = require_exact_permission(USERS_MANAGE)
require_campaigns_manage = require_exact_permission(CAMPAIGNS_MANAGE)
require_system_settings = require_exact_permission(SYSTEM_SETTINGS)


def require_booking_access(
    db: Session = Depends(get_db),
    user: User = Depends(get_current_user),
) -> User:
    if _check_user_permission(db, user, BOOKINGS_MANAGE) or _check_user_permission(
        db, user, POS_ACCESS
    ):
        return user
    if user.role in ("POS_USER", "BRANCH_MANAGER", "STAFF") and user.role_id is None:
        from app.models.rbac import Role

        has_seeded_role = (
            db.query(Role.id)
            .filter(Role.name == user.role, Role.is_deleted.is_(False))
            .first()
            is not None
        )
        if not has_seeded_role:
            return user
    raise AuthorizationException("Missing required booking or POS permissions")
