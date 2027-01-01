package com.byob.pos.presentation.screen

import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.atomic.molecules.PosInputDialog
import com.byob.pos.core.ui.atomic.molecules.PosSearchBar
import com.byob.pos.domain.model.Customer
import com.byob.pos.presentation.viewmodel.CustomersViewModel

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CustomerSearchSheet(
    customersVm: CustomersViewModel,
    onSelect: (Customer) -> Unit,
    onDismiss: () -> Unit
) {
    val state by customersVm.uiState.collectAsState()
    var showRegisterForm by remember { mutableStateOf(false) }
    var newName by remember { mutableStateOf("") }
    var newPhone by remember { mutableStateOf("") }

    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .imePadding()
                .padding(horizontal = 16.dp)
        ) {
            Text("Add Customer", style = MaterialTheme.typography.titleMedium)
            Spacer(Modifier.height(12.dp))

            PosSearchBar(
                query = state.query,
                onQueryChange = customersVm::search,
                placeholder = "Search by name or phone…",
                modifier = Modifier.fillMaxWidth()
            )

            if (state.isLoading) {
                Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(modifier = Modifier.size(24.dp))
                }
            }

            LazyColumn(verticalArrangement = Arrangement.spacedBy(4.dp),
                modifier = Modifier.fillMaxWidth().heightIn(max = 220.dp)) {
                items(state.customers) { customer ->
                    ListItem(
                        headlineContent = { Text(customer.name) },
                        supportingContent = { Text(customer.phone) },
                        leadingContent = { Icon(Icons.Default.Person, null) },
                        modifier = Modifier.clickable { onSelect(customer) }
                    )
                    HorizontalDivider()
                }
            }

            HorizontalDivider(modifier = Modifier.padding(vertical = 8.dp))

            // Quick register
            if (!showRegisterForm) {
                TextButton(onClick = { showRegisterForm = true }, modifier = Modifier.fillMaxWidth()) {
                    Icon(Icons.Default.PersonAdd, null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(4.dp))
                    Text("Register New Customer")
                }
            } else {
                Text("Quick Register", style = MaterialTheme.typography.labelLarge)
                Spacer(Modifier.height(8.dp))

                PosTextField(value = newName, onValueChange = { newName = it },
                    label = "Full Name", modifier = Modifier.fillMaxWidth())
                Spacer(Modifier.height(12.dp))
                PosTextField(value = newPhone, onValueChange = { newPhone = it },
                    label = "Mobile Number",
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                    modifier = Modifier.fillMaxWidth())

                state.error?.let {
                    Spacer(Modifier.height(6.dp))
                    Text(it, color = MaterialTheme.colorScheme.error,
                        style = MaterialTheme.typography.bodySmall)
                }

                Spacer(Modifier.height(16.dp))
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(12.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    PosButton(
                        text = "Cancel",
                        variant = PosButtonVariant.SECONDARY,
                        onClick = { showRegisterForm = false },
                        modifier = Modifier.weight(1f)
                    )
                    PosButton(
                        text = if (state.isLoading) "Saving…" else "Register",
                        onClick = {
                            customersVm.register(newName, newPhone) { customer -> onSelect(customer) }
                        },
                        enabled = !state.isLoading,
                        modifier = Modifier.weight(1f)
                    )
                }
            }

            Spacer(Modifier.height(24.dp))
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun CustomersScreen(
    viewModel: CustomersViewModel,
    onBack: () -> Unit
) {
    val state by viewModel.uiState.collectAsState()
    var showRegister by remember { mutableStateOf(false) }
    var newName by remember { mutableStateOf("") }
    var newPhone by remember { mutableStateOf("") }

    Scaffold(
        topBar = {
            TopAppBar(
                title = { Text("Customers") },
                navigationIcon = { IconButton(onClick = onBack) { Icon(Icons.Default.ArrowBack, null) } }
            )
        },
        floatingActionButton = {
            FloatingActionButton(onClick = { showRegister = true }) {
                Icon(Icons.Default.PersonAdd, null)
            }
        }
    ) { padding ->
        Column(modifier = Modifier.padding(padding).fillMaxSize()) {
            PosSearchBar(
                query = state.query,
                onQueryChange = viewModel::search,
                placeholder = "Search customers…",
                modifier = Modifier.fillMaxWidth().padding(12.dp)
            )

            if (state.customers.isEmpty() && state.query.length >= 2 && !state.isLoading) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("No customers found", color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else if (state.query.length < 2) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    Text("Type at least 2 characters to search",
                        color = MaterialTheme.colorScheme.onSurfaceVariant)
                }
            } else {
                LazyColumn {
                    items(state.customers) { customer ->
                        ListItem(
                            headlineContent = { Text(customer.name) },
                            supportingContent = { Text(customer.phone) },
                            leadingContent = {
                                Icon(Icons.Default.AccountCircle, null, modifier = Modifier.size(40.dp))
                            }
                        )
                        HorizontalDivider()
                    }
                }
            }
        }
    }

    if (showRegister) {
        PosInputDialog(
            title = "New Customer",
            onDismissRequest = { showRegister = false },
            minWidth = 360.dp,
            maxWidth = 460.dp,
            footer = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showRegister = false }
                )
                Spacer(Modifier.width(8.dp))
                PosButton(
                    text = if (state.isLoading) "Saving…" else "Register",
                    enabled = !state.isLoading,
                    onClick = {
                        viewModel.register(newName, newPhone) {
                            newName = ""; newPhone = ""; showRegister = false
                        }
                    }
                )
            }
        ) {
            PosTextField(
                value = newName,
                onValueChange = { newName = it },
                label = "Full Name",
                modifier = Modifier.fillMaxWidth()
            )
            PosTextField(
                value = newPhone,
                onValueChange = { newPhone = it },
                label = "Mobile Number",
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone),
                modifier = Modifier.fillMaxWidth()
            )
            state.error?.let {
                Text(
                    it,
                    color = MaterialTheme.colorScheme.error,
                    style = MaterialTheme.typography.bodySmall
                )
            }
        }
    }
}
