package com.byob.pos.core.di

import android.content.Context
import com.byob.pos.core.local.PosLocalDb
import com.byob.pos.core.network.ApiClient
import com.byob.pos.core.printer.PrinterManager
import com.byob.pos.core.printer.PrinterStore
import com.byob.pos.core.security.TokenStore
import com.byob.pos.core.sync.SyncManager
import com.byob.pos.data.repository.PosRepository

class AppContainer(context: Context) {
    private val appContext = context.applicationContext
    val tokenStore = TokenStore(appContext)
    val apiClient = ApiClient(tokenStore)
    val localDb = PosLocalDb(appContext, tokenStore)
    val syncManager = SyncManager(appContext, localDb, apiClient, tokenStore)
    val repository = PosRepository(apiClient, tokenStore, localDb, syncManager)
    val printerStore = PrinterStore(appContext)
    val printerManager = PrinterManager(appContext, printerStore)
}
