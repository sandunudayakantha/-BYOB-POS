package com.byob.pos.core.local

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.byob.pos.core.network.BusinessDayDto
import com.byob.pos.core.security.TokenStore
import com.byob.pos.domain.model.Branch
import com.byob.pos.domain.model.CartItem
import com.byob.pos.domain.model.Customer
import com.byob.pos.domain.model.PosCatalog
import com.byob.pos.domain.model.PosOrder
import com.google.gson.Gson
import com.google.gson.reflect.TypeToken
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

data class DraftCartSnapshot(
    val activeHeldOrderId: Int?,
    val tableLabel: String,
    val customer: Customer?,
    val items: List<CartItem>
)

data class PendingCustomerEntity(
    val localId: Long,
    val branchId: Int,
    val name: String,
    val phone: String,
    val serverId: Int?,
    val syncStatus: String
)

data class PendingOrderEntity(
    val localId: Long,
    val idempotencyKey: String,
    val branchId: Int,
    val menuId: Int,
    val serverOrderId: Int?,
    val customerId: Int?,
    val localCustomerId: Long?,
    val tableLabel: String,
    val paymentMethod: String?,
    val discountApprovalId: Int?,
    val orderType: String, // HOLD | CHECKOUT
    val items: List<CartItem>,
    val orderSnapshot: PosOrder,
    val syncStatus: String, // PENDING | SYNCED | FAILED
    val errorMsg: String?
)

/**
 * Lightweight, zero-overhead SQLite database using WAL mode.
 * All operations execute on Dispatchers.IO so the UI thread is never blocked.
 */
