package com.byob.pos.core.network

import com.google.gson.annotations.SerializedName
import retrofit2.http.Body
import retrofit2.http.GET
import retrofit2.http.PATCH
import retrofit2.http.POST
import retrofit2.http.Path
import retrofit2.http.Query

data class ApiEnvelope<T>(
    val success: Boolean = true,
    val message: String? = null,
    val data: T? = null
)

data class PaginatedDataDto<T>(
    val items: List<T> = emptyList(),
    val total: Int = 0,
    val skip: Int = 0,
    val limit: Int = 20
)

// Auth DTOs
data class LoginRequestDto(
    val email: String,
    val password: String
)

data class RefreshRequestDto(
    @SerializedName("refresh_token") val refreshToken: String
)

data class UserDto(
    val id: Int,
    val name: String,
    val email: String,
    val role: String,
    @SerializedName("restaurant_id") val restaurantId: Int? = null,
    @SerializedName("branch_ids") val branchIds: List<Int>? = null,
    @SerializedName("branch_names") val branchNames: List<String>? = null,
    val permissions: List<String>? = null
)

data class LoginResponseDto(
    @SerializedName("access_token") val accessToken: String,
    @SerializedName("refresh_token") val refreshToken: String? = null,
    val user: UserDto? = null
)

data class BranchDto(
    val id: Int,
    val name: String,
    val address: String? = "",
    val phone: String? = "",
    @SerializedName("service_charge_percent") val serviceChargePercent: Double = 0.0
)

// POS Catalog DTOs
data class PosMenuDto(
    val id: Int,
    val name: String,
    @SerializedName("is_base_menu") val isBaseMenu: Boolean = false,
    @SerializedName("apply_service_charge") val applyServiceCharge: Boolean = true
)

data class PosCategoryDto(
    val id: Int,
    val name: String,
    @SerializedName("category_type") val categoryType: String = "BOTH",
    @SerializedName("print_stations") val printStations: List<String> = emptyList()
)

data class PrintStationDto(
    val id: Int,
    val code: String,
    val name: String,
    val description: String? = ""
)

data class ModifierOptionDto(
    val id: Int,
    @SerializedName("modifier_group_id") val modifierGroupId: Int = 0,
    val name: String,
    @SerializedName("price_delta") val priceDelta: Double = 0.0,
    @SerializedName("is_active") val isActive: Boolean = true
)

data class ModifierGroupDto(
    val id: Int,
    val name: String,
    @SerializedName("selection_type") val selectionType: String = "MULTIPLE",
    @SerializedName("min_select") val minSelect: Int = 0,
    @SerializedName("max_select") val maxSelect: Int? = null,
    val options: List<ModifierOptionDto> = emptyList()
)

data class PosProductDto(
    @SerializedName("menu_item_id") val menuItemId: Int,
    @SerializedName("product_id") val productId: Int,
    val name: String,
    @SerializedName("product_type") val productType: String = "FOOD",
    @SerializedName("category_id") val categoryId: Int = 0,
    @SerializedName("category_name") val categoryName: String = "",
    val price: Double = 0.0,
    val image: String? = "",
    @SerializedName("resolved_print_stations") val resolvedPrintStations: List<String> = emptyList(),
    @SerializedName("modifier_groups") val modifierGroups: List<ModifierGroupDto> = emptyList()
)

data class PosCatalogDto(
    val menus: List<PosMenuDto> = emptyList(),
    @SerializedName("active_menu_id") val activeMenuId: Int? = null,
    val categories: List<PosCategoryDto> = emptyList(),
    @SerializedName("print_stations") val printStations: List<PrintStationDto> = emptyList(),
    @SerializedName("service_charge_percent") val serviceChargePercent: Double = 0.0,
    val items: List<PosProductDto> = emptyList()
)

// Customer DTOs
data class CustomerCreateDto(
    @SerializedName("branch_id") val branchId: Int? = null,
    val name: String,
    val phone: String,
    val notes: String = "",
    @SerializedName("sms_opt_in") val smsOptIn: Boolean = true
)

