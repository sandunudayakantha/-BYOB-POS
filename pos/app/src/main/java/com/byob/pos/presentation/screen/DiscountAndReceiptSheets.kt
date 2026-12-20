package com.byob.pos.presentation.screen

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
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
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.domain.model.DiscountApprover
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.presentation.viewmodel.DiscountState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun DiscountApprovalSheet(
    approvers: List<DiscountApprover>,
    discountState: DiscountState,
    cartSubtotal: Double,
    onRequest: (Int, Double) -> Unit,
    onVerify: (Int, String, Double) -> Unit,
    onDismiss: () -> Unit
) {
    var selectedApprover by remember { mutableStateOf<DiscountApprover?>(null) }
    var discountAmountText by remember { mutableStateOf("") }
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
                    Text("OTP sent via SMS to ${selectedApprover?.name ?: "approver"}. Enter code to apply discount.",
                        style = MaterialTheme.typography.bodySmall)
                    PosTextField(
                        value = otpText,
                        onValueChange = { otpText = it },
                        label = "6-digit OTP Code",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )
                    val amt = discountAmountText.toDoubleOrNull() ?: 0.0
                    PosButton(
                        text = "Verify & Apply",
                        onClick = { onVerify(discountState.approvalId, otpText.trim(), amt) },
                        enabled = otpText.isNotBlank(),
                        modifier = Modifier.fillMaxWidth()
                    )
                }
                else -> {
                    PosTextField(
                        value = discountAmountText,
                        onValueChange = { discountAmountText = it },
                        label = "Discount Amount (Rs.)",
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Text("Select Upper-Level Approver", style = MaterialTheme.typography.labelLarge)

                    if (approvers.isEmpty()) {
                        Text("No approvers configured for this branch.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.error)
                    } else {
                        LazyColumn(modifier = Modifier.heightIn(max = 180.dp)) {
                            items(approvers) { approver ->
                                ListItem(
                                    headlineContent = { Text(approver.name) },
                                    supportingContent = { Text("${approver.role} • ${approver.maskedPhone}") },
                                    leadingContent = {
                                        RadioButton(
                                            selected = selectedApprover?.id == approver.id,
                                            onClick = { selectedApprover = approver }
                                        )
                                    },
                                    modifier = Modifier.clickable { selectedApprover = approver }
                                )
                            }
                        }
                    }

                    if (discountState is DiscountState.Error) {
                        Text(discountState.message, color = MaterialTheme.colorScheme.error,
                            style = MaterialTheme.typography.bodySmall)
                    }

                    val amt = discountAmountText.toDoubleOrNull() ?: 0.0
                    PosButton(
                        text = if (discountState is DiscountState.Loading) "Sending SMS…" else "Send Approval SMS",
                        onClick = {
                            val app = selectedApprover ?: return@PosButton
                            onRequest(app.id, amt)
                        },
                        enabled = selectedApprover != null && amt > 0 && amt <= cartSubtotal && discountState !is DiscountState.Loading,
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
