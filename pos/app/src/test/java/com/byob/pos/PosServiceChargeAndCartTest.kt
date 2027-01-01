package com.byob.pos

import com.byob.pos.domain.model.CartItem
import com.byob.pos.domain.model.PosMenuInfo
import com.byob.pos.domain.model.PosProduct
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class PosServiceChargeAndCartTest {

    private fun product(id: Int, price: Double) = PosProduct(
        menuItemId = id,
        productId = id,
        name = "Item $id",
        productType = "FOOD",
        categoryId = 1,
        categoryName = "Mains",
        price = price
    )

    private fun calcTotal(
        cart: List<CartItem>,
        discountAmount: Double,
        branchScPct: Double,
        applyServiceCharge: Boolean
    ): Triple<Double, Double, Double> {
        val subtotal = cart.sumOf { it.lineTotal }
        val netAfterDiscount = (subtotal - discountAmount).coerceAtLeast(0.0)
        val scPct = if (applyServiceCharge) branchScPct else 0.0
        val scAmt = netAfterDiscount * scPct / 100.0
        return Triple(subtotal, scAmt, netAfterDiscount + scAmt)
    }

    @Test
    fun dineInMenuDefaultsServiceChargeOn_takeAwayDefaultsOff() {
        val dineIn = PosMenuInfo(id = 1, name = "Dine-In", isBaseMenu = true, applyServiceCharge = true)
        val takeAway = PosMenuInfo(id = 2, name = "Take-Away", isBaseMenu = false, applyServiceCharge = false)
        assertTrue(dineIn.applyServiceCharge)
        assertFalse(takeAway.applyServiceCharge)
    }

    @Test
    fun calculatesSubtotalServiceChargeAndTotalAccurately() {
        val cart = listOf(CartItem(product(1, 1000.0), 2), CartItem(product(2, 500.0), 1))
        val (subtotal, scAmt, total) = calcTotal(cart, discountAmount = 500.0, branchScPct = 10.0, applyServiceCharge = true)
        assertEquals(2500.0, subtotal, 0.001)
        assertEquals(200.0, scAmt, 0.001)
        assertEquals(2200.0, total, 0.001)
    }

    @Test
    fun perBillOverrideRemovesServiceChargeCompletely() {
        val cart = listOf(CartItem(product(1, 1500.0), 2))
        val (_, scAmt, total) = calcTotal(cart, discountAmount = 0.0, branchScPct = 10.0, applyServiceCharge = false)
        assertEquals(0.0, scAmt, 0.001)
        assertEquals(3000.0, total, 0.001)
    }

    @Test
    fun discountLargerThanSubtotalClampsTotalToZero() {
        val cart = listOf(CartItem(product(1, 500.0), 1))
        val (subtotal, scAmt, total) = calcTotal(cart, discountAmount = 9999.0, branchScPct = 10.0, applyServiceCharge = true)
        assertEquals(500.0, subtotal, 0.001)
        assertEquals(0.0, scAmt, 0.001)
        assertEquals(0.0, total, 0.001)
    }
}
