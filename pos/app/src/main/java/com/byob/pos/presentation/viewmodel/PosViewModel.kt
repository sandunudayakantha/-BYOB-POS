package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.local.PosLocalDb
import com.byob.pos.core.printer.PrinterManager
import com.byob.pos.core.security.TokenStore
import com.byob.pos.core.sync.SyncManager
import com.byob.pos.core.sync.SyncStatus
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.*
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class PosUiState(
    val isLoading: Boolean = false,
    val isSubmitting: Boolean = false,
    val catalog: PosCatalog? = null,
    val filteredProducts: List<PosProduct> = emptyList(),
    val cart: List<CartItem> = emptyList(),
    val selectedCategoryId: Int? = null,
    val selectedProductType: String? = null, // null = ALL, FOOD, BEVERAGE
    val searchQuery: String = "",
    val tableLabel: String = "",
    val selectedCustomer: Customer? = null,
    val paymentMethod: String = "CASH",
    val applyServiceCharge: Boolean = true,
    val discountAmount: Double = 0.0,
    val discountApprovalId: Int? = null,
    val reductionApprovalId: Int? = null,
    val reductionReason: String = "",
    val heldOrders: List<PosOrder> = emptyList(),
    val error: String? = null,
    val infoMessage: String? = null,
    val checkoutSuccess: Boolean = false,
    val lastOrder: PosOrder? = null,
    val lastCashReceived: Double? = null,
    val lastChangeAmount: Double? = null
)

sealed class DiscountState {
    object Idle : DiscountState()
    object Loading : DiscountState()
    data class AwaitingOtp(val approvalId: Int, val error: String? = null) : DiscountState()
    object Applied : DiscountState()
    data class Error(val message: String) : DiscountState()
}

