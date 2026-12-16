package com.byob.pos.core.sync

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import com.byob.pos.core.local.PosLocalDb
import com.byob.pos.core.network.ApiClient
import com.byob.pos.core.network.CustomerCreateDto
import com.byob.pos.core.network.PosCheckoutRequestDto
import com.byob.pos.core.network.PosHoldOrderRequestDto
import com.byob.pos.core.network.PosOrderItemInputDto
import com.byob.pos.core.security.TokenStore
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock

data class SyncStatus(
    val isOnline: Boolean = true,
    val isSyncing: Boolean = false,
    val pendingCount: Int = 0,
    val lastError: String? = null
)

/**
 * Lightweight background sync engine that listens for network changes via
 * ConnectivityManager and replays queued offline customers & orders on Dispatchers.IO.
 */
class SyncManager(
    context: Context,
    private val localDb: PosLocalDb,
    private val apiClient: ApiClient,
    private val tokenStore: TokenStore
) {
    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val syncMutex = Mutex()

    private val _status = MutableStateFlow(SyncStatus(isOnline = checkOnline(context)))
    val status: StateFlow<SyncStatus> = _status.asStateFlow()

    init {
        refreshPendingCount()
        registerNetworkCallback(context.applicationContext)
    }

    private fun checkOnline(context: Context): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return true
        val net = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(net) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    private fun registerNetworkCallback(context: Context) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager ?: return
        val req = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        runCatching {
            cm.registerNetworkCallback(req, object : ConnectivityManager.NetworkCallback() {
                override fun onAvailable(network: Network) {
                    _status.value = _status.value.copy(isOnline = true, lastError = null)
                    syncNow()
                }

                override fun onLost(network: Network) {
                    _status.value = _status.value.copy(isOnline = false)
                }
            })
        }
    }

    fun refreshPendingCount() {
        scope.launch {
            val count = localDb.getPendingCount()
            _status.value = _status.value.copy(pendingCount = count)
        }
    }

    fun syncNow() {
        scope.launch {
            if (syncMutex.isLocked) return@launch
            syncMutex.withLock {
                if (tokenStore.getAccessToken().isNullOrBlank()) {
                    _status.value = _status.value.copy(isSyncing = false)
                    return@withLock
                }
                val initialCount = localDb.getPendingCount()
                if (initialCount == 0) {
                    _status.value = _status.value.copy(pendingCount = 0, isSyncing = false)
                    return@withLock
                }

                _status.value = _status.value.copy(isSyncing = true, lastError = null)

                // 1. Sync offline customers first so orders get real customer IDs
                val customers = localDb.getUnsyncedCustomers()
                for (c in customers) {
                    runCatching {
                        val dto = apiClient.service().createCustomer(
                            CustomerCreateDto(branchId = c.branchId, name = c.name, phone = c.phone)
                        ).data ?: error("Empty response")
                        localDb.markCustomerSynced(c.localId, dto.id)
                    }
                }

                // 2. Sync offline orders in chronological order using idempotencyKey
                val orders = localDb.getUnsyncedOrders()
                for (order in orders) {
                    runCatching {
                        val itemDtos = order.items.map {
                            PosOrderItemInputDto(it.product.productId, it.quantity, it.notes)
                        }
                        if (order.orderType == "HOLD") {
                            val dto = apiClient.service().holdOrder(
                                PosHoldOrderRequestDto(
                                    orderId = order.serverOrderId,
                                    branchId = order.branchId,
                                    menuId = order.menuId,
                                    customerId = order.customerId,
                                    tableLabel = order.tableLabel,
                                    items = itemDtos
                                )
                            ).data ?: error("Empty hold response")
                            localDb.markOrderSynced(order.localId, dto.id)
                        } else {
                            val dto = apiClient.service().checkoutOrder(
                                PosCheckoutRequestDto(
                                    orderId = order.serverOrderId,
                                    branchId = order.branchId,
                                    menuId = order.menuId,
                                    customerId = order.customerId,
                                    tableLabel = order.tableLabel,
                                    paymentMethod = order.paymentMethod ?: "CASH",
                                    discountApprovalId = order.discountApprovalId,
                                    idempotencyKey = order.idempotencyKey,
                                    items = itemDtos
                                )
                            ).data ?: error("Empty checkout response")
                            localDb.markOrderSynced(order.localId, dto.id)
                        }
                    }.onFailure { err ->
                        val msg = ApiClient.parseError(err)
                        localDb.markOrderFailed(order.localId, msg)
                        _status.value = _status.value.copy(lastError = msg)
                    }
                }

                val remaining = localDb.getPendingCount()
                _status.value = _status.value.copy(isSyncing = false, pendingCount = remaining)
            }
        }
    }
}
