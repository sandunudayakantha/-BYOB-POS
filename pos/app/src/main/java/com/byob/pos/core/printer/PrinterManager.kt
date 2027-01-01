package com.byob.pos.core.printer

import android.annotation.SuppressLint
import android.bluetooth.BluetoothManager
import android.content.Context
import android.hardware.usb.UsbConstants
import android.hardware.usb.UsbManager
import android.util.Log
import com.byob.pos.domain.model.PosOrder
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.withContext
import java.net.InetAddress
import java.net.InetSocketAddress
import java.net.Socket
import java.util.UUID

class PrinterManager(
    private val context: Context,
    private val printerStore: PrinterStore
) {
    private val _previewQueue = MutableStateFlow<List<PreviewTicket>>(emptyList())
    val previewQueue: StateFlow<List<PreviewTicket>> = _previewQueue.asStateFlow()

    fun clearPreviewQueue() {
        _previewQueue.value = emptyList()
    }

    suspend fun testPrint(printer: PrinterProfile): Result<String> = withContext(Dispatchers.IO) {
        runCatching {
            val bytes = EscPosBuilder.buildTestTicket(printer)
            sendToPrinter(printer, bytes, ticketTitle = "TEST RECEIPT")
            "Test receipt sent to ${printer.name}"
        }
    }

    data class PrintResult(
        val printedTargets: List<String>,
        val errors: List<String>
    )

    suspend fun printStationTicketsWithResult(
        branchName: String,
        order: PosOrder,
        onlyPending: Boolean = true
    ): PrintResult = withContext(Dispatchers.IO) {
        val printers = printerStore.getPrinters().filter { it.isActive && it.stationCodes.isNotEmpty() }
        val errors = mutableListOf<String>()
        val printed = mutableListOf<String>()

        val itemsToPrint = if (onlyPending) {
            order.items.filter { it.pendingPrintQuantity > 0 }
        } else {
            order.items
        }
        if (itemsToPrint.isEmpty()) return@withContext PrintResult(printed, errors)

        val itemsByStation = linkedMapOf<String, MutableList<com.byob.pos.domain.model.PosOrderItem>>()
        for (item in itemsToPrint) {
            for (station in item.printStationsList) {
                itemsByStation.getOrPut(station) { mutableListOf() }.add(item)
            }
        }

        for ((stationCode, stationItems) in itemsByStation) {
            val matchingPrinters = printers.filter { it.stationCodes.contains(stationCode) }
            for (printer in matchingPrinters) {
                runCatching {
                    val bytes = EscPosBuilder.buildStationTicket(
                        branchName = branchName,
                        stationCode = stationCode,
                        order = order,
                        items = stationItems,
                        paperWidthMm = printer.paperWidthMm
                    )
                    sendToPrinter(printer, bytes, ticketTitle = "$stationCode TICKET")
                }.onSuccess {
                    printed.add("$stationCode (${printer.name})")
                }.onFailure {
                    errors.add("${printer.name} ($stationCode): ${it.message}")
                }
            }
        }
        PrintResult(printed, errors)
    }

    suspend fun printStationTickets(
        branchName: String,
        order: PosOrder,
        onlyPending: Boolean = true
    ): List<String> = printStationTicketsWithResult(branchName, order, onlyPending).errors

    suspend fun printCustomerBill(
        branchName: String,
        order: PosOrder,
        isPreBill: Boolean = false,
        cashReceived: Double? = null,
        changeAmount: Double? = null
    ): List<String> =
        withContext(Dispatchers.IO) {
            val billPrinters = printerStore.getPrinters().filter { it.isActive && it.isBillPrinter }
            if (isPreBill && billPrinters.isEmpty()) {
                return@withContext listOf("No active Bill Printer configured")
            }
            val errors = mutableListOf<String>()
            for (printer in billPrinters) {
                runCatching {
                    val bytes = EscPosBuilder.buildCustomerBill(
                        branchName,
                        order,
                        printer.paperWidthMm,
                        isPreBill = isPreBill,
                        cashReceived = cashReceived,
                        changeAmount = changeAmount
                    )
                    sendToPrinter(printer, bytes, ticketTitle = if (isPreBill) "PRE-BILL" else "CUSTOMER RECEIPT")
                }.onFailure {
                    errors.add("${printer.name}: ${it.message}")
                }
            }
            errors
        }

    private fun sendToPrinter(printer: PrinterProfile, data: ByteArray, ticketTitle: String = "RECEIPT") {
        when (printer.connectionType) {
            PrinterConnectionType.LAN_TCP -> sendTcp(printer.address, printer.port, data)
            PrinterConnectionType.BLUETOOTH -> sendBluetooth(printer.address, data)
            PrinterConnectionType.USB -> sendUsb(printer.address, data)
            PrinterConnectionType.VIRTUAL_PREVIEW -> emitVirtualPreview(printer, ticketTitle, data)
        }
    }

    private fun emitVirtualPreview(printer: PrinterProfile, title: String, data: ByteArray) {
        val text = stripEscPos(data)
        Log.i("POS_PRINT", "=== $title (${printer.name}, ${printer.paperWidthMm}mm) ===\n$text")
        val ticket = PreviewTicket(
            id = UUID.randomUUID().toString(),
            printerName = printer.name,
            title = title,
            paperWidthMm = printer.paperWidthMm,
            text = text
        )
        _previewQueue.update { it + ticket }
    }

    private fun stripEscPos(data: ByteArray): String {
        val out = java.io.ByteArrayOutputStream()
        var i = 0
        while (i < data.size) {
            val b = data[i].toInt() and 0xFF
            if (b == 0x1B && i + 1 < data.size) {
                val cmd = data[i + 1].toInt() and 0xFF
                i += if (cmd == 0x40) 2 else 3
                continue
            }
            if (b == 0x1D && i + 1 < data.size) {
                val cmd = data[i + 1].toInt() and 0xFF
                i += if (cmd == 0x56) 4 else 3
                continue
            }
            out.write(b)
            i += 1
        }
        return String(out.toByteArray(), Charsets.UTF_8).trimEnd()
    }

    private fun sendTcp(host: String, port: Int, data: ByteArray) {
        val cleanHost = host.trim()
        require(cleanHost.isNotEmpty()) { "Printer IP address is required" }
        require(port in 1..65535) { "Invalid printer TCP port: $port" }
        val resolved = InetAddress.getByName(cleanHost)
        require(
            resolved.isSiteLocalAddress || resolved.isLinkLocalAddress || resolved.isLoopbackAddress
        ) {
            "LAN TCP printers must use a private local network IP address"
        }
        Socket().use { socket ->
            socket.connect(InetSocketAddress(resolved, port), 4000)
            socket.soTimeout = 4000
            socket.getOutputStream().use { out ->
                out.write(data)
                out.flush()
            }
        }
    }

    @SuppressLint("MissingPermission")
    private fun sendBluetooth(macAddress: String, data: ByteArray) {
        val btManager = context.getSystemService(Context.BLUETOOTH_SERVICE) as? BluetoothManager
            ?: error("Bluetooth not supported on this device")
        val adapter = btManager.adapter ?: error("Bluetooth adapter unavailable")
        if (!adapter.isEnabled) error("Bluetooth is turned off")
        val device = adapter.getRemoteDevice(macAddress.trim())
        val socket = device.createRfcommSocketToServiceRecord(SPP_UUID)
        socket.use {
            it.connect()
            it.outputStream.write(data)
            it.outputStream.flush()
        }
    }

    private fun sendUsb(deviceIdentifier: String, data: ByteArray) {
        val usbManager = context.getSystemService(Context.USB_SERVICE) as? UsbManager
            ?: error("USB Host not supported")
        val device = usbManager.deviceList.values.firstOrNull {
            it.deviceName == deviceIdentifier ||
                "${it.vendorId}:${it.productId}".equals(deviceIdentifier, ignoreCase = true)
        } ?: usbManager.deviceList.values.firstOrNull()
        ?: error("No USB printer connected")

        if (!usbManager.hasPermission(device)) {
            error("USB permission not granted for ${device.deviceName}")
        }
        val intf = (0 until device.interfaceCount).map { device.getInterface(it) }
            .firstOrNull { it.interfaceClass == UsbConstants.USB_CLASS_PRINTER }
            ?: device.getInterface(0)
        val endpoint = (0 until intf.endpointCount).map { intf.getEndpoint(it) }
            .firstOrNull { it.direction == UsbConstants.USB_DIR_OUT }
            ?: error("No OUT endpoint on USB printer")

        val conn = usbManager.openDevice(device) ?: error("Failed to open USB printer")
        try {
            conn.claimInterface(intf, true)
            conn.bulkTransfer(endpoint, data, data.size, 4000)
            conn.releaseInterface(intf)
        } finally {
            conn.close()
        }
    }

    companion object {
        private val SPP_UUID: UUID = UUID.fromString("00001101-0000-1000-8000-00805F9B34FB")
    }
}
