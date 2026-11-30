package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.security.TokenStore
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.Customer
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class CustomersUiState(
    val isLoading: Boolean = false,
    val customers: List<Customer> = emptyList(),
    val query: String = "",
    val error: String? = null,
    val registerSuccess: Boolean = false
)

class CustomersViewModel(
    private val repository: PosRepository,
    private val tokenStore: TokenStore
) : ViewModel() {

    private val _uiState = MutableStateFlow(CustomersUiState())
    val uiState: StateFlow<CustomersUiState> = _uiState.asStateFlow()

    fun search(query: String) {
        _uiState.value = _uiState.value.copy(query = query)
        if (query.length < 2) {
            _uiState.value = _uiState.value.copy(customers = emptyList())
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            repository.searchCustomers(query)
                .onSuccess { _uiState.value = _uiState.value.copy(isLoading = false, customers = it) }
                .onFailure { _uiState.value = _uiState.value.copy(isLoading = false, error = it.message) }
        }
    }

    fun register(name: String, phone: String, onDone: (Customer) -> Unit) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: run {
            _uiState.value = _uiState.value.copy(error = "No branch selected")
            return
        }
        if (name.isBlank() || phone.isBlank()) {
            _uiState.value = _uiState.value.copy(error = "Name and phone required")
            return
        }
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true)
            repository.registerCustomer(branchId, name.trim(), phone.trim())
                .onSuccess { customer ->
                    _uiState.value = _uiState.value.copy(isLoading = false, registerSuccess = true)
                    onDone(customer)
                }
                .onFailure { _uiState.value = _uiState.value.copy(isLoading = false, error = it.message) }
        }
    }

    fun clearError() { _uiState.value = _uiState.value.copy(error = null) }
    fun clearRegisterSuccess() { _uiState.value = _uiState.value.copy(registerSuccess = false) }
}
