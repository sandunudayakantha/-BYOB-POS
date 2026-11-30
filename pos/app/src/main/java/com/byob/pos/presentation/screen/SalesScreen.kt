package com.byob.pos.presentation.screen

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.byob.pos.core.ui.atomic.molecules.KpiMetricCard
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
    val displayFmt = DateTimeFormatter.ofPattern("dd MMM yyyy")

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Sales") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, null) } },
                actions = {
                    TextButton(onClick = viewModel::selectToday) { Text("Today") }
                    IconButton(onClick = { showDatePicker = true }) {
                        Icon(Icons.Default.DateRange, null)
                    }
                }
            )
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            // Date header
            Surface(tonalElevation = 2.dp, modifier = Modifier.fillMaxWidth()) {
                Text(
                    text = state.selectedDate.format(displayFmt),
                    style = MaterialTheme.typography.titleSmall,
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 8.dp),
                    color = MaterialTheme.colorScheme.primary
                )
            }

            if (state.isLoading) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            } else if (state.summary == null) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("No data", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {
                SalesSummaryContent(summary = state.summary!!)
            }
        }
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
private fun SalesSummaryContent(summary: SalesSummary) {
    LazyColumn(
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        // KPI grid
        item {
            Text("Summary", style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
            Spacer(Modifier.height(8.dp))
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiMetricCard("Gross Sales", "Rs. ${summary.grossSales.fmt()}", modifier = Modifier.weight(1f))
                    KpiMetricCard("Net Sales", "Rs. ${summary.netSales.fmt()}", modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiMetricCard("Discounts", "Rs. ${summary.totalDiscounts.fmt()}", modifier = Modifier.weight(1f))
                    KpiMetricCard("Orders", "${summary.totalOrders}", modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiMetricCard("Food", "Rs. ${summary.foodSales.fmt()}", modifier = Modifier.weight(1f))
                    KpiMetricCard("Beverages", "Rs. ${summary.beverageSales.fmt()}", modifier = Modifier.weight(1f))
                }
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    KpiMetricCard("Cash", "Rs. ${summary.cashSales.fmt()}", modifier = Modifier.weight(1f))
                    KpiMetricCard("Card", "Rs. ${summary.cardSales.fmt()}", modifier = Modifier.weight(1f))
                }
            }
        }

        item {
            HorizontalDivider()
            Spacer(Modifier.height(4.dp))
            Text("Orders (${summary.orders.size})", style = MaterialTheme.typography.labelLarge,
                color = MaterialTheme.colorScheme.onSurfaceVariant)
        }

        items(summary.orders) { order ->
            SalesOrderRow(order = order)
        }
    }
}

@Composable
private fun SalesOrderRow(order: PosOrder) {
    var expanded by remember { mutableStateOf(false) }
    val timeFmt = DateTimeFormatter.ofPattern("HH:mm")

    Card(modifier = Modifier.fillMaxWidth().clickable { expanded = !expanded },
        elevation = CardDefaults.cardElevation(1.dp)) {
        Column(modifier = Modifier.padding(12.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                Column {
                    Text(order.orderNumber, style = MaterialTheme.typography.labelSmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text(order.tableLabel.ifBlank { "Take-away" },
                        style = MaterialTheme.typography.bodyMedium, fontWeight = FontWeight.SemiBold)
                    order.customerName?.let {
                        Text(it, style = MaterialTheme.typography.bodySmall)
                    }
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text("Rs. ${order.totalAmount.fmt()}", fontWeight = FontWeight.Bold,
                        color = MaterialTheme.colorScheme.primary)
                    order.paymentMethod?.let {
                        Text(it, style = MaterialTheme.typography.labelSmall)
                    }
                }
            }
            if (order.discountAmount > 0) {
                Text("Discount: -Rs. ${order.discountAmount.fmt()}",
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error)
            }
            if (expanded) {
                Spacer(Modifier.height(8.dp))
                HorizontalDivider()
                order.items.forEach { item ->
                    Row(Modifier.fillMaxWidth().padding(vertical = 2.dp),
                        horizontalArrangement = Arrangement.SpaceBetween) {
                        Text("${item.quantity}× ${item.productName}",
                            style = MaterialTheme.typography.bodySmall)
                        Text("Rs. ${(item.unitPrice * item.quantity).fmt()}",
                            style = MaterialTheme.typography.bodySmall)
                    }
                }
            }
        }
    }
}

private fun Double.fmt() = String.format("%.0f", this)
