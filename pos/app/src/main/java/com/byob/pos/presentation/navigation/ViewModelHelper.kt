package com.byob.pos.presentation.navigation

import androidx.compose.runtime.Composable
import androidx.compose.runtime.remember
import androidx.lifecycle.ViewModel

/**
 * Lightweight ViewModel factory helper — creates and remembers a ViewModel
 * without Hilt, scoped to the nearest NavBackStackEntry or composable lifetime.
 */
@Composable
inline fun <reified VM : ViewModel> rememberViewModel(crossinline factory: () -> VM): VM {
    return remember { factory() }
}
