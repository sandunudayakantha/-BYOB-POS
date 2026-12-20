package com.byob.pos

import android.app.Application
import com.byob.pos.core.di.AppContainer

class PosApplication : Application() {
    lateinit var container: AppContainer
        private set

    override fun onCreate() {
        super.onCreate()
        container = AppContainer(this)
    }
}
