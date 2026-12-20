package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Receipt
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.ui.atomic.atoms.PosBadge
import com.byob.pos.core.ui.atomic.atoms.PosBadgeTone
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.molecules.PosEmptyState
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.presentation.viewmodel.PosViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun HeldOrdersScreen(
    posVm: PosViewModel,
    onBack: () -> Unit,
    onResumeOrder: () -> Unit
) {
    val state by posVm.uiState.collectAsState()

    LaunchedEffect(Unit) { posVm.loadHeldOrders() }

    Scaffold(
        containerColor = PosColors.Canvas,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        "Held Bills (${state.heldOrders.size})",
                        fontWeight = FontWeight.ExtraBold,
                        color = PosColors.Ink
                    )
                },
                colors = TopAppBarDefaults.topAppBarColors(containerColor = PosColors.Canvas)
            )
        }
    ) { padding ->
        if (state.heldOrders.isEmpty()) {
            Box(
                modifier = Modifier.fillMaxSize().padding(padding).padding(24.dp),
                contentAlignment = Alignment.Center
            ) {
                PosEmptyState(
                    title = "No Held Bills",
                    subtitle = "Bills you put on hold from the POS screen will appear here.",
                    modifier = Modifier.widthIn(max = 380.dp)
                )
            }
        } else {
            LazyVerticalGrid(
                columns = GridCells.Adaptive(280.dp),
                contentPadding = PaddingValues(16.dp),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.fillMaxSize().padding(padding)
            ) {
                items(state.heldOrders, key = { it.id }) { order ->
                    val menuName = state.catalog?.menus?.find { it.id == order.menuId }?.name
                    HeldOrderCard(
                        order = order,
                        menuName = menuName,
                        onResume = {
                            posVm.resumeOrder(order)
                            onResumeOrder()
                        },
                        onPreBill = { posVm.printHeldPreBill(order) },
                        onVoid = { posVm.voidHeldOrder(order.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun HeldOrderCard(
    order: PosOrder,
    menuName: String?,
    onResume: () -> Unit,
    onPreBill: () -> Unit,
    onVoid: () -> Unit
) {
    var showVoidConfirm by remember { mutableStateOf(false) }

    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = Modifier.fillMaxWidth().height(190.dp)
    ) {
        Column(
            modifier = Modifier.fillMaxSize().padding(16.dp),
            verticalArrangement = Arrangement.SpaceBetween
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = order.orderNumber,
                        color = PosColors.InkMuted,
                        fontSize = 11.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                    if (menuName != null) {
                        PosBadge(text = menuName, tone = PosBadgeTone.PRIMARY)
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = order.tableLabel.ifBlank { "No table" },
                        color = PosColors.Ink,
                        fontSize = 17.sp,
                        fontWeight = FontWeight.ExtraBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    Text(
                        text = "Rs. ${String.format("%.0f", order.totalAmount)}",
                        color = PosColors.Primary,
                        fontSize = 18.sp,
                        fontWeight = FontWeight.ExtraBold
                    )
                }

                order.customerName?.let {
                    Text(it, color = PosColors.InkSecondary, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }

                Text(
                    text = "${order.items.size} item(s): ${order.items.take(2).joinToString { "${it.quantity}× ${it.productName}" }}${if (order.items.size > 2) "…" else ""}",
                    color = PosColors.InkMuted,
                    fontSize = 12.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                PosButton(
                    text = "Void",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showVoidConfirm = true },
                    modifier = Modifier.weight(0.9f)
                )
                PosButton(
                    text = "Pre-Bill",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = onPreBill,
                    leadingIcon = { Icon(Icons.Default.Print, null, modifier = Modifier.size(16.dp)) },
                    modifier = Modifier.weight(1.1f)
                )
                PosButton(
                    text = "Resume",
                    onClick = onResume,
                    leadingIcon = { Icon(Icons.Default.PlayArrow, null, modifier = Modifier.size(16.dp)) },
                    modifier = Modifier.weight(1.2f)
                )
            }
        }
    }

    if (showVoidConfirm) {
        AlertDialog(
            onDismissRequest = { showVoidConfirm = false },
            containerColor = PosColors.Surface,
            title = { Text("Void Bill?", color = PosColors.Ink, fontWeight = FontWeight.Bold) },
            text = {
                Text(
                    "This will permanently void ${order.orderNumber}. This cannot be undone.",
                    color = PosColors.InkMuted
                )
            },
            confirmButton = {
                PosButton(
                    text = "Void",
                    variant = PosButtonVariant.DANGER,
                    onClick = { onVoid(); showVoidConfirm = false }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showVoidConfirm = false }
                )
            }
        )
    }
}