data class CustomerDto(
    val id: Int,
    val name: String,
    val phone: String,
    val notes: String? = "",
    @SerializedName("sms_opt_in") val smsOptIn: Boolean = true
)

// Discount OTP DTOs
data class DiscountApproverDto(
    val id: Int,
    val name: String,
    val role: String,
    @SerializedName("masked_phone") val maskedPhone: String,
    @SerializedName("config_id") val configId: Int? = null,
    @SerializedName("source_type") val sourceType: String? = "ROLE"
)

data class DiscountOtpRequestDto(
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("approver_user_id") val approverUserId: Int? = null,
    @SerializedName("approver_config_id") val approverConfigId: Int? = null,
    @SerializedName("discount_type") val discountType: String,
    @SerializedName("discount_value") val discountValue: Double,
    val reason: String = ""
)

data class DiscountOtpSessionDto(
    @SerializedName("approval_id") val approvalId: Int,
    @SerializedName("approver_name") val approverName: String,
    @SerializedName("masked_phone") val maskedPhone: String,
    @SerializedName("expires_at") val expiresAt: String
)

data class DiscountOtpVerifyDto(
    @SerializedName("approval_id") val approvalId: Int,
    @SerializedName("otp_code") val otpCode: String
)

data class DiscountVerifyResponseDto(
    @SerializedName("approval_id") val approvalId: Int,
    val status: String,
    @SerializedName("discount_type") val discountType: String,
    @SerializedName("discount_value") val discountValue: Double,
    @SerializedName("approved_by_id") val approvedById: Int? = null,
    @SerializedName("approved_by_name") val approvedByName: String
)

// Order DTOs
data class PosOrderItemModifierInputDto(
    @SerializedName("modifier_option_id") val modifierOptionId: Int,
    val quantity: Int = 1
)

data class PosOrderItemInputDto(
    @SerializedName("product_id") val productId: Int,
    val quantity: Int,
    val notes: String = "",
    val modifiers: List<PosOrderItemModifierInputDto> = emptyList()
)

data class PosVoidOrderRequestDto(
    val reason: String,
    @SerializedName("approval_id") val approvalId: Int? = null
)

data class PosHoldOrderRequestDto(
    @SerializedName("order_id") val orderId: Int? = null,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("menu_id") val menuId: Int,
    @SerializedName("customer_id") val customerId: Int? = null,
    @SerializedName("table_label") val tableLabel: String = "",
    @SerializedName("business_date") val businessDate: String? = null,
    @SerializedName("apply_service_charge") val applyServiceCharge: Boolean? = null,
    @SerializedName("reduction_approval_id") val reductionApprovalId: Int? = null,
    @SerializedName("reduction_reason") val reductionReason: String = "",
    val notes: String = "",
    val items: List<PosOrderItemInputDto>
)

data class PosCheckoutRequestDto(
    @SerializedName("order_id") val orderId: Int? = null,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("menu_id") val menuId: Int,
    @SerializedName("customer_id") val customerId: Int? = null,
    @SerializedName("table_label") val tableLabel: String = "",
    @SerializedName("payment_method") val paymentMethod: String = "CASH",
    @SerializedName("discount_approval_id") val discountApprovalId: Int? = null,
    @SerializedName("reduction_approval_id") val reductionApprovalId: Int? = null,
    @SerializedName("reduction_reason") val reductionReason: String = "",
    @SerializedName("idempotency_key") val idempotencyKey: String,
    @SerializedName("business_date") val businessDate: String? = null,
    @SerializedName("apply_service_charge") val applyServiceCharge: Boolean? = null,
    val notes: String = "",
    val items: List<PosOrderItemInputDto>
)

