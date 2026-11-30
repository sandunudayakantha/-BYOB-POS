package com.byob.pos.core.ui.atomic.atoms

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.core.ui.theme.PosColors

enum class PosButtonVariant {
    PRIMARY, SECONDARY, DANGER, SUCCESS
}

@Composable
fun PosButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    variant: PosButtonVariant = PosButtonVariant.PRIMARY,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    leadingIcon: @Composable (() -> Unit)? = null
) {
    val shape = RoundedCornerShape(50)
    if (variant == PosButtonVariant.SECONDARY) {
        OutlinedButton(
            onClick = onClick,
            enabled = enabled && !isLoading,
            shape = shape,
            border = BorderStroke(1.dp, PosColors.Border),
            colors = ButtonDefaults.outlinedButtonColors(
                containerColor = PosColors.SurfaceMuted,
                contentColor = PosColors.Ink,
                disabledContainerColor = PosColors.SurfaceMuted.copy(alpha = 0.5f),
                disabledContentColor = PosColors.InkMuted.copy(alpha = 0.65f)
            ),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            modifier = modifier.height(46.dp)
        ) {
            if (isLoading) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = PosColors.Ink)
            } else {
                leadingIcon?.invoke()
                if (leadingIcon != null) Spacer(Modifier.width(8.dp))
                Text(text = text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }
    } else {
        val bg = when (variant) {
            PosButtonVariant.PRIMARY -> PosColors.Primary
            PosButtonVariant.DANGER -> PosColors.Danger
            PosButtonVariant.SUCCESS -> PosColors.Success
            PosButtonVariant.SECONDARY -> PosColors.SurfaceMuted
        }
        Button(
            onClick = onClick,
            enabled = enabled && !isLoading,
            shape = shape,
            colors = ButtonDefaults.buttonColors(
                containerColor = bg,
                contentColor = Color.White,
                disabledContainerColor = bg.copy(alpha = 0.4f),
                disabledContentColor = Color.White.copy(alpha = 0.6f)
            ),
            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 12.dp),
            modifier = modifier.height(46.dp)
        ) {
            if (isLoading) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
            } else {
                leadingIcon?.invoke()
                if (leadingIcon != null) Spacer(Modifier.width(8.dp))
                Text(text = text, fontWeight = FontWeight.Bold, fontSize = 13.sp)
            }
        }
    }
}

@Composable
fun PosTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    singleLine: Boolean = true,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    keyboardActions: KeyboardActions = KeyboardActions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    isError: Boolean = false,
    errorText: String? = null,
    leadingIcon: @Composable (() -> Unit)? = null,
    trailingIcon: @Composable (() -> Unit)? = null
) {
    val hasError = isError || !errorText.isNullOrBlank()
    Column(modifier = modifier.fillMaxWidth()) {
        if (label.isNotBlank()) {
            Text(
                text = label,
                color = PosColors.InkSecondary,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold
            )
            Spacer(Modifier.height(6.dp))
        }
        OutlinedTextField(
            value = value,
            onValueChange = onValueChange,
            placeholder = {
                Text(
                    text = placeholder.ifBlank { label },
                    color = PosColors.InkMuted.copy(alpha = 0.7f),
                    fontSize = 14.sp
                )
            },
            singleLine = singleLine,
            isError = hasError,
            keyboardOptions = keyboardOptions,
            keyboardActions = keyboardActions,
            visualTransformation = visualTransformation,
            leadingIcon = leadingIcon,
            trailingIcon = trailingIcon,
            shape = RoundedCornerShape(50),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = if (hasError) PosColors.Danger else PosColors.Primary,
                unfocusedBorderColor = if (hasError) PosColors.Danger else PosColors.Border,
                errorBorderColor = PosColors.Danger,
                focusedContainerColor = PosColors.Surface,
                unfocusedContainerColor = PosColors.Surface,
                errorContainerColor = PosColors.Surface,
                focusedTextColor = PosColors.Ink,
                unfocusedTextColor = PosColors.Ink,
                cursorColor = PosColors.Primary
            ),
            modifier = Modifier.fillMaxWidth()
        )
        if (!errorText.isNullOrBlank()) {
            Spacer(Modifier.height(4.dp))
            Text(
                text = errorText,
                color = PosColors.Danger,
                fontSize = 12.sp
            )
        }
    }
}

enum class PosBadgeTone { PRIMARY, INFO, SUCCESS, WARNING, DANGER, NEUTRAL }

@Composable
fun PosBadge(
    text: String,
    tone: PosBadgeTone = PosBadgeTone.NEUTRAL,
    modifier: Modifier = Modifier
) {
    val (bg, border, fg) = when (tone) {
        PosBadgeTone.PRIMARY ->
            Triple(PosColors.PrimaryLight, PosColors.PrimaryBorder, Color(0xFFFB923C))
        PosBadgeTone.INFO ->
            Triple(Color(0xFF172944), Color(0xFF284878), Color(0xFF93C5FD))
        PosBadgeTone.SUCCESS ->
            Triple(PosColors.SuccessBg, PosColors.SuccessBorder, Color(0xFF86EFAC))
        PosBadgeTone.WARNING ->
            Triple(PosColors.WarningBg, PosColors.WarningBorder, Color(0xFFFDE047))
        PosBadgeTone.DANGER ->
            Triple(PosColors.DangerBg, PosColors.DangerBorder, Color(0xFFFDA4AF))
        PosBadgeTone.NEUTRAL ->
            Triple(PosColors.SurfaceMuted, PosColors.Border, PosColors.InkMuted)
    }

    Surface(
        color = bg,
        shape = RoundedCornerShape(50),
        border = BorderStroke(1.dp, border),
        modifier = modifier
    ) {
        Text(
            text = text,
            color = fg,
            fontSize = 11.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
        )
    }
}

@Composable
fun PosChip(
    label: String,
    selected: Boolean,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        onClick = onClick,
        color = if (selected) PosColors.Primary else PosColors.Surface,
        shape = RoundedCornerShape(50),
        border = BorderStroke(1.dp, if (selected) PosColors.Primary else PosColors.Border),
        modifier = modifier
    ) {
        Text(
            text = label,
            color = if (selected) Color.White else PosColors.InkMuted,
            fontSize = 12.sp,
            fontWeight = FontWeight.Bold,
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp)
        )
    }
}
