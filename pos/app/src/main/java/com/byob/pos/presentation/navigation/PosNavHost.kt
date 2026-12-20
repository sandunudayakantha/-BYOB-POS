package com.byob.pos.presentation.navigation

import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Logout
import androidx.compose.material.icons.filled.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.navigation.NavHostController
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import com.byob.pos.core.di.AppContainer
import com.byob.pos.core.ui.theme.PosColors
import com.byob.pos.presentation.screen.*
import com.byob.pos.presentation.viewmodel.*

object Routes {
    const val LOGIN = "login"
    const val BRANCH_SELECT = "branchSelect"
    const val POS = "pos"
    const val HELD_ORDERS = "heldOrders"
    const val CUSTOMERS = "customers"
    const val BOOKINGS = "bookings"
    const val PRINTERS = "printers"
    const val SALES = "sales"
}

private val mainTabRoutes = setOf(
    Routes.POS,
    Routes.HELD_ORDERS,
    Routes.CUSTOMERS,
    Routes.BOOKINGS,
    Routes.PRINTERS,
    Routes.SALES
)

@Composable
fun PosNavHost(
    navController: NavHostController,
    container: AppContainer,
    startDestination: String
) {
    val authVm = rememberViewModel { AuthViewModel(container.repository, container.tokenStore) }
    val posVm = rememberViewModel {
        PosViewModel(container.repository, container.tokenStore, container.printerManager, container.localDb, container.syncManager)
    }
    val customersVm = rememberViewModel { CustomersViewModel(container.repository, container.tokenStore) }
    val bookingsVm = rememberViewModel { BookingsViewModel(container.repository, container.tokenStore) }
    val printersVm = rememberViewModel { PrintersViewModel(container.printerStore, container.printerManager) }
    val salesVm = rememberViewModel { SalesViewModel(container.repository, container.tokenStore) }

    val authState by authVm.state.collectAsState()
    val posState by posVm.uiState.collectAsState()
    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route ?: startDestination

    LaunchedEffect(Unit) {
        if (startDestination == Routes.POS) {
            posVm.loadCatalog()
            posVm.loadHeldOrders()
        }
    }

    LaunchedEffect(container.apiClient) {
        container.apiClient.onSessionExpired.collect {
            authVm.logout()
        }
    }

    // React to auth state changes
    LaunchedEffect(authState) {
        when (authState) {
            is AuthState.Authenticated -> {
                posVm.loadCatalog()
                posVm.loadHeldOrders()
                if (currentRoute != Routes.POS) {
                    navController.navigate(Routes.POS) {
                        popUpTo(Routes.LOGIN) { inclusive = true }
                    }
                }
            }
            is AuthState.BranchSelect -> {
                navController.navigate(Routes.BRANCH_SELECT) {
                    popUpTo(Routes.LOGIN) { inclusive = false }
                }
            }
            is AuthState.Idle -> {
                navController.navigate(Routes.LOGIN) {
                    popUpTo(0) { inclusive = true }
                }
            }
            else -> {}
        }
    }

    val showLeftRail = currentRoute in mainTabRoutes

    val navigateTab: (String) -> Unit = { route ->
        if (route != currentRoute) {
            navController.navigate(route) {
                popUpTo(Routes.POS) { saveState = true }
                launchSingleTop = true
                restoreState = true
            }
        }
    }

    Row(
        modifier = if (showLeftRail) {
            Modifier.fillMaxSize().systemBarsPadding()
        } else {
            Modifier.fillMaxSize()
        }
    ) {
        if (showLeftRail) {
            PosNavigationRail(
                currentRoute = currentRoute,
                heldCount = posState.heldOrders.size,
                onNavigate = navigateTab,
                onLogout = { authVm.logout() }
            )
            Box(modifier = Modifier.width(1.dp).fillMaxHeight().background(PosColors.Border))
        }

        Box(modifier = Modifier.weight(1f).fillMaxHeight()) {
            NavHost(navController = navController, startDestination = startDestination) {
                composable(Routes.LOGIN) {
                    LoginScreen(viewModel = authVm)
                }

                composable(Routes.BRANCH_SELECT) {
                    BranchSelectScreen(
                        viewModel = authVm,
                        onBack = { authVm.logout() }
                    )
                }

                composable(Routes.POS) {
                    PosScreen(
                        posVm = posVm,
                        customersVm = customersVm
                    )
                }

                composable(Routes.HELD_ORDERS) {
                    HeldOrdersScreen(
                        posVm = posVm,
                        onBack = { navigateTab(Routes.POS) },
                        onResumeOrder = { navigateTab(Routes.POS) }
                    )
                }

                composable(Routes.CUSTOMERS) {
                    CustomersScreen(
                        viewModel = customersVm,
                        onBack = { navigateTab(Routes.POS) }
                    )
                }

                composable(Routes.BOOKINGS) {
                    BookingsScreen(viewModel = bookingsVm)
                }

                composable(Routes.PRINTERS) {
                    PrintersScreen(
                        viewModel = printersVm,
                        onBack = { navigateTab(Routes.POS) }
                    )
                }

                composable(Routes.SALES) {
                    SalesScreen(
                        viewModel = salesVm,
                        onBack = { navigateTab(Routes.POS) }
                    )
                }
            }
        }
    }
}

