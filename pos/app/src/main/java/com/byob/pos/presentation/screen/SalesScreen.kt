package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.DateRange
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.ui.atomic.atoms.PosBadge
import com.byob.pos.core.ui.atomic.atoms.PosBadgeTone
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.domain.model.SalesSummary
import com.byob.pos.presentation.viewmodel.SalesViewModel
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SalesScreen(
    viewModel: SalesViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    var showDatePicker by remember { mutableStateOf(false) }
    var showEodDialog by remember { mutableStateOf(false) }
    var voidTargetOrder by remember { mutableStateOf<PosOrder?>(null) }
    val displayFmt = DateTimeFormatter.ofPattern("dd MMM yyyy")

    LaunchedEffect(Unit) {
        viewModel.load(state.selectedDate)
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(PosColors.Canvas)
            .padding(16.dp)
    ) {
        // Compact Top Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    "Daily Sales",
                    color = PosColors.Ink,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                PosBadge(
                    text = state.selectedDate.format(displayFmt),
                    tone = PosBadgeTone.PRIMARY
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                IconButton(onClick = { viewModel.load(state.selectedDate) }) {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = PosColors.Ink)
                }
                TextButton(onClick = viewModel::selectToday) {
                    Text("Today", color = PosColors.Primary, fontWeight = FontWeight.Bold)
                }
                IconButton(onClick = { showDatePicker = true }) {
                    Icon(Icons.Default.DateRange, contentDescription = "Pick Date", tint = PosColors.Ink)
                }
                if (state.activeBusinessDay != null) {
                    PosButton(
                        text = "Close Day (EOD)",
                        variant = PosButtonVariant.DANGER,
                        onClick = { showEodDialog = true }
                    )
                }
            }
        }

        Spacer(Modifier.height(10.dp))

        if (state.isLoading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = PosColors.Primary)
            }
        } else if (state.summary == null) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                Text("No sales data available", color = PosColors.InkMuted)
            }
        } else {
            SalesSummaryContent(
                summary = state.summary!!,
                onVoidOrder = { order ->
                    viewModel.resetVoidState()
                    viewModel.loadApprovers()
                    voidTargetOrder = order
                }
            )
        }
    }

    if (voidTargetOrder != null) {
        val target = voidTargetOrder!!
        var reason by remember { mutableStateOf("") }
        var selectedApproverId by remember { mutableStateOf<Int?>(null) }
        var otpCode by remember { mutableStateOf("") }
        AlertDialog(
            onDismissRequest = { voidTargetOrder = null },
            containerColor = PosColors.Surface,
            title = {
                Text(
                    "Void Checked-Out Bill (${target.orderNumber})",
                    color = PosColors.Ink,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        "Amount: Rs. ${target.totalAmount.fmt()} • Restores deducted stock & updates Finance.",
                        color = PosColors.InkMuted,
                        fontSize = 12.sp
                    )
                    PosTextField(
                        value = reason,
                        onValueChange = { reason = it },
                        label = "Void Reason (Required)",
                        placeholder = "e.g., Wrong payment method"
                    )
                    if (state.approvers.isNotEmpty() && state.verifiedApprovalId == null) {
                        Text("Manager OTP (if required for cashier):", color = PosColors.InkMuted, fontSize = 11.sp)
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            state.approvers.take(3).forEach { app ->
                                FilterChip(
                                    selected = selectedApproverId == app.id,
                                    onClick = { selectedApproverId = app.id },
                                    label = { Text(app.name, fontSize = 11.sp) }
                                )
                            }
                        }
                        if (selectedApproverId != null && state.otpSession == null) {
                            PosButton(
                                text = "Send Manager OTP",
                                variant = PosButtonVariant.SECONDARY,
                                enabled = reason.trim().length >= 2 && !state.isVoiding,
                                onClick = { viewModel.requestVoidOtp(selectedApproverId!!, reason.trim()) }
                            )
                        }
                        if (state.otpSession != null) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalAlignment = Alignment.CenterVertically) {
                                PosTextField(
                                    value = otpCode,
                                    onValueChange = { otpCode = it },
                                    label = "6-digit OTP",
                                    modifier = Modifier.weight(1f)
                                )
                                PosButton(
                                    text = "Verify",
                                    enabled = otpCode.trim().length >= 4 && !state.isVoiding,
                                    onClick = { viewModel.verifyVoidOtp(otpCode.trim()) }
                                )
                            }
                        }
                    }
                    if (state.verifiedApprovalId != null) {
                        PosBadge(text = "Manager OTP Verified", tone = PosBadgeTone.SUCCESS)
                    }
                    state.error?.let {
                        Text(it, color = PosColors.Danger, fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                PosButton(
                    text = if (state.isVoiding) "Voiding..." else "Confirm Void",
                    variant = PosButtonVariant.DANGER,
                    enabled = reason.trim().length >= 2 && !state.isVoiding,
                    onClick = {
                        viewModel.voidPaidOrder(target.id, reason.trim()) {
                            voidTargetOrder = null
                        }
                    }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { voidTargetOrder = null }
                )
            }
        )
    }

    if (showEodDialog) {
        var actualCashText by remember { mutableStateOf("") }
        var closingNotes by remember { mutableStateOf("") }
        var forceClose by remember { mutableStateOf(false) }
        AlertDialog(
            onDismissRequest = { showEodDialog = false },
            containerColor = PosColors.Surface,
            title = {
                Text(
                    "Close Business Day (${state.activeBusinessDay?.businessDate ?: ""})",
                    color = PosColors.Ink,
                    fontWeight = FontWeight.Bold
                )
            },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    PosTextField(
                        value = actualCashText,
                        onValueChange = { actualCashText = it },
                        label = "Actual Cash in Drawer (Rs.)",
                        placeholder = "0.00"
                    )
                    PosTextField(
                        value = closingNotes,
                        onValueChange = { closingNotes = it },
                        label = "Closing Notes (Optional)",
                        placeholder = "Shift closed at 1:00 AM"
                    )
                    Row(verticalAlignment = Alignment.CenterVertically) {
                        Checkbox(checked = forceClose, onCheckedChange = { forceClose = it })
                        Text(
                            "Force close even if HELD orders exist",
                            color = PosColors.InkMuted,
                            fontSize = 12.sp
                        )
                    }
                    state.error?.let {
                        Text(it, color = PosColors.Danger, fontSize = 12.sp)
                    }
                }
            },
            confirmButton = {
                PosButton(
                    text = if (state.isClosingDay) "Closing..." else "Confirm EOD Close",
                    variant = PosButtonVariant.DANGER,
                    enabled = !state.isClosingDay,
                    onClick = {
                        viewModel.closeBusinessDay(
                            actualCash = actualCashText.toDoubleOrNull(),
                            closingNotes = closingNotes.trim(),
                            forceClose = forceClose
                        )
                        showEodDialog = false
                    }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showEodDialog = false }
                )
            }
        )
    }

    if (showDatePicker) {
        val dpState = rememberDatePickerState()
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(onClick = {
                    dpState.selectedDateMillis?.let { millis ->
                        val date = LocalDate.ofEpochDay(millis / 86_400_000L)
                        viewModel.selectDate(date)
                    }
                    showDatePicker = false
                }) { Text("OK") }
            },
            dismissButton = { TextButton(onClick = { showDatePicker = false }) { Text("Cancel") } }
        ) {
            DatePicker(state = dpState)
        }
    }
}

