package com.byob.pos.presentation.screen

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.byob.pos.core.printer.PrinterConnectionType
import com.byob.pos.core.printer.PrinterProfile
import com.byob.pos.core.ui.atomic.molecules.ThermalReceiptPreviewDialog
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.atoms.PosChip
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.atomic.molecules.PosInputDialog
import com.byob.pos.presentation.viewmodel.PrintersViewModel
import java.util.UUID

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun PrintersScreen(
    viewModel: PrintersViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    val previewTickets by viewModel.previewTickets.collectAsState()
    var showAddDialog by remember { mutableStateOf(false) }
    var editingProfile by remember { mutableStateOf<PrinterProfile?>(null) }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Printer Setup") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, null) } }
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { editingProfile = null; showAddDialog = true }) {
                Icon(Icons.Default.Add, null)
            }
        }
    ) { padding ->
        if (state.printers.isEmpty()) {
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.Center) {
                Column(horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(Icons.Default.Print, null, modifier = Modifier.size(64.dp),
                        tint = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("No printers configured", color = MaterialTheme.colorScheme.onSurfaceVariant)
                    Text("Tap + to add a printer", style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            }
        } else {
            LazyColumn(
                contentPadding = PaddingValues(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.padding(padding)
            ) {
                items(state.printers) { profile ->
                    PrinterCard(
                        profile = profile,
                        isTesting = state.isTestingPrint,
                        onEdit = { editingProfile = profile; showAddDialog = true },
                        onDelete = { viewModel.delete(profile.id) },
                        onTest = { viewModel.testPrint(profile) }
                    )
                }
            }
        }

        // Test result snackbar
        state.testResult?.let { result ->
            LaunchedEffect(result) {
                kotlinx.coroutines.delay(3000)
                viewModel.clearResult()
            }
            Box(Modifier.fillMaxSize().padding(padding), contentAlignment = Alignment.BottomCenter) {
                Snackbar(modifier = Modifier.padding(16.dp)) { Text(result) }
            }
        }
    }

    if (showAddDialog) {
        PrinterEditDialog(
            existing = editingProfile,
            onSave = { profile ->
                viewModel.save(profile)
                showAddDialog = false
                editingProfile = null
            },
            onDismiss = { showAddDialog = false; editingProfile = null }
        )
    }

    if (previewTickets.isNotEmpty()) {
        ThermalReceiptPreviewDialog(
            tickets = previewTickets,
            onDismiss = { viewModel.clearPreviewTickets() }
        )
    }
}

@Composable
private fun PrinterCard(
    profile: PrinterProfile,
    isTesting: Boolean,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    onTest: () -> Unit
) {
    var showDeleteConfirm by remember { mutableStateOf(false) }

    Card(modifier = Modifier.fillMaxWidth(), elevation = CardDefaults.cardElevation(2.dp)) {
        Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically) {
                Row(verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Icon(
                        when (profile.connectionType) {
                            PrinterConnectionType.LAN_TCP -> Icons.Default.Wifi
                            PrinterConnectionType.BLUETOOTH -> Icons.Default.Bluetooth
                            PrinterConnectionType.USB -> Icons.Default.Usb
                            PrinterConnectionType.VIRTUAL_PREVIEW -> Icons.Default.Visibility
                        }, null
                    )
                    Column {
                        Text(profile.name, style = MaterialTheme.typography.titleSmall)
                        Text(
                            when (profile.connectionType) {
                                PrinterConnectionType.LAN_TCP -> "${profile.address}:${profile.port}"
                                PrinterConnectionType.BLUETOOTH -> profile.address.ifBlank { "BT" }
                                PrinterConnectionType.USB -> profile.address.ifBlank { "USB Auto" }
                                PrinterConnectionType.VIRTUAL_PREVIEW -> "Screen Preview"
                            },
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                Row {
                    IconButton(onClick = onEdit) { Icon(Icons.Default.Edit, null) }
                    IconButton(onClick = { showDeleteConfirm = true }) {
                        Icon(Icons.Default.Delete, null, tint = MaterialTheme.colorScheme.error)
                    }
                }
            }

            if (profile.stationCodes.isNotEmpty() || profile.isBillPrinter) {
                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    profile.stationCodes.forEach { code ->
                        PosChip(label = code, selected = false, onClick = {})
                    }
                    if (profile.isBillPrinter) {
                        PosChip(label = "BILL", selected = true, onClick = {})
                    }
                }
            }

            OutlinedButton(
                onClick = onTest,
                enabled = !isTesting,
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(Icons.Default.Send, null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(4.dp))
                Text(if (isTesting) "Testing…" else "Test Print")
            }
        }
    }

    if (showDeleteConfirm) {
        AlertDialog(
            onDismissRequest = { showDeleteConfirm = false },
            title = { Text("Delete Printer?") },
            text = { Text("Remove '${profile.name}' from this device?") },
            confirmButton = {
                TextButton(
                    onClick = { onDelete(); showDeleteConfirm = false },
                    colors = ButtonDefaults.textButtonColors(contentColor = MaterialTheme.colorScheme.error)
                ) { Text("Delete") }
            },
            dismissButton = { TextButton(onClick = { showDeleteConfirm = false }) { Text("Cancel") } }
        )
    }
}

@Composable
private fun PrinterEditDialog(
    existing: PrinterProfile?,
    onSave: (PrinterProfile) -> Unit,
    onDismiss: () -> Unit
) {
    var name by remember { mutableStateOf(existing?.name ?: "") }
    var connectionType by remember { mutableStateOf(existing?.connectionType ?: PrinterConnectionType.LAN_TCP) }
    var address by remember { mutableStateOf(existing?.address ?: "") }
    var port by remember { mutableStateOf(existing?.port?.toString() ?: "9100") }
    var isBillPrinter by remember { mutableStateOf(existing?.isBillPrinter ?: false) }
    var stationCodesText by remember { mutableStateOf(existing?.stationCodes?.joinToString(", ") ?: "") }
    var nameError by remember { mutableStateOf(false) }

    PosInputDialog(
        title = if (existing == null) "Add Printer" else "Edit Printer",
        onDismissRequest = onDismiss,
        minWidth = 420.dp,
        maxWidth = 560.dp,
        footer = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
            Spacer(Modifier.width(8.dp))
            PosButton(
                text = "Save",
                onClick = {
                    if (name.isBlank()) { nameError = true; return@PosButton }
                    val stations = stationCodesText
                        .split(",").map { it.trim().uppercase() }.filter { it.isNotEmpty() }
                    onSave(
                        PrinterProfile(
                            id = existing?.id ?: UUID.randomUUID().toString(),
                            name = name.trim(),
                            connectionType = connectionType,
                            address = address.trim(),
                            port = port.toIntOrNull() ?: 9100,
                            isBillPrinter = isBillPrinter,
                            stationCodes = stations
                        )
                    )
                }
            )
        }
    ) {
        PosTextField(
            value = name, onValueChange = { name = it; nameError = false },
            label = "Printer Name",
            isError = nameError,
            modifier = Modifier.fillMaxWidth()
        )
        if (nameError) Text("Name is required", color = MaterialTheme.colorScheme.error,
            style = MaterialTheme.typography.labelSmall)

        Text("Connection Type", style = MaterialTheme.typography.labelMedium)
        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PrinterConnectionType.entries.forEach { type ->
                FilterChip(
                    selected = connectionType == type,
                    onClick = { connectionType = type },
                    label = {
                        Text(
                            when (type) {
                                PrinterConnectionType.LAN_TCP -> "LAN"
                                PrinterConnectionType.VIRTUAL_PREVIEW -> "PREVIEW"
                                else -> type.name
                            }
                        )
                    }
                )
            }
        }

        when (connectionType) {
            PrinterConnectionType.LAN_TCP -> {
                PosTextField(value = address, onValueChange = { address = it },
                    label = "IP Address",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.fillMaxWidth())
                PosTextField(value = port, onValueChange = { port = it },
                    label = "Port (default 9100)",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    modifier = Modifier.fillMaxWidth())
            }
            PrinterConnectionType.BLUETOOTH -> {
                PosTextField(value = address, onValueChange = { address = it },
                    label = "MAC Address (e.g. 00:11:22:33:44:55)",
                    modifier = Modifier.fillMaxWidth())
            }
            PrinterConnectionType.USB -> {
                PosTextField(value = address, onValueChange = { address = it },
                    label = "USB Device Name or VID:PID (optional)",
                    modifier = Modifier.fillMaxWidth())
            }
            PrinterConnectionType.VIRTUAL_PREVIEW -> {
                Text(
                    text = "Shows a live thermal receipt preview popup on screen whenever KOT, BOT, Pre-Bill, or Customer Bill prints (ideal for testing before connecting Epson TM-T81III).",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
        }

        PosTextField(
            value = stationCodesText,
            onValueChange = { stationCodesText = it },
            label = "Station Codes (comma-separated, e.g. KOT, BOT)",
            modifier = Modifier.fillMaxWidth()
        )

        Row(verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Checkbox(checked = isBillPrinter, onCheckedChange = { isBillPrinter = it })
            Text("Also print customer bills")
        }
    }
}
