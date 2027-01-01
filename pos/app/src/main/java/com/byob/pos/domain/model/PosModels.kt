package com.byob.pos.domain.model

data class AuthUser(
    val id: Int,
    val name: String,
    val email: String,
    val role: String,
    val restaurantId: Int?,
    val branchIds: List<Int> = emptyList(),
    val branchNames: List<String> = emptyList(),
    val permissions: List<String> = emptyList()
)

data class Branch(
    val id: Int,
    val name: String,
    val address: String = "",
    val phone: String = "",
    val serviceChargePercent: Double = 0.0
)

data class PosMenuInfo(
    val id: Int,
    val name: String,
    val isBaseMenu: Boolean,
    val applyServiceCharge: Boolean = true
)

data class PosCategory(
    val id: Int,
    val name: String,
    val categoryType: String,
    val printStations: List<String>
)

data class PrintStation(
    val id: Int,
    val code: String,
    val name: String,
    val description: String = ""
)

data class ModifierOption(
    val id: Int,
    val modifierGroupId: Int,
    val name: String,
    val priceDelta: Double = 0.0,
    val isActive: Boolean = true
)

data class ModifierGroup(
    val id: Int,
    val name: String,
    val selectionType: String = "MULTIPLE", // SINGLE | MULTIPLE
    val minSelect: Int = 0,
    val maxSelect: Int? = null,
    val options: List<ModifierOption> = emptyList()
)

data class SelectedModifier(
    val optionId: Int,
    val groupName: String,
    val name: String,
    val priceDelta: Double,
    val quantity: Int = 1
)

data class PosProduct(
    val menuItemId: Int,
    val productId: Int,
    val name: String,
    val productType: String, // FOOD | BEVERAGE
    val categoryId: Int,
    val categoryName: String,
    val price: Double,
    val image: String = "",
    val resolvedPrintStations: List<String> = emptyList(),
    val modifierGroups: List<ModifierGroup> = emptyList()
) {
    @Suppress("UNNECESSARY_SAFE_CALL")
    val safeModifierGroups: List<ModifierGroup>
        get() = (modifierGroups as List<ModifierGroup>?).orEmpty()
}

data class PosCatalog(
    val branchId: Int,
    val branchName: String,
    val menus: List<PosMenuInfo>,
    val activeMenuId: Int?,
    val categories: List<PosCategory>,
    val printStations: List<PrintStation>,
    val serviceChargePercent: Double = 0.0,
    val items: List<PosProduct>
)

data class CartItem(
    val product: PosProduct,
    val quantity: Int,
    val printedQuantity: Int = 0,
    val notes: String = "",
    val modifiers: List<SelectedModifier> = emptyList()
) {
    @Suppress("UNNECESSARY_SAFE_CALL")
    val safeModifiers: List<SelectedModifier>
        get() = (modifiers as List<SelectedModifier>?).orEmpty()

    val modifierTotalPerUnit: Double get() = safeModifiers.sumOf { it.priceDelta * it.quantity }
    val unitPriceWithModifiers: Double get() = product.price + modifierTotalPerUnit
    val lineTotal: Double get() = unitPriceWithModifiers * quantity
    val pendingPrintQuantity: Int get() = (quantity - printedQuantity).coerceAtLeast(0)
    val lineKey: String
        get() {
            val list = safeModifiers
            val safeNote = (notes as String?).orEmpty().trim()
            val modPart = if (list.isEmpty()) "" else list
                .sortedWith(compareBy({ it.optionId }, { it.quantity }))
                .joinToString(",") { "${it.optionId}:${it.quantity}" }
            return if (modPart.isEmpty() && safeNote.isEmpty()) {
                "${product.productId}"
            } else {
                "${product.productId}|$modPart|$safeNote"
            }
        }
}

data class Customer(
    val id: Int,
    val name: String,
    val phone: String,
    val notes: String = "",
    val smsOptIn: Boolean = true
)

data class DiscountApprover(
    val id: Int,
    val name: String,
    val role: String,
    val maskedPhone: String
)

data class DiscountOtpSession(
    val approvalId: Int,
    val approverName: String,
    val maskedPhone: String,
    val expiresAt: String
)

data class DiscountApproval(
    val approvalId: Int,
    val discountType: String, // PERCENT | FIXED
    val discountValue: Double,
    val approvedById: Int,
    val approvedByName: String
)

data class PosOrderItemModifier(
    val id: Int = 0,
    val modifierOptionId: Int? = null,
    val modifierGroupName: String = "",
    val modifierName: String = "",
    val unitPrice: Double = 0.0,
    val quantity: Int = 1
)

data class PosOrderItem(
    val id: Int,
    val productId: Int,
    val productName: String,
    val productType: String,
    val printStation: String,
    val unitPrice: Double,
    val quantity: Int,
    val printedQuantity: Int,
    val pendingPrintQuantity: Int,
    val notes: String = "",
    val modifiers: List<PosOrderItemModifier> = emptyList()
) {
    @Suppress("UNNECESSARY_SAFE_CALL")
    val safeModifiers: List<PosOrderItemModifier>
        get() = (modifiers as List<PosOrderItemModifier>?).orEmpty()

    val printStationsList: List<String>
        get() = printStation.split(",").map { it.trim() }.filter { it.isNotEmpty() }
}

data class PosOrder(
    val id: Int,
    val orderNumber: String,
    val branchId: Int,
    val menuId: Int?,
    val customerId: Int?,
    val customerName: String?,
    val customerPhone: String?,
    val tableLabel: String,
    val status: String,
    val subtotal: Double,
    val discountType: String?,
    val discountValue: Double,
    val discountAmount: Double,
    val discountReason: String?,
    val serviceChargePercent: Double = 0.0,
    val serviceChargeAmount: Double = 0.0,
    val totalAmount: Double,
    val paymentMethod: String?,
    val notes: String,
    val paidAt: String?,
    val createdAt: String,
    val items: List<PosOrderItem>
)

data class SalesSummary(
    val dateFrom: String,
    val dateTo: String,
    val totalOrders: Int,
    val heldOrders: Int,
    val grossSales: Double,
    val totalDiscounts: Double,
    val netSales: Double,
    val cashSales: Double,
    val cardSales: Double,
    val foodSales: Double,
    val beverageSales: Double,
    val orders: List<PosOrder>
)

data class VenueSpace(
    val id: Int,
    val branchId: Int,
    val parentId: Int? = null,
    val parentName: String? = null,
    val breadcrumb: String = "",
    val name: String,
    val spaceType: String,
    val capacity: Int,
    val condition: String,
    val features: List<String>,
    val minimumSpend: Double,
    val description: String,
    val isActive: Boolean
)

data class VenueBooking(
    val id: Int,
    val bookingCode: String,
    val branchId: Int,
    val spaceId: Int,
    val spaceName: String,
    val spaceType: String,
    val spaceCapacity: Int,
    val spaceCondition: String,
    val spaceFeatures: List<String>,
    val customerName: String,
    val customerPhone: String,
    val guestCount: Int,
    val bookingDate: String,
    val startTime: String,
    val endTime: String,
    val status: String,
    val advancePaid: Double,
    val advancePaymentMethod: String?,
    val notes: String,
    val createdByName: String?
)

data class SpaceAvailability(
    val space: VenueSpace,
    val isAvailable: Boolean,
    val conflictingBookings: List<VenueBooking>
)
