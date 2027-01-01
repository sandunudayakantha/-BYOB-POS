package com.byob.pos

import com.byob.pos.core.printer.EscPosBuilder
import com.byob.pos.domain.model.PosOrder
import com.byob.pos.domain.model.PosOrderItem
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class EscPosEdgeCasesTest {

    private fun order(
        discountAmount: Double = 0.0,
        serviceChargePercent: Double = 0.0,
        serviceChargeAmount: Double = 0.0,
        paymentMethod: String? = "CARD",
        customerName: String? = null,
        customerPhone: String? = null,
        tableLabel: String = "",
        items: List<PosOrderItem> = listOf(
            PosOrderItem(1, 1, "Rice & Curry", "FOOD", "KOT", 850.0, 2, 0, 2, ""),
            PosOrderItem(2, 2, "Lime Juice", "BEVERAGE", "BOT", 350.0, 1, 0, 1, "")
        )
    ) = PosOrder(
        id = 9,
        orderNumber = "INV-900001",
        branchId = 1,
        menuId = 1,
        customerId = null,
        customerName = customerName,
        customerPhone = customerPhone,
        tableLabel = tableLabel,
        status = "PAID",
        subtotal = 2050.0,
        discountType = if (discountAmount > 0) "FIXED" else null,
        discountValue = discountAmount,
        discountAmount = discountAmount,
        discountReason = null,
        serviceChargePercent = serviceChargePercent,
        serviceChargeAmount = serviceChargeAmount,
        totalAmount = 2050.0 - discountAmount + serviceChargeAmount,
        paymentMethod = paymentMethod,
        notes = "",
        paidAt = "2026-12-24T12:00:00Z",
        createdAt = "2026-12-24T11:50:00Z",
        items = items
    )

    @Test
    fun customerBill_omitsDiscountLineWhenZeroAndShowsCardPayment() {
        val text = String(EscPosBuilder.buildCustomerBill("BYOB Bistro", order(), paperWidthMm = 80))
        assertFalse(text.contains("Discount"))
        assertFalse(text.contains("Service Chg"))
        assertTrue(text.contains("CARD"))
        assertTrue(text.contains("Rice & Curry"))
        assertTrue(text.contains("Lime Juice"))
        assertTrue(text.contains("2050.00") || text.contains("2,050.00"))
    }

    @Test
    fun customerBill_supportsSplitPaymentMethod() {
        val text = String(EscPosBuilder.buildCustomerBill("BYOB Bistro", order(paymentMethod = "SPLIT"), paperWidthMm = 80))
        assertTrue(text.contains("SPLIT"))
    }

    @Test
    fun stationTicket_handles58mmPaperAndEmptyNotes() {
        val items = listOf(
            PosOrderItem(1, 1, "Tea", "BEVERAGE", "BOT", 250.0, 2, 0, 2, ""),
            PosOrderItem(2, 2, "Coffee", "BEVERAGE", "BOT", 400.0, 1, 0, 1, "")
        )
        val bytes = EscPosBuilder.buildStationTicket("BYOB Bistro", "BOT", order(items = items), items, 58)
        val text = String(bytes)
        assertTrue(text.contains("2x  Tea"))
        assertTrue(text.contains("1x  Coffee"))
    }
}