@Composable
private fun SalesSummaryContent(
    summary: SalesSummary,
    onVoidOrder: (PosOrder) -> Unit
) {
    val totalServiceCharge = remember(summary.orders) {
        summary.orders.sumOf { it.serviceChargeAmount }
    }

    LazyColumn(
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        // Compact 5+4 KPI Strip
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CompactStatTile("Gross Sales", "Rs. ${summary.grossSales.fmt()}", Modifier.weight(1f))
                    CompactStatTile("Discounts", "Rs. ${summary.totalDiscounts.fmt()}", Modifier.weight(1f))
                    CompactStatTile("Service Chg", "Rs. ${totalServiceCharge.fmt()}", Modifier.weight(1f))
                    CompactStatTile(
                        "Total Collected",
                        "Rs. ${summary.netSales.fmt()}",
                        Modifier.weight(1f),
                        valueColor = PosColors.Primary
                    )
                    CompactStatTile("Orders", "${summary.totalOrders}", Modifier.weight(0.75f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    CompactStatTile("Food", "Rs. ${summary.foodSales.fmt()}", Modifier.weight(1f))
                    CompactStatTile("Beverages", "Rs. ${summary.beverageSales.fmt()}", Modifier.weight(1f))
                    CompactStatTile("Cash", "Rs. ${summary.cashSales.fmt()}", Modifier.weight(1f), valueColor = PosColors.Success)
                    CompactStatTile("Card", "Rs. ${summary.cardSales.fmt()}", Modifier.weight(1f))
                }
            }
        }

        item {
            Spacer(Modifier.height(4.dp))
            HorizontalDivider(color = PosColors.Border)
            Spacer(Modifier.height(6.dp))
            Text(
                "ORDERS (${summary.orders.size})",
                color = PosColors.InkMuted,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )
        }

        if (summary.orders.isEmpty()) {
            item {
                Surface(
                    color = PosColors.Surface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, PosColors.Border),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Box(
                        modifier = Modifier.padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Text("No paid orders for this date", color = PosColors.InkMuted, fontSize = 13.sp)
                    }
                }
            }
        } else {
            items(summary.orders, key = { it.id }) { order ->
                SalesOrderRow(order = order, onVoid = { onVoidOrder(order) })
            }
        }
    }
}

