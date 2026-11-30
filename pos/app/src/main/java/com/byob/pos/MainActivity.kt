package com.byob.pos

import android.graphics.Color as AndroidColor
import android.os.Bundle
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
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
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
