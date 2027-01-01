package com.byob.pos

import com.byob.pos.core.printer.EscPosBuilder
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.domain.model.PosOrderItem
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EscPosBuilderTest {

    private fun sampleOrder(
        serviceChargePercent: Double = 10.0,
        serviceChargeAmount: Double = 150.0,
        discountAmount: Double = 100.0,
        paymentMethod: String? = "CASH",
        items: List<PosOrderItem> = listOf(
            PosOrderItem(
                id = 1,
                productId = 10,
                productName = "Chicken Kottu With Extra Cheese And Gravy",
                productType = "FOOD",
                printStation = "KOT",
                unitPrice = 1600.0,
                quantity = 1,
                printedQuantity = 0,
                pendingPrintQuantity = 1,
                notes = "Spicy"
            )
        )
    ) = PosOrder(
        id = 1,
        orderNumber = "INV-123456",
        branchId = 1,
        menuId = 1,
        customerId = null,
        customerName = "Kasun",
        customerPhone = "0771234567",
        tableLabel = "T-04",
        status = "PAID",
        subtotal = 1600.0,
        discountType = "FIXED",
        discountValue = discountAmount,
        discountAmount = discountAmount,
        discountReason = "Loyalty",
        serviceChargePercent = serviceChargePercent,
        serviceChargeAmount = serviceChargeAmount,
        totalAmount = 1600.0 - discountAmount + serviceChargeAmount,
        paymentMethod = paymentMethod,
        notes = "",
        paidAt = "2026-12-22T12:00:00Z",
        createdAt = "2026-12-22T11:55:00Z",
        items = items
    )

    @Test
    fun customerBill_includesServiceChargeDiscountAndPaymentMethod() {
        val text = String(EscPosBuilder.buildCustomerBill("BYOB Bistro", sampleOrder(), paperWidthMm = 80))
        assertTrue(text.contains("CUSTOMER RECEIPT"))
        assertTrue(text.contains("Subtotal"))
        assertTrue(text.contains("Discount"))
        assertTrue(text.contains("Service Chg (10%)"))
        assertTrue(text.contains("Rs. 150.00"))
        assertTrue(text.contains("TOTAL"))
        assertTrue(text.contains("CASH"))
    }

    @Test
    fun customerBill_omitsServiceChargeWhenZero() {
        val order = sampleOrder(serviceChargePercent = 0.0, serviceChargeAmount = 0.0)
        val text = String(EscPosBuilder.buildCustomerBill("BYOB Bistro", order, paperWidthMm = 80))
        assertFalse(text.contains("Service Chg"))
    }

    @Test
    fun preBill_showsNotFinalizedWarningAndOmitsPaidVia() {
        val text = String(EscPosBuilder.buildCustomerBill("BYOB Bistro", sampleOrder(), paperWidthMm = 80, isPreBill = true))
        assertTrue(text.contains("PRE-BILL (NOT FINALIZED)"))
        assertTrue(text.contains("NOT AN OFFICIAL RECEIPT"))
        assertFalse(text.contains("Paid via"))
    }

    @Test
    fun customerBill_58mmPaperHandlesLongProductName() {
        val bytes = EscPosBuilder.buildCustomerBill("BYOB Bistro", sampleOrder(), paperWidthMm = 58)
        assertTrue(bytes.isNotEmpty())
        assertTrue(String(bytes).contains("TOTAL"))
    }

    @Test
    fun stationTicket_usesPendingQuantityAndIncludesNotes() {
        val item = PosOrderItem(
            id = 2,
            productId = 11,
            productName = "Mojito",
            productType = "BEVERAGE",
            printStation = "BOT",
            unitPrice = 950.0,
            quantity = 5,
            printedQuantity = 3,
            pendingPrintQuantity = 2,
            notes = "Less ice"
        )
        val text = String(EscPosBuilder.buildStationTicket("BYOB Bistro", "BOT", sampleOrder(items = listOf(item)), listOf(item), 80))
        assertTrue(text.contains("2x  Mojito"))
        assertTrue(text.contains("Less ice"))
    }
}
