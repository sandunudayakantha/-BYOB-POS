package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ArrowDropDown
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.byob.pos.core.ui.atomic.atoms.*
import com.byob.pos.core.ui.atomic.molecules.PosInputDialog
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.SpaceAvailability
import com.byob.pos.domain.model.VenueBooking
import com.byob.pos.domain.model.VenueSpace
import com.byob.pos.presentation.viewmodel.BookingsViewModel
import java.time.LocalDate
import java.time.format.DateTimeFormatter

private enum class BookingsTab { AVAILABILITY, BOOKINGS }

private sealed class AvailRow(val key: String) {
    class FloorHeader(val item: SpaceAvailability, val childCount: Int) :
        AvailRow("floor_${item.space.id}")

    class SectionTitle(id: String, val label: String) : AvailRow("sec_$id")

    class CardChunk(id: String, val items: List<SpaceAvailability>) : AvailRow("row_$id")
}

@Composable
fun BookingsScreen(viewModel: BookingsViewModel) {
    val state by viewModel.uiState.collectAsState()
    var activeTab by remember { mutableStateOf(BookingsTab.AVAILABILITY) }
    var statusFilter by remember { mutableStateOf("ALL") } // ALL | AVAILABLE | BOOKED
    var typeFilter by remember { mutableStateOf("ALL") }   // ALL | FLOOR | AREA | ROOM | TABLE
    var floorFilterId by remember { mutableStateOf<Int?>(null) }
    var showTypeMenu by remember { mutableStateOf(false) }
    var showFloorMenu by remember { mutableStateOf(false) }
    var search by remember { mutableStateOf("") }
    var showNewDialog by remember { mutableStateOf(false) }
    var preselectedSpace by remember { mutableStateOf<VenueSpace?>(null) }

    LaunchedEffect(Unit) {
        viewModel.load()
    }

    val spaceById = remember(state.availability) {
        state.availability.associate { it.space.id to it.space }
    }

    val availById = remember(state.availability) {
        state.availability.associateBy { it.space.id }
    }

    val floors = remember(state.availability) {
        state.availability
            .map { it.space }
            .filter { it.spaceType == "FLOOR" }
            .sortedBy { it.name.lowercase() }
    }

    // Build a flat list of Floor headers + 3-column card rows for maximum LazyColumn performance
    val availRows = remember(state.availability, statusFilter, typeFilter, floorFilterId, spaceById, availById, floors) {
        fun rootFloorId(space: VenueSpace): Int? {
            var cur: VenueSpace? = space
            val seen = HashSet<Int>()
            while (cur != null && seen.add(cur.id)) {
                if (cur.spaceType == "FLOOR") return cur.id
                cur = cur.parentId?.let { spaceById[it] }
            }
            return null
        }

        val matched = state.availability.filter { item ->
            val okStatus = when (statusFilter) {
                "AVAILABLE" -> item.isAvailable
                "BOOKED" -> !item.isAvailable
                else -> true
            }
            val okType = when (typeFilter) {
                "ALL" -> true
                "ROOM" -> item.space.spaceType == "ROOM" || item.space.spaceType == "VIP_ROOM"
                "AREA" -> item.space.spaceType == "AREA" || item.space.spaceType == "LOUNGE" || item.space.spaceType == "OUTDOOR"
                else -> item.space.spaceType == typeFilter
            }
            val okFloor = floorFilterId == null || rootFloorId(item.space) == floorFilterId
            okStatus && okType && okFloor
        }

        val matchedIds = matched.mapTo(HashSet()) { it.space.id }
        val rows = ArrayList<AvailRow>()

        // Group by root floor
        val activeFloors = floors.filter { fl ->
            matchedIds.contains(fl.id) || matched.any { rootFloorId(it.space) == fl.id }
        }

        activeFloors.forEach { fl ->
            val flAvail = availById[fl.id]
            val children = matched
                .filter { it.space.id != fl.id && rootFloorId(it.space) == fl.id }
                .sortedWith(
                    compareBy<SpaceAvailability>(
                        {
                            when (it.space.spaceType) {
                                "ROOM", "VIP_ROOM" -> 0
                                "AREA", "LOUNGE", "OUTDOOR" -> 1
                                "TABLE" -> 2
                                else -> 3
                            }
                        },
                        { (it.space.breadcrumb.ifBlank { it.space.name }).lowercase() }
                    )
                )

            if (flAvail != null) {
                rows.add(AvailRow.FloorHeader(flAvail, children.size))
            }
            children.chunked(3).forEachIndexed { idx, chunk ->
                rows.add(AvailRow.CardChunk("${fl.id}_$idx", chunk))
            }
        }

        // Unassigned / legacy spaces without a Floor parent
        val unassigned = matched
            .filter { rootFloorId(it.space) == null }
            .sortedBy { it.space.name.lowercase() }
        if (unassigned.isNotEmpty()) {
            rows.add(AvailRow.SectionTitle("other", "Other Spaces (${unassigned.size})"))
            unassigned.chunked(3).forEachIndexed { idx, chunk ->
                rows.add(AvailRow.CardChunk("other_$idx", chunk))
            }
        }

        rows
    }

    val typeLabel = when (typeFilter) {
        "FLOOR" -> "Floors"
        "AREA" -> "Areas"
        "ROOM" -> "Rooms"
        "TABLE" -> "Tables"
        else -> "All Types"
    }

    val floorLabel = floorFilterId?.let { spaceById[it]?.name } ?: "All Floors"

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(PosColors.Canvas)
            .padding(horizontal = 16.dp, vertical = 12.dp)
    ) {
        // Clean, compact Header
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                "Bookings",
                color = PosColors.Ink,
                fontSize = 20.sp,
                fontWeight = FontWeight.Bold
            )

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                IconButton(
                    onClick = { viewModel.load(state.selectedDate.minusDays(1), search) },
                    modifier = Modifier.size(36.dp)
                ) {
                    Icon(Icons.Default.ChevronLeft, null, tint = PosColors.Ink)
                }
                Text(
                    state.selectedDate.format(DateTimeFormatter.ISO_LOCAL_DATE),
                    color = PosColors.Ink,
                    fontWeight = FontWeight.SemiBold,
                    fontSize = 14.sp
                )
                IconButton(
                    onClick = { viewModel.load(state.selectedDate.plusDays(1), search) },
                    modifier = Modifier.size(36.dp)
                ) {
                    Icon(Icons.Default.ChevronRight, null, tint = PosColors.Ink)
                }
                PosButton(
                    text = "Today",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { viewModel.load(LocalDate.now(), search) }
                )
                IconButton(
                    onClick = { viewModel.load(state.selectedDate, search) },
                    modifier = Modifier.size(36.dp)
                ) {
                    Icon(Icons.Default.Refresh, contentDescription = "Refresh", tint = PosColors.InkSecondary)
                }
                PosButton(
                    text = "+ New Booking",
                    onClick = {
                        preselectedSpace = state.availability.firstOrNull()?.space
                        showNewDialog = true
                    }
                )
            }
        }

        Spacer(Modifier.height(10.dp))

        // Distinct Underline Tab Bar (visually separated from filter buttons)
        Column(modifier = Modifier.fillMaxWidth()) {
            Row(
                horizontalArrangement = Arrangement.spacedBy(24.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                UnderlineTab(
                    label = "Availability",
                    selected = activeTab == BookingsTab.AVAILABILITY,
                    onClick = { activeTab = BookingsTab.AVAILABILITY }
                )
                UnderlineTab(
                    label = "Bookings (${state.bookings.size})",
                    selected = activeTab == BookingsTab.BOOKINGS,
                    onClick = { activeTab = BookingsTab.BOOKINGS }
                )
            }
            HorizontalDivider(color = PosColors.Border, thickness = 1.dp)
        }

        state.error?.let { err ->
            Spacer(Modifier.height(8.dp))
            Surface(
                color = PosColors.Danger.copy(alpha = 0.15f),
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(err, color = PosColors.Danger, fontSize = 13.sp, modifier = Modifier.padding(10.dp))
            }
        }

        state.message?.let { msg ->
            Spacer(Modifier.height(8.dp))
            Surface(
                color = PosColors.Success.copy(alpha = 0.15f),
                shape = RoundedCornerShape(8.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(msg, color = PosColors.Success, fontSize = 13.sp, modifier = Modifier.padding(10.dp))
            }
        }

        Spacer(Modifier.height(12.dp))

        if (state.isLoading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = PosColors.Primary)
            }
        } else if (activeTab == BookingsTab.AVAILABILITY) {
            // Minimal Filter Bar: Status toggle on left, compact dropdowns on right
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier
                        .background(PosColors.Surface, RoundedCornerShape(8.dp))
                        .padding(3.dp),
                    horizontalArrangement = Arrangement.spacedBy(2.dp)
                ) {
                    listOf("ALL" to "All", "AVAILABLE" to "Available", "BOOKED" to "Booked").forEach { (key, label) ->
                        val selected = statusFilter == key
                        Box(
                            modifier = Modifier
                                .background(
                                    if (selected) PosColors.SurfaceMuted else PosColors.Surface,
                                    RoundedCornerShape(6.dp)
                                )
                                .clickable { statusFilter = key }
                                .padding(horizontal = 12.dp, vertical = 6.dp)
                        ) {
                            Text(
                                label,
                                color = if (selected) PosColors.Ink else PosColors.InkSecondary,
                                fontSize = 12.sp,
                                fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal
                            )
                        }
                    }
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (floors.size > 1) {
                        Box {
                            FilterDropdownButton(label = floorLabel) { showFloorMenu = true }
                            DropdownMenu(
                                expanded = showFloorMenu,
                                onDismissRequest = { showFloorMenu = false },
                                containerColor = PosColors.Surface
                            ) {
                                DropdownMenuItem(
                                    text = { Text("All Floors", color = PosColors.Ink) },
                                    onClick = { floorFilterId = null; showFloorMenu = false }
                                )
                                floors.forEach { fl ->
                                    DropdownMenuItem(
                                        text = { Text(fl.name, color = PosColors.Ink) },
                                        onClick = { floorFilterId = fl.id; showFloorMenu = false }
                                    )
                                }
                            }
                        }
                    }

                    Box {
                        FilterDropdownButton(label = typeLabel) { showTypeMenu = true }
                        DropdownMenu(
                            expanded = showTypeMenu,
                            onDismissRequest = { showTypeMenu = false },
                            containerColor = PosColors.Surface
                        ) {
                            listOf(
                                "ALL" to "All Types",
                                "FLOOR" to "Floors",
                                "AREA" to "Areas",
                                "ROOM" to "Rooms",
                                "TABLE" to "Tables"
                            ).forEach { (key, label) ->
                                DropdownMenuItem(
                                    text = { Text(label, color = PosColors.Ink) },
                                    onClick = { typeFilter = key; showTypeMenu = false }
                                )
                            }
                        }
                    }
                }
            }

            Spacer(Modifier.height(12.dp))

            if (availRows.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(PosColors.Surface, RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Text("No spaces match your filters", color = PosColors.InkMuted)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(availRows, key = { it.key }) { row ->
                        when (row) {
                            is AvailRow.FloorHeader -> FloorSectionHeader(
                                item = row.item,
                                childCount = row.childCount,
                                onBookClick = {
                                    preselectedSpace = row.item.space
                                    showNewDialog = true
                                }
                            )

                            is AvailRow.SectionTitle -> Text(
                                row.label.uppercase(),
                                color = PosColors.InkSecondary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(top = 6.dp)
                            )

                            is AvailRow.CardChunk -> Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                row.items.forEach { item ->
                                    Box(modifier = Modifier.weight(1f)) {
                                        CompactSpaceCard(
                                            item = item,
                                            onBookClick = {
                                                preselectedSpace = item.space
                                                showNewDialog = true
                                            }
                                        )
                                    }
                                }
                                // Keep grid aligned when last row has < 3 cards
                                repeat(3 - row.items.size) {
                                    Spacer(modifier = Modifier.weight(1f))
                                }
                            }
                        }
                    }
                }
            }
        } else {
            // Separate Bookings Tab with debounced search (does NOT reload availability)
            PosTextField(
                value = search,
                onValueChange = {
                    search = it
                    viewModel.searchBookings(it)
                },
                label = "",
                placeholder = "Search booker name, phone, or BK-code...",
                modifier = Modifier.fillMaxWidth()
            )

            Spacer(Modifier.height(10.dp))

            if (state.isLoadingBookings) {
                Box(Modifier.fillMaxWidth().padding(16.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = PosColors.Primary, modifier = Modifier.size(28.dp))
                }
            } else if (state.bookings.isEmpty()) {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(PosColors.Surface, RoundedCornerShape(12.dp)),
                    contentAlignment = Alignment.Center
                ) {
                    Text("No bookings for this date", color = PosColors.InkMuted)
                }
            } else {
                LazyColumn(
                    modifier = Modifier.fillMaxSize(),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    items(state.bookings, key = { it.id }) { booking ->
                        BookingCard(
                            booking = booking,
                            breadcrumb = spaceById[booking.spaceId]?.breadcrumb,
                            onUpdateStatus = { newStatus ->
                                viewModel.updateStatus(booking.id, newStatus)
                            }
                        )
                    }
                }
            }
        }
    }

    if (showNewDialog) {
        NewBookingDialog(
            spaces = state.availability.map { it.space },
            initialSpace = preselectedSpace,
            initialDate = state.selectedDate.format(DateTimeFormatter.ISO_LOCAL_DATE),
            isSubmitting = state.isSubmitting,
            onDismiss = { showNewDialog = false },
            onConfirm = { spaceId, name, phone, guests, dateStr, start, end, advance, method, notes ->
                viewModel.createBooking(
                    spaceId = spaceId,
                    customerName = name,
                    customerPhone = phone,
                    guestCount = guests,
                    bookingDate = dateStr,
                    startTime = start,
                    endTime = end,
                    advancePaid = advance,
                    advancePaymentMethod = method,
                    notes = notes,
                    onSuccess = { showNewDialog = false }
                )
            }
        )
    }
}

