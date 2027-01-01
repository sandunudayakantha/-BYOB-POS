package com.byob.pos.data.repository

import com.byob.pos.core.local.PosLocalDb
import com.byob.pos.core.network.ApiClient
import com.byob.pos.core.network.BusinessDayCloseDto
import com.byob.pos.core.network.BusinessDayDto
import com.byob.pos.core.network.BusinessDayEodSummaryDto
import com.byob.pos.core.network.BusinessDayOpenDto
import com.byob.pos.core.network.CustomerCreateDto
import com.byob.pos.core.network.DiscountOtpRequestDto
import com.byob.pos.core.network.DiscountOtpVerifyDto
import com.byob.pos.core.network.LoginRequestDto
import com.byob.pos.core.network.PosCheckoutRequestDto
import com.byob.pos.core.network.PosHoldOrderRequestDto
import com.byob.pos.core.network.PosVoidOrderRequestDto
import com.byob.pos.core.network.PosOrderDto
import com.byob.pos.core.network.PosOrderItemInputDto
import com.byob.pos.core.network.PosOrderItemModifierInputDto
import com.byob.pos.core.network.VenueBookingCreateDto
import com.byob.pos.core.network.VenueBookingDto
import com.byob.pos.core.network.VenueBookingUpdateDto
import com.byob.pos.core.network.VenueSpaceDto
import com.byob.pos.core.security.TokenStore
import com.byob.pos.core.sync.SyncManager
import com.byob.pos.domain.model.*
import java.io.IOException
import java.time.Instant
import java.time.LocalDate
import java.util.UUID

