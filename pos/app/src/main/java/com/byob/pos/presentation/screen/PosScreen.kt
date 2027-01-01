package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectTapGestures
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.sync.SyncStatus
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.atoms.PosChip
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.atomic.molecules.PosSearchBar
import com.byob.pos.core.ui.atomic.molecules.QuantityStepper
import com.byob.pos.core.ui.atomic.molecules.SummaryRow
import com.byob.pos.core.ui.atomic.molecules.ThermalReceiptPreviewDialog
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.*
import com.byob.pos.presentation.navigation.Routes
import com.byob.pos.presentation.viewmodel.*

@Composable
fun PosScreen(
    posVm: PosViewModel,
    customersVm: CustomersViewModel
) {
    val state by posVm.uiState.collectAsState()
    val syncStatus by posVm.syncStatus.collectAsState()
    val previewTickets by posVm.previewTickets.collectAsState()
    val discountState by posVm.discountState.collectAsState()
    val approvers by posVm.approvers.collectAsState()

    var showDiscountSheet by remember { mutableStateOf(false) }
    var showCustomerSheet by remember { mutableStateOf(false) }
    var showCheckoutSuccess by remember { mutableStateOf(false) }
    var pendingMenuSwitch by remember { mutableStateOf<PosMenuInfo?>(null) }
    var showRemoveServiceChargeConfirm by remember { mutableStateOf(false) }
    var showCheckoutDialog by remember { mutableStateOf(false) }
    var showClearCartConfirm by remember { mutableStateOf(false) }
    var editingCartItem by remember { mutableStateOf<CartItem?>(null) }
    var noteDialogItem by remember { mutableStateOf<CartItem?>(null) }
    var pendingOtpAction by remember { mutableStateOf<Pair<String, () -> Unit>?>(null) }

    fun needsOtpForPrinted(): Boolean =
        !posVm.isPrivilegedUser() && !posVm.hasReductionApproval()

    fun guardPrintedAction(label: String, action: () -> Unit) {
        if (needsOtpForPrinted()) {
            posVm.loadApprovers()
            posVm.resetReductionOtpState()
            pendingOtpAction = label to action
        } else {
            action()
        }
    }
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current

    LaunchedEffect(noteDialogItem, editingCartItem) {
        if (noteDialogItem == null && editingCartItem == null) {
            focusManager.clearFocus(force = true)
            keyboardController?.hide()
        }
    }

    LaunchedEffect(state.checkoutSuccess) {
        if (state.checkoutSuccess) showCheckoutSuccess = true
    }

    val toastContext = androidx.compose.ui.platform.LocalContext.current
    state.error?.let { err ->
        LaunchedEffect(err) {
            android.widget.Toast.makeText(toastContext, err, android.widget.Toast.LENGTH_LONG).show()
            posVm.clearError()
        }
    }

    Row(
        modifier = Modifier
            .fillMaxSize()
            .pointerInput(Unit) {
                detectTapGestures(onTap = {
                    focusManager.clearFocus()
                    keyboardController?.hide()
                })
            }
    ) {
        // ───── LEFT/CENTER: Product Catalog ─────
        Column(
            modifier = Modifier
                .weight(1f)
                .fillMaxHeight()
                .background(PosColors.Canvas)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().padding(12.dp)
            ) {
                PosSearchBar(
                    query = state.searchQuery,
                    onQueryChange = posVm::search,
                    placeholder = "Search products…",
                    modifier = Modifier.weight(1f)
                )
                SyncStatusPill(syncStatus = syncStatus, onClick = { posVm.syncNow() })
            }

            // Row 1: 1-tap Menus (left) + Segmented All/Food/Beverages (right)
            val menus = state.catalog?.menus ?: emptyList()
            val activeMenuId = state.catalog?.activeMenuId ?: menus.firstOrNull()?.id
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                modifier = Modifier.fillMaxWidth().padding(horizontal = 12.dp)
            ) {
                if (menus.isNotEmpty()) {
                    LazyRow(
                        modifier = Modifier.weight(1f),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        item {
                            Icon(
                                imageVector = Icons.Default.RestaurantMenu,
                                contentDescription = "Menu",
                                tint = PosColors.Primary,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                        items(menus, key = { it.id }) { menu ->
                            PosChip(
                                label = menu.name,
                                selected = menu.id == activeMenuId,
                                onClick = {
                                    if (menu.id == activeMenuId) return@PosChip
                                    if (state.cart.isNotEmpty()) {
                                        pendingMenuSwitch = menu
                                    } else {
                                        posVm.selectMenu(menu.id)
                                    }
                                }
                            )
                        }
                    }
                } else {
                    Spacer(Modifier.weight(1f))
                }

                // Segmented Type Switch (distinct from orange Category pills)
                Surface(
                    color = PosColors.Surface,
                    shape = RoundedCornerShape(50),
                    border = BorderStroke(1.dp, PosColors.Border)
                ) {
                    Row(
                        modifier = Modifier.padding(3.dp),
                        horizontalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        listOf(
                            null to "All",
                            "FOOD" to "Food",
                            "BEVERAGE" to "Drinks"
                        ).forEach { (typeKey, label) ->
                            val selected = state.selectedProductType == typeKey
                            Surface(
                                onClick = { posVm.selectProductType(typeKey) },
                                color = if (selected) PosColors.SurfaceHover else Color.Transparent,
                                shape = RoundedCornerShape(50)
                            ) {
                                Text(
                                    text = label,
                                    color = if (selected) PosColors.Ink else PosColors.InkMuted,
                                    fontSize = 12.sp,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp)
                                )
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            // Category chips (filtered by active type)
            val cats = (state.catalog?.categories ?: emptyList()).filter { cat ->
                state.selectedProductType == null ||
                    cat.categoryType.equals("BOTH", ignoreCase = true) ||
                    cat.categoryType.equals(state.selectedProductType, ignoreCase = true)
            }
            LazyRow(
                contentPadding = PaddingValues(horizontal = 12.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                item {
                    PosChip(
                        label = "All Categories",
                        selected = state.selectedCategoryId == null,
                        onClick = { posVm.selectCategory(null) }
                    )
                }
                items(cats) { cat ->
                    PosChip(
                        label = cat.name,
                        selected = state.selectedCategoryId == cat.id,
                        onClick = { posVm.selectCategory(cat.id) }
                    )
                }
            }

            Spacer(Modifier.height(8.dp))

            if (state.isLoading) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = PosColors.Primary)
                }
            } else {
                LazyVerticalGrid(
                    columns = GridCells.Adaptive(164.dp),
                    contentPadding = PaddingValues(12.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxSize()
                ) {
                    items(state.filteredProducts, key = { it.productId }) { product ->
                        val qty = state.cart.filter { it.product.productId == product.productId }.sumOf { it.quantity }
                        ProductCard(
                            product = product,
                            cartQuantity = qty,
                            onAdd = { posVm.addToCart(product) },
                            onDecrement = {
                                val lastLine = state.cart.lastOrNull { it.product.productId == product.productId }
                                if (lastLine != null) posVm.updateQuantityByKey(lastLine.lineKey, lastLine.quantity - 1)
                            },
                            onIncrement = { posVm.addToCart(product) }
                        )
                    }
                }
            }
        }

        // Subtle vertical divider
        Box(modifier = Modifier.width(1.dp).fillMaxHeight().background(PosColors.Border))

        // ───── RIGHT: Cart Panel ─────
        CartPanel(
            state = state,
            onUpdateQty = { lineKey, nextQty ->
                val target = state.cart.find { it.lineKey == lineKey }
                if (target != null && target.printedQuantity > 0 && nextQty < target.printedQuantity) {
                    guardPrintedAction("Reduce ${target.product.name} (${target.quantity} → $nextQty)") {
                        posVm.updateQuantityByKey(lineKey, nextQty)
                    }
                } else {
                    posVm.updateQuantityByKey(lineKey, nextQty)
                }
            },
            onEditModifiers = { item ->
                if (item.printedQuantity > 0) {
                    guardPrintedAction("Edit add-ons for sent item: ${item.product.name}") {
                        editingCartItem = item
                    }
                } else {
                    editingCartItem = item
                }
            },
            onEditNote = { item ->
                if (item.printedQuantity > 0) {
                    guardPrintedAction("Edit note for sent item: ${item.product.name}") {
                        noteDialogItem = item
                    }
                } else {
                    noteDialogItem = item
                }
            },
            onSetTable = posVm::setTableLabel,
            onSelectCustomer = { showCustomerSheet = true },
            onClearCustomer = { posVm.setCustomer(null) },
            onHold = posVm::holdOrder,
            onPreBill = posVm::printCurrentPreBill,
            onOpenCheckout = { showCheckoutDialog = true },
            onRequestClear = {
                val hasPrinted = state.cart.any { it.printedQuantity > 0 }
                if (hasPrinted) {
                    guardPrintedAction("Clear cart containing sent kitchen/bar items") {
                        showClearCartConfirm = true
                    }
                } else {
                    showClearCartConfirm = true
                }
            },
            modifier = Modifier.width(370.dp).fillMaxHeight()
        )
    }

    pendingOtpAction?.let { (actionLabel, onApproved) ->
        LaunchedEffect(actionLabel) {
            posVm.loadApprovers("REDUCE_PRINTED_ITEM")
        }
        ReductionOtpDialog(
            actionLabel = actionLabel,
            approvers = approvers,
            discountState = discountState,
            onRequestOtp = { approverId, reason -> posVm.requestReductionOtp(approverId, reason) },
            onVerifyOtp = { approvalId, otp, reason ->
                posVm.verifyReductionOtp(approvalId, otp, reason) {
                    pendingOtpAction = null
                    onApproved()
                }
            },
            onChangeApprover = { posVm.resetReductionOtpState() },
            onDismiss = {
                posVm.resetReductionOtpState()
                pendingOtpAction = null
            }
        )
    }

    if (showClearCartConfirm) {
        AlertDialog(
            onDismissRequest = { showClearCartConfirm = false },
            containerColor = PosColors.Surface,
            title = { Text("Clear Cart?", color = PosColors.Ink, fontWeight = FontWeight.Bold) },
            text = { Text("Remove all items from the current order?", color = PosColors.InkMuted, fontSize = 13.sp) },
            confirmButton = {
                PosButton(
                    text = "Clear Cart",
                    variant = PosButtonVariant.DANGER,
                    onClick = {
                        posVm.clearCart()
                        showClearCartConfirm = false
                    }
                )
            },
            dismissButton = {
                PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = { showClearCartConfirm = false })
            }
        )
    }

    if (showCheckoutDialog) {
        CheckoutDialog(
            state = state,
            onSetPayment = posVm::setPaymentMethod,
            onToggleServiceCharge = {
                if (state.applyServiceCharge) {
                    showRemoveServiceChargeConfirm = true
                } else {
                    posVm.toggleServiceCharge()
                }
            },
            onDiscount = {
                posVm.loadApprovers()
                showDiscountSheet = true
            },
            onDismiss = { showCheckoutDialog = false },
            onConfirmPayment = { cashReceived ->
                showCheckoutDialog = false
                posVm.checkout(cashReceived = cashReceived)
            }
        )
    }

    editingCartItem?.let { item ->
        ModifierPickerDialog(
            product = item.product,
            initialModifiers = item.safeModifiers,
            initialNote = (item.notes as String?).orEmpty(),
            confirmLabel = "Save",
            onDismiss = { editingCartItem = null },
            onConfirm = { selectedMods, note ->
                posVm.updateCartItem(item.lineKey, selectedMods, note)
                editingCartItem = null
            }
        )
    }

    noteDialogItem?.let { item ->
        ItemNoteDialog(
            productName = item.product.name,
            initialNote = (item.notes as String?).orEmpty(),
            onDismiss = { noteDialogItem = null },
            onSave = { note ->
                posVm.updateCartItemNote(item.lineKey, note)
                noteDialogItem = null
            }
        )
    }

    if (showDiscountSheet) {
        LaunchedEffect(showDiscountSheet) {
            posVm.loadApprovers("DISCOUNT")
        }
        DiscountApprovalSheet(
            approvers = approvers,
            discountState = discountState,
            cartSubtotal = posVm.cartSubtotal(),
            onRequest = posVm::requestDiscount,
            onVerify = posVm::verifyDiscountOtp,
            onChangeApprover = { posVm.clearDiscountState() },
            onDismiss = {
                showDiscountSheet = false
                posVm.clearDiscountState()
            }
        )
    }

    if (showCustomerSheet) {
        CustomerSearchSheet(
            customersVm = customersVm,
            onSelect = { customer ->
                posVm.setCustomer(customer)
                showCustomerSheet = false
            },
            onDismiss = { showCustomerSheet = false }
        )
    }

    if (showCheckoutSuccess) {
        CheckoutSuccessDialog(
            order = state.lastOrder,
            cashReceived = state.lastCashReceived,
            changeAmount = state.lastChangeAmount,
            onDismiss = {
                showCheckoutSuccess = false
                posVm.dismissCheckoutSuccess()
            }
        )
    }

    pendingMenuSwitch?.let { targetMenu ->
        AlertDialog(
            onDismissRequest = { pendingMenuSwitch = null },
            containerColor = PosColors.Surface,
            title = { Text("Switch to ${targetMenu.name}?", color = PosColors.Ink, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "Switching menus updates all product prices and will clear your current cart.",
                    color = PosColors.InkMuted
                )
            },
            confirmButton = {
                PosButton(
                    text = "Switch Menu",
                    onClick = {
                        posVm.selectMenu(targetMenu.id)
                        pendingMenuSwitch = null
                    }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { pendingMenuSwitch = null }
                )
            }
        )
    }

    if (showRemoveServiceChargeConfirm) {
        val scPct = state.catalog?.serviceChargePercent ?: 0.0
        val scAmt = posVm.cartServiceChargeAmount()
        val pctLabel = if (scPct % 1.0 == 0.0) "${scPct.toInt()}%" else "$scPct%"
        AlertDialog(
            onDismissRequest = { showRemoveServiceChargeConfirm = false },
            containerColor = PosColors.Surface,
            title = {
                Text(
                    "Remove Service Charge?",
                    color = PosColors.Ink,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Text(
                    "This will remove the $pctLabel service charge (Rs. ${String.format("%.2f", scAmt)}) from the current bill.",
                    color = PosColors.InkMuted
                )
            },
            confirmButton = {
                PosButton(
                    text = "Remove",
                    variant = PosButtonVariant.DANGER,
                    onClick = {
                        posVm.toggleServiceCharge()
                        showRemoveServiceChargeConfirm = false
                    }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showRemoveServiceChargeConfirm = false }
                )
            }
        )
    }

    val ctx = androidx.compose.ui.platform.LocalContext.current
    LaunchedEffect(state.infoMessage) {
        state.infoMessage?.let { msg ->
            android.widget.Toast.makeText(ctx, msg, android.widget.Toast.LENGTH_LONG).show()
            posVm.clearInfoMessage()
        }
    }

    if (previewTickets.isNotEmpty()) {
        ThermalReceiptPreviewDialog(
            tickets = previewTickets,
            onDismiss = { posVm.clearPreviewTickets() }
        )
    }
}

@Composable
private fun SyncStatusPill(syncStatus: SyncStatus, onClick: () -> Unit) {
    val (bg, border, fg, label) = when {
        syncStatus.isSyncing ->
            listOf(PosColors.PrimaryLight, PosColors.PrimaryBorder, Color(0xFFFB923C), "Syncing…")
        !syncStatus.isOnline && syncStatus.pendingCount > 0 ->
            listOf(PosColors.DangerBg, PosColors.DangerBorder, Color(0xFFFDA4AF), "Offline (${syncStatus.pendingCount})")
        !syncStatus.isOnline ->
            listOf(PosColors.DangerBg, PosColors.DangerBorder, Color(0xFFFDA4AF), "Offline")
        syncStatus.pendingCount > 0 ->
            listOf(PosColors.WarningBg, PosColors.WarningBorder, Color(0xFFFDE047), "Sync (${syncStatus.pendingCount})")
        else ->
            listOf(PosColors.SuccessBg, PosColors.SuccessBorder, Color(0xFF86EFAC), "Online")
    }

    Surface(
        onClick = onClick,
        color = bg as Color,
        shape = RoundedCornerShape(50),
        border = BorderStroke(1.dp, border as Color)
    ) {
        Row(
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp),
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(8.dp)
                    .clip(CircleShape)
                    .background(fg as Color)
            )
            Text(
                text = label as String,
                color = fg,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
        }
    }
}

// ── Uniform-height Split-Tap Product Card ──
@Composable
private fun ProductCard(
    product: PosProduct,
    cartQuantity: Int,
    onAdd: () -> Unit,
    onDecrement: () -> Unit,
    onIncrement: () -> Unit
) {
    val isSelected = cartQuantity > 0
    val typeDotColor = if (product.productType.equals("BEVERAGE", ignoreCase = true)) {
        Color(0xFF38BDF8) // sky-400 for beverages
    } else {
        PosColors.Primary // orange for food
    }

    Surface(
        color = if (isSelected) PosColors.PrimaryLight else PosColors.Surface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, if (isSelected) PosColors.Primary else PosColors.Border),
        modifier = Modifier.fillMaxWidth().height(112.dp)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            // Card tap zones: whole card when unselected; left (-) / right (+) halves when selected
            if (!isSelected) {
                Box(modifier = Modifier.fillMaxSize().clickable(onClick = onAdd))
            } else {
                Row(modifier = Modifier.fillMaxSize()) {
                    Box(modifier = Modifier.weight(1f).fillMaxHeight().clickable(onClick = onDecrement))
                    Box(modifier = Modifier.weight(1f).fillMaxHeight().clickable(onClick = onIncrement))
                }
            }

            // Card content
            Column(
                modifier = Modifier.fillMaxSize().padding(12.dp),
                verticalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = product.name,
                    color = PosColors.Ink,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis,
                    lineHeight = 17.sp
                )

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(6.dp)
                                .clip(CircleShape)
                                .background(typeDotColor)
                        )
                        Text(
                            text = product.categoryName,
                            color = PosColors.InkMuted,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (product.safeModifierGroups.isNotEmpty()) {
                            Text(
                                text = "• + Add-ons",
                                color = PosColors.Primary,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1
                            )
                        }
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Rs. ${String.format("%.0f", product.price)}",
                            color = if (isSelected) Color(0xFFFB923C) else PosColors.Primary,
                            fontSize = 15.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                    }
                }
            }
        }
    }
}

