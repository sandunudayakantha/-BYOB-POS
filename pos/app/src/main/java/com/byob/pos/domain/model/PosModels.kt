package com.byob.pos.domain.model

data class AuthUser(
    val id: Int,
    val name: String,
    val email: String,
    val role: String,
    val restaurantId: Int?
)

data class Branch(
    val id: Int,
    val name: String,
    val address: String = "",
    val phone: String = ""
)

data class PosMenuInfo(
    val id: Int,
    val name: String,
    val isBaseMenu: Boolean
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

data class PosProduct(
    val menuItemId: Int,
    val productId: Int,
    val name: String,
    val productType: String, // FOOD | BEVERAGE
    val categoryId: Int,
    val categoryName: String,
    val price: Double,
    val image: String = "",
    val resolvedPrintStations: List<String> = emptyList()
)

data class PosCatalog(
    val branchId: Int,
    val branchName: String,
    val menus: List<PosMenuInfo>,
    val activeMenuId: Int?,
    val categories: List<PosCategory>,
    val printStations: List<PrintStation>,
    val items: List<PosProduct>
)

data class CartItem(
    val product: PosProduct,
    val quantity: Int,
    val printedQuantity: Int = 0,
    val notes: String = ""
) {
    val lineTotal: Double get() = product.price * quantity
    val pendingPrintQuantity: Int get() = (quantity - printedQuantity).coerceAtLeast(0)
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
    val notes: String = ""
) {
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
