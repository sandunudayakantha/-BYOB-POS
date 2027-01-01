# Permission area string constants
DASHBOARD_VIEW = "dashboard.view"
POS_ACCESS = "pos.access"
POS_APPROVE_OTP = "pos.approve_otp"
FINANCE_MANAGE = "finance.manage"
BOOKINGS_MANAGE = "bookings.manage"
INVENTORY_MANAGE = "inventory.manage"
RESTAURANT_MANAGE = "restaurant.manage"
BRANCH_MANAGE = "branch.manage"
MENU_MANAGE = "menu.manage"
PRODUCT_MANAGE = "product.manage"
CATEGORY_MANAGE = "category.manage"
QR_MANAGE = "qr.manage"
FEATURED_MANAGE = "featured.manage"
PRINT_ROUTING_MANAGE = "print_routing.manage"
HRM_MANAGE = "hrm.manage"
USERS_MANAGE = "users.manage"
CAMPAIGNS_MANAGE = "campaigns.manage"
SYSTEM_SETTINGS = "system.settings"

ALL_PERMISSION_AREAS: frozenset[str] = frozenset({
    DASHBOARD_VIEW,
    POS_ACCESS,
    POS_APPROVE_OTP,
    FINANCE_MANAGE,
    BOOKINGS_MANAGE,
    INVENTORY_MANAGE,
    RESTAURANT_MANAGE,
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
    SYSTEM_SETTINGS,
})

TENANT_PERMISSION_AREAS: frozenset[str] = ALL_PERMISSION_AREAS - frozenset({SYSTEM_SETTINGS})
