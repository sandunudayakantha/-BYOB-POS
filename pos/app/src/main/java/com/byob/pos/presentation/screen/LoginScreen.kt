package com.byob.pos.presentation.screen

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Email
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.PointOfSale
import androidx.compose.material.icons.filled.Settings
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.focus.FocusDirection
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.byob.pos.R
import com.byob.pos.core.ui.atomic.atoms.PosButton
import com.byob.pos.core.ui.atomic.atoms.PosButtonVariant
import com.byob.pos.core.ui.atomic.atoms.PosTextField
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.presentation.viewmodel.AuthState
import com.byob.pos.presentation.viewmodel.AuthViewModel

@Composable
fun LoginScreen(viewModel: AuthViewModel) {
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var showPassword by remember { mutableStateOf(false) }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var serverUrl by remember { mutableStateOf(viewModel.getBaseUrl()) }
    var showServerDialog by remember { mutableStateOf(false) }

    val state by viewModel.state.collectAsState()
    val isLoading = state is AuthState.Loading
    val focusManager = LocalFocusManager.current

    fun submitLogin() {
        var valid = true
        if (email.isBlank()) {
            emailError = "Username or email is required"
            valid = false
        }
        if (password.isBlank()) {
            passwordError = "Password is required"
            valid = false
        }
        if (!valid) return

        focusManager.clearFocus()
        if (!viewModel.saveBaseUrl(serverUrl)) return
        viewModel.login(email, password)
    }

    Box(modifier = Modifier.fillMaxSize()) {
        // Lightweight nodpi background image + dark scrim for contrast
        Image(
            painter = painterResource(id = R.drawable.bg_login),
            contentDescription = null,
            contentScale = ContentScale.Crop,
            modifier = Modifier.fillMaxSize()
        )
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.verticalGradient(
                        colors = listOf(
                            PosColors.Canvas.copy(alpha = 0.55f),
                            PosColors.Canvas.copy(alpha = 0.75f)
                        )
                    )
                )
        )

        Box(
            modifier = Modifier
                .fillMaxSize()
                .systemBarsPadding()
                .imePadding()
                .verticalScroll(rememberScrollState())
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.widthIn(max = 440.dp).fillMaxWidth()
            ) {
                Surface(
                    color = PosColors.Surface.copy(alpha = 0.72f),
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(
                        width = 1.dp,
                        brush = Brush.linearGradient(
                            colors = listOf(
                                Color.White.copy(alpha = 0.22f),
                                Color.White.copy(alpha = 0.06f)
                            )
                        )
                    ),
                    shadowElevation = 0.dp,
                    modifier = Modifier.fillMaxWidth()
                ) {
                Column(
                    modifier = Modifier
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(
                                    Color.White.copy(alpha = 0.09f),
                                    Color.White.copy(alpha = 0.03f)
                                )
                            )
                        )
                        .padding(24.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Surface(
                        color = PosColors.Primary,
                        shape = RoundedCornerShape(14.dp),
                        modifier = Modifier.size(48.dp)
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Default.PointOfSale,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(26.dp)
                            )
                        }
                    }

                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(2.dp)
                    ) {
                        Text(
                            text = "BYOB POS",
                            color = PosColors.Ink,
                            fontSize = 21.sp,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "Enter your account credentials to access POS",
                            color = PosColors.InkMuted,
                            fontSize = 12.sp,
                            textAlign = TextAlign.Center
                        )
                    }

                    if (state is AuthState.Error) {
                        Surface(
                            color = PosColors.DangerBg,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, PosColors.DangerBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = (state as AuthState.Error).message,
                                color = Color(0xFFFDA4AF),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.SemiBold,
                                textAlign = TextAlign.Center,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    PosTextField(
                        value = email,
                        onValueChange = { email = it; emailError = null },
                        label = "Username / Email",
                        placeholder = "Username or email",
                        errorText = emailError,
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Email,
                                contentDescription = null,
                                tint = PosColors.InkMuted,
                                modifier = Modifier.size(18.dp)
                            )
                        },
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Text,
                            imeAction = ImeAction.Next
                        ),
                        keyboardActions = KeyboardActions(
                            onNext = { focusManager.moveFocus(FocusDirection.Down) }
                        )
                    )

                    PosTextField(
                        value = password,
                        onValueChange = { password = it; passwordError = null },
                        label = "Password",
                        placeholder = "Password",
                        errorText = passwordError,
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Lock,
                                contentDescription = null,
                                tint = PosColors.InkMuted,
                                modifier = Modifier.size(18.dp)
                            )
                        },
                        visualTransformation = if (showPassword) VisualTransformation.None else PasswordVisualTransformation(),
                        keyboardOptions = KeyboardOptions(
                            keyboardType = KeyboardType.Password,
                            imeAction = ImeAction.Done
                        ),
                        keyboardActions = KeyboardActions(
                            onDone = { submitLogin() }
                        ),
                        trailingIcon = {
                            IconButton(onClick = { showPassword = !showPassword }) {
                                Icon(
                                    if (showPassword) Icons.Default.VisibilityOff else Icons.Default.Visibility,
                                    contentDescription = null,
                                    tint = PosColors.InkMuted
                                )
                            }
                        }
                    )

                    PosButton(
                        text = if (isLoading) "Signing in..." else "Sign In to POS",
                        onClick = { submitLogin() },
                        isLoading = isLoading,
                        enabled = !isLoading,
                        leadingIcon = {
                            Icon(
                                imageVector = Icons.Default.Lock,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        },
                        modifier = Modifier.fillMaxWidth()
                    )

                    TextButton(
                        onClick = { showServerDialog = true },
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                    ) {
                        Icon(
                            imageVector = Icons.Default.Settings,
                            contentDescription = null,
                            tint = PosColors.InkMuted,
                            modifier = Modifier.size(15.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "Server Settings",
                            color = PosColors.InkMuted,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }
            }

            Text(
                text = "BYOB POS • Offline-Ready",
                color = PosColors.InkMuted.copy(alpha = 0.7f),
                fontSize = 11.sp
            )
        }
        }
    }

    if (showServerDialog) {
        var draftUrl by remember { mutableStateOf(serverUrl) }
        AlertDialog(
            onDismissRequest = { showServerDialog = false },
            containerColor = PosColors.Surface,
            title = { Text("Server Settings", color = PosColors.Ink, fontWeight = FontWeight.Bold) },
            text = {
                PosTextField(
                    value = draftUrl,
                    onValueChange = { draftUrl = it },
                    label = "Backend API URL",
                    placeholder = "https://api.byobpos.com/api/v1/"
                )
            },
            confirmButton = {
                PosButton(
                    text = "Save",
                    onClick = {
                        val candidate = draftUrl.trim()
                        if (viewModel.saveBaseUrl(candidate)) {
                            serverUrl = viewModel.getBaseUrl()
                            showServerDialog = false
                        }
                    }
                )
            },
            dismissButton = {
                PosButton(
                    text = "Cancel",
                    variant = PosButtonVariant.SECONDARY,
                    onClick = { showServerDialog = false }
                )
            }
        )
    }
}