// ── Atomic Cart Panel ──
@Composable
private fun CartPanel(
    state: PosUiState,
    onUpdateQty: (String, Int) -> Unit,
    onEditModifiers: (CartItem) -> Unit,
    onEditNote: (CartItem) -> Unit,
    onSetTable: (String) -> Unit,
    onSelectCustomer: () -> Unit,
    onClearCustomer: () -> Unit,
    onHold: () -> Unit,
    onPreBill: () -> Unit,
    onOpenCheckout: () -> Unit,
    onRequestClear: () -> Unit,
    modifier: Modifier
) {
    val totalQty = state.cart.sumOf { it.quantity }
    Surface(
        color = PosColors.Surface,
        tonalElevation = 0.dp,
        modifier = modifier
    ) {
        Column(modifier = Modifier.fillMaxSize().padding(14.dp)) {
            // Header: "Current Order (N)" + [Customer] [Pre-Bill] [Clear]
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = if (totalQty > 0) "Current Order ($totalQty)" else "Current Order",
                    color = PosColors.Ink,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    IconButton(onClick = onSelectCustomer, modifier = Modifier.size(34.dp)) {
                        Icon(
                            imageVector = if (state.selectedCustomer != null) Icons.Default.Person else Icons.Default.PersonAdd,
                            contentDescription = "Add Customer",
                            tint = if (state.selectedCustomer != null) PosColors.Primary else PosColors.InkSecondary,
                            modifier = Modifier.size(19.dp)
                        )
                    }
                    IconButton(
                        onClick = onPreBill,
                        enabled = state.cart.isNotEmpty() && !state.isSubmitting,
                        modifier = Modifier.size(34.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Print,
                            contentDescription = "Pre-Bill",
                            tint = if (state.cart.isNotEmpty()) PosColors.InkSecondary else PosColors.InkMuted.copy(alpha = 0.4f),
                            modifier = Modifier.size(19.dp)
                        )
                    }
                    IconButton(
                        onClick = onRequestClear,
                        enabled = state.cart.isNotEmpty(),
                        modifier = Modifier.size(34.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Default.DeleteOutline,
                            contentDescription = "Clear Cart",
                            tint = if (state.cart.isNotEmpty()) PosColors.Danger else PosColors.InkMuted.copy(alpha = 0.4f),
                            modifier = Modifier.size(19.dp)
                        )
                    }
                }
            }

            if (state.selectedCustomer != null) {
                Spacer(Modifier.height(4.dp))
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(8.dp))
                        .background(PosColors.Primary.copy(alpha = 0.12f))
                        .padding(horizontal = 10.dp, vertical = 4.dp)
                ) {
                    Icon(Icons.Default.Person, null, tint = PosColors.Primary, modifier = Modifier.size(14.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = state.selectedCustomer.name,
                        color = PosColors.Ink,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f)
                    )
                    Icon(
                        Icons.Default.Close,
                        contentDescription = "Remove customer",
                        tint = PosColors.InkMuted,
                        modifier = Modifier.size(16.dp).clickable(onClick = onClearCustomer)
                    )
                }
            }

            Spacer(Modifier.height(6.dp))

            PosTextField(
                value = state.tableLabel,
                onValueChange = onSetTable,
                label = "",
                placeholder = "Table / Label (e.g. T-04)",
                modifier = Modifier.fillMaxWidth()
            )

            HorizontalDivider(color = PosColors.Border, modifier = Modifier.padding(vertical = 8.dp))

            // Spacious scrollable cart list (~4–5+ items visible!)
            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                itemsIndexed(state.cart, key = { index, item -> "${index}_${item.lineKey}" }) { _, item ->
                    CartItemRow(
                        item = item,
                        onUpdateQty = { onUpdateQty(item.lineKey, it) },
                        onEditModifiers = { onEditModifiers(item) },
                        onEditNote = { onEditNote(item) }
                    )
                }
                if (state.cart.isEmpty()) {
                    item {
                        Box(
                            modifier = Modifier.fillMaxWidth().padding(32.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("Cart is empty", color = PosColors.InkMuted, fontSize = 14.sp)
                        }
                    }
                }
            }

            HorizontalDivider(color = PosColors.Border, modifier = Modifier.padding(vertical = 8.dp))

            val subtotal = state.cart.sumOf { it.lineTotal }
            val discount = state.discountAmount
            val netAfterDiscount = (subtotal - discount).coerceAtLeast(0.0)
            val branchScPct = state.catalog?.serviceChargePercent ?: 0.0
            val effectiveScPct = if (state.applyServiceCharge) branchScPct else 0.0
            val serviceChargeAmt = subtotal * effectiveScPct / 100.0
            val total = netAfterDiscount + serviceChargeAmt

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("Total", color = PosColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                    val metaNote = buildList {
                        if (effectiveScPct > 0) {
                            val pct = if (effectiveScPct % 1.0 == 0.0) "${effectiveScPct.toInt()}%" else "$effectiveScPct%"
                            add("incl. $pct SC")
                        }
                        if (discount > 0) add("-Rs. ${String.format("%.0f", discount)} disc")
                    }.joinToString(" • ")
                    if (metaNote.isNotEmpty()) {
                        Text(metaNote, color = PosColors.InkMuted, fontSize = 11.sp)
                    }
                }
                Text(
                    text = "Rs. ${String.format("%.0f", total)}",
                    color = PosColors.Primary,
                    fontSize = 20.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            }

            Spacer(Modifier.height(10.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PosButton(
                    text = "Hold",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = onHold,
                    enabled = state.cart.isNotEmpty() && !state.isSubmitting,
                    modifier = Modifier.weight(1f)
                )
                PosButton(
                    text = "Checkout",
                    onClick = onOpenCheckout,
                    isLoading = state.isSubmitting,
                    enabled = state.cart.isNotEmpty() && !state.isSubmitting,
                    modifier = Modifier.weight(1.4f)
                )
            }
        }
    }
}