class PosViewModel(
    private val repository: PosRepository,
    private val tokenStore: TokenStore,
    private val printerManager: PrinterManager,
    private val localDb: PosLocalDb,
    private val syncManager: SyncManager
) : ViewModel() {

    private val _uiState = MutableStateFlow(PosUiState())
    val uiState: StateFlow<PosUiState> = _uiState.asStateFlow()

    val syncStatus: StateFlow<SyncStatus> = syncManager.status
    val previewTickets = printerManager.previewQueue
    fun clearPreviewTickets() = printerManager.clearPreviewQueue()

    private val _discountState = MutableStateFlow<DiscountState>(DiscountState.Idle)
    val discountState: StateFlow<DiscountState> = _discountState.asStateFlow()

    private val _approvers = MutableStateFlow<List<DiscountApprover>>(emptyList())
    val approvers: StateFlow<List<DiscountApprover>> = _approvers.asStateFlow()

    // Held order being resumed (for passing orderId into checkout)
    private var activeHeldOrderId: Int? = null
    private var activeMenuId: Int? = null
    private var draftSaveJob: Job? = null

    fun isPrivilegedUser(): Boolean {
        val role = tokenStore.getUserRole().uppercase()
        return role == "RESTAURANT_OWNER" || role == "BRANCH_MANAGER" || role == "SUPER_ADMIN"
    }

    fun hasReductionApproval(): Boolean = _uiState.value.reductionApprovalId != null

    fun requestReductionOtp(approverId: Int, reason: String) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        _discountState.value = DiscountState.Loading
        viewModelScope.launch {
            repository.requestDiscountOtp(
                branchId = branchId,
                approverId = approverId,
                discountType = "FIXED",
                discountValue = 1.0,
                reason = "REDUCE_PRINTED_ITEM:$reason"
            )
                .onSuccess { session ->
                    _discountState.value = DiscountState.AwaitingOtp(session.approvalId)
                }
                .onFailure { _discountState.value = DiscountState.Error(it.message ?: "Failed to send OTP") }
        }
    }

    fun verifyReductionOtp(approvalId: Int, otpCode: String, reason: String, onApproved: () -> Unit) {
        _discountState.value = DiscountState.Loading
        viewModelScope.launch {
            repository.verifyDiscountOtp(approvalId, otpCode)
                .onSuccess { approval ->
                    _uiState.value = _uiState.value.copy(
                        reductionApprovalId = approval.approvalId,
                        reductionReason = reason
                    )
                    _discountState.value = DiscountState.Applied
                    onApproved()
                }
                .onFailure {
                    val msg = it.message ?: "Invalid OTP"
                    val mustResend = msg.contains("expired", ignoreCase = true) ||
                        msg.contains("maximum", ignoreCase = true)
                    _discountState.value = if (mustResend) {
                        DiscountState.Error(msg)
                    } else {
                        DiscountState.AwaitingOtp(approvalId, error = msg)
                    }
                }
        }
    }

    fun resetReductionOtpState() {
        _discountState.value = DiscountState.Idle
    }

    fun syncNow() = syncManager.syncNow()

    fun loadCatalog(menuId: Int? = activeMenuId) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            // 1. Instant load from SQLite cache + restore draft cart (0ms network wait)
            val cached = repository.getCachedCatalog(branchId, menuId)
            if (cached != null) {
                activeMenuId = cached.activeMenuId ?: menuId
                val menuApplySc = cached.menus.find { it.id == activeMenuId }?.applyServiceCharge ?: true
                _uiState.value = _uiState.value.copy(
                    isLoading = false,
                    catalog = cached,
                    applyServiceCharge = if (_uiState.value.cart.isEmpty()) menuApplySc else _uiState.value.applyServiceCharge,
                    filteredProducts = applyFilters(cached.items, _uiState.value.selectedCategoryId, _uiState.value.selectedProductType, _uiState.value.searchQuery)
                )
            } else {
                _uiState.value = _uiState.value.copy(isLoading = true, error = null)
            }

            if (_uiState.value.cart.isEmpty()) {
                localDb.getDraftCart(branchId)?.let { draft ->
                    if (draft.items.isNotEmpty() || draft.tableLabel.isNotBlank()) {
                        activeHeldOrderId = draft.activeHeldOrderId
                        _uiState.value = _uiState.value.copy(
                            cart = draft.items,
                            tableLabel = draft.tableLabel,
                            selectedCustomer = draft.customer
                        )
                    }
                }
            }

            // 2. Silent background refresh from server
            repository.getPosCatalog(branchId, menuId)
                .onSuccess { catalog ->
                    activeMenuId = catalog.activeMenuId ?: menuId
                    val menuApplySc = catalog.menus.find { it.id == activeMenuId }?.applyServiceCharge ?: true
                    _uiState.value = _uiState.value.copy(
                        isLoading = false,
                        catalog = catalog,
                        applyServiceCharge = if (_uiState.value.cart.isEmpty()) menuApplySc else _uiState.value.applyServiceCharge,
                        filteredProducts = applyFilters(catalog.items, _uiState.value.selectedCategoryId, _uiState.value.selectedProductType, _uiState.value.searchQuery)
                    )
                }
                .onFailure {
                    if (_uiState.value.catalog == null) {
                        _uiState.value = _uiState.value.copy(isLoading = false, error = it.message)
                    } else {
                        _uiState.value = _uiState.value.copy(isLoading = false)
                    }
                }
        }
    }

    fun selectMenu(menuId: Int) {
        if (menuId == activeMenuId) return
        activeMenuId = menuId
        clearCart()
        loadCatalog(menuId)
    }

    fun selectCategory(categoryId: Int?) {
        val products = _uiState.value.catalog?.items ?: return
        _uiState.value = _uiState.value.copy(
            selectedCategoryId = categoryId,
            filteredProducts = applyFilters(products, categoryId, _uiState.value.selectedProductType, _uiState.value.searchQuery)
        )
    }

    fun selectProductType(productType: String?) {
        val products = _uiState.value.catalog?.items ?: return
        _uiState.value = _uiState.value.copy(
            selectedProductType = productType,
            selectedCategoryId = null,
            filteredProducts = applyFilters(products, null, productType, _uiState.value.searchQuery)
        )
    }

    fun search(query: String) {
        val products = _uiState.value.catalog?.items ?: return
        _uiState.value = _uiState.value.copy(
            searchQuery = query,
            filteredProducts = applyFilters(products, _uiState.value.selectedCategoryId, _uiState.value.selectedProductType, query)
        )
    }

    private fun applyFilters(
        products: List<PosProduct>,
        catId: Int?,
        productType: String?,
        query: String
    ): List<PosProduct> =
        products
            .filter { if (productType != null) it.productType.equals(productType, ignoreCase = true) else true }
            .filter { if (catId != null) it.categoryId == catId else true }
            .filter { if (query.isBlank()) true else it.name.contains(query, ignoreCase = true) }

    fun addToCart(
        product: PosProduct,
        modifiers: List<SelectedModifier> = emptyList(),
        notes: String = ""
    ) {
        val cart = _uiState.value.cart.toMutableList()
        val candidate = CartItem(product = product, quantity = 1, notes = notes.trim(), modifiers = modifiers)
        val idx = cart.indexOfFirst { it.lineKey == candidate.lineKey }
        if (idx >= 0) {
            cart[idx] = cart[idx].copy(quantity = cart[idx].quantity + 1)
        } else {
            cart.add(candidate)
        }
        _uiState.value = _uiState.value.copy(cart = cart)
        persistDraftCart()
    }

    fun updateCartItem(
        oldLineKey: String,
        modifiers: List<SelectedModifier>,
        notes: String
    ) {
        val cart = _uiState.value.cart.toMutableList()
        val idx = cart.indexOfFirst { it.lineKey == oldLineKey }
        if (idx < 0) return
        val existing = cart[idx]
        val updated = existing.copy(modifiers = modifiers, notes = notes.trim())
        val mergeIdx = cart.indexOfFirst { it.lineKey == updated.lineKey && it !== existing }
        if (mergeIdx >= 0 && mergeIdx != idx) {
            val target = cart[mergeIdx]
            cart[mergeIdx] = target.copy(quantity = target.quantity + existing.quantity)
            cart.removeAt(idx)
        } else {
            cart[idx] = updated
        }
        _uiState.value = _uiState.value.copy(cart = cart)
        persistDraftCart()
    }

    fun updateCartItemNote(lineKey: String, notes: String) {
        val cart = _uiState.value.cart.toMutableList()
        val idx = cart.indexOfFirst { it.lineKey == lineKey }
        if (idx < 0) return
        cart[idx] = cart[idx].copy(notes = notes.trim())
        _uiState.value = _uiState.value.copy(cart = cart)
        persistDraftCart()
    }

    fun updateQuantityByKey(lineKey: String, qty: Int) {
        val cart = _uiState.value.cart.toMutableList()
        val idx = cart.indexOfFirst { it.lineKey == lineKey }
        if (idx >= 0) {
            if (qty <= 0) cart.removeAt(idx)
            else cart[idx] = cart[idx].copy(quantity = qty)
        }
        _uiState.value = _uiState.value.copy(cart = cart)
        persistDraftCart()
    }

    fun updateQuantity(productId: Int, qty: Int) {
        val cart = _uiState.value.cart.toMutableList()
        val idx = cart.indexOfFirst { it.product.productId == productId }
        if (idx >= 0) {
            if (qty <= 0) cart.removeAt(idx)
            else cart[idx] = cart[idx].copy(quantity = qty)
        }
        _uiState.value = _uiState.value.copy(cart = cart)
        persistDraftCart()
    }

    fun setTableLabel(label: String) {
        _uiState.value = _uiState.value.copy(tableLabel = label)
        persistDraftCart()
    }

    fun setCustomer(customer: Customer?) {
        _uiState.value = _uiState.value.copy(selectedCustomer = customer)
        persistDraftCart()
    }

    private fun persistDraftCart() {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        draftSaveJob?.cancel()
        draftSaveJob = viewModelScope.launch {
            delay(200) // Debounce rapid taps so SQLite writes stay minimal
            val s = _uiState.value
            localDb.saveDraftCart(branchId, activeHeldOrderId, s.tableLabel, s.selectedCustomer, s.cart)
        }
    }
    fun setPaymentMethod(method: String) { _uiState.value = _uiState.value.copy(paymentMethod = method) }
    fun toggleServiceCharge() {
        _uiState.value = _uiState.value.copy(applyServiceCharge = !_uiState.value.applyServiceCharge)
    }

    fun cartSubtotal(): Double = _uiState.value.cart.sumOf { it.lineTotal }
    fun cartServiceChargePercent(): Double =
        if (_uiState.value.applyServiceCharge) _uiState.value.catalog?.serviceChargePercent ?: 0.0 else 0.0
    fun cartServiceChargeAmount(): Double =
        cartSubtotal() * cartServiceChargePercent() / 100.0
    fun cartTotal(): Double = (cartSubtotal() - _uiState.value.discountAmount).coerceAtLeast(0.0) + cartServiceChargeAmount()

    fun holdOrder() {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        val menuId = activeMenuId ?: return
        val state = _uiState.value
        if (state.cart.isEmpty()) return
        viewModelScope.launch {
            _uiState.value = state.copy(isSubmitting = true)
            repository.holdOrder(
                orderId = activeHeldOrderId,
                branchId = branchId,
                menuId = menuId,
                customerId = state.selectedCustomer?.id,
                tableLabel = state.tableLabel,
                applyServiceCharge = state.applyServiceCharge,
                reductionApprovalId = state.reductionApprovalId,
                reductionReason = state.reductionReason,
                items = state.cart
            ).onSuccess { order ->
                val branchName = state.catalog?.branchName?.ifBlank { "BYOB POS" } ?: "BYOB POS"
                val stationResult = printerManager.printStationTicketsWithResult(branchName, order, onlyPending = true)
                if (stationResult.errors.isEmpty() && order.items.any { it.pendingPrintQuantity > 0 }) {
                    repository.markOrderPrinted(order.id)
                }
                val printedSummary = stationResult.printedTargets
                val allErrors = stationResult.errors
                activeHeldOrderId = null
                clearCart()
                loadHeldOrders()
                if (allErrors.isNotEmpty()) {
                    val partialNote = if (printedSummary.isNotEmpty()) " (Printed: ${printedSummary.joinToString(", ")})" else ""
                    _uiState.value = _uiState.value.copy(
                        error = "Order held$partialNote, print warning: ${allErrors.joinToString("; ")}"
                    )
                } else {
                    val detail = if (printedSummary.isNotEmpty()) "Printed: ${printedSummary.joinToString(", ")}" else "No new KOT/BOT items"
                    _uiState.value = _uiState.value.copy(
                        infoMessage = "Order ${order.orderNumber} held • $detail"
                    )
                }
            }.onFailure {
                _uiState.value = _uiState.value.copy(isSubmitting = false, error = it.message)
            }
        }
    }

    fun checkout(cashReceived: Double? = null) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        val menuId = activeMenuId ?: return
        val state = _uiState.value
        if (state.cart.isEmpty()) return
        viewModelScope.launch {
            _uiState.value = state.copy(isSubmitting = true)
            repository.checkoutOrder(
                orderId = activeHeldOrderId,
                branchId = branchId,
                menuId = menuId,
                customerId = state.selectedCustomer?.id,
                tableLabel = state.tableLabel,
                paymentMethod = state.paymentMethod,
                discountApprovalId = state.discountApprovalId,
                applyServiceCharge = state.applyServiceCharge,
                reductionApprovalId = state.reductionApprovalId,
                reductionReason = state.reductionReason,
                items = state.cart
            ).onSuccess { order ->
                val isCash = order.paymentMethod == "CASH"
                val tender = if (isCash && cashReceived != null && cashReceived > 0.0) cashReceived else null
                val change = if (tender != null) (tender - order.totalAmount).coerceAtLeast(0.0) else null
                val branchName = state.catalog?.branchName?.ifBlank { "BYOB POS" } ?: "BYOB POS"
                val stationResult = printerManager.printStationTicketsWithResult(branchName, order, onlyPending = true)
                val billErrors = printerManager.printCustomerBill(
                    branchName,
                    order,
                    cashReceived = tender,
                    changeAmount = change
                )
                val printedSummary = buildList {
                    addAll(stationResult.printedTargets)
                    if (billErrors.isEmpty()) add("Customer Bill")
                }
                val allErrors = stationResult.errors + billErrors
                activeHeldOrderId = null
                _uiState.value = _uiState.value.copy(
                    isSubmitting = false,
                    checkoutSuccess = true,
                    lastOrder = order,
                    lastCashReceived = tender,
                    lastChangeAmount = change,
                    cart = emptyList(),
                    tableLabel = "",
                    selectedCustomer = null,
                    discountAmount = 0.0,
                    discountApprovalId = null,
                    reductionApprovalId = null,
                    reductionReason = "",
                    infoMessage = if (allErrors.isEmpty()) {
                        "Paid ${order.orderNumber} • Printed: ${printedSummary.joinToString(", ")}"
                    } else null,
                    error = if (allErrors.isNotEmpty()) {
                        val partial = if (printedSummary.isNotEmpty()) " (Printed: ${printedSummary.joinToString(", ")})" else ""
                        "Paid$partial, print warning: ${allErrors.joinToString("; ")}"
                    } else null
                )
                _discountState.value = DiscountState.Idle
                localDb.clearDraftCart(branchId)
            }.onFailure {
                _uiState.value = _uiState.value.copy(isSubmitting = false, error = it.message)
            }
        }
    }

    fun clearCart() {
        activeHeldOrderId = null
        draftSaveJob?.cancel()
        val menuDefaultSc = _uiState.value.catalog?.menus?.find { it.id == activeMenuId }?.applyServiceCharge ?: true
        _uiState.value = _uiState.value.copy(
            isLoading = false, isSubmitting = false,
            cart = emptyList(), tableLabel = "", selectedCustomer = null,
            applyServiceCharge = menuDefaultSc,
            discountAmount = 0.0, discountApprovalId = null,
            reductionApprovalId = null, reductionReason = "",
            checkoutSuccess = false, lastOrder = null
        )
        _discountState.value = DiscountState.Idle
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch { localDb.clearDraftCart(branchId) }
    }

    fun dismissCheckoutSuccess() {
        _uiState.value = _uiState.value.copy(checkoutSuccess = false, lastOrder = null)
    }

    fun clearInfoMessage() {
        _uiState.value = _uiState.value.copy(infoMessage = null)
    }

    fun printCurrentPreBill() {
        val state = _uiState.value
        if (state.cart.isEmpty()) return
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: 0
        val branchName = state.catalog?.branchName?.ifBlank { "BYOB POS" } ?: "BYOB POS"
        val subtotal = cartSubtotal()
        val scPct = cartServiceChargePercent()
        val scAmt = cartServiceChargeAmount()
        val total = cartTotal()
        val draftOrder = PosOrder(
            id = activeHeldOrderId ?: 0,
            orderNumber = if (activeHeldOrderId != null) {
                state.heldOrders.find { it.id == activeHeldOrderId }?.orderNumber ?: "PRE-BILL"
            } else {
                "PRE-BILL"
            },
            branchId = branchId,
            menuId = activeMenuId,
            customerId = state.selectedCustomer?.id,
            customerName = state.selectedCustomer?.name,
            customerPhone = state.selectedCustomer?.phone,
            tableLabel = state.tableLabel,
            status = "PRE_BILL",
            subtotal = subtotal,
            discountType = null,
            discountValue = 0.0,
            discountAmount = state.discountAmount,
            discountReason = null,
            serviceChargePercent = scPct,
            serviceChargeAmount = scAmt,
            totalAmount = total,
            paymentMethod = null,
            notes = "",
            paidAt = null,
            createdAt = "",
            items = state.cart.map {
                PosOrderItem(
                    id = 0,
                    productId = it.product.productId,
                    productName = it.product.name,
                    productType = it.product.productType,
                    printStation = it.product.resolvedPrintStations.joinToString(","),
                    unitPrice = it.product.price,
                    quantity = it.quantity,
                    printedQuantity = it.printedQuantity,
                    pendingPrintQuantity = it.pendingPrintQuantity,
                    notes = it.notes
                )
            }
        )
        viewModelScope.launch {
            val errors = printerManager.printCustomerBill(branchName, draftOrder, isPreBill = true)
            if (errors.isNotEmpty()) {
                _uiState.value = _uiState.value.copy(error = "Pre-bill print failed: ${errors.joinToString("; ")}")
            } else {
                _uiState.value = _uiState.value.copy(infoMessage = "Pre-bill sent to printer")
            }
        }
    }

    fun printHeldPreBill(order: PosOrder) {
        val branchName = _uiState.value.catalog?.branchName?.ifBlank { "BYOB POS" } ?: "BYOB POS"
        viewModelScope.launch {
            val errors = printerManager.printCustomerBill(branchName, order, isPreBill = true)
            if (errors.isNotEmpty()) {
                _uiState.value = _uiState.value.copy(error = "Pre-bill print failed: ${errors.joinToString("; ")}")
            } else {
                _uiState.value = _uiState.value.copy(infoMessage = "Pre-bill for ${order.orderNumber} sent to printer")
            }
        }
    }

    fun loadHeldOrders() {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            repository.getHeldOrders(branchId)
                .onSuccess { _uiState.value = _uiState.value.copy(heldOrders = it) }
        }
    }

    fun resumeOrder(order: PosOrder) {
        activeHeldOrderId = order.id
        val targetMenuId = order.menuId ?: activeMenuId
        activeMenuId = targetMenuId
        val cartItems = order.items.map { item ->
            val existing = _uiState.value.catalog?.items?.find { it.productId == item.productId }
            val product = existing?.copy(price = item.unitPrice)
                ?: PosProduct(
                    menuItemId = 0, productId = item.productId, name = item.productName,
                    productType = item.productType, categoryId = 0, categoryName = "",
                    price = item.unitPrice
                )
            CartItem(
                product = product,
                quantity = item.quantity,
                printedQuantity = item.printedQuantity,
                notes = item.notes,
                modifiers = item.safeModifiers.mapNotNull { mod ->
                    val optId = mod.modifierOptionId ?: return@mapNotNull null
                    SelectedModifier(
                        optionId = optId,
                        groupName = mod.modifierGroupName,
                        name = mod.modifierName,
                        priceDelta = mod.unitPrice,
                        quantity = mod.quantity
                    )
                }
            )
        }
        _uiState.value = _uiState.value.copy(
            cart = cartItems,
            tableLabel = order.tableLabel,
            selectedCustomer = null
        )
        persistDraftCart()
        if (targetMenuId != null && targetMenuId != _uiState.value.catalog?.activeMenuId) {
            loadCatalog(targetMenuId)
        }
    }

    fun voidHeldOrder(orderId: Int) {
        viewModelScope.launch {
            repository.voidOrder(orderId)
                .onSuccess { loadHeldOrders() }
                .onFailure { _uiState.value = _uiState.value.copy(error = it.message) }
        }
    }

    // --- Discount OTP flow ---
    fun loadApprovers(action: String? = null) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            repository.getDiscountApprovers(branchId, action)
                .onSuccess { _approvers.value = it }
        }
    }

    fun requestDiscount(approverId: Int, discountPercent: Double) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        _discountState.value = DiscountState.Loading
        viewModelScope.launch {
            repository.requestDiscountOtp(
                branchId = branchId,
                approverId = approverId,
                discountType = "PERCENT",
                discountValue = discountPercent,
                reason = "POS discount (${discountPercent}%)"
            )
                .onSuccess { session ->
                    _discountState.value = DiscountState.AwaitingOtp(session.approvalId)
                }
                .onFailure { _discountState.value = DiscountState.Error(it.message ?: "Failed to send OTP") }
        }
    }

    fun verifyDiscountOtp(approvalId: Int, otp: String, discountPercent: Double) {
        _discountState.value = DiscountState.Loading
        viewModelScope.launch {
            repository.verifyDiscountOtp(approvalId, otp)
                .onSuccess {
                    val computedAmount = (cartSubtotal() * (discountPercent / 100.0)).coerceAtLeast(0.0)
                    _uiState.value = _uiState.value.copy(
                        discountAmount = computedAmount,
                        discountApprovalId = approvalId
                    )
                    _discountState.value = DiscountState.Applied
                }
                .onFailure {
                    val msg = it.message ?: "Invalid OTP"
                    val mustResend = msg.contains("expired", ignoreCase = true) ||
                        msg.contains("maximum", ignoreCase = true)
                    _discountState.value = if (mustResend) {
                        DiscountState.Error(msg)
                    } else {
                        DiscountState.AwaitingOtp(approvalId, error = msg)
                    }
                }
        }
    }

    fun clearDiscountState() { _discountState.value = DiscountState.Idle }
    fun clearError() { _uiState.value = _uiState.value.copy(error = null) }
}