data class PosOrderItemModifierDto(
    val id: Int = 0,
    @SerializedName("modifier_option_id") val modifierOptionId: Int? = null,
    @SerializedName("modifier_group_name") val modifierGroupName: String = "",
    @SerializedName("modifier_name") val modifierName: String = "",
    @SerializedName("unit_price") val unitPrice: Double = 0.0,
    val quantity: Int = 1
)

data class PosOrderItemDto(
    val id: Int,
    @SerializedName("product_id") val productId: Int,
    @SerializedName("product_name") val productName: String,
    @SerializedName("product_type") val productType: String,
    @SerializedName("print_station") val printStation: String = "",
    @SerializedName("unit_price") val unitPrice: Double,
    val quantity: Int,
    @SerializedName("printed_quantity") val printedQuantity: Int,
    @SerializedName("pending_print_quantity") val pendingPrintQuantity: Int,
    val notes: String? = "",
    val modifiers: List<PosOrderItemModifierDto> = emptyList()
)

data class PosOrderDto(
    val id: Int,
    @SerializedName("order_number") val orderNumber: String,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("menu_id") val menuId: Int? = null,
    @SerializedName("customer_id") val customerId: Int? = null,
    @SerializedName("customer_name") val customerName: String? = null,
    @SerializedName("customer_phone") val customerPhone: String? = null,
    @SerializedName("table_label") val tableLabel: String? = "",
    val status: String,
    val subtotal: Double,
    @SerializedName("discount_type") val discountType: String? = null,
    @SerializedName("discount_value") val discountValue: Double = 0.0,
    @SerializedName("discount_amount") val discountAmount: Double = 0.0,
    @SerializedName("discount_reason") val discountReason: String? = null,
    @SerializedName("service_charge_percent") val serviceChargePercent: Double = 0.0,
    @SerializedName("service_charge_amount") val serviceChargeAmount: Double = 0.0,
    @SerializedName("total_amount") val totalAmount: Double,
    @SerializedName("payment_method") val paymentMethod: String? = null,
    val notes: String? = "",
    @SerializedName("paid_at") val paidAt: String? = null,
    @SerializedName("created_at") val createdAt: String = "",
    val items: List<PosOrderItemDto> = emptyList()
)

data class PosSalesSummaryDto(
    @SerializedName("date_from") val dateFrom: String,
    @SerializedName("date_to") val dateTo: String,
    @SerializedName("total_orders") val totalOrders: Int,
    @SerializedName("held_orders") val heldOrders: Int,
    @SerializedName("gross_sales") val grossSales: Double,
    @SerializedName("total_discounts") val totalDiscounts: Double,
    @SerializedName("net_sales") val netSales: Double,
    @SerializedName("cash_sales") val cashSales: Double,
    @SerializedName("card_sales") val cardSales: Double,
    @SerializedName("food_sales") val foodSales: Double,
    @SerializedName("beverage_sales") val beverageSales: Double,
    val orders: List<PosOrderDto> = emptyList()
)

data class VenueSpaceDto(
    val id: Int,
    @SerializedName("restaurant_id") val restaurantId: Int,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("parent_id") val parentId: Int? = null,
    @SerializedName("parent_name") val parentName: String? = null,
    val breadcrumb: String? = null,
    val name: String,
    @SerializedName("space_type") val spaceType: String,
    val capacity: Int,
    val condition: String,
    val features: List<String> = emptyList(),
    val images: List<String> = emptyList(),
    @SerializedName("minimum_spend") val minimumSpend: Double = 0.0,
    val description: String = "",
    @SerializedName("is_active") val isActive: Boolean = true
)

