package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.security.TokenStore
import com.byob.pos.data.repository.PosRepository
import com.byob.pos.domain.model.SpaceAvailability
import com.byob.pos.domain.model.VenueBooking
import kotlinx.coroutines.Job
import kotlinx.coroutines.async
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch
import java.time.LocalDate
import java.time.format.DateTimeFormatter

data class BookingsUiState(
    val isLoading: Boolean = false,
    val isLoadingBookings: Boolean = false,
    val isSubmitting: Boolean = false,
    val selectedDate: LocalDate = LocalDate.now(),
    val searchQuery: String = "",
    val availability: List<SpaceAvailability> = emptyList(),
    val bookings: List<VenueBooking> = emptyList(),
    val error: String? = null,
    val message: String? = null
)

class BookingsViewModel(
    private val repository: PosRepository,
    private val tokenStore: TokenStore
) : ViewModel() {

    private val _uiState = MutableStateFlow(BookingsUiState())
    val uiState: StateFlow<BookingsUiState> = _uiState.asStateFlow()
    private val fmt = DateTimeFormatter.ISO_LOCAL_DATE
    private var loadJob: Job? = null
    private var searchJob: Job? = null

    fun load(date: LocalDate = _uiState.value.selectedDate, search: String = _uiState.value.searchQuery) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return

        loadJob?.cancel()
        searchJob?.cancel()
        _uiState.update { it.copy(isLoading = true, selectedDate = date, searchQuery = search, error = null) }
        val dateStr = date.format(fmt)

        loadJob = viewModelScope.launch {
            val (availRes, bookRes) = coroutineScope {
                val availDeferred = async {
                    repository.getBookingAvailability(branchId = branchId, bookingDate = dateStr)
                }
                val bookDeferred = async {
                    repository.getBookings(branchId = branchId, bookingDate = dateStr, search = search)
                }
                availDeferred.await() to bookDeferred.await()
            }

            _uiState.update { state ->
                state.copy(
                    isLoading = false,
                    isLoadingBookings = false,
                    availability = availRes.getOrDefault(state.availability),
                    bookings = bookRes.getOrDefault(state.bookings),
                    error = availRes.exceptionOrNull()?.message ?: bookRes.exceptionOrNull()?.message
                )
            }
        }
    }

    /** Debounced search that only refreshes bookings without reloading availability. */
    fun searchBookings(query: String) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        _uiState.update { it.copy(searchQuery = query) }
        searchJob?.cancel()
        searchJob = viewModelScope.launch {
            delay(250)
            _uiState.update { it.copy(isLoadingBookings = true, error = null) }
            val dateStr = _uiState.value.selectedDate.format(fmt)
            val bookRes = repository.getBookings(branchId = branchId, bookingDate = dateStr, search = query)
            _uiState.update { state ->
                state.copy(
                    isLoadingBookings = false,
                    bookings = bookRes.getOrDefault(state.bookings),
                    error = bookRes.exceptionOrNull()?.message
                )
            }
        }
    }

    fun createBooking(
        spaceId: Int,
        customerName: String,
        customerPhone: String,
        guestCount: Int,
        bookingDate: String,
        startTime: String,
        endTime: String,
        advancePaid: Double,
        advancePaymentMethod: String,
        notes: String,
        onSuccess: () -> Unit
    ) {
        val branchId = tokenStore.getBranchId().takeIf { it != -1 } ?: return
        _uiState.update { it.copy(isSubmitting = true, error = null, message = null) }

        viewModelScope.launch {
            val res = repository.createBooking(
                branchId = branchId,
                spaceId = spaceId,
                customerName = customerName,
                customerPhone = customerPhone,
                guestCount = guestCount,
                bookingDate = bookingDate,
                startTime = startTime,
                endTime = endTime,
                advancePaid = advancePaid,
                advancePaymentMethod = advancePaymentMethod,
                notes = notes
            )
            res.onSuccess { created ->
                _uiState.update {
                    it.copy(
                        isSubmitting = false,
                        message = "Booking ${created.bookingCode} confirmed"
                    )
                }
                onSuccess()
                load()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isSubmitting = false, error = err.message ?: "Failed to create booking")
                }
            }
        }
    }

    fun updateStatus(bookingId: Int, newStatus: String) {
        _uiState.update { it.copy(isSubmitting = true, error = null, message = null) }
        viewModelScope.launch {
            val res = repository.updateBookingStatus(bookingId, newStatus)
            res.onSuccess { updated ->
                _uiState.update {
                    it.copy(
                        isSubmitting = false,
                        message = "${updated.bookingCode} marked ${updated.status}"
                    )
                }
                load()
            }.onFailure { err ->
                _uiState.update {
                    it.copy(isSubmitting = false, error = err.message ?: "Failed to update booking")
                }
            }
        }
    }

    fun clearFeedback() {
        _uiState.update { it.copy(error = null, message = null) }
    }
}
