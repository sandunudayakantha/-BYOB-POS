package com.byob.pos

import android.content.Context
import android.graphics.Color as AndroidColor
import android.graphics.Rect
import android.os.Bundle
import android.view.MotionEvent
import android.view.WindowManager
import android.view.inputmethod.InputMethodManager
import android.widget.EditText
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.ui.Modifier
import androidx.navigation.compose.rememberNavController
import com.byob.pos.core.ui.theme.ByobPosTheme
import com.byob.pos.presentation.navigation.PosNavHost
import com.byob.pos.presentation.navigation.Routes

class MainActivity : ComponentActivity() {
    override fun dispatchTouchEvent(ev: MotionEvent): Boolean {
        if (ev.action == MotionEvent.ACTION_DOWN) {
            val v = currentFocus
            if (v is EditText) {
                val outRect = Rect()
                v.getGlobalVisibleRect(outRect)
                if (!outRect.contains(ev.rawX.toInt(), ev.rawY.toInt())) {
                    v.clearFocus()
                    val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
                    imm.hideSoftInputFromWindow(v.windowToken, 0)
                }
            } else if (v != null) {
                // Compose text fields manage focus inside AndroidComposeView — hide IME cleanly
                // when user taps outside after search/note input.
                val imm = getSystemService(Context.INPUT_METHOD_SERVICE) as InputMethodManager
                val rect = Rect()
                v.getGlobalVisibleRect(rect)
                if (imm.isAcceptingText && rect.contains(ev.rawX.toInt(), ev.rawY.toInt())) {
                    // Let Compose handle internal focus; PosScreen's box-level handler clears focus on non-field taps
                }
            }
        }
        return super.dispatchTouchEvent(ev)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.setSoftInputMode(WindowManager.LayoutParams.SOFT_INPUT_STATE_HIDDEN)
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(AndroidColor.TRANSPARENT),
            navigationBarStyle = SystemBarStyle.dark(0xFF0A0A0C.toInt())
        )
        val container = (application as PosApplication).container
        val startDestination = if (
            container.tokenStore.getAccessToken() != null &&
            container.tokenStore.getBranchId() != -1
        ) {
            Routes.POS
        } else {
            Routes.LOGIN
        }

        setContent {
            ByobPosTheme {
                Surface(
                    modifier = Modifier.fillMaxSize(),
                    color = MaterialTheme.colorScheme.background
                ) {
                    val navController = rememberNavController()
                    PosNavHost(
                        navController = navController,
                        container = container,
                        startDestination = startDestination
                    )
                }
            }
        }
    }
}