data class VenueBookingDto(
    val id: Int,
    @SerializedName("booking_code") val bookingCode: String,
    @SerializedName("restaurant_id") val restaurantId: Int,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("space_id") val spaceId: Int,
    @SerializedName("space_name") val spaceName: String,
    @SerializedName("space_type") val spaceType: String,
    @SerializedName("space_capacity") val spaceCapacity: Int,
    @SerializedName("space_condition") val spaceCondition: String,
    @SerializedName("space_features") val spaceFeatures: List<String> = emptyList(),
    @SerializedName("customer_id") val customerId: Int? = null,
    @SerializedName("customer_name") val customerName: String,
    @SerializedName("customer_phone") val customerPhone: String,
    @SerializedName("guest_count") val guestCount: Int,
    @SerializedName("booking_date") val bookingDate: String,
    @SerializedName("start_time") val startTime: String,
    @SerializedName("end_time") val endTime: String,
    val status: String,
    @SerializedName("advance_paid") val advancePaid: Double = 0.0,
    @SerializedName("advance_payment_method") val advancePaymentMethod: String? = null,
    val notes: String = "",
    @SerializedName("created_by_name") val createdByName: String? = null,
    @SerializedName("created_at") val createdAt: String = ""
)

data class SpaceAvailabilityDto(
    val space: VenueSpaceDto,
    @SerializedName("is_available") val isAvailable: Boolean,
    @SerializedName("conflicting_bookings") val conflictingBookings: List<VenueBookingDto> = emptyList()
)

data class VenueBookingCreateDto(
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("space_id") val spaceId: Int,
    @SerializedName("customer_name") val customerName: String,
    @SerializedName("customer_phone") val customerPhone: String,
    @SerializedName("guest_count") val guestCount: Int,
    @SerializedName("booking_date") val bookingDate: String,
    @SerializedName("start_time") val startTime: String,
    @SerializedName("end_time") val endTime: String,
    @SerializedName("advance_paid") val advancePaid: Double = 0.0,
    @SerializedName("advance_payment_method") val advancePaymentMethod: String = "CASH",
    val notes: String = ""
)

data class VenueBookingUpdateDto(
    val status: String
)

data class BusinessDayDto(
    val id: Int,
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("business_date") val businessDate: String,
    val status: String,
    @SerializedName("opened_at") val openedAt: String,
    @SerializedName("opening_cash") val openingCash: Double = 0.0,
    @SerializedName("closed_at") val closedAt: String? = null,
    @SerializedName("expected_cash") val expectedCash: Double = 0.0,
    @SerializedName("actual_cash") val actualCash: Double? = null,
    @SerializedName("cash_variance") val cashVariance: Double? = null,
    @SerializedName("closing_notes") val closingNotes: String = ""
)

data class BusinessDayOpenDto(
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("business_date") val businessDate: String? = null,
    @SerializedName("opening_cash") val openingCash: Double = 0.0
)

data class BusinessDayCloseDto(
    @SerializedName("branch_id") val branchId: Int,
    @SerializedName("actual_cash") val actualCash: Double? = null,
    @SerializedName("closing_notes") val closingNotes: String = "",
    @SerializedName("force_close") val forceClose: Boolean = false
)

data class BusinessDayEodSummaryDto(
    @SerializedName("business_day") val businessDay: BusinessDayDto,
    @SerializedName("total_orders") val totalOrders: Int,
    @SerializedName("held_orders") val heldOrders: Int,
    @SerializedName("gross_sales") val grossSales: Double,
    @SerializedName("total_discounts") val totalDiscounts: Double,
    @SerializedName("service_charge_total") val serviceChargeTotal: Double,
    @SerializedName("net_sales") val netSales: Double,
    @SerializedName("cash_sales") val cashSales: Double,
    @SerializedName("card_sales") val cardSales: Double,
    @SerializedName("split_sales") val splitSales: Double,
    @SerializedName("expected_cash") val expectedCash: Double,
    @SerializedName("actual_cash") val actualCash: Double? = null,
    @SerializedName("cash_variance") val cashVariance: Double? = null
)

interface PosApiService {
    @POST("auth/login")
    suspend fun login(@Body request: LoginRequestDto): ApiEnvelope<LoginResponseDto>

    @POST("auth/logout")
    suspend fun logout(): ApiEnvelope<Map<String, String>>

    @GET("auth/me")
    suspend fun getMe(): ApiEnvelope<UserDto>