@Composable
private fun CheckoutDialog(
    state: PosUiState,
    onSetPayment: (String) -> Unit,
    onToggleServiceCharge: () -> Unit,
    onDiscount: () -> Unit,
    onDismiss: () -> Unit,
    onConfirmPayment: (Double?) -> Unit
) {
    val subtotal = state.cart.sumOf { it.lineTotal }
    val discount = state.discountAmount
    val netAfterDiscount = (subtotal - discount).coerceAtLeast(0.0)
    val branchScPct = state.catalog?.serviceChargePercent ?: 0.0
    val effectiveScPct = if (state.applyServiceCharge) branchScPct else 0.0
    val serviceChargeAmt = subtotal * effectiveScPct / 100.0
    val total = netAfterDiscount + serviceChargeAmt

    var cashReceivedText by remember { mutableStateOf("") }
    val parsedCash = cashReceivedText.trim().toDoubleOrNull()
    val isCash = state.paymentMethod == "CASH"
    val isCashShort = isCash && parsedCash != null && parsedCash < total
    val changeAmount = if (isCash && parsedCash != null && parsedCash >= total) parsedCash - total else 0.0
    val shortAmount = if (isCashShort && parsedCash != null) total - parsedCash else 0.0

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = PosColors.Surface,
        title = {
            Text(
                text = "Checkout & Payment",
                color = PosColors.Ink,
                fontSize = 18.sp,
                fontWeight = FontWeight.ExtraBold
            )
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                // Bill breakdown
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(PosColors.SurfaceHover.copy(alpha = 0.5f))
                        .padding(12.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    SummaryRow("Subtotal", "Rs. ${String.format("%.0f", subtotal)}")
                    if (branchScPct > 0) {
                        val pctLabel = if (branchScPct % 1.0 == 0.0) "${branchScPct.toInt()}%" else "$branchScPct%"
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = if (state.applyServiceCharge) "Service Charge ($pctLabel)" else "Service Charge (Off)",
                                    color = if (state.applyServiceCharge) PosColors.InkSecondary else PosColors.InkMuted,
                                    fontSize = 13.sp
                                )
                                Text(
                                    text = if (state.applyServiceCharge) "Remove" else "Add",
                                    color = PosColors.Primary,
                                    fontSize = 12.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.clickable(onClick = onToggleServiceCharge)
                                )
                            }
                            Text(
                                text = if (state.applyServiceCharge) "Rs. ${String.format("%.0f", serviceChargeAmt)}" else "Rs. 0",
                                color = if (state.applyServiceCharge) PosColors.Ink else PosColors.InkMuted,
                                fontSize = 13.sp
                            )
                        }
                    }
                    if (discount > 0) {
                        SummaryRow("Discount", "- Rs. ${String.format("%.0f", discount)}", valueColor = PosColors.Danger)
                    }
                    HorizontalDivider(color = PosColors.Border, modifier = Modifier.padding(vertical = 2.dp))
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text("Total", color = PosColors.Ink, fontSize = 16.sp, fontWeight = FontWeight.ExtraBold)
                        Text("Rs. ${String.format("%.0f", total)}", color = PosColors.Primary, fontSize = 20.sp, fontWeight = FontWeight.ExtraBold)
                    }
                }

                // Discount OTP button
                if (!state.isDiscountApproved()) {
                    PosButton(
                        text = "Apply Discount (Manager OTP)",
                        variant = PosButtonVariant.SECONDARY,
                        onClick = onDiscount,
                        leadingIcon = { Icon(Icons.Default.Discount, null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.fillMaxWidth()
                    )
                }

                // Payment Method selector
                Text(
                    text = "Payment Method",
                    color = PosColors.InkSecondary,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Bold
                )
                Row(
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    listOf("CASH", "CARD").forEach { method ->
                        val selected = state.paymentMethod == method
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (selected) PosColors.Primary else PosColors.SurfaceHover,
                            border = BorderStroke(1.dp, if (selected) PosColors.Primary else PosColors.Border),
                            modifier = Modifier
                                .weight(1f)
                                .clickable { onSetPayment(method) }
                        ) {
                            Box(
                                contentAlignment = Alignment.Center,
                                modifier = Modifier.padding(vertical = 12.dp)
                            ) {
                                Text(
                                    text = method,
                                    color = if (selected) Color.White else PosColors.Ink,
                                    fontSize = 14.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }
                    }
                }

                // Cash received & live change calculator
                if (isCash) {
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        OutlinedTextField(
                            value = cashReceivedText,
                            onValueChange = { input ->
                                if (input.isEmpty() || input.matches(Regex("^\\d*\\.?\\d{0,2}$"))) {
                                    cashReceivedText = input
                                }
                            },
                            label = { Text("Cash Received (Rs.)", fontSize = 12.sp) },
                            placeholder = { Text("Exact: ${String.format("%.0f", total)}", fontSize = 12.sp) },
                            singleLine = true,
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                            modifier = Modifier.fillMaxWidth(),
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = PosColors.Primary,
                                unfocusedBorderColor = PosColors.Border,
                                focusedTextColor = PosColors.Ink,
                                unfocusedTextColor = PosColors.Ink
                            )
                        )
                        // Quick Sri Lankan note buttons
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            listOf("Exact" to total, "500" to 500.0, "1000" to 1000.0, "2000" to 2000.0, "5000" to 5000.0).forEach { (label, amt) ->
                                Surface(
                                    shape = RoundedCornerShape(8.dp),
                                    color = PosColors.SurfaceHover,
                                    border = BorderStroke(1.dp, PosColors.Border),
                                    modifier = Modifier
                                        .weight(1f)
                                        .clickable {
                                            cashReceivedText = if (amt % 1.0 == 0.0) amt.toInt().toString() else String.format("%.2f", amt)
                                        }
                                ) {
                                    Box(contentAlignment = Alignment.Center, modifier = Modifier.padding(vertical = 7.dp)) {
                                        Text(label, color = PosColors.Ink, fontSize = 11.sp, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }
                        if (parsedCash != null) {
                            Row(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clip(RoundedCornerShape(8.dp))
                                    .background(if (isCashShort) PosColors.DangerBg else PosColors.SuccessBg)
                                    .padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = if (isCashShort) "Short by" else "Change to Return",
                                    color = if (isCashShort) Color(0xFFFDA4AF) else Color(0xFF86EFAC),
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = "Rs. ${String.format("%.2f", if (isCashShort) shortAmount else changeAmount)}",
                                    color = if (isCashShort) Color(0xFFFDA4AF) else Color(0xFF86EFAC),
                                    fontSize = 16.sp,
                                    fontWeight = FontWeight.ExtraBold
                                )
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            PosButton(
                text = "Pay  •  Rs. ${String.format("%.0f", total)}",
                onClick = {
                    val tender = if (isCash) parsedCash else null
                    onConfirmPayment(tender)
                },
                enabled = !isCashShort && !state.isSubmitting,
                isLoading = state.isSubmitting
            )
        },
        dismissButton = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
        }
    )
}

private fun PosUiState.isDiscountApproved() = discountApprovalId != null

@Composable
private fun CartItemRow(
    item: CartItem,
    onUpdateQty: (Int) -> Unit,
    onEditModifiers: () -> Unit,
    onEditNote: () -> Unit
) {
    val safeNote = (item.notes as String?).orEmpty()
    val hasModGroups = item.product.safeModifierGroups.isNotEmpty()
    val hasMods = item.safeModifiers.isNotEmpty()

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(10.dp))
            .background(PosColors.SurfaceHover.copy(alpha = 0.45f))
            .padding(horizontal = 10.dp, vertical = 8.dp),
        verticalArrangement = Arrangement.spacedBy(5.dp)
    ) {
        // Row 1: Item Name + Right-aligned Line Total
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = item.product.name,
                color = PosColors.Ink,
                fontSize = 14.sp,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis,
                modifier = Modifier.weight(1f).padding(end = 6.dp)
            )
            if (item.printedQuantity > 0) {
                Surface(
                    shape = RoundedCornerShape(5.dp),
                    color = PosColors.WarningBg,
                    border = BorderStroke(1.dp, PosColors.WarningBorder),
                    modifier = Modifier.padding(end = 6.dp)
                ) {
                    Text(
                        text = "Sent: ${item.printedQuantity}",
                        color = Color(0xFFFDE047),
                        fontSize = 10.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 5.dp, vertical = 2.dp)
                    )
                }
            }
            Text(
                text = "Rs. ${String.format("%.0f", item.lineTotal)}",
                color = PosColors.Ink,
                fontSize = 14.sp,
                fontWeight = FontWeight.ExtraBold
            )
        }

        // Row 2: Modifiers & Note (if any) — readable 12sp
        if (hasMods) {
            val modSummary = item.safeModifiers.joinToString(", ") {
                if (it.quantity > 1) "+${it.quantity}x ${it.name}" else "+${it.name}"
            }
            Text(
                text = modSummary,
                color = PosColors.Primary,
                fontSize = 12.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        if (safeNote.isNotBlank()) {
            Text(
                text = "Note: $safeNote",
                color = PosColors.InkMuted,
                fontSize = 12.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }

        // Row 3: Compact action chips on left + QuantityStepper on right
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (hasModGroups) {
                    Surface(
                        shape = RoundedCornerShape(6.dp),
                        color = if (hasMods) PosColors.Primary.copy(alpha = 0.16f) else PosColors.Surface,
                        border = BorderStroke(1.dp, if (hasMods) PosColors.Primary else PosColors.Border),
                        modifier = Modifier.clickable(onClick = onEditModifiers)
                    ) {
                        Text(
                            text = if (hasMods) "Edit Add-ons" else "+ Add-ons",
                            color = if (hasMods) PosColors.Primary else PosColors.Ink,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp)
                        )
                    }
                }
                Surface(
                    shape = RoundedCornerShape(6.dp),
                    color = if (safeNote.isNotBlank()) PosColors.Primary.copy(alpha = 0.16f) else PosColors.Surface,
                    border = BorderStroke(1.dp, if (safeNote.isNotBlank()) PosColors.Primary else PosColors.Border),
                    modifier = Modifier.clickable(onClick = onEditNote)
                ) {
                    Text(
                        text = if (safeNote.isNotBlank()) "Edit Note" else "+ Note",
                        color = if (safeNote.isNotBlank()) PosColors.Primary else PosColors.InkMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 8.dp, vertical = 5.dp)
                    )
                }
            }
            QuantityStepper(
                quantity = item.quantity,
                onDecrement = { onUpdateQty(item.quantity - 1) },
                onIncrement = { onUpdateQty(item.quantity + 1) }
            )
        }
    }
}

