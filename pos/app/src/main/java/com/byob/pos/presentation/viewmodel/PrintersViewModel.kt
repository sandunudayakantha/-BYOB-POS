package com.byob.pos.presentation.viewmodel

import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.byob.pos.core.printer.PrinterManager
import com.byob.pos.core.printer.PrinterProfile
import com.byob.pos.core.printer.PrinterStore
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch

data class PrintersUiState(
    val printers: List<PrinterProfile> = emptyList(),
    val isTestingPrint: Boolean = false,
    val testResult: String? = null,
    val error: String? = null
)

class PrintersViewModel(
    private val printerStore: PrinterStore,
    private val printerManager: PrinterManager
) : ViewModel() {

    private val _uiState = MutableStateFlow(PrintersUiState())
    val uiState: StateFlow<PrintersUiState> = _uiState.asStateFlow()

    val previewTickets = printerManager.previewQueue
    fun clearPreviewTickets() = printerManager.clearPreviewQueue()

    init { load() }

    fun load() {
        _uiState.value = _uiState.value.copy(printers = printerStore.getPrinters())
    }

    fun save(profile: PrinterProfile) {
        printerStore.upsertPrinter(profile)
        load()
    }

    fun delete(id: String) {
        printerStore.deletePrinter(id)
        load()
    }

    fun testPrint(profile: PrinterProfile) {
        viewModelScope.launch {
            _uiState.value = _uiState.value.copy(isTestingPrint = true, testResult = null)
            printerManager.testPrint(profile)
                .onSuccess { msg ->
                    _uiState.value = _uiState.value.copy(isTestingPrint = false, testResult = "✓ $msg")
                }
                .onFailure { err ->
                    _uiState.value = _uiState.value.copy(
                        isTestingPrint = false,
                        testResult = "✗ Print failed: ${err.message ?: "check connection"}"
                    )
                }
        }
    }

    fun clearResult() { _uiState.value = _uiState.value.copy(testResult = null, error = null) }
}
