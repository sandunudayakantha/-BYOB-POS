package com.byob.pos.core.printer

import android.content.Context
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken

class PrinterStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val gson = Gson()

    fun getPrinters(): List<PrinterProfile> {
        val raw = prefs.getString(KEY_PRINTERS, null) ?: return emptyList()
        return runCatching {
            val type = object : TypeToken<List<PrinterProfile>>() {}.type
            gson.fromJson<List<PrinterProfile>>(raw, type) ?: emptyList()
        }.getOrDefault(emptyList())
    }

    fun savePrinters(printers: List<PrinterProfile>) {
        prefs.edit().putString(KEY_PRINTERS, gson.toJson(printers)).apply()
    }

    fun upsertPrinter(printer: PrinterProfile) {
        val current = getPrinters().toMutableList()
        val idx = current.indexOfFirst { it.id == printer.id }
        if (idx >= 0) {
            current[idx] = printer
        } else {
            current.add(printer)
        }
        savePrinters(current)
    }

    fun deletePrinter(printerId: String) {
        savePrinters(getPrinters().filterNot { it.id == printerId })
    }

    companion object {
        private const val PREFS_NAME = "byob_pos_printers"
        private const val KEY_PRINTERS = "printer_profiles_json"
    }
}
