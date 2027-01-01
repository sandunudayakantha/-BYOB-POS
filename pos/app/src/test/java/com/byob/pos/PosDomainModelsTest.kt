package com.byob.pos

import com.byob.pos.domain.model.CartItem
import com.byob.pos.domain.model.PosOrderItem
import com.byob.pos.domain.model.PosProduct
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class PosDomainModelsTest {

    private fun product(id: Int, price: Double) = PosProduct(
        menuItemId = id,
        productId = id,
        name = "Dish $id",
        productType = "FOOD",
        categoryId = 1,
        categoryName = "Mains",
        price = price
    )

    @Test
    fun cartItem_calculatesLineTotalAndPendingPrintQuantity() {
        val fresh = CartItem(product(1, 1250.0), quantity = 3, printedQuantity = 0)
        assertEquals(3750.0, fresh.lineTotal, 0.001)
        assertEquals(3, fresh.pendingPrintQuantity)

        val partial = CartItem(product(1, 1250.0), quantity = 5, printedQuantity = 2)
        assertEquals(6250.0, partial.lineTotal, 0.001)
        assertEquals(3, partial.pendingPrintQuantity)

        val allPrinted = CartItem(product(1, 1250.0), quantity = 2, printedQuantity = 2)
        assertEquals(0, allPrinted.pendingPrintQuantity)
    }

    @Test
    fun cartItem_clampsNegativePendingPrintQuantityToZero() {
        val reduced = CartItem(product(2, 500.0), quantity = 1, printedQuantity = 4)
        assertEquals(0, reduced.pendingPrintQuantity)
        assertEquals(500.0, reduced.lineTotal, 0.001)
    }

    @Test
    fun posOrderItem_parsesPrintStationsListCleanly() {
        val multi = PosOrderItem(
            id = 1,
            productId = 10,
            productName = "Burger",
            productType = "FOOD",
            printStation = " KOT , GRILL ,  , EXPO ",
            unitPrice = 1000.0,
            quantity = 1,
            printedQuantity = 0,
            pendingPrintQuantity = 1
        )
        assertEquals(listOf("KOT", "GRILL", "EXPO"), multi.printStationsList)

        val empty = multi.copy(printStation = "   ")
        assertTrue(empty.printStationsList.isEmpty())
    }
}
