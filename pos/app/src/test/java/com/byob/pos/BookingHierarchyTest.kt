package com.byob.pos

import com.byob.pos.domain.model.VenueSpace
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class BookingHierarchyTest {

    private fun space(
        id: Int,
        name: String,
        type: String,
        parentId: Int? = null,
        breadcrumb: String = name
    ) = VenueSpace(
        id = id,
        branchId = 1,
        parentId = parentId,
        parentName = null,
        breadcrumb = breadcrumb,
        name = name,
        spaceType = type,
        capacity = 4,
        condition = "AC",
        features = emptyList(),
        minimumSpend = 0.0,
        description = "",
        isActive = true
    )

    private fun rootFloorId(s: VenueSpace, byId: Map<Int, VenueSpace>): Int? {
        var cur: VenueSpace? = s
        val seen = HashSet<Int>()
        while (cur != null && seen.add(cur.id)) {
            if (cur.spaceType == "FLOOR") return cur.id
            cur = cur.parentId?.let { byId[it] }
        }
        return null
    }

    @Test
    fun resolvesRootFloorAcrossMultiLevelHierarchy() {
        val floor = space(1, "Main Floor", "FLOOR")
        val area = space(2, "Dining", "AREA", parentId = 1)
        val table = space(3, "T1", "TABLE", parentId = 2)
        val byId = listOf(floor, area, table).associateBy { it.id }

        assertEquals(1, rootFloorId(floor, byId))
        assertEquals(1, rootFloorId(area, byId))
        assertEquals(1, rootFloorId(table, byId))
    }

    @Test
    fun orphanSpaceWithoutFloorReturnsNull() {
        val orphan = space(9, "Legacy Room", "ROOM", parentId = null)
        assertNull(rootFloorId(orphan, mapOf(9 to orphan)))
    }

    @Test
    fun cyclicParentIdsTerminateSafelyWithoutInfiniteLoop() {
        val a = space(10, "A", "AREA", parentId = 11)
        val b = space(11, "B", "AREA", parentId = 10)
        val byId = mapOf(10 to a, 11 to b)
        assertNull(rootFloorId(a, byId))
    }
}