    @GET("branches")
    suspend fun getBranches(): ApiEnvelope<PaginatedDataDto<BranchDto>>

    @GET("pos/catalog")
    suspend fun getPosCatalog(
        @Query("branchId") branchId: Int,
        @Query("menuId") menuId: Int? = null
    ): ApiEnvelope<PosCatalogDto>

    @GET("pos/customers")
    suspend fun getCustomers(@Query("search") search: String? = null): ApiEnvelope<List<CustomerDto>>

    @POST("pos/customers")
    suspend fun createCustomer(@Body request: CustomerCreateDto): ApiEnvelope<CustomerDto>

    @GET("pos/discount-approvers")
    suspend fun getDiscountApprovers(
        @Query("branchId") branchId: Int,
        @Query("action") action: String? = null
    ): ApiEnvelope<List<DiscountApproverDto>>

    @POST("pos/discounts/request-otp")
    suspend fun requestDiscountOtp(@Body request: DiscountOtpRequestDto): ApiEnvelope<DiscountOtpSessionDto>

    @POST("pos/discounts/verify-otp")
    suspend fun verifyDiscountOtp(@Body request: DiscountOtpVerifyDto): ApiEnvelope<DiscountVerifyResponseDto>

    @POST("pos/orders/hold")
    suspend fun holdOrder(@Body request: PosHoldOrderRequestDto): ApiEnvelope<PosOrderDto>

    @GET("pos/orders/held")
    suspend fun getHeldOrders(@Query("branchId") branchId: Int): ApiEnvelope<List<PosOrderDto>>

    @POST("pos/orders/{orderId}/mark-printed")
    suspend fun markOrderPrinted(@Path("orderId") orderId: Int): ApiEnvelope<PosOrderDto>

    @POST("pos/orders/{orderId}/void")
    suspend fun voidOrder(
        @Path("orderId") orderId: Int,
        @Body request: PosVoidOrderRequestDto
    ): ApiEnvelope<PosOrderDto>

    @POST("pos/orders/checkout")
    suspend fun checkoutOrder(@Body request: PosCheckoutRequestDto): ApiEnvelope<PosOrderDto>

    @GET("pos/sales")
    suspend fun getSalesSummary(
        @Query("branchId") branchId: Int,
        @Query("dateFrom") dateFrom: String? = null,
        @Query("dateTo") dateTo: String? = null
    ): ApiEnvelope<PosSalesSummaryDto>

    @GET("bookings/availability")
    suspend fun getBookingAvailability(
        @Query("bookingDate") bookingDate: String,
        @Query("startTime") startTime: String? = null,
        @Query("endTime") endTime: String? = null,
        @Query("branchId") branchId: Int? = null
    ): ApiEnvelope<List<SpaceAvailabilityDto>>

    @GET("bookings")
    suspend fun getBookings(
        @Query("branchId") branchId: Int? = null,
        @Query("bookingDate") bookingDate: String? = null,
        @Query("search") search: String? = null
    ): ApiEnvelope<List<VenueBookingDto>>

    @POST("bookings")
    suspend fun createBooking(@Body request: VenueBookingCreateDto): ApiEnvelope<VenueBookingDto>

    @PATCH("bookings/{bookingId}")
    suspend fun updateBookingStatus(
        @Path("bookingId") bookingId: Int,
        @Body request: VenueBookingUpdateDto
    ): ApiEnvelope<VenueBookingDto>

    @GET("pos/business-day/current")
    suspend fun getCurrentBusinessDay(@Query("branchId") branchId: Int): ApiEnvelope<BusinessDayDto?>

    @POST("pos/business-day/open")
    suspend fun openBusinessDay(@Body request: BusinessDayOpenDto): ApiEnvelope<BusinessDayDto>

    @POST("pos/business-day/close")
    suspend fun closeBusinessDay(@Body request: BusinessDayCloseDto): ApiEnvelope<BusinessDayEodSummaryDto>
}