@Composable
private fun PosNavigationRail(
    currentRoute: String,
    heldCount: Int,
    onNavigate: (String) -> Unit,
    onLogout: () -> Unit
) {
    NavigationRail(
        containerColor = PosColors.Surface,
        modifier = Modifier.fillMaxHeight()
    ) {
        Spacer(Modifier.height(16.dp))
        NavigationRailItem(
            icon = { Icon(Icons.Default.PointOfSale, null) },
            label = { Text("POS") },
            selected = currentRoute == Routes.POS,
            onClick = { onNavigate(Routes.POS) }
        )
        NavigationRailItem(
            icon = {
                if (heldCount > 0) {
                    BadgedBox(
                        badge = {
                            Badge(
                                containerColor = PosColors.Primary,
                                contentColor = Color.White,
                                modifier = Modifier.offset(x = 4.dp, y = (-4).dp)
                            ) {
                                Text("$heldCount", fontSize = 10.sp)
                            }
                        }
                    ) {
                        Icon(Icons.Default.Receipt, null)
                    }
                } else {
                    Icon(Icons.Default.Receipt, null)
                }
            },
            label = { Text("Held") },
            selected = currentRoute == Routes.HELD_ORDERS,
            onClick = { onNavigate(Routes.HELD_ORDERS) }
        )
        NavigationRailItem(
            icon = { Icon(Icons.Default.People, null) },
            label = { Text("Customers") },
            selected = currentRoute == Routes.CUSTOMERS,
            onClick = { onNavigate(Routes.CUSTOMERS) }
        )
        NavigationRailItem(
            icon = { Icon(Icons.Default.EventSeat, null) },
            label = { Text("Bookings") },
            selected = currentRoute == Routes.BOOKINGS,
            onClick = { onNavigate(Routes.BOOKINGS) }
        )
        NavigationRailItem(
            icon = { Icon(Icons.Default.Print, null) },
            label = { Text("Printers") },
            selected = currentRoute == Routes.PRINTERS,
            onClick = { onNavigate(Routes.PRINTERS) }
        )
        NavigationRailItem(
            icon = { Icon(Icons.Default.BarChart, null) },
            label = { Text("Sales") },
            selected = currentRoute == Routes.SALES,
            onClick = { onNavigate(Routes.SALES) }
        )
        Spacer(Modifier.weight(1f))
        NavigationRailItem(
            icon = { Icon(Icons.AutoMirrored.Filled.Logout, null) },
            label = { Text("Logout") },
            selected = false,
            onClick = onLogout
        )
        Spacer(Modifier.height(16.dp))
    }
}
