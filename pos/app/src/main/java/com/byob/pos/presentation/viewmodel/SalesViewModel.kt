package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.security.TokenStore
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.SalesSummary
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

data class SalesUiState(
    val isLoading: Boolean = false,
    val summary: SalesSummary? = null,
    val selectedDate: LocalDate = LocalDate.now(),
    val error: String? = null
)

class SalesViewModel(
    private val repository: PosRepository,
    private val tokenStore: TokenStore
) : ViewModel() {

    private val _uiState = MutableStateFlow(SalesUiState())
    val uiState: StateFlow<SalesUiState> = _uiState.asStateFlow()

    private val fmt = DateTimeFormatter.ISO_LOCAL_DATE

    init { load(LocalDate.now()) }

    fun load(date: LocalDate) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isLoading = true, selectedDate = date, error = null)
            repository.getSalesSummary(
                branchId = branchId,
                dateFrom = date.format(fmt),
                dateTo = date.format(fmt)
            )
                .onSuccess { _uiState.value = _uiState.value.copy(isLoading = false, summary = it) }
                .onFailure { _uiState.value = _uiState.value.copy(isLoading = false, error = it.message) }
        }
    }

    fun selectDate(date: LocalDate) = load(date)
    fun selectToday() = load(LocalDate.now())
    fun clearError() { _uiState.value = _uiState.value.copy(error = null) }
}