@Composable
private fun UnderlineTab(
    label: String,
    selected: Boolean,
    onClick: () -> Unit
) {
    Column(
        modifier = Modifier
            .clickable(onClick = onClick)
            .padding(top = 4.dp),
        horizontalAlignment = Alignment.CenterHorizontally
    ) {
        Text(
            label,
            color = if (selected) PosColors.Primary else PosColors.InkSecondary,
            fontSize = 14.sp,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            modifier = Modifier.padding(bottom = 8.dp)
        )
        Box(
            modifier = Modifier
                .width(if (selected) 88.dp else 0.dp)
                .height(2.dp)
                .background(if (selected) PosColors.Primary else PosColors.Canvas)
        )
    }
}

@Composable
private fun FilterDropdownButton(
    label: String,
    onClick: () -> Unit
) {
    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(8.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = Modifier.clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(label, color = PosColors.Ink, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            Icon(Icons.Default.ArrowDropDown, null, tint = PosColors.InkSecondary, modifier = Modifier.size(18.dp))
        }
    }
}

@Composable
private fun FloorSectionHeader(
    item: SpaceAvailability,
    childCount: Int,
    onBookClick: () -> Unit
) {
    val floor = item.space
    Surface(
        color = PosColors.SurfaceMuted,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(
            width = 1.dp,
            color = if (!item.isAvailable) PosColors.Warning.copy(alpha = 0.6f) else PosColors.Border
        ),
        modifier = Modifier
            .fillMaxWidth()
            .padding(top = 4.dp)
    ) {
        Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(floor.name, color = PosColors.Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                        Text(
                            "FLOOR · ${floor.capacity} pax · ${floor.condition} · Min Rs. ${"%.0f".format(floor.minimumSpend)}",
                            color = PosColors.InkSecondary,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (childCount > 0) {
                            Text("· $childCount inside", color = PosColors.InkMuted, fontSize = 11.sp)
                        }
                    }
                    if (floor.features.isNotEmpty()) {
                        Text(
                            floor.features.joinToString(" · "),
                            color = PosColors.InkMuted,
                            fontSize = 11.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    PosBadge(
                        text = if (item.isAvailable) "Available" else "${item.conflictingBookings.size} Booked",
                        tone = if (item.isAvailable) PosBadgeTone.SUCCESS else PosBadgeTone.WARNING
                    )
                    PosButton(text = "Book Floor", onClick = onBookClick)
                }
            }
            if (item.conflictingBookings.isNotEmpty()) {
                Spacer(Modifier.height(6.dp))
                Text(
                    item.conflictingBookings.joinToString("  |  ") {
                        "${it.startTime}-${it.endTime} ${it.customerName} (${it.customerPhone})"
                    },
                    color = PosColors.Warning,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }
    }
}

@Composable
private fun CompactSpaceCard(
    item: SpaceAvailability,
    onBookClick: () -> Unit
) {
    val space = item.space
    val parentName = space.parentName?.takeIf { it.isNotBlank() && space.spaceType != "FLOOR" }
    val featureSummary = remember(space.features) {
        when {
            space.features.isEmpty() -> ""
            space.features.size <= 3 -> space.features.joinToString(" · ")
            else -> "${space.features.take(3).joinToString(" · ")} · +${space.features.size - 3}"
        }
    }

    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(10.dp),
        border = BorderStroke(
            width = 1.dp,
            color = if (!item.isAvailable) PosColors.Warning.copy(alpha = 0.55f) else PosColors.Border
        ),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    space.name,
                    color = PosColors.Ink,
                    fontWeight = FontWeight.Bold,
                    fontSize = 14.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(6.dp))
                PosBadge(
                    text = if (item.isAvailable) "Available" else "${item.conflictingBookings.size} Booked",
                    tone = if (item.isAvailable) PosBadgeTone.SUCCESS else PosBadgeTone.WARNING
                )
            }

            Text(
                buildString {
                    append(space.spaceType.replace("_", " "))
                    if (parentName != null && space.spaceType == "TABLE") {
                        append(" · in $parentName")
                    }
                    append(" · ${space.capacity} pax · ${space.condition}")
                },
                color = PosColors.InkSecondary,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            Text(
                featureSummary.ifEmpty { "No extra amenities" },
                color = PosColors.InkMuted,
                fontSize = 11.sp,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )

            if (item.conflictingBookings.isNotEmpty()) {
                val first = item.conflictingBookings.first()
                Text(
                    "${first.startTime}-${first.endTime} · ${first.customerName}",
                    color = PosColors.Warning,
                    fontSize = 11.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Rs. ${"%.0f".format(space.minimumSpend)}",
                    color = PosColors.InkSecondary,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
                PosButton(text = "Book", onClick = onBookClick)
            }
        }
    }
}