@Composable
private fun ReductionOtpDialog(
    actionLabel: String,
    approvers: List<DiscountApprover>,
    discountState: DiscountState,
    onRequestOtp: (Int, String) -> Unit,
    onVerifyOtp: (Int, String, String) -> Unit,
    onChangeApprover: () -> Unit = {},
    onDismiss: () -> Unit
) {
    var selectedApproverId by remember { mutableStateOf(approvers.firstOrNull()?.id) }
    var reason by remember { mutableStateOf("") }
    var otpCode by remember { mutableStateOf("") }

    LaunchedEffect(approvers) {
        if (selectedApproverId == null && approvers.isNotEmpty()) {
            selectedApproverId = approvers.first().id
        }
    }

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = PosColors.Surface,
        title = {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = "Manager OTP Required",
                    color = PosColors.Ink,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = actionLabel,
                    color = PosColors.Primary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold
                )
            }
        },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "This item was already sent to the kitchen/bar. Manager SMS OTP approval is required to modify or reduce it.",
                    color = PosColors.InkMuted,
                    fontSize = 12.sp
                )
                if (discountState is DiscountState.AwaitingOtp) {
                    OutlinedTextField(
                        value = otpCode,
                        onValueChange = { otpCode = it },
                        label = { Text("Enter SMS OTP", fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = PosColors.Primary,
                            unfocusedBorderColor = PosColors.Border,
                            focusedTextColor = PosColors.Ink,
                            unfocusedTextColor = PosColors.Ink
                        )
                    )
                    if (!discountState.error.isNullOrBlank()) {
                        Text(discountState.error, color = PosColors.Danger, fontSize = 12.sp)
                    }
                    if (approvers.size > 1) {
                        TextButton(
                            onClick = {
                                otpCode = ""
                                onChangeApprover()
                            },
                            modifier = Modifier.align(Alignment.CenterHorizontally)
                        ) {
                            Text("Change Approver / Resend", fontSize = 12.sp)
                        }
                    }
                } else {
                    ApproverPickerSection(
                        approvers = approvers,
                        selectedApproverId = selectedApproverId,
                        onSelect = { selectedApproverId = it.id }
                    )
                    OutlinedTextField(
                        value = reason,
                        onValueChange = { reason = it },
                        label = { Text("Reason (required)", fontSize = 12.sp) },
                        placeholder = { Text("e.g. Guest changed mind", fontSize = 12.sp) },
                        singleLine = true,
                        modifier = Modifier.fillMaxWidth(),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = PosColors.Primary,
                            unfocusedBorderColor = PosColors.Border,
                            focusedTextColor = PosColors.Ink,
                            unfocusedTextColor = PosColors.Ink
                        )
                    )
                }
                if (discountState is DiscountState.Error) {
                    Text(discountState.message, color = PosColors.Danger, fontSize = 12.sp)
                }
            }
        },
        confirmButton = {
            if (discountState is DiscountState.AwaitingOtp) {
                PosButton(
                    text = "Verify & Proceed",
                    enabled = otpCode.trim().length >= 4,
                    onClick = { onVerifyOtp(discountState.approvalId, otpCode.trim(), reason.trim()) }
                )
            } else {
                PosButton(
                    text = "Send OTP",
                    isLoading = discountState is DiscountState.Loading,
                    enabled = selectedApproverId != null && reason.trim().length >= 2,
                    onClick = { onRequestOtp(selectedApproverId!!, reason.trim()) }
                )
            }
        },
        dismissButton = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
        }
    )
}

