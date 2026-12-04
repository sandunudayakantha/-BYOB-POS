package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.ChevronLeft
import androidx.compose.material.icons.filled.ChevronRight
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import com.byob.pos.core.ui.atomic.atoms.*
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.domain.model.SpaceAvailability
import com.byob.pos.domain.model.VenueBooking
import com.byob.pos.domain.model.VenueSpace
import com.byob.pos.presentation.viewmodel.BookingsViewModel
import java.time.LocalDate
import java.time.format.DateTimeFormatter

@Composable
fun BookingsScreen(viewModel: BookingsViewModel) {
    val state by viewModel.uiState.collectAsState()
    var search by remember { mutableStateOf("") }
    var showNewDialog by remember { mutableStateOf(false) }
    var preselectedSpace by remember { mutableStateOf<VenueSpace?>(null) }

    LaunchedEffect(Unit) {
        viewModel.load()
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(PosColors.Canvas)
            .padding(16.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column {
                Text(
                    "Floors, VIP Rooms & Bookings",
                    color = PosColors.Ink,
                    fontSize = 22.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    "Check live room availability, booker contacts & advance payments",
                    color = PosColors.InkSecondary,
                    fontSize = 13.sp
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                IconButton(onClick = { viewModel.load(state.selectedDate.minusDays(1), search) }) {
                    Icon(Icons.Default.ChevronLeft, null, tint = PosColors.Ink)
                }
                Text(
                    state.selectedDate.format(DateTimeFormatter.ISO_LOCAL_DATE),
                    color = PosColors.Ink,
                    fontWeight = FontWeight.SemiBold
                )
                IconButton(onClick = { viewModel.load(state.selectedDate.plusDays(1), search) }) {
                    Icon(Icons.Default.ChevronRight, null, tint = PosColors.Ink)
                }
                PosButton(
                    text = "Today",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { viewModel.load(LocalDate.now(), search) }
                )
                PosButton(
                    text = "+ New Booking",
                    onClick = {
                        preselectedSpace = state.availability.firstOrNull()?.space
                        showNewDialog = true
                    }
                )
            }
        }

        Spacer(Modifier.height(12.dp))

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            PosTextField(
                value = search,
                onValueChange = {
                    search = it
                    viewModel.load(state.selectedDate, it)
                },
                label = "",
                placeholder = "Search booker name, phone, or BK-code...",
                modifier = Modifier.weight(1f)
            )
            PosButton(
                text = "Refresh",
                variant = PosButtonVariant.SECONDARY,
                onClick = { viewModel.load(state.selectedDate, search) }
            )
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

        Spacer(Modifier.height(14.dp))

        if (state.isLoading) {
            Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                CircularProgressIndicator(color = PosColors.Primary)
            }
        } else {
            Row(
                modifier = Modifier.fillMaxSize(),
                horizontalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                Column(modifier = Modifier.weight(0.45f).fillMaxHeight()) {
                    Text(
                        "SPACES & AVAILABILITY (${state.availability.size})",
                        color = PosColors.InkSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(8.dp))
                    LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(state.availability, key = { it.space.id }) { item ->
                            SpaceAvailabilityCard(
                                item = item,
                                onBookClick = {
                                    preselectedSpace = item.space
                                    showNewDialog = true
                                }
                            )
                        }
                    }
                }

                Column(modifier = Modifier.weight(0.55f).fillMaxHeight()) {
                    Text(
                        "BOOKINGS (${state.bookings.size})",
                        color = PosColors.InkSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                    Spacer(Modifier.height(8.dp))
                    if (state.bookings.isEmpty()) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(PosColors.Surface, RoundedCornerShape(12.dp)),
                            contentAlignment = Alignment.Center
                        ) {
                            Text("No bookings for this date", color = PosColors.InkMuted)
                        }
                    } else {
                        LazyColumn(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                            items(state.bookings, key = { it.id }) { booking ->
                                BookingCard(
                                    booking = booking,
                                    onUpdateStatus = { newStatus ->
                                        viewModel.updateStatus(booking.id, newStatus)
                                    }
                                )
                            }
                        }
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
private fun SpaceAvailabilityCard(
    item: SpaceAvailability,
    onBookClick: () -> Unit
) {
    val space = item.space
    Surface(
        color = PosColors.Surface,
        shape = RoundedCornerShape(12.dp),
        border = BorderStroke(1.dp, PosColors.Border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(space.name, color = PosColors.Ink, fontWeight = FontWeight.Bold, fontSize = 15.sp)
                    Text(
                        "${space.spaceType.replace("_", " ")} · ${space.capacity} pax · ${space.condition}",
                        color = PosColors.InkSecondary,
                        fontSize = 12.sp
                    )
                }
                PosBadge(
                    text = if (item.isAvailable) "Available" else "${item.conflictingBookings.size} Booked",
                    tone = if (item.isAvailable) PosBadgeTone.SUCCESS else PosBadgeTone.WARNING
                )
            }

            if (space.features.isNotEmpty()) {
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    space.features.forEach { feat ->
                        PosBadge(text = feat, tone = PosBadgeTone.PRIMARY)
                    }
                }
            }

            if (item.conflictingBookings.isNotEmpty()) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(PosColors.SurfaceMuted, RoundedCornerShape(8.dp))
                        .padding(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    item.conflictingBookings.forEach { cb ->
                        Text(
                            "${cb.startTime}-${cb.endTime} · ${cb.customerName} (${cb.customerPhone})",
                            color = PosColors.Ink,
                            fontSize = 12.sp
                        )
                    }
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    "Min Spend: Rs. ${"%.0f".format(space.minimumSpend)}",
                    color = PosColors.InkMuted,
                    fontSize = 12.sp
                )
                PosButton(text = "Book", onClick = onBookClick)
            }
        }
    }
}

@Composable
private fun BookingCard(
    booking: VenueBooking,
    onUpdateStatus: (String) -> Unit
) {
    val tone = when (booking.status) {
        "CONFIRMED" -> PosBadgeTone.PRIMARY
        "CHECKED_IN" -> PosBadgeTone.WARNING
        "COMPLETED" -> PosBadgeTone.SUCCESS
        else -> PosBadgeTone.DANGER
    }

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
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(booking.bookingCode, color = PosColors.Primary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(booking.spaceName, color = PosColors.Ink, fontWeight = FontWeight.SemiBold, fontSize = 15.sp)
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

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            color = PosColors.Surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, PosColors.Border),
            modifier = Modifier.widthIn(min = 480.dp, max = 600.dp)
        ) {
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .imePadding()
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("New Floor / VIP Room Booking", color = PosColors.Ink, fontSize = 18.sp, fontWeight = FontWeight.Bold)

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

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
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
            }
        }
    }
}