@Composable
private fun BookingCard(
    booking: VenueBooking,
    breadcrumb: String? = null,
    onUpdateStatus: (String) -> Unit
) {
    val tone = when (booking.status) {
        "CONFIRMED" -> PosBadgeTone.PRIMARY
        "CHECKED_IN" -> PosBadgeTone.WARNING
        "COMPLETED" -> PosBadgeTone.SUCCESS
        else -> PosBadgeTone.DANGER
    }
    val locationLabel = breadcrumb?.takeIf { it.isNotBlank() } ?: booking.spaceName

    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    modifier = Modifier.weight(1f),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(booking.bookingCode, color = PosColors.Primary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(locationLabel, color = PosColors.Ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
                }
                PosBadge(text = booking.status, tone = tone)
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column {
                    Text(booking.customerName, color = PosColors.Ink, fontWeight = FontWeight.Medium)
                    Text(
                        "Phone: ${booking.customerPhone}",
                        color = PosColors.InkSecondary,
                        fontSize = 13.sp
                    )
                }
                Column(horizontalAlignment = Alignment.End) {
                    Text(
                        "${booking.startTime} – ${booking.endTime}",
                        color = PosColors.Ink,
                        fontWeight = FontWeight.Medium
                    )
                    Text(
                        "${booking.guestCount} guests · ${booking.spaceCondition}",
                        color = PosColors.InkSecondary,
                        fontSize = 12.sp
                    )
                }
            }

            if (booking.advancePaid > 0) {
                PosBadge(
                    text = "Advance Paid: Rs. ${"%.2f".format(booking.advancePaid)} (${booking.advancePaymentMethod ?: "CASH"})",
                    tone = PosBadgeTone.SUCCESS
                )
            }

            if (booking.notes.isNotBlank()) {
                Text("Note: ${booking.notes}", color = PosColors.InkMuted, fontSize = 12.sp)
            }

            if (booking.status == "CONFIRMED" || booking.status == "CHECKED_IN") {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    if (booking.status == "CONFIRMED") {
                        PosButton(
                            text = "Check In",
                            variant = PosButtonVariant.SECONDARY,
                            onClick = { onUpdateStatus("CHECKED_IN") }
                        )
                    }
                    PosButton(
                        text = "Complete",
                        onClick = { onUpdateStatus("COMPLETED") }
                    )
                    PosButton(
                        text = "Cancel",
                        variant = PosButtonVariant.DANGER,
                        onClick = { onUpdateStatus("CANCELLED") }
                    )
                }
            }
        }
    }
}