@Composable
private fun ItemNoteDialog(
    productName: String,
    initialNote: String,
    onDismiss: () -> Unit,
    onSave: (String) -> Unit
) {
    var noteText by remember { mutableStateOf(initialNote) }
    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = PosColors.Surface,
        title = {
            Text(
                text = "Note for $productName",
                color = PosColors.Ink,
                fontSize = 16.sp,
                fontWeight = FontWeight.Bold
            )
        },
        text = {
            OutlinedTextField(
                value = noteText,
                onValueChange = { noteText = it },
                placeholder = { Text("e.g. Less spicy, no onions, takeaway pack", fontSize = 12.sp) },
                modifier = Modifier.fillMaxWidth(),
                minLines = 2,
                maxLines = 4,
                colors = OutlinedTextFieldDefaults.colors(
                    focusedBorderColor = PosColors.Primary,
                    unfocusedBorderColor = PosColors.Border,
                    focusedTextColor = PosColors.Ink,
                    unfocusedTextColor = PosColors.Ink
                )
            )
        },
        confirmButton = {
            PosButton(text = "Save Note", onClick = { onSave(noteText) })
        },
        dismissButton = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
        }
    )
}

@Composable
private fun ModifierPickerDialog(
    product: PosProduct,
    initialModifiers: List<SelectedModifier> = emptyList(),
    initialNote: String = "",
    confirmLabel: String = "Add",
    onDismiss: () -> Unit,
    onConfirm: (List<SelectedModifier>, String) -> Unit
) {
    val selectedQty = remember {
        mutableStateMapOf<Int, Int>().apply {
            initialModifiers.forEach { put(it.optionId, it.quantity) }
        }
    }
    var noteText by remember { mutableStateOf(initialNote) }
    var validationError by remember { mutableStateOf<String?>(null) }

    val extraTotal = product.safeModifierGroups.sumOf { g ->
        g.options.sumOf { o -> o.priceDelta * (selectedQty[o.id] ?: 0) }
    }
    val finalUnitTotal = product.price + extraTotal

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = PosColors.Surface,
        title = {
            Column {
                Text(
                    text = product.name,
                    color = PosColors.Ink,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = "Base Rs. ${String.format("%.0f", product.price)} • Choose add-ons & note",
                    color = PosColors.InkMuted,
                    fontSize = 12.sp
                )
            }
        },
        text = {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.heightIn(max = 400.dp)
            ) {
                product.safeModifierGroups.forEach { group ->
                    item(key = "grp-${group.id}") {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = group.name,
                                    color = PosColors.Ink,
                                    fontSize = 13.sp,
                                    fontWeight = FontWeight.Bold
                                )
                                Text(
                                    text = buildString {
                                        append(if (group.selectionType == "SINGLE") "Pick 1" else "Multiple")
                                        if (group.minSelect > 0) append(" • Req")
                                    },
                                    color = PosColors.InkMuted,
                                    fontSize = 11.sp
                                )
                            }
                            group.options.forEach { opt ->
                                val q = selectedQty[opt.id] ?: 0
                                val isSelected = q > 0
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(10.dp))
                                        .background(if (isSelected) PosColors.Primary.copy(alpha = 0.14f) else PosColors.SurfaceHover)
                                        .clickable {
                                            validationError = null
                                            if (group.selectionType == "SINGLE") {
                                                group.options.forEach { selectedQty.remove(it.id) }
                                                if (!isSelected) selectedQty[opt.id] = 1
                                            } else {
                                                if (isSelected) selectedQty.remove(opt.id) else selectedQty[opt.id] = 1
                                            }
                                        }
                                        .padding(horizontal = 10.dp, vertical = 8.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(modifier = Modifier.weight(1f)) {
                                        Text(
                                            text = opt.name,
                                            color = PosColors.Ink,
                                            fontSize = 13.sp,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = if (opt.priceDelta > 0) "+Rs. ${String.format("%.0f", opt.priceDelta)}" else "Free",
                                            color = if (opt.priceDelta > 0) PosColors.Primary else PosColors.InkMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                    if (isSelected && group.selectionType == "MULTIPLE") {
                                        QuantityStepper(
                                            quantity = q,
                                            onDecrement = {
                                                if (q <= 1) selectedQty.remove(opt.id)
                                                else selectedQty[opt.id] = q - 1
                                            },
                                            onIncrement = {
                                                selectedQty[opt.id] = q + 1
                                            }
                                        )
                                    } else if (isSelected) {
                                        Text("✓", color = PosColors.Primary, fontWeight = FontWeight.ExtraBold, fontSize = 15.sp)
                                    }
                                }
                            }
                        }
                    }
                }
                item(key = "kitchen-note") {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = "Kitchen Note (optional)",
                            color = PosColors.Ink,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.Bold
                        )
                        OutlinedTextField(
                            value = noteText,
                            onValueChange = { noteText = it },
                            placeholder = { Text("e.g. Less spicy, no onions", fontSize = 12.sp) },
                            modifier = Modifier.fillMaxWidth(),
                            singleLine = true,
                            colors = OutlinedTextFieldDefaults.colors(
                                focusedBorderColor = PosColors.Primary,
                                unfocusedBorderColor = PosColors.Border,
                                focusedTextColor = PosColors.Ink,
                                unfocusedTextColor = PosColors.Ink
                            )
                        )
                    }
                }
                validationError?.let { err ->
                    item(key = "err") {
                        Text(text = err, color = PosColors.Danger, fontSize = 12.sp)
                    }
                }
            }
        },
        confirmButton = {
            PosButton(
                text = "$confirmLabel  •  Rs. ${String.format("%.0f", finalUnitTotal)}",
                onClick = {
                    val chosen = mutableListOf<SelectedModifier>()
                    for (group in product.safeModifierGroups) {
                        var groupSelectedCount = 0
                        for (opt in group.options) {
                            val q = selectedQty[opt.id] ?: 0
                            if (q > 0) {
                                groupSelectedCount += 1
                                chosen.add(
                                    SelectedModifier(
                                        optionId = opt.id,
                                        groupName = group.name,
                                        name = opt.name,
                                        priceDelta = opt.priceDelta,
                                        quantity = q
                                    )
                                )
                            }
                        }
                        if (groupSelectedCount < group.minSelect) {
                            validationError = "Select at least ${group.minSelect} option(s) for ${group.name}"
                            return@PosButton
                        }
                        if (group.maxSelect != null && groupSelectedCount > group.maxSelect) {
                            validationError = "Select at most ${group.maxSelect} option(s) for ${group.name}"
                            return@PosButton
                        }
                    }
                    onConfirm(chosen, noteText)
                }
            )
        },
        dismissButton = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
        }
    )
}