class PosLocalDb(
    context: Context,
    private val tokenStore: TokenStore
) : SQLiteOpenHelper(context, DB_NAME, null, DB_VERSION) {
    private val gson = Gson()

    private fun enc(value: String): String = tokenStore.encryptPayload(value)
    private fun dec(value: String): String = tokenStore.decryptPayloadOrLegacy(value)

    init {
        setWriteAheadLoggingEnabled(true)
    }

    override fun onCreate(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS catalog_cache (
                branch_id INTEGER PRIMARY KEY,
                json_payload TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS branches_cache (
                id INTEGER PRIMARY KEY,
                json_payload TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS draft_cart (
                branch_id INTEGER PRIMARY KEY,
                active_held_order_id INTEGER,
                table_label TEXT NOT NULL DEFAULT '',
                customer_json TEXT,
                items_json TEXT NOT NULL DEFAULT '[]',
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS pending_customers (
                local_id INTEGER PRIMARY KEY AUTOINCREMENT,
                branch_id INTEGER NOT NULL,
                name TEXT NOT NULL,
                phone TEXT NOT NULL,
                server_id INTEGER,
                sync_status TEXT NOT NULL DEFAULT 'PENDING',
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS pending_orders (
                local_id INTEGER PRIMARY KEY AUTOINCREMENT,
                idempotency_key TEXT NOT NULL UNIQUE,
                branch_id INTEGER NOT NULL,
                menu_id INTEGER NOT NULL,
                server_order_id INTEGER,
                customer_id INTEGER,
                local_customer_id INTEGER,
                table_label TEXT NOT NULL DEFAULT '',
                payment_method TEXT,
                discount_approval_id INTEGER,
                order_type TEXT NOT NULL,
                items_json TEXT NOT NULL,
                order_snapshot_json TEXT NOT NULL,
                sync_status TEXT NOT NULL DEFAULT 'PENDING',
                error_msg TEXT,
                created_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS business_day_cache (
                branch_id INTEGER PRIMARY KEY,
                json_payload TEXT NOT NULL,
                updated_at INTEGER NOT NULL
            )
            """.trimIndent()
        )
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) {
            db.execSQL(
                """
                CREATE TABLE IF NOT EXISTS business_day_cache (
                    branch_id INTEGER PRIMARY KEY,
                    json_payload TEXT NOT NULL,
                    updated_at INTEGER NOT NULL
                )
                """.trimIndent()
            )
        }
    }

    // --- Business Day Cache (survives offline / power loss / restarts) ---
    suspend fun saveBusinessDay(branchId: Int, day: BusinessDayDto) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("branch_id", branchId)
            put("json_payload", enc(gson.toJson(day)))
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("business_day_cache", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    suspend fun getBusinessDay(branchId: Int): BusinessDayDto? = withContext(Dispatchers.IO) {
        readableDatabase.rawQuery(
            "SELECT json_payload FROM business_day_cache WHERE branch_id = ?",
            arrayOf(branchId.toString())
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                runCatching { gson.fromJson(dec(cursor.getString(0)), BusinessDayDto::class.java) }.getOrNull()
            } else null
        }
    }

    suspend fun clearBusinessDay(branchId: Int) = withContext(Dispatchers.IO) {
        writableDatabase.delete("business_day_cache", "branch_id = ?", arrayOf(branchId.toString()))
    }

    // --- Catalog Cache (keyed by branchId + menuId so multiple menus work offline) ---
    private fun catalogCacheKey(branchId: Int, menuId: Int?): Int =
        branchId * 100_000 + (menuId ?: 0)

    suspend fun saveCatalog(branchId: Int, menuId: Int?, catalog: PosCatalog) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("branch_id", catalogCacheKey(branchId, menuId))
            put("json_payload", gson.toJson(catalog))
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("catalog_cache", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    suspend fun getCatalog(branchId: Int, menuId: Int? = null): PosCatalog? = withContext(Dispatchers.IO) {
        val key = catalogCacheKey(branchId, menuId)
        readableDatabase.rawQuery(
            "SELECT json_payload FROM catalog_cache WHERE branch_id = ?",
            arrayOf(key.toString())
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                runCatching { gson.fromJson(cursor.getString(0), PosCatalog::class.java) }.getOrNull()
            } else null
        }
    }

    // --- Branches Cache ---
    suspend fun saveBranches(branches: List<Branch>) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("id", 1)
            put("json_payload", gson.toJson(branches))
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("branches_cache", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    suspend fun getBranches(): List<Branch> = withContext(Dispatchers.IO) {
        readableDatabase.rawQuery("SELECT json_payload FROM branches_cache WHERE id = 1", null).use { cursor ->
            if (cursor.moveToFirst()) {
                runCatching {
                    val type = object : TypeToken<List<Branch>>() {}.type
                    gson.fromJson<List<Branch>>(cursor.getString(0), type) ?: emptyList()
                }.getOrDefault(emptyList())
            } else emptyList()
        }
    }

    // --- Draft Cart Persistence ---
    suspend fun saveDraftCart(
        branchId: Int,
        activeHeldOrderId: Int?,
        tableLabel: String,
        customer: Customer?,
        items: List<CartItem>
    ) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("branch_id", branchId)
            if (activeHeldOrderId != null) put("active_held_order_id", activeHeldOrderId) else putNull("active_held_order_id")
            put("table_label", enc(tableLabel))
            if (customer != null) put("customer_json", enc(gson.toJson(customer))) else putNull("customer_json")
            put("items_json", enc(gson.toJson(items)))
            put("updated_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("draft_cart", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    suspend fun getDraftCart(branchId: Int): DraftCartSnapshot? = withContext(Dispatchers.IO) {
        readableDatabase.rawQuery(
            "SELECT active_held_order_id, table_label, customer_json, items_json FROM draft_cart WHERE branch_id = ?",
            arrayOf(branchId.toString())
        ).use { cursor ->
            if (!cursor.moveToFirst()) return@withContext null
            val heldId = if (cursor.isNull(0)) null else cursor.getInt(0)
            val tableLabel = cursor.getString(1)?.let(::dec) ?: ""
            val customer = cursor.getString(2)?.let { raw ->
                runCatching { gson.fromJson(dec(raw), Customer::class.java) }.getOrNull()
            }
            val itemsType = object : TypeToken<List<CartItem>>() {}.type
            val items = runCatching {
                gson.fromJson<List<CartItem>>(dec(cursor.getString(3)), itemsType) ?: emptyList()
            }.getOrDefault(emptyList())
            DraftCartSnapshot(heldId, tableLabel, customer, items)
        }
    }

    suspend fun clearDraftCart(branchId: Int) = withContext(Dispatchers.IO) {
        writableDatabase.delete("draft_cart", "branch_id = ?", arrayOf(branchId.toString()))
    }

    // --- Pending Customers ---
    suspend fun insertPendingCustomer(branchId: Int, name: String, phone: String): Long =
        withContext(Dispatchers.IO) {
            val cv = ContentValues().apply {
                put("branch_id", branchId)
                put("name", enc(name))
                put("phone", enc(phone))
                put("sync_status", "PENDING")
                put("created_at", System.currentTimeMillis())
            }
            writableDatabase.insert("pending_customers", null, cv)
        }

    suspend fun searchPendingCustomers(query: String): List<Customer> = withContext(Dispatchers.IO) {
        val needle = query.trim()
        readableDatabase.rawQuery(
            "SELECT local_id, name, phone, server_id FROM pending_customers WHERE sync_status = 'PENDING'",
            null
        ).use { cursor ->
            val out = mutableListOf<Customer>()
            while (cursor.moveToNext()) {
                val localId = cursor.getLong(0)
                val decName = dec(cursor.getString(1))
                val decPhone = dec(cursor.getString(2))
                if (needle.isEmpty() || decName.contains(needle, ignoreCase = true) || decPhone.contains(needle, ignoreCase = true)) {
                    val serverId = if (cursor.isNull(3)) -localId.toInt() else cursor.getInt(3)
                    out.add(Customer(id = serverId, name = decName, phone = decPhone))
                }
            }
            out
        }
    }

    suspend fun getUnsyncedCustomers(): List<PendingCustomerEntity> = withContext(Dispatchers.IO) {
        readableDatabase.rawQuery(
            "SELECT local_id, branch_id, name, phone, server_id, sync_status FROM pending_customers WHERE sync_status = 'PENDING' ORDER BY created_at ASC",
            null
        ).use { cursor ->
            val out = mutableListOf<PendingCustomerEntity>()
            while (cursor.moveToNext()) {
                out.add(
                    PendingCustomerEntity(
                        localId = cursor.getLong(0),
                        branchId = cursor.getInt(1),
                        name = dec(cursor.getString(2)),
                        phone = dec(cursor.getString(3)),
                        serverId = if (cursor.isNull(4)) null else cursor.getInt(4),
                        syncStatus = cursor.getString(5)
                    )
                )
            }
            out
        }
    }

    suspend fun markCustomerSynced(localId: Long, serverId: Int) = withContext(Dispatchers.IO) {
        val db = writableDatabase
        db.beginTransactionNonExclusive()
        try {
            val cv = ContentValues().apply {
                put("server_id", serverId)
                put("sync_status", "SYNCED")
            }
            db.update("pending_customers", cv, "local_id = ?", arrayOf(localId.toString()))

            // Backfill any pending orders that referenced this offline customer
            val orderCv = ContentValues().apply { put("customer_id", serverId) }
            db.update("pending_orders", orderCv, "local_customer_id = ?", arrayOf(localId.toString()))
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    // --- Pending Orders ---
    suspend fun insertPendingOrder(
        idempotencyKey: String,
        branchId: Int,
        menuId: Int,
        serverOrderId: Int?,
        customerId: Int?,
        localCustomerId: Long?,
        tableLabel: String,
        paymentMethod: String?,
        discountApprovalId: Int?,
        orderType: String,
        items: List<CartItem>,
        orderSnapshot: PosOrder
    ): Long = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("idempotency_key", idempotencyKey)
            put("branch_id", branchId)
            put("menu_id", menuId)
            if (serverOrderId != null) put("server_order_id", serverOrderId) else putNull("server_order_id")
            if (customerId != null) put("customer_id", customerId) else putNull("customer_id")
            if (localCustomerId != null) put("local_customer_id", localCustomerId) else putNull("local_customer_id")
            put("table_label", enc(tableLabel))
            if (paymentMethod != null) put("payment_method", paymentMethod) else putNull("payment_method")
            if (discountApprovalId != null) put("discount_approval_id", discountApprovalId) else putNull("discount_approval_id")
            put("order_type", orderType)
            put("items_json", enc(gson.toJson(items)))
            put("order_snapshot_json", enc(gson.toJson(orderSnapshot)))
            put("sync_status", "PENDING")
            put("created_at", System.currentTimeMillis())
        }
        writableDatabase.insertWithOnConflict("pending_orders", null, cv, SQLiteDatabase.CONFLICT_REPLACE)
    }

    suspend fun getPendingOrdersByType(branchId: Int, orderType: String): List<PosOrder> =
        withContext(Dispatchers.IO) {
            readableDatabase.rawQuery(
                "SELECT order_snapshot_json FROM pending_orders WHERE branch_id = ? AND order_type = ? AND sync_status != 'SYNCED' ORDER BY created_at DESC",
                arrayOf(branchId.toString(), orderType)
            ).use { cursor ->
                val out = mutableListOf<PosOrder>()
                while (cursor.moveToNext()) {
                    runCatching { gson.fromJson(dec(cursor.getString(0)), PosOrder::class.java) }
                        .getOrNull()?.let { out.add(it) }
                }
                out
            }
        }

    suspend fun getUnsyncedOrders(): List<PendingOrderEntity> = withContext(Dispatchers.IO) {
        val itemsType = object : TypeToken<List<CartItem>>() {}.type
        readableDatabase.rawQuery(
            """
            SELECT local_id, idempotency_key, branch_id, menu_id, server_order_id,
                   customer_id, local_customer_id, table_label, payment_method,
                   discount_approval_id, order_type, items_json, order_snapshot_json,
                   sync_status, error_msg
            FROM pending_orders
            WHERE sync_status IN ('PENDING', 'FAILED')
            ORDER BY created_at ASC
            """.trimIndent(),
            null
        ).use { cursor ->
            val out = mutableListOf<PendingOrderEntity>()
            while (cursor.moveToNext()) {
                val items = gson.fromJson<List<CartItem>>(dec(cursor.getString(11)), itemsType) ?: emptyList()
                val snapshot = gson.fromJson(dec(cursor.getString(12)), PosOrder::class.java)
                out.add(
                    PendingOrderEntity(
                        localId = cursor.getLong(0),
                        idempotencyKey = cursor.getString(1),
                        branchId = cursor.getInt(2),
                        menuId = cursor.getInt(3),
                        serverOrderId = if (cursor.isNull(4)) null else cursor.getInt(4),
                        customerId = if (cursor.isNull(5)) null else cursor.getInt(5),
                        localCustomerId = if (cursor.isNull(6)) null else cursor.getLong(6),
                        tableLabel = cursor.getString(7)?.let(::dec) ?: "",
                        paymentMethod = cursor.getString(8),
                        discountApprovalId = if (cursor.isNull(9)) null else cursor.getInt(9),
                        orderType = cursor.getString(10),
                        items = items,
                        orderSnapshot = snapshot,
                        syncStatus = cursor.getString(13),
                        errorMsg = cursor.getString(14)
                    )
                )
            }
            out
        }
    }

    suspend fun markOrderSynced(localId: Long, serverOrderId: Int) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("server_order_id", serverOrderId)
            put("sync_status", "SYNCED")
            putNull("error_msg")
        }
        writableDatabase.update("pending_orders", cv, "local_id = ?", arrayOf(localId.toString()))
    }

    suspend fun markOrderFailed(localId: Long, error: String) = withContext(Dispatchers.IO) {
        val cv = ContentValues().apply {
            put("sync_status", "FAILED")
            put("error_msg", error)
        }
        writableDatabase.update("pending_orders", cv, "local_id = ?", arrayOf(localId.toString()))
    }

    suspend fun deleteLocalOrderBySnapshotId(snapshotId: Int) = withContext(Dispatchers.IO) {
        // Local offline orders use negative IDs: -localId
        if (snapshotId < 0) {
            val localId = (-snapshotId).toLong()
            writableDatabase.delete("pending_orders", "local_id = ?", arrayOf(localId.toString()))
        }
    }

    suspend fun getPendingCount(): Int = withContext(Dispatchers.IO) {
        val orders = readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM pending_orders WHERE sync_status != 'SYNCED'", null
        ).use { if (it.moveToFirst()) it.getInt(0) else 0 }
        val customers = readableDatabase.rawQuery(
            "SELECT COUNT(*) FROM pending_customers WHERE sync_status = 'PENDING'", null
        ).use { if (it.moveToFirst()) it.getInt(0) else 0 }
        orders + customers
    }

    suspend fun clearSessionCache(wipeUnsynced: Boolean = false) = withContext(Dispatchers.IO) {
        val db = writableDatabase
        db.beginTransactionNonExclusive()
        try {
            db.delete("catalog_cache", null, null)
            db.delete("branches_cache", null, null)
            db.delete("draft_cart", null, null)
            db.delete("business_day_cache", null, null)
            if (wipeUnsynced) {
                db.delete("pending_customers", null, null)
                db.delete("pending_orders", null, null)
            } else {
                db.delete("pending_customers", "sync_status = 'SYNCED'", null)
                db.delete("pending_orders", "sync_status = 'SYNCED'", null)
            }
            db.setTransactionSuccessful()
        } finally {
            db.endTransaction()
        }
    }

    companion object {
        private const val DB_NAME = "byob_pos_local.db"
        private const val DB_VERSION = 2
    }
}