@Composable
private fun CompactStatTile(
    label: String,
    value: String,
    modifier: Modifier = Modifier,
    valueColor: Color = PosColors.Ink
) {
    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)) {
            Text(label, color = PosColors.InkMuted, fontSize = 11.sp, fontWeight = FontWeight.Medium)
            Spacer(Modifier.height(2.dp))
            Text(value, color = valueColor, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun SalesOrderRow(
    order: PosOrder,
    onVoid: () -> Unit
) {
    var expanded by remember { mutableStateOf(false) }

    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { expanded = !expanded }
    ) {
        Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        order.orderNumber,
                        color = PosColors.Primary,
                        fontSize = 13.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Text(
                        order.tableLabel.ifBlank { "Take-away" },
                        color = PosColors.Ink,
                        fontSize = 14.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    order.customerName?.let {
                        Text("· $it", color = PosColors.InkSecondary, fontSize = 13.sp)
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    order.paymentMethod?.let { method ->
                        PosBadge(
                            text = method,
                            tone = if (method == "CASH") PosBadgeTone.SUCCESS else PosBadgeTone.INFO
                        )
                    }
                    Text(
                        "Rs. ${order.totalAmount.fmt()}",
                        color = PosColors.Ink,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.Bold
                    )
                    if (order.status == "PAID") {
                        TextButton(
                            onClick = onVoid,
                            contentPadding = PaddingValues(horizontal = 8.dp, vertical = 2.dp)
                        ) {
                            Text(
                                "Void",
                                color = PosColors.Danger,
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            if (order.discountAmount > 0 || order.serviceChargeAmount > 0) {
                Spacer(Modifier.height(4.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                    if (order.discountAmount > 0) {
                        Text(
                            "Discount: -Rs. ${order.discountAmount.fmt()}",
                            color = PosColors.Danger,
                            fontSize = 12.sp
                        )
                    }
                    if (order.serviceChargeAmount > 0) {
                        val pct = if (order.serviceChargePercent % 1.0 == 0.0) {
                            "${order.serviceChargePercent.toInt()}%"
                        } else {
                            "${order.serviceChargePercent}%"
                        }
                        Text(
                            "Service Charge ($pct): +Rs. ${order.serviceChargeAmount.fmt()}",
                            color = PosColors.InkMuted,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            if (expanded) {
                Spacer(Modifier.height(8.dp))
                HorizontalDivider(color = PosColors.Border)
                Spacer(Modifier.height(6.dp))
                order.items.forEach { item ->
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 2.dp),
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            "${item.quantity}× ${item.productName}",
                            color = PosColors.InkSecondary,
                            fontSize = 13.sp
                        )
                        Text(
                            "Rs. ${(item.unitPrice * item.quantity).fmt()}",
                            color = PosColors.Ink,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }
    }
}

private fun Double.fmt() = String.format("%.0f", this)
