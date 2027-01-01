package com.byob.pos.core.printer

import com.byob.pos.domain.model.PosOrder
import com.byob.pos.domain.model.PosOrderItem
import java.io.ByteArrayOutputStream
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

object EscPosBuilder {
    private val INIT = byteArrayOf(0x1B, 0x40)
    private val ALIGN_LEFT = byteArrayOf(0x1B, 0x61, 0x00)
    private val ALIGN_CENTER = byteArrayOf(0x1B, 0x61, 0x01)
    private val BOLD_ON = byteArrayOf(0x1B, 0x45, 0x01)
    private val BOLD_OFF = byteArrayOf(0x1B, 0x45, 0x00)
    private val DOUBLE_SIZE_ON = byteArrayOf(0x1D, 0x21, 0x11)
    private val NORMAL_SIZE = byteArrayOf(0x1D, 0x21, 0x00)
    private val FEED_AND_CUT = byteArrayOf(0x0A, 0x0A, 0x0A, 0x1D, 0x56, 0x42, 0x00)

    private fun lineWidth(paperWidthMm: Int): Int = if (paperWidthMm <= 58) 32 else 48

    private fun ByteArrayOutputStream.writeLine(text: String = "") {
        write("$text\n".toByteArray(Charsets.UTF_8))
    }

    private fun padRow(left: String, right: String, width: Int): String {
        val l = left.take(width - right.length - 1).coerceAtLeast("")
        val spaces = (width - l.length - right.length).coerceAtLeast(1)
        return l + " ".repeat(spaces) + right
    }

    private fun String.coerceAtLeast(min: String): String = if (isEmpty()) min else this

    fun buildTestTicket(printer: PrinterProfile): ByteArray {
        val w = lineWidth(printer.paperWidthMm)
        val out = ByteArrayOutputStream()
        out.write(INIT)
        out.write(ALIGN_CENTER)
        out.write(DOUBLE_SIZE_ON)
        out.writeLine("BYOB POS")
        out.write(NORMAL_SIZE)
        out.write(BOLD_ON)
        out.writeLine("PRINTER TEST RECEIPT")
        out.write(BOLD_OFF)
        out.writeLine("=".repeat(w))
        out.write(ALIGN_LEFT)
        out.writeLine("Printer : ${printer.name}")
        out.writeLine("Conn    : ${printer.connectionType.label}")
        out.writeLine("Target  : ${printer.address}")
        out.writeLine("Bill    : ${if (printer.isBillPrinter) "YES" else "NO"}")
        out.writeLine("Stations: ${printer.stationCodes.joinToString(", ").ifEmpty { "None" }}")
        out.writeLine("Time    : ${SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date())}")
        out.writeLine("-".repeat(w))
        out.write(ALIGN_CENTER)
        out.writeLine("Test Print Successful!")
        out.write(FEED_AND_CUT)
        return out.toByteArray()
    }

    fun buildStationTicket(
        branchName: String,
        stationCode: String,
        order: PosOrder,
        items: List<PosOrderItem>,
        paperWidthMm: Int = 80
    ): ByteArray {
        val w = lineWidth(paperWidthMm)
        val out = ByteArrayOutputStream()
        out.write(INIT)
        out.write(ALIGN_CENTER)
        out.write(DOUBLE_SIZE_ON)
        out.writeLine(stationCode)
        out.write(NORMAL_SIZE)
        out.write(BOLD_ON)
        out.writeLine(branchName)
        out.write(BOLD_OFF)
        out.writeLine("=".repeat(w))
        out.write(ALIGN_LEFT)
        out.writeLine("Order : ${order.orderNumber}")
        if (order.tableLabel.isNotBlank()) out.writeLine("Table : ${order.tableLabel}")
        if (!order.customerName.isNullOrBlank()) out.writeLine("Guest : ${order.customerName}")
        out.writeLine("Time  : ${SimpleDateFormat("HH:mm:ss", Locale.US).format(Date())}")
        out.writeLine("-".repeat(w))
        out.write(BOLD_ON)
        for (item in items) {
            val qty = if (item.pendingPrintQuantity > 0) item.pendingPrintQuantity else item.quantity
            out.writeLine("${qty}x  ${item.productName}")
            for (mod in item.safeModifiers) {
                val modPrefix = if (mod.quantity > 1) "${mod.quantity}x " else ""
                out.writeLine("    + $modPrefix${mod.modifierName}")
            }
            if (item.notes.isNotBlank()) {
                out.writeLine("    Note: ${item.notes}")
            }
        }
        out.write(BOLD_OFF)
        out.writeLine("-".repeat(w))
        out.write(FEED_AND_CUT)
        return out.toByteArray()
    }

