package com.byob.pos.core.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

/**
 * QR Customer Menu Dark Theme Palette:
 * Deep obsidian canvas (#0A0A0C), slate-dark surfaces (#13161C), and gourmet orange (#F97316).
 */
object PosColors {
    val Canvas = Color(0xFF0A0A0C)          // --theme-customer-bg-rgb
    val Surface = Color(0xFF13161C)         // --theme-customer-surface-rgb
    val SurfaceMuted = Color(0xFF1B1F27)    // elevated card / input fill
    val SurfaceHover = Color(0xFF242934)
    val Border = Color(0xFF1E293B)          // Tailwind slate-800

    val Ink = Color(0xFFFFFFFF)
    val InkSecondary = Color(0xFFE2E8F0)    // slate-200
    val InkMuted = Color(0xFF94A3B8)        // slate-400

    val Primary = Color(0xFFF97316)         // Tailwind orange-500
    val PrimaryLight = Color(0xFF2A180D)    // orange-500/15 on dark
    val PrimaryBorder = Color(0xFF7C2D12)   // orange-900

    val Success = Color(0xFF22C55E)
    val SuccessBg = Color(0xFF142C1E)
    val SuccessBorder = Color(0xFF225436)

    val Warning = Color(0xFFF59E0B)
    val WarningBg = Color(0xFF342610)
    val WarningBorder = Color(0xFF664A1A)

    val Danger = Color(0xFFEF4444)
    val DangerBg = Color(0xFF381619)
    val DangerBorder = Color(0xFF6C242A)
}

private val PosDarkColorScheme = darkColorScheme(
    primary = PosColors.Primary,
    onPrimary = Color.White,
    primaryContainer = PosColors.PrimaryLight,
    onPrimaryContainer = Color(0xFFFB923C), // orange-400
    secondary = Color(0xFFFB923C),
    onSecondary = Color.Black,
    background = PosColors.Canvas,
    onBackground = PosColors.Ink,
    surface = PosColors.Surface,
    onSurface = PosColors.Ink,
    surfaceVariant = PosColors.SurfaceMuted,
    onSurfaceVariant = PosColors.InkMuted,
    outline = PosColors.Border,
    error = PosColors.Danger
)

@Composable
fun ByobPosTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = PosDarkColorScheme,
        content = content
    )
}
