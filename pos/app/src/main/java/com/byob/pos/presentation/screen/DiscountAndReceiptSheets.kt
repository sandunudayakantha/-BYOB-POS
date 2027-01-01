package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Discount
import androidx.compose.material.icons.filled.Sms
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.DiscountApprover
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.presentation.viewmodel.DiscountState

@Composable
fun ApproverPickerSection(
    approvers: List<DiscountApprover>,
    selectedApproverId: Int?,
    onSelect: (DiscountApprover) -> Unit,
    modifier: Modifier = Modifier
) {
    LaunchedEffect(approvers) {
        if (approvers.isNotEmpty() && approvers.none { it.id == selectedApproverId }) {
            onSelect(approvers.first())
        }
    }

    Column(modifier = modifier, verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Text(
            text = if (approvers.size > 1) "Select Approver (${approvers.size})" else "Approver",
            color = PosColors.InkSecondary,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold
        )
        when {
            approvers.isEmpty() -> {
                Text(
                    text = "No authorized approvers configured for this action & branch.",
                    color = PosColors.Danger,
                    fontSize = 12.sp
                )
            }
            approvers.size == 1 -> {
                val ap = approvers.first()
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = PosColors.Primary.copy(alpha = 0.12f),
                    border = BorderStroke(1.dp, PosColors.Primary),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column {
                            Text(ap.name, color = PosColors.Ink, fontSize = 13.sp, fontWeight = FontWeight.Bold)
                            Text(ap.role, color = PosColors.InkMuted, fontSize = 11.sp)
                        }
                        Text(ap.maskedPhone, color = PosColors.Primary, fontSize = 12.sp, fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            else -> {
                LazyColumn(
                    modifier = Modifier.fillMaxWidth().heightIn(max = 180.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    items(approvers, key = { it.id }) { ap ->
                        val selected = ap.id == selectedApproverId
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = if (selected) PosColors.Primary.copy(alpha = 0.14f) else PosColors.SurfaceHover,
                            border = BorderStroke(1.dp, if (selected) PosColors.Primary else PosColors.Border),
                            modifier = Modifier.fillMaxWidth().clickable { onSelect(ap) }
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 8.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                RadioButton(
                                    selected = selected,
                                    onClick = { onSelect(ap) },
                                    modifier = Modifier.size(20.dp)
                                )
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(ap.name, color = PosColors.Ink, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                                    Text(ap.role, color = PosColors.InkMuted, fontSize = 11.sp)
                                }
                                Text(ap.maskedPhone, color = PosColors.InkMuted, fontSize = 11.sp)
                            }
                        }
                    }
                }
            }
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscountApprovalSheet(
    approvers: List<DiscountApprover>,
    discountState: DiscountState,
    cartSubtotal: Double,
    onRequest: (Int, Double) -> Unit,
    onVerify: (Int, String, Double) -> Unit,
    onChangeApprover: () -> Unit = {},
    onDismiss: () -> Unit
) {
    var selectedApprover by remember { mutableStateOf<DiscountApprover?>(null) }
    var discountPercentText by remember { mutableStateOf("") }
    var otpText by remember { mutableStateOf("") }

    LaunchedEffect(discountState) {
        if (discountState is DiscountState.Applied) {
            onDismiss()
        }
    }

    ModalBottomSheet(onDismissRequest = onDismiss) {
        Column(
            modifier = Modifier.padding(horizontal = 20.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Default.Discount, null, tint = MaterialTheme.colorScheme.primary)
                Text("Discount Approval", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            }
            Text("Cart Subtotal: Rs. ${String.format("%.0f", cartSubtotal)}",
                style = MaterialTheme.typography.bodySmall,
                color = MaterialTheme.colorScheme.onSurfaceVariant)

            when (discountState) {
                is DiscountState.AwaitingOtp -> {
                    val pct = discountPercentText.toDoubleOrNull() ?: 0.0
                    Text("OTP sent via SMS to ${selectedApprover?.name ?: "approver"} for ${String.format("%.0f", pct)}% discount. Enter code to apply.",
                        style = MaterialTheme.typography.bodySmall)
                    PosTextField(
                        value = otpText,
                        onValueChange = { otpText = it },
                        label = "6-digit OTP Code",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (!discountState.error.isNullOrBlank()) {
                        Text(
                            text = discountState.error,
                            color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                    PosButton(
                        text = "Verify & Apply",
                        onClick = { onVerify(discountState.approvalId, otpText.trim(), pct) },
                        enabled = otpText.isNotBlank(),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (approvers.size > 1) {
                        TextButton(
                            onClick = {
                                otpText = ""
                                onChangeApprover()
                            },
                            modifier = Modifier.align(Alignment.CenterHorizontally)
                        ) {
                            Text("Change Approver / Resend", fontSize = 12.sp)
                        }
                    }
                }
                else -> {
                    val pct = discountPercentText.toDoubleOrNull() ?: 0.0
                    val previewOff = (cartSubtotal * (pct / 100.0)).coerceAtLeast(0.0)
                    PosTextField(
                        value = discountPercentText,
                        onValueChange = { discountPercentText = it },
                        label = "Discount Percentage (%)",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (pct > 0 && pct <= 100) {
                        Text(
                            text = "${pct.let { if (it % 1.0 == 0.0) it.toInt().toString() else String.format("%.1f", it) }}% off = Rs. ${String.format("%.2f", previewOff)} (New subtotal: Rs. ${String.format("%.2f", (cartSubtotal - previewOff).coerceAtLeast(0.0))})",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold
                        )
                    } else if (pct > 100) {
                        Text(
                            text = "Percentage must be between 1 and 100.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error
                        )
                    }

                    ApproverPickerSection(
                        approvers = approvers,
                        selectedApproverId = selectedApprover?.id,
                        onSelect = { selectedApprover = it }
                    )

                    if (discountState is DiscountState.Error) {
                        Text(discountState.message, color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall)
                    }

                    PosButton(
                        text = if (discountState is DiscountState.Loading) "Sending SMS…" else "Send Approval SMS",
                        onClick = {
                            val app = selectedApprover ?: return@PosButton
                            onRequest(app.id, pct)
                        },
                        enabled = selectedApprover != null && pct > 0 && pct <= 100 && discountState !is DiscountState.Loading,
                        leadingIcon = { Icon(Icons.Default.Sms, null, modifier = Modifier.size(16.dp)) },
                        modifier = Modifier.fillMaxWidth()
                    )
                }
            }

            Spacer(Modifier.height(16.dp))
        }
    }
}

@Composable
fun CheckoutSuccessDialog(
    order: PosOrder?,
    cashReceived: Double? = null,
    changeAmount: Double? = null,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        icon = { Icon(Icons.Default.CheckCircle, null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(48.dp)) },
        title = { Text("Payment Complete") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                if (order != null) {
                    Text("Order: ${order.orderNumber}", fontWeight = FontWeight.Bold)
                    if (order.tableLabel.isNotBlank()) Text("Table: ${order.tableLabel}")
                    Text("Total Paid: Rs. ${String.format("%.0f", order.totalAmount)}")
                    order.paymentMethod?.let { Text("Method: $it") }
                    if (order.paymentMethod == "CASH" && cashReceived != null && cashReceived > 0.0) {
                        Text("Cash Received: Rs. ${String.format("%.2f", cashReceived)}")
                        val change = (changeAmount ?: (cashReceived - order.totalAmount)).coerceAtLeast(0.0)
                        Text(
                            "Change to Return: Rs. ${String.format("%.2f", change)}",
                            fontWeight = FontWeight.ExtraBold,
                            color = MaterialTheme.colorScheme.primary
                        )
                    }
                } else {
                    Text("Order completed and inventory updated.")
                }
            }
        },
        confirmButton = {
            PosButton(text = "New Order", onClick = onDismiss)
        }
    )
}
