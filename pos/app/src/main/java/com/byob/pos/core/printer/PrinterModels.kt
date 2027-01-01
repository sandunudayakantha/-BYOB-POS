package com.byob.pos.core.printer

enum class PrinterConnectionType(val label: String) {
    LAN_TCP("Network / Wi-Fi (IP)"),
    BLUETOOTH("Bluetooth"),
    USB("USB OTG"),
    VIRTUAL_PREVIEW("Screen Preview (No Printer)")
}

data class PreviewTicket(
    val id: String,
    val printerName: String,
    val title: String,
    val paperWidthMm: Int,
    val text: String,
    val timestampMs: Long = System.currentTimeMillis()
)

data class PrinterProfile(
    val id: String,
    val name: String,
    val connectionType: PrinterConnectionType,
    val address: String, // IP address, BT MAC, or USB device name/VID:PID
    val port: Int = 9100,
    val paperWidthMm: Int = 80, // 80 or 58
    val isBillPrinter: Boolean = false,
    val stationCodes: List<String> = emptyList(), // e.g. ["KOT", "GRILL"] or ["BOT"]
    val isActive: Boolean = true
)
