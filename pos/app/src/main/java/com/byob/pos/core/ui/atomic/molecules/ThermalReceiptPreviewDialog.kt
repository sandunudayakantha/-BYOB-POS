package com.byob.pos.core.ui.atomic.molecules

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.printer.PreviewTicket
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.theme.PosColors

@Composable
fun ThermalReceiptPreviewDialog(
    tickets: List<PreviewTicket>,
    onDismiss: () -> Unit
) {
    if (tickets.isEmpty()) return

    AlertDialog(
        onDismissRequest = onDismiss,
        containerColor = PosColors.Surface,
        title = {
            Column {
                Text(
                    text = "Print Preview (${tickets.size} ticket${if (tickets.size == 1) "" else "s"})",
                    color = PosColors.Ink,
                    fontSize = 17.sp,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = "Virtual Epson TM-T81III thermal paper output",
                    color = PosColors.InkMuted,
                    fontSize = 11.sp
                )
            }
        },
        text = {
            LazyColumn(
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.heightIn(max = 460.dp)
            ) {
                items(tickets, key = { it.id }) { ticket ->
                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(8.dp))
                            .background(Color(0xFFFAF9F6))
                            .padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text(
                                text = "${ticket.title}  •  ${ticket.printerName}",
                                color = Color(0xFF1F2937),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text(
                                text = "${ticket.paperWidthMm}mm",
                                color = Color(0xFF6B7280),
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                        HorizontalDivider(color = Color(0xFFD1D5DB))
                        Text(
                            text = ticket.text,
                            color = Color(0xFF111827),
                            fontFamily = FontFamily.Monospace,
                            fontSize = if (ticket.paperWidthMm <= 58) 10.5.sp else 10.sp,
                            lineHeight = 14.sp
                        )
                    }
                }
            }
        },
        confirmButton = {
            PosButton(text = "Close Preview", onClick = onDismiss)
        }
    )
}