@Composable
private fun NewBookingDialog(
    spaces: List<VenueSpace>,
    initialSpace: VenueSpace?,
    initialDate: String,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (
        spaceId: Int,
        name: String,
        phone: String,
        guests: Int,
        dateStr: String,
        start: String,
        end: String,
        advance: Double,
        method: String,
        notes: String
    ) -> Unit
) {
    var selectedSpaceId by remember { mutableStateOf(initialSpace?.id ?: spaces.firstOrNull()?.id ?: 0) }
    var customerName by remember { mutableStateOf("") }
    var customerPhone by remember { mutableStateOf("") }
    var guestCount by remember { mutableStateOf("4") }
    var bookingDate by remember { mutableStateOf(initialDate) }
    var startTime by remember { mutableStateOf("19:00") }
    var endTime by remember { mutableStateOf("22:00") }
    var advancePaid by remember { mutableStateOf("0") }
    var advanceMethod by remember { mutableStateOf("CASH") }
    var notes by remember { mutableStateOf("") }

    PosInputDialog(
        title = "New Floor / VIP Room Booking",
        onDismissRequest = onDismiss,
        minWidth = 480.dp,
        maxWidth = 640.dp,
        footer = {
            PosButton(text = "Cancel", variant = PosButtonVariant.SECONDARY, onClick = onDismiss)
            Spacer(Modifier.width(8.dp))
            PosButton(
                text = if (isSubmitting) "Saving..." else "Confirm Booking",
                enabled = !isSubmitting && selectedSpaceId > 0 && customerName.isNotBlank() && customerPhone.isNotBlank(),
                onClick = {
                    onConfirm(
                        selectedSpaceId,
                        customerName,
                        customerPhone,
                        guestCount.toIntOrNull() ?: 2,
                        bookingDate,
                        startTime,
                        endTime,
                        advancePaid.toDoubleOrNull() ?: 0.0,
                        advanceMethod,
                        notes
                    )
                }
            )
        }
    ) {
        Row(
            modifier = Modifier.horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            spaces.forEach { s ->
                PosChip(
                    label = "${s.name} (${s.capacity})",
                    selected = selectedSpaceId == s.id,
                    onClick = { selectedSpaceId = s.id }
                )
            }
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PosTextField(
                value = customerName,
                onValueChange = { customerName = it },
                label = "Customer Name",
                placeholder = "Full name",
                modifier = Modifier.weight(1f)
            )
            PosTextField(
                value = customerPhone,
                onValueChange = { customerPhone = it },
                label = "Phone",
                placeholder = "077...",
                modifier = Modifier.weight(1f)
            )
        }

        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            PosTextField(
                value = bookingDate,
                onValueChange = { bookingDate = it },
                label = "Date",
                placeholder = "YYYY-MM-DD",
                modifier = Modifier.weight(1.2f)
            )
            PosTextField(
                value = startTime,
                onValueChange = { startTime = it },
                label = "Start",
                placeholder = "19:00",
                modifier = Modifier.weight(0.9f)
            )
            PosTextField(
                value = endTime,
                onValueChange = { endTime = it },
                label = "End",
                placeholder = "22:00",
                modifier = Modifier.weight(0.9f)
            )
            PosTextField(
                value = guestCount,
                onValueChange = { guestCount = it },
                label = "Guests",
                placeholder = "4",
                modifier = Modifier.weight(0.7f)
            )
        }

        Row(
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.Bottom
        ) {
            PosTextField(
                value = advancePaid,
                onValueChange = { advancePaid = it },
                label = "Advance (Rs.)",
                placeholder = "0",
                modifier = Modifier.weight(1f)
            )
            listOf("CASH", "CARD", "BANK_TRANSFER").forEach { m ->
                PosChip(
                    label = m.replace("_", " "),
                    selected = advanceMethod == m,
                    onClick = { advanceMethod = m }
                )
            }
        }

        PosTextField(
            value = notes,
            onValueChange = { notes = it },
            label = "Notes",
            placeholder = "Special requests (optional)"
        )
    }
}
