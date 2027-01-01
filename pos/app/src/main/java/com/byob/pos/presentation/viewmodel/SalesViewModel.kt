package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.network.BusinessDayDto
import com.byob.pos.core.network.BusinessDayEodSummaryDto
import com.byob.pos.core.security.TokenStore
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.DiscountApprover
import com.byob.pos.domain.model.DiscountOtpSession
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
    val activeBusinessDay: BusinessDayDto? = null,
    val eodResult: BusinessDayEodSummaryDto? = null,
    val isClosingDay: Boolean = false,
    val approvers: List<DiscountApprover> = emptyList(),
    val otpSession: DiscountOtpSession? = null,
    val verifiedApprovalId: Int? = null,
    val isVoiding: Boolean = false,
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
            repository.getCachedBusinessDay(branchId)?.let { cached ->
                _uiState.value = _uiState.value.copy(activeBusinessDay = cached)
            }
            repository.getCurrentBusinessDay(branchId)
                .onSuccess { day -> _uiState.value = _uiState.value.copy(activeBusinessDay = day) }
            repository.getSalesSummary(
                branchId = branchId,
                dateFrom = date.format(fmt),
                dateTo = date.format(fmt)
            )
                .onSuccess { _uiState.value = _uiState.value.copy(isLoading = false, summary = it) }
                .onFailure { _uiState.value = _uiState.value.copy(isLoading = false, error = it.message) }
        }
    }

    fun closeBusinessDay(actualCash: Double?, closingNotes: String, forceClose: Boolean = false) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isClosingDay = true, error = null)
            repository.closeBusinessDay(branchId, actualCash, closingNotes, forceClose)
                .onSuccess { result ->
                    _uiState.value = _uiState.value.copy(
                        isClosingDay = false,
                        activeBusinessDay = null,
                        eodResult = result
                    )
                    load(_uiState.value.selectedDate)
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(isClosingDay = false, error = err.message)
                }
        }
    }

    fun clearEodResult() { _uiState.value = _uiState.value.copy(eodResult = null) }

    fun loadApprovers() {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            repository.getDiscountApprovers(branchId, action = "VOID_BILL")
                .onSuccess { _uiState.value = _uiState.value.copy(approvers = it) }
        }
    }

    fun resetVoidOtpSession() {
        _uiState.value = _uiState.value.copy(otpSession = null, error = null)
    }

    fun requestVoidOtp(approverId: Int, reason: String) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isVoiding = true, error = null)
            repository.requestDiscountOtp(
                branchId = branchId,
                approverId = approverId,
                discountType = "FIXED",
                discountValue = 1.0,
                reason = "VOID_BILL: $reason"
            )
                .onSuccess { _uiState.value = _uiState.value.copy(isVoiding = false, otpSession = it) }
                .onFailure { _uiState.value = _uiState.value.copy(isVoiding = false, error = it.message) }
        }
    }

    fun verifyVoidOtp(otpCode: String) {
        val session = _uiState.value.otpSession ?: return
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isVoiding = true, error = null)
            repository.verifyDiscountOtp(session.approvalId, otpCode)
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        isVoiding = false,
                        verifiedApprovalId = it.approvalId
                    )
                }
                .onFailure { _uiState.value = _uiState.value.copy(isVoiding = false, error = it.message) }
        }
    }

    fun voidPaidOrder(orderId: Int, reason: String, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isVoiding = true, error = null)
            repository.voidOrder(
                orderId = orderId,
                reason = reason,
                approvalId = _uiState.value.verifiedApprovalId
            )
                .onSuccess {
                    _uiState.value = _uiState.value.copy(
                        isVoiding = false,
                        otpSession = null,
                        verifiedApprovalId = null
                    )
                    load(_uiState.value.selectedDate)
                    onSuccess()
                }
                .onFailure { _uiState.value = _uiState.value.copy(isVoiding = false, error = it.message) }
        }
    }

    fun resetVoidState() {
        _uiState.value = _uiState.value.copy(
            otpSession = null,
            verifiedApprovalId = null,
            isVoiding = false,
            error = null
        )
    }

    fun selectDate(date: LocalDate) = load(date)
    fun selectToday() = load(LocalDate.now())
    fun clearError() { _uiState.value = _uiState.value.copy(error = null) }
}
