from app.models.booking import VenueBooking, VenueSpace, VenueSpaceOption
from app.models.branch import Branch
from app.models.campaign import RestaurantSmsSettings, SmsCampaign, SmsCampaignRecipient
from app.models.category import Category
from app.models.enums import (
    GeneralStatus,
    InventoryItemType,
    InventoryTransactionType,
    PrepBatchStatus,
    UOMType,
    UserRole,
    UserStatus,
)
from app.models.featured import FeaturedSection, FeaturedSectionProduct
from app.models.finance import FinanceCategory, FinanceEntry
from app.models.hrm import HrmHolidayType, HrmRolePolicy, HrmRosterEntry, HrmShift
from app.models.inventory import (
    BarDispenseRule,
    InventoryItem,
    InventoryTransaction,
    KitchenPrepBatch,
    KitchenPrepDefinition,
    ProductRecipeItem,
    Supplier,
    UnitOfMeasure,
)
from app.models.menu import Menu, MenuItem
from app.models.mixins import IntegerPrimaryKeyMixin, SoftDeleteMixin, TimestampMixin
from app.models.modifier import (
    ModifierGroup,
    ModifierOption,
    PosOrderItemModifier,
    ProductModifierGroup,
)
from app.models.pos import (
    Customer,
    DiscountApprovalRequest,
    PosOrder,
    PosOrderItem,
    PosOtpApproverConfig,
    PrintStation,
)
from app.models.product import Product
from app.models.qr import QRCode
from app.models.rbac import Permission, Role, RolePermission
from app.models.restaurant import Restaurant
from app.models.user import RefreshToken, User

__all__ = [
    "IntegerPrimaryKeyMixin",
    "TimestampMixin",
    "SoftDeleteMixin",
    "UserRole",
    "UserStatus",
    "GeneralStatus",
    "UOMType",
    "InventoryItemType",
    "PrepBatchStatus",
    "InventoryTransactionType",
    "Role",
    "Permission",
    "RolePermission",
    "User",
    "RefreshToken",
    "Restaurant",
    "Branch",
    "RestaurantSmsSettings",
    "SmsCampaign",
    "SmsCampaignRecipient",
    "VenueSpace",
    "VenueBooking",
    "VenueSpaceOption",
    "Category",
    "Product",
    "ModifierGroup",
    "ModifierOption",
    "ProductModifierGroup",
    "PosOrderItemModifier",
    "Menu",
    "MenuItem",
    "Customer",
    "PrintStation",
    "PosOrder",
    "PosOrderItem",
    "PosOtpApproverConfig",
    "DiscountApprovalRequest",
    "QRCode",
    "FeaturedSection",
    "FeaturedSectionProduct",
    "FinanceCategory",
    "FinanceEntry",
    "Supplier",
    "UnitOfMeasure",
    "InventoryItem",
    "BarDispenseRule",
    "KitchenPrepDefinition",
    "KitchenPrepBatch",
    "ProductRecipeItem",
    "InventoryTransaction",
]

from app.audit.recorder import register_invoice_audit  # noqa: E402
register_invoice_audit()  # MUST be last