    fun buildCustomerBill(
        branchName: String,
        order: PosOrder,
        paperWidthMm: Int = 80,
        isPreBill: Boolean = false,
        cashReceived: Double? = null,
        changeAmount: Double? = null
    ): ByteArray {
        val w = lineWidth(paperWidthMm)
        val out = ByteArrayOutputStream()
        out.write(INIT)
        out.write(ALIGN_CENTER)
        out.write(DOUBLE_SIZE_ON)
        out.writeLine(branchName.ifBlank { "BYOB POS" })
        out.write(NORMAL_SIZE)
        out.writeLine(if (isPreBill) "PRE-BILL (NOT FINALIZED)" else "CUSTOMER RECEIPT")
        out.writeLine("=".repeat(w))
        out.write(ALIGN_LEFT)
        out.writeLine("Bill # : ${order.orderNumber}")
        if (order.tableLabel.isNotBlank()) out.writeLine("Table  : ${order.tableLabel}")
        if (!order.customerName.isNullOrBlank()) {
            out.writeLine("Guest  : ${order.customerName} (${order.customerPhone ?: ""})")
        }
        out.writeLine("Date   : ${SimpleDateFormat("yyyy-MM-dd HH:mm", Locale.US).format(Date())}")
        out.writeLine("-".repeat(w))
        for (item in order.items) {
            val lineTotal = String.format(Locale.US, "%.2f", item.unitPrice * item.quantity)
            out.writeLine(padRow("${item.quantity}x ${item.productName}", lineTotal, w))
            for (mod in item.safeModifiers) {
                val modTotal = mod.unitPrice * mod.quantity * item.quantity
                val modLabel = if (mod.quantity > 1) "  + ${mod.quantity}x ${mod.modifierName}" else "  + ${mod.modifierName}"
                if (modTotal > 0.0) {
                    out.writeLine(padRow(modLabel, String.format(Locale.US, "%.2f", modTotal), w))
                } else {
                    out.writeLine(modLabel)
                }
            }
        }
        out.writeLine("-".repeat(w))
        out.writeLine(padRow("Subtotal", String.format(Locale.US, "Rs. %.2f", order.subtotal), w))
        if (order.discountAmount > 0.0) {
            out.writeLine(
                padRow("Discount", String.format(Locale.US, "-Rs. %.2f", order.discountAmount), w)
            )
        }
        if (order.serviceChargeAmount > 0.0) {
            val pctLabel = if (order.serviceChargePercent % 1.0 == 0.0) "${order.serviceChargePercent.toInt()}%" else "${order.serviceChargePercent}%"
            out.writeLine(
                padRow("Service Chg ($pctLabel)", String.format(Locale.US, "Rs. %.2f", order.serviceChargeAmount), w)
            )
        }
        out.write(BOLD_ON)
        out.writeLine(padRow("TOTAL", String.format(Locale.US, "Rs. %.2f", order.totalAmount), w))
        out.write(BOLD_OFF)
        if (!isPreBill && !order.paymentMethod.isNullOrBlank()) {
            out.writeLine(padRow("Paid via", order.paymentMethod, w))
            if (order.paymentMethod == "CASH" && cashReceived != null && cashReceived > 0.0) {
                out.writeLine(padRow("Cash Received", String.format(Locale.US, "Rs. %.2f", cashReceived), w))
                val change = (changeAmount ?: (cashReceived - order.totalAmount)).coerceAtLeast(0.0)
                out.writeLine(padRow("Change", String.format(Locale.US, "Rs. %.2f", change), w))
            }
        }
        out.writeLine("=".repeat(w))
        out.write(ALIGN_CENTER)
        if (isPreBill) {
            out.writeLine("*** NOT AN OFFICIAL RECEIPT ***")
        }
        out.writeLine("Thank you for dining with us!")
        out.write(FEED_AND_CUT)
        return out.toByteArray()
    }
}
