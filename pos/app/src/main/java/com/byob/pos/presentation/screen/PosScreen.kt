package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.lazy.items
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
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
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
    val discountState by posVm.discountState.collectAsState()
    val approvers by posVm.approvers.collectAsState()

    var showDiscountSheet by remember { mutableStateOf(false) }
    var showCustomerSheet by remember { mutableStateOf(false) }
    var showCheckoutSuccess by remember { mutableStateOf(false) }
    var pendingMenuSwitch by remember { mutableStateOf<PosMenuInfo?>(null) }
    var showRemoveServiceChargeConfirm by remember { mutableStateOf(false) }

    LaunchedEffect(state.checkoutSuccess) {
        if (state.checkoutSuccess) showCheckoutSuccess = true
    }

    state.error?.let { err ->
        LaunchedEffect(err) {
            posVm.clearError()
        }
    }

    Row(modifier = Modifier.fillMaxSize()) {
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
                        val qty = state.cart.find { it.product.productId == product.productId }?.quantity ?: 0
                        ProductCard(
                            product = product,
                            cartQuantity = qty,
                            onAdd = { posVm.addToCart(product) },
                            onDecrement = { posVm.updateQuantity(product.productId, qty - 1) },
                            onIncrement = { posVm.updateQuantity(product.productId, qty + 1) }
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
            onUpdateQty = posVm::updateQuantity,
            onSetTable = posVm::setTableLabel,
            onSelectCustomer = { showCustomerSheet = true },
            onClearCustomer = { posVm.setCustomer(null) },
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
            onHold = posVm::holdOrder,
            onPreBill = posVm::printCurrentPreBill,
            onCheckout = posVm::checkout,
            onClear = posVm::clearCart,
            modifier = Modifier.width(330.dp).fillMaxHeight()
        )
    }

    if (showDiscountSheet) {
        DiscountApprovalSheet(
            approvers = approvers,
            discountState = discountState,
            cartSubtotal = posVm.cartSubtotal(),
            onRequest = posVm::requestDiscount,
            onVerify = posVm::verifyDiscountOtp,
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
            android.widget.Toast.makeText(ctx, msg, android.widget.Toast.LENGTH_SHORT).show()
            posVm.clearInfoMessage()
        }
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
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Rs. ${String.format("%.0f", product.price)}",
                            color = if (isSelected) Color(0xFFFB923C) else PosColors.Primary,
                            fontSize = 13.sp,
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
    onUpdateQty: (Int, Int) -> Unit,
    onSetTable: (String) -> Unit,
    onSelectCustomer: () -> Unit,
    onClearCustomer: () -> Unit,
    onSetPayment: (String) -> Unit,
    onToggleServiceCharge: () -> Unit,
    onDiscount: () -> Unit,
    onHold: () -> Unit,
    onPreBill: () -> Unit,
    onCheckout: () -> Unit,
    onClear: () -> Unit,
    modifier: Modifier
) {
    Surface(
        color = PosColors.Surface,
        tonalElevation = 0.dp,
        modifier = modifier
    ) {
        Column(modifier = Modifier.fillMaxSize().padding(14.dp)) {
            Text(
                text = "Current Order",
                color = PosColors.Ink,
                fontSize = 16.sp,
                fontWeight = FontWeight.ExtraBold
            )

            Spacer(Modifier.height(10.dp))

            PosTextField(
                value = state.tableLabel,
                onValueChange = onSetTable,
                label = "",
                placeholder = "Table / Label (e.g. T-04)",
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(Modifier.height(8.dp))

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Default.Person, null, tint = PosColors.InkMuted, modifier = Modifier.size(18.dp))
                if (state.selectedCustomer != null) {
                    Text(
                        text = state.selectedCustomer.name,
                        color = PosColors.Ink,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.SemiBold,
                        modifier = Modifier.weight(1f)
                    )
                    IconButton(onClick = onClearCustomer, modifier = Modifier.size(24.dp)) {
                        Icon(Icons.Default.Close, null, tint = PosColors.InkMuted, modifier = Modifier.size(16.dp))
                    }
                } else {
                    Text(
                        text = "Add Customer",
                        color = PosColors.Primary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.clickable(onClick = onSelectCustomer).padding(vertical = 4.dp)
                    )
                }
            }

            HorizontalDivider(color = PosColors.Border, modifier = Modifier.padding(vertical = 10.dp))

            LazyColumn(
                modifier = Modifier.weight(1f),
                verticalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                items(state.cart, key = { it.product.productId }) { item ->
                    CartItemRow(item = item, onUpdateQty = { onUpdateQty(item.product.productId, it) })
                }
                if (state.cart.isEmpty()) {
                    item {
                        Box(
                            modifier = Modifier.fillMaxWidth().padding(32.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("Cart is empty", color = PosColors.InkMuted, fontSize = 13.sp)
                        }
                    }
                }
            }

            HorizontalDivider(color = PosColors.Border, modifier = Modifier.padding(vertical = 10.dp))

            val subtotal = state.cart.sumOf { it.lineTotal }
            val discount = state.discountAmount
            val netAfterDiscount = (subtotal - discount).coerceAtLeast(0.0)
            val branchScPct = state.catalog?.serviceChargePercent ?: 0.0
            val effectiveScPct = if (state.applyServiceCharge) branchScPct else 0.0
            val serviceChargeAmt = netAfterDiscount * effectiveScPct / 100.0
            val total = netAfterDiscount + serviceChargeAmt

            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                SummaryRow("Subtotal", "Rs. ${String.format("%.0f", subtotal)}")
                if (discount > 0) {
                    SummaryRow("Discount", "- Rs. ${String.format("%.0f", discount)}", valueColor = PosColors.Danger)
                }
                if (branchScPct > 0) {
                    val pctLabel = if (branchScPct % 1.0 == 0.0) "${branchScPct.toInt()}%" else "$branchScPct%"
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = if (state.applyServiceCharge) "Service Charge ($pctLabel)" else "Service Charge (Off)",
                                color = if (state.applyServiceCharge) PosColors.InkSecondary else PosColors.InkMuted,
                                fontSize = 12.sp
                            )
                            Text(
                                text = if (state.applyServiceCharge) "Remove" else "Add",
                                color = PosColors.Primary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.clickable(onClick = onToggleServiceCharge)
                            )
                        }
                        Text(
                            text = if (state.applyServiceCharge) "Rs. ${String.format("%.0f", serviceChargeAmt)}" else "Rs. 0",
                            color = if (state.applyServiceCharge) PosColors.Ink else PosColors.InkMuted,
                            fontSize = 12.sp
                        )
                    }
                }
                SummaryRow("Total", "Rs. ${String.format("%.0f", total)}", bold = true, valueColor = PosColors.Primary)
            }

            Spacer(Modifier.height(10.dp))

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                listOf("CASH", "CARD").forEach { method ->
                    PosChip(
                        label = method,
                        selected = state.paymentMethod == method,
                        onClick = { onSetPayment(method) }
                    )
                }
            }

            Spacer(Modifier.height(10.dp))

            if (state.cart.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (!state.isDiscountApproved()) {
                        PosButton(
                            text = "Discount",
                            variant = PosButtonVariant.SECONDARY,
                            onClick = onDiscount,
                            leadingIcon = { Icon(Icons.Default.Discount, null, modifier = Modifier.size(16.dp)) },
                            modifier = Modifier.weight(1f)
                        )
                    }
                    PosButton(
                        text = "Pre-Bill",
                        variant = PosButtonVariant.SECONDARY,
                        onClick = onPreBill,
                        enabled = !state.isSubmitting,
                        leadingIcon = { Icon(Icons.Default.Print, null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.weight(1f)
                    )
                }
                Spacer(Modifier.height(8.dp))
            }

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
                    onClick = onCheckout,
                    isLoading = state.isSubmitting,
                    enabled = state.cart.isNotEmpty() && !state.isSubmitting,
                    modifier = Modifier.weight(1f)
                )
            }

            if (state.cart.isNotEmpty()) {
                TextButton(onClick = onClear, modifier = Modifier.fillMaxWidth()) {
                    Text("Clear Cart", color = PosColors.Danger, fontSize = 12.sp, fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

private fun PosUiState.isDiscountApproved() = discountApprovalId != null

@Composable
private fun CartItemRow(item: CartItem, onUpdateQty: (Int) -> Unit) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Column(modifier = Modifier.weight(1f)) {
            Text(
                text = item.product.name,
                color = PosColors.Ink,
                fontSize = 12.sp,
                fontWeight = FontWeight.SemiBold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
            Text(
                text = "Rs. ${String.format("%.0f", item.product.price)} × ${item.quantity}",
                color = PosColors.InkMuted,
                fontSize = 11.sp
            )
        }
        QuantityStepper(
            quantity = item.quantity,
            onDecrement = { onUpdateQty(item.quantity - 1) },
            onIncrement = { onUpdateQty(item.quantity + 1) }
        )
    }
}