class PosRepository(
    private val apiClient: ApiClient,
    private val tokenStore: TokenStore,
    private val localDb: PosLocalDb,
    private val syncManager: SyncManager
) {
    suspend fun login(email: String, password: String): Result<AuthUser> = runCatching {
        val previousRestId = tokenStore.getRestaurantId()
        val res = apiClient.service().login(LoginRequestDto(email.trim(), password))
        val data = res.data ?: error(res.message ?: "Login failed")
        tokenStore.saveTokens(data.accessToken, data.refreshToken)
        val u = data.user ?: apiClient.service().getMe().data ?: error("Failed to load user profile")
        val nextRestId = u.restaurantId ?: -1
        if (previousRestId != -1 && previousRestId != nextRestId) {
            // Different restaurant tenant logged into this shared tablet -> purge prior tenant offline queues
            localDb.clearSessionCache(wipeUnsynced = true)
        }
        tokenStore.saveRestaurantId(u.restaurantId)
        tokenStore.savePermissions(u.permissions ?: emptyList())
        tokenStore.saveUserRole(u.role)
        syncManager.refreshPendingCount()
        AuthUser(
            id = u.id,
            name = u.name,
            email = u.email,
            role = u.role,
            restaurantId = u.restaurantId,
            branchIds = u.branchIds ?: emptyList(),
            branchNames = u.branchNames ?: emptyList(),
            permissions = u.permissions ?: emptyList()
        )
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun logout() {
        runCatching { apiClient.service().logout() }
        localDb.clearSessionCache(wipeUnsynced = true)
        tokenStore.clearTokens()
        syncManager.refreshPendingCount()
    }

    suspend fun getMe(): Result<AuthUser> = runCatching {
        val u = apiClient.service().getMe().data ?: error("Session expired")
        tokenStore.savePermissions(u.permissions ?: emptyList())
        tokenStore.saveUserRole(u.role)
        AuthUser(
            id = u.id,
            name = u.name,
            email = u.email,
            role = u.role,
            restaurantId = u.restaurantId,
            branchIds = u.branchIds ?: emptyList(),
            branchNames = u.branchNames ?: emptyList(),
            permissions = u.permissions ?: emptyList()
        )
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getBranches(): Result<List<Branch>> = runCatching {
        try {
            val list = apiClient.service().getBranches().data?.items ?: emptyList()
            val mapped = list.map { Branch(it.id, it.name, it.address ?: "", it.phone ?: "", it.serviceChargePercent) }
            localDb.saveBranches(mapped)
            mapped
        } catch (io: IOException) {
            val cached = localDb.getBranches()
            if (cached.isNotEmpty()) cached else throw io
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getCachedCatalog(branchId: Int, menuId: Int? = null): PosCatalog? =
        localDb.getCatalog(branchId, menuId)

    suspend fun getPosCatalog(branchId: Int, menuId: Int? = null): Result<PosCatalog> = runCatching {
        try {
            val dto = apiClient.service().getPosCatalog(branchId, menuId).data
                ?: error("Failed to load POS catalog")
            val catalog = PosCatalog(
                branchId = branchId,
                branchName = "",
                menus = dto.menus.map {
                    PosMenuInfo(it.id, it.name, it.isBaseMenu, it.applyServiceCharge)
                },
                activeMenuId = dto.activeMenuId,
                categories = dto.categories.map {
                    PosCategory(it.id, it.name, it.categoryType, it.printStations)
                },
                printStations = dto.printStations.map {
                    PrintStation(it.id, it.code, it.name, it.description ?: "")
                },
                serviceChargePercent = dto.serviceChargePercent,
                items = dto.items.map {
                    PosProduct(
                        menuItemId = it.menuItemId,
                        productId = it.productId,
                        name = it.name,
                        productType = it.productType,
                        categoryId = it.categoryId,
                        categoryName = it.categoryName,
                        price = it.price,
                        image = it.image ?: "",
                        resolvedPrintStations = it.resolvedPrintStations,
                        modifierGroups = it.modifierGroups.map { g ->
                            ModifierGroup(
                                id = g.id,
                                name = g.name,
                                selectionType = g.selectionType,
                                minSelect = g.minSelect,
                                maxSelect = g.maxSelect,
                                options = g.options.map { o ->
                                    ModifierOption(
                                        id = o.id,
                                        modifierGroupId = o.modifierGroupId,
                                        name = o.name,
                                        priceDelta = o.priceDelta,
                                        isActive = o.isActive
                                    )
                                }
                            )
                        }
                    )
                }
            )
            localDb.saveCatalog(branchId, menuId, catalog)
            if (menuId == null && catalog.activeMenuId != null) {
                localDb.saveCatalog(branchId, catalog.activeMenuId, catalog)
            }
            catalog
        } catch (io: IOException) {
            localDb.getCatalog(branchId, menuId) ?: throw io
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun searchCustomers(query: String?): Result<List<Customer>> = runCatching {
        val localMatches = if (!query.isNullOrBlank()) localDb.searchPendingCustomers(query) else emptyList()
        val serverList = try {
            val list = apiClient.service().getCustomers(query?.takeIf { it.isNotBlank() }).data ?: emptyList()
            list.map { Customer(it.id, it.name, it.phone, it.notes ?: "", it.smsOptIn) }
        } catch (io: IOException) {
            if (localMatches.isNotEmpty()) emptyList() else throw io
        }
        (localMatches + serverList).distinctBy { it.phone }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun registerCustomer(branchId: Int, name: String, phone: String): Result<Customer> = runCatching {
        try {
            val dto = apiClient.service().createCustomer(
                CustomerCreateDto(branchId = branchId, name = name.trim(), phone = phone.trim())
            ).data ?: error("Failed to save customer")
            Customer(dto.id, dto.name, dto.phone, dto.notes ?: "", dto.smsOptIn)
        } catch (_: IOException) {
            // Queue locally so cashier can continue immediately
            val localId = localDb.insertPendingCustomer(branchId, name.trim(), phone.trim())
            syncManager.refreshPendingCount()
            Customer(id = -localId.toInt(), name = name.trim(), phone = phone.trim())
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getDiscountApprovers(branchId: Int, action: String? = null): Result<List<DiscountApprover>> = runCatching {
        val list = apiClient.service().getDiscountApprovers(branchId, action).data ?: emptyList()
        list.map { DiscountApprover(it.id, it.name, it.role, it.maskedPhone) }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun requestDiscountOtp(
        branchId: Int,
        approverId: Int,
        discountType: String,
        discountValue: Double,
        reason: String
    ): Result<DiscountOtpSession> = runCatching {
        val dto = apiClient.service().requestDiscountOtp(
            DiscountOtpRequestDto(
                branchId = branchId,
                approverUserId = if (approverId > 0) approverId else null,
                approverConfigId = if (approverId < 0) -approverId else null,
                discountType = discountType,
                discountValue = discountValue,
                reason = reason
            )
        ).data ?: error("Failed to send OTP")
        DiscountOtpSession(dto.approvalId, dto.approverName, dto.maskedPhone, dto.expiresAt)
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun verifyDiscountOtp(approvalId: Int, otpCode: String): Result<DiscountApproval> = runCatching {
        val dto = apiClient.service().verifyDiscountOtp(
            DiscountOtpVerifyDto(approvalId, otpCode.trim())
        ).data ?: error("OTP verification failed")
        DiscountApproval(
            approvalId = dto.approvalId,
            discountType = dto.discountType,
            discountValue = dto.discountValue,
            approvedById = dto.approvedById ?: 0,
            approvedByName = dto.approvedByName
        )
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun holdOrder(
        orderId: Int?,
        branchId: Int,
        menuId: Int,
        customerId: Int?,
        tableLabel: String,
        applyServiceCharge: Boolean? = null,
        reductionApprovalId: Int? = null,
        reductionReason: String = "",
        items: List<CartItem>
    ): Result<PosOrder> = runCatching {
        val serverOrderId = orderId?.takeIf { it > 0 }
        val serverCustomerId = customerId?.takeIf { it > 0 }
        val localCustomerId = customerId?.takeIf { it < 0 }?.let { (-it).toLong() }

        try {
            val dto = apiClient.service().holdOrder(
                PosHoldOrderRequestDto(
                    orderId = serverOrderId,
                    branchId = branchId,
                    menuId = menuId,
                    customerId = serverCustomerId,
                    tableLabel = tableLabel.trim(),
                    applyServiceCharge = applyServiceCharge,
                    reductionApprovalId = reductionApprovalId,
                    reductionReason = reductionReason,
                    items = items.map {
                        PosOrderItemInputDto(
                            productId = it.product.productId,
                            quantity = it.quantity,
                            notes = it.notes,
                            modifiers = it.safeModifiers.map { m ->
                                PosOrderItemModifierInputDto(m.optionId, m.quantity)
                            }
                        )
                    }
                )
            ).data ?: error("Failed to hold bill")
            if (orderId != null && orderId < 0) localDb.deleteLocalOrderBySnapshotId(orderId)
            syncManager.refreshPendingCount()
            dto.toDomain()
        } catch (_: IOException) {
            val idemKey = UUID.randomUUID().toString()
            val snapshot = buildOfflineOrderSnapshot(
                tempId = -(System.currentTimeMillis() % 100_000).toInt().coerceAtLeast(1),
                branchId = branchId,
                menuId = menuId,
                customerId = customerId,
                tableLabel = tableLabel.trim(),
                status = "HELD (OFFLINE)",
                paymentMethod = null,
                items = items
            )
            val localId = localDb.insertPendingOrder(
                idempotencyKey = idemKey,
                branchId = branchId,
                menuId = menuId,
                serverOrderId = serverOrderId,
                customerId = serverCustomerId,
                localCustomerId = localCustomerId,
                tableLabel = tableLabel.trim(),
                paymentMethod = null,
                discountApprovalId = null,
                orderType = "HOLD",
                items = items,
                orderSnapshot = snapshot
            )
            val finalSnapshot = snapshot.copy(id = -localId.toInt())
            // Update snapshot ID to match -localId so void/resume works seamlessly
            localDb.insertPendingOrder(
                idempotencyKey = idemKey,
                branchId = branchId,
                menuId = menuId,
                serverOrderId = serverOrderId,
                customerId = serverCustomerId,
                localCustomerId = localCustomerId,
                tableLabel = tableLabel.trim(),
                paymentMethod = null,
                discountApprovalId = null,
                orderType = "HOLD",
                items = items,
                orderSnapshot = finalSnapshot
            )
            syncManager.refreshPendingCount()
            finalSnapshot
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getHeldOrders(branchId: Int): Result<List<PosOrder>> = runCatching {
        val localHeld = localDb.getPendingOrdersByType(branchId, "HOLD")
        val serverHeld = try {
            val list = apiClient.service().getHeldOrders(branchId).data ?: emptyList()
            list.map { it.toDomain() }
        } catch (io: IOException) {
            if (localHeld.isNotEmpty()) emptyList() else throw io
        }
        localHeld + serverHeld
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun markOrderPrinted(orderId: Int): Result<PosOrder> = runCatching {
        if (orderId < 0) {
            return@runCatching buildOfflineOrderSnapshot(
                tempId = orderId, branchId = 0, menuId = null, customerId = null,
                tableLabel = "", status = "HELD (OFFLINE)", paymentMethod = null, items = emptyList()
            )
        }
        val dto = apiClient.service().markOrderPrinted(orderId).data ?: error("Failed to mark printed")
        dto.toDomain()
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun voidOrder(
        orderId: Int,
        reason: String? = null,
        approvalId: Int? = null
    ): Result<PosOrder> = runCatching {
        if (orderId < 0) {
            localDb.deleteLocalOrderBySnapshotId(orderId)
            syncManager.refreshPendingCount()
            return@runCatching buildOfflineOrderSnapshot(
                tempId = orderId, branchId = 0, menuId = null, customerId = null,
                tableLabel = "", status = "VOIDED", paymentMethod = null, items = emptyList()
            )
        }
        val body = PosVoidOrderRequestDto(
            reason = reason?.trim()?.takeIf { it.length >= 2 } ?: "Voided held order",
            approvalId = approvalId
        )
        val dto = apiClient.service().voidOrder(orderId, body).data ?: error("Failed to void bill")
        dto.toDomain()
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun checkoutOrder(
        orderId: Int?,
        branchId: Int,
        menuId: Int,
        customerId: Int?,
        tableLabel: String,
        paymentMethod: String,
        discountApprovalId: Int?,
        applyServiceCharge: Boolean? = null,
        reductionApprovalId: Int? = null,
        reductionReason: String = "",
        items: List<CartItem>
    ): Result<PosOrder> = runCatching {
        val serverOrderId = orderId?.takeIf { it > 0 }
        val serverCustomerId = customerId?.takeIf { it > 0 }
        val localCustomerId = customerId?.takeIf { it < 0 }?.let { (-it).toLong() }
        val idemKey = UUID.randomUUID().toString()

        try {
            val dto = apiClient.service().checkoutOrder(
                PosCheckoutRequestDto(
                    orderId = serverOrderId,
                    branchId = branchId,
                    menuId = menuId,
                    customerId = serverCustomerId,
                    tableLabel = tableLabel.trim(),
                    paymentMethod = paymentMethod,
                    discountApprovalId = discountApprovalId,
                    reductionApprovalId = reductionApprovalId,
                    reductionReason = reductionReason,
                    idempotencyKey = idemKey,
                    applyServiceCharge = applyServiceCharge,
                    items = items.map {
                        PosOrderItemInputDto(
                            productId = it.product.productId,
                            quantity = it.quantity,
                            notes = it.notes,
                            modifiers = it.safeModifiers.map { m ->
                                PosOrderItemModifierInputDto(m.optionId, m.quantity)
                            }
                        )
                    }
                )
            ).data ?: error("Checkout failed")
            if (orderId != null && orderId < 0) localDb.deleteLocalOrderBySnapshotId(orderId)
            syncManager.refreshPendingCount()
            dto.toDomain()
        } catch (_: IOException) {
            val snapshot = buildOfflineOrderSnapshot(
                tempId = -(System.currentTimeMillis() % 100_000).toInt().coerceAtLeast(1),
                branchId = branchId,
                menuId = menuId,
                customerId = customerId,
                tableLabel = tableLabel.trim(),
                status = "PAID (PENDING SYNC)",
                paymentMethod = paymentMethod,
                items = items
            )
            localDb.insertPendingOrder(
                idempotencyKey = idemKey,
                branchId = branchId,
                menuId = menuId,
                serverOrderId = serverOrderId,
                customerId = serverCustomerId,
                localCustomerId = localCustomerId,
                tableLabel = tableLabel.trim(),
                paymentMethod = paymentMethod,
                discountApprovalId = discountApprovalId,
                orderType = "CHECKOUT",
                items = items,
                orderSnapshot = snapshot
            )
            if (orderId != null && orderId < 0) localDb.deleteLocalOrderBySnapshotId(orderId)
            syncManager.refreshPendingCount()
            snapshot
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getCurrentBusinessDay(branchId: Int): Result<BusinessDayDto?> = runCatching {
        val dto = apiClient.service().getCurrentBusinessDay(branchId).data
        if (dto != null) {
            localDb.saveBusinessDay(branchId, dto)
        } else {
            localDb.clearBusinessDay(branchId)
        }
        dto
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getCachedBusinessDay(branchId: Int): BusinessDayDto? =
        localDb.getBusinessDay(branchId)

    suspend fun openBusinessDay(branchId: Int, openingCash: Double = 0.0): Result<BusinessDayDto> = runCatching {
        val today = LocalDate.now().toString()
        val dto = apiClient.service().openBusinessDay(
            BusinessDayOpenDto(branchId = branchId, businessDate = today, openingCash = openingCash)
        ).data ?: error("Failed to open business day")
        localDb.saveBusinessDay(branchId, dto)
        dto
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun closeBusinessDay(
        branchId: Int,
        actualCash: Double?,
        closingNotes: String = "",
        forceClose: Boolean = false
    ): Result<BusinessDayEodSummaryDto> = runCatching {
        val dto = apiClient.service().closeBusinessDay(
            BusinessDayCloseDto(
                branchId = branchId,
                actualCash = actualCash,
                closingNotes = closingNotes,
                forceClose = forceClose
            )
        ).data ?: error("Failed to close business day")
        localDb.clearBusinessDay(branchId)
        dto
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getSalesSummary(
        branchId: Int,
        dateFrom: String? = null,
        dateTo: String? = null
    ): Result<SalesSummary> = runCatching {
        val localPending = localDb.getPendingOrdersByType(branchId, "CHECKOUT")
        val todayStr = LocalDate.now().toString()
        val includeLocal = dateFrom == null || dateFrom == todayStr

        try {
            val dto = apiClient.service().getSalesSummary(branchId, dateFrom, dateTo).data
                ?: error("Failed to load sales summary")
            val serverOrders = dto.orders.map { it.toDomain() }
            val extra = if (includeLocal) localPending else emptyList()
            val extraGross = extra.sumOf { it.subtotal }
            val extraCash = extra.filter { it.paymentMethod == "CASH" }.sumOf { it.totalAmount }
            val extraCard = extra.filter { it.paymentMethod == "CARD" }.sumOf { it.totalAmount }

            SalesSummary(
                dateFrom = dto.dateFrom,
                dateTo = dto.dateTo,
                totalOrders = dto.totalOrders + extra.size,
                heldOrders = dto.heldOrders,
                grossSales = dto.grossSales + extraGross,
                totalDiscounts = dto.totalDiscounts,
                netSales = dto.netSales + extraGross,
                cashSales = dto.cashSales + extraCash,
                cardSales = dto.cardSales + extraCard,
                foodSales = dto.foodSales,
                beverageSales = dto.beverageSales,
                orders = extra + serverOrders
            )
        } catch (io: IOException) {
            if (!includeLocal && localPending.isEmpty()) throw io
            SalesSummary(
                dateFrom = dateFrom ?: todayStr,
                dateTo = dateTo ?: todayStr,
                totalOrders = localPending.size,
                heldOrders = localDb.getPendingOrdersByType(branchId, "HOLD").size,
                grossSales = localPending.sumOf { it.subtotal },
                totalDiscounts = 0.0,
                netSales = localPending.sumOf { it.totalAmount },
                cashSales = localPending.filter { it.paymentMethod == "CASH" }.sumOf { it.totalAmount },
                cardSales = localPending.filter { it.paymentMethod == "CARD" }.sumOf { it.totalAmount },
                foodSales = 0.0,
                beverageSales = 0.0,
                orders = localPending
            )
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    private fun buildOfflineOrderSnapshot(
        tempId: Int,
        branchId: Int,
        menuId: Int?,
        customerId: Int?,
        tableLabel: String,
        status: String,
        paymentMethod: String?,
        items: List<CartItem>
    ): PosOrder {
        val subtotal = items.sumOf { it.lineTotal }
        val now = Instant.now().toString()
        val shortCode = UUID.randomUUID().toString().take(6).uppercase()
        return PosOrder(
            id = tempId,
            orderNumber = "OFF-$shortCode",
            branchId = branchId,
            menuId = menuId,
            customerId = customerId,
            customerName = null,
            customerPhone = null,
            tableLabel = tableLabel,
            status = status,
            subtotal = subtotal,
            discountType = null,
            discountValue = 0.0,
            discountAmount = 0.0,
            discountReason = null,
            totalAmount = subtotal,
            paymentMethod = paymentMethod,
            notes = "",
            paidAt = if (paymentMethod != null) now else null,
            createdAt = now,
            items = items.mapIndexed { idx, ci ->
                PosOrderItem(
                    id = -(idx + 1),
                    productId = ci.product.productId,
                    productName = ci.product.name,
                    productType = ci.product.productType,
                    printStation = ci.product.resolvedPrintStations.joinToString(","),
                    unitPrice = ci.product.price,
                    quantity = ci.quantity,
                    printedQuantity = ci.printedQuantity,
                    pendingPrintQuantity = ci.pendingPrintQuantity,
                    notes = ci.notes
                )
            }
        )
    }

    private fun PosOrderDto.toDomain(): PosOrder = PosOrder(
        id = id,
        orderNumber = orderNumber,
        branchId = branchId,
        menuId = menuId,
        customerId = customerId,
        customerName = customerName,
        customerPhone = customerPhone,
        tableLabel = tableLabel ?: "",
        status = status,
        subtotal = subtotal,
        discountType = discountType,
        discountValue = discountValue,
        discountAmount = discountAmount,
        discountReason = discountReason,
        serviceChargePercent = serviceChargePercent,
        serviceChargeAmount = serviceChargeAmount,
        totalAmount = totalAmount,
        paymentMethod = paymentMethod,
        notes = notes ?: "",
        paidAt = paidAt,
        createdAt = createdAt,
        items = items.map {
            PosOrderItem(
                id = it.id,
                productId = it.productId,
                productName = it.productName,
                productType = it.productType,
                printStation = it.printStation,
                unitPrice = it.unitPrice,
                quantity = it.quantity,
                printedQuantity = it.printedQuantity,
                pendingPrintQuantity = it.pendingPrintQuantity,
                notes = it.notes ?: "",
                modifiers = it.modifiers.map { m ->
                    PosOrderItemModifier(
                        id = m.id,
                        modifierOptionId = m.modifierOptionId,
                        modifierGroupName = m.modifierGroupName,
                        modifierName = m.modifierName,
                        unitPrice = m.unitPrice,
                        quantity = m.quantity
                    )
                }
            )
        }
    )

    suspend fun getBookingAvailability(
        branchId: Int,
        bookingDate: String,
        startTime: String? = null,
        endTime: String? = null
    ): Result<List<SpaceAvailability>> = runCatching {
        val list = apiClient.service().getBookingAvailability(
            bookingDate = bookingDate,
            startTime = startTime,
            endTime = endTime,
            branchId = branchId
        ).data ?: emptyList()
        list.map { row ->
            SpaceAvailability(
                space = row.space.toSpaceDomain(),
                isAvailable = row.isAvailable,
                conflictingBookings = row.conflictingBookings.map { it.toBookingDomain() }
            )
        }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun getBookings(
        branchId: Int,
        bookingDate: String,
        search: String? = null
    ): Result<List<VenueBooking>> = runCatching {
        val list = apiClient.service().getBookings(
            branchId = branchId,
            bookingDate = bookingDate,
            search = search?.takeIf { it.isNotBlank() }
        ).data ?: emptyList()
        list.map { it.toBookingDomain() }
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun createBooking(
        branchId: Int,
        spaceId: Int,
        customerName: String,
        customerPhone: String,
        guestCount: Int,
        bookingDate: String,
        startTime: String,
        endTime: String,
        advancePaid: Double,
        advancePaymentMethod: String,
        notes: String
    ): Result<VenueBooking> = runCatching {
        val dto = apiClient.service().createBooking(
            VenueBookingCreateDto(
                branchId = branchId,
                spaceId = spaceId,
                customerName = customerName.trim(),
                customerPhone = customerPhone.trim(),
                guestCount = guestCount,
                bookingDate = bookingDate,
                startTime = startTime,
                endTime = endTime,
                advancePaid = advancePaid,
                advancePaymentMethod = advancePaymentMethod,
                notes = notes.trim()
            )
        ).data ?: error("Failed to create booking")
        dto.toBookingDomain()
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    suspend fun updateBookingStatus(bookingId: Int, status: String): Result<VenueBooking> = runCatching {
        val dto = apiClient.service().updateBookingStatus(
            bookingId = bookingId,
            request = VenueBookingUpdateDto(status = status)
        ).data ?: error("Failed to update booking status")
        dto.toBookingDomain()
    }.recoverCatching { throw IllegalStateException(ApiClient.parseError(it)) }

    private fun VenueSpaceDto.toSpaceDomain() = VenueSpace(
        id = id,
        branchId = branchId,
        parentId = parentId,
        parentName = parentName,
        breadcrumb = breadcrumb ?: name,
        name = name,
        spaceType = spaceType,
        capacity = capacity,
        condition = condition,
        features = features,
        minimumSpend = minimumSpend,
        description = description,
        isActive = isActive
    )

    private fun VenueBookingDto.toBookingDomain() = VenueBooking(
        id = id,
        bookingCode = bookingCode,
        branchId = branchId,
        spaceId = spaceId,
        spaceName = spaceName,
        spaceType = spaceType,
        spaceCapacity = spaceCapacity,
        spaceCondition = spaceCondition,
        spaceFeatures = spaceFeatures,
        customerName = customerName,
        customerPhone = customerPhone,
        guestCount = guestCount,
        bookingDate = bookingDate,
        startTime = startTime,
        endTime = endTime,
        status = status,
        advancePaid = advancePaid,
        advancePaymentMethod = advancePaymentMethod,
        notes = notes,
        createdByName = createdByName
    )
}
