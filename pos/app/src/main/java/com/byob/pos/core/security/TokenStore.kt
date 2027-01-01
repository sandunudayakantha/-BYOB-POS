package com.byob.pos.core.security

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import com.byob.pos.BuildConfig
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * KeyStore-backed AES-GCM encrypted preference store compatible with Android 8.1.0 (API 27+).
 */
class TokenStore(context: Context) {
    private val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    private fun getOrCreateSecretKey(): SecretKey {
        val keyStore = KeyStore.getInstance(ANDROID_KEYSTORE).apply { load(null) }
        keyStore.getKey(KEY_ALIAS, null)?.let { return it as SecretKey }

        val keyGenerator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, ANDROID_KEYSTORE)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        keyGenerator.init(spec)
        return keyGenerator.generateKey()
    }

    private fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateSecretKey())
        val iv = cipher.iv
        val encrypted = cipher.doFinal(plainText.toByteArray(Charsets.UTF_8))
        val combined = ByteArray(iv.size + encrypted.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(encrypted, 0, combined, iv.size, encrypted.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(cipherText: String): String? = runCatching {
        val combined = Base64.decode(cipherText, Base64.NO_WRAP)
        val iv = combined.copyOfRange(0, 12)
        val encrypted = combined.copyOfRange(12, combined.size)
        val cipher = Cipher.getInstance(TRANSFORMATION)
        cipher.init(Cipher.DECRYPT_MODE, getOrCreateSecretKey(), GCMParameterSpec(128, iv))
        String(cipher.doFinal(encrypted), Charsets.UTF_8)
    }.getOrNull()

    fun encryptPayload(plainText: String): String = ENC_PREFIX + encrypt(plainText)

    fun decryptPayloadOrLegacy(stored: String): String {
        return if (stored.startsWith(ENC_PREFIX)) {
            decrypt(stored.removePrefix(ENC_PREFIX)) ?: ""
        } else {
            stored
        }
    }

    fun saveTokens(accessToken: String, refreshToken: String?) {
        prefs.edit().apply {
            putString(KEY_ACCESS_TOKEN, encrypt(accessToken))
            if (!refreshToken.isNullOrBlank()) {
                putString(KEY_REFRESH_TOKEN, encrypt(refreshToken))
            }
            apply()
        }
    }

    fun getAccessToken(): String? = prefs.getString(KEY_ACCESS_TOKEN, null)?.let(::decrypt)

    fun getRefreshToken(): String? = prefs.getString(KEY_REFRESH_TOKEN, null)?.let(::decrypt)

    fun saveRestaurantId(restaurantId: Int?) {
        prefs.edit().apply {
            if (restaurantId != null) putInt(KEY_RESTAURANT_ID, restaurantId)
            else remove(KEY_RESTAURANT_ID)
            apply()
        }
    }

    fun getRestaurantId(): Int = prefs.getInt(KEY_RESTAURANT_ID, -1)

    fun clearTokens() {
        prefs.edit()
            .remove(KEY_ACCESS_TOKEN)
            .remove(KEY_REFRESH_TOKEN)
            .remove(KEY_BRANCH_ID)
            .remove(KEY_RESTAURANT_ID)
            .remove(KEY_PERMISSIONS)
            .remove(KEY_USER_ROLE)
            .apply()
    }

    fun saveUserRole(role: String) {
        prefs.edit().putString(KEY_USER_ROLE, role).apply()
    }

    fun getUserRole(): String = prefs.getString(KEY_USER_ROLE, "") ?: ""

    fun savePermissions(permissions: List<String>) {
        prefs.edit().putStringSet(KEY_PERMISSIONS, permissions.toSet()).apply()
    }

    fun getPermissions(): Set<String> = prefs.getStringSet(KEY_PERMISSIONS, emptySet()) ?: emptySet()

    fun hasPermission(area: String): Boolean {
        val perms = getPermissions()
        return perms.isEmpty() || area in perms
    }

    fun saveBaseUrl(url: String) {
        val normalized = validateAndNormalizeBaseUrl(url)
        val previous = getBaseUrl().toHttpUrlOrNull()
        val next = normalized.toHttpUrlOrNull()
        val originChanged = previous != null && next != null &&
            (previous.scheme != next.scheme || previous.host != next.host || previous.port != next.port)
        if (originChanged) {
            // Prevent stored Bearer tokens from ever being sent to a different server origin
            clearTokens()
        }
        prefs.edit().putString(KEY_BASE_URL, normalized).apply()
    }

    fun getBaseUrl(): String {
        val fallback = if (BuildConfig.DEBUG) DEBUG_DEFAULT_BASE_URL else PROD_DEFAULT_BASE_URL
        val stored = prefs.getString(KEY_BASE_URL, fallback) ?: fallback
        return runCatching { validateAndNormalizeBaseUrl(stored) }.getOrDefault(fallback)
    }

    fun validateAndNormalizeBaseUrl(url: String): String {
        val candidate = url.trim().let { if (it.endsWith("/")) it else "$it/" }
        val parsed = candidate.toHttpUrlOrNull()
            ?: throw IllegalArgumentException("Invalid server URL format")
        if (!parsed.isHttps) {
            val isDebugLoopback = BuildConfig.DEBUG &&
                parsed.host in setOf("10.0.2.2", "127.0.0.1", "localhost")
            if (!isDebugLoopback) {
                throw IllegalArgumentException("Cloud POS requires an HTTPS server URL (https://...)")
            }
        }
        return parsed.toString()
    }

    fun saveBranchId(branchId: Int) {
        prefs.edit().putInt(KEY_BRANCH_ID, branchId).apply()
    }

    fun getBranchId(): Int = prefs.getInt(KEY_BRANCH_ID, -1)

    companion object {
        private const val PREFS_NAME = "byob_pos_secure_prefs"
        private const val ANDROID_KEYSTORE = "AndroidKeyStore"
        private const val KEY_ALIAS = "byob_pos_aes_key"
        private const val TRANSFORMATION = "AES/GCM/NoPadding"
        private const val ENC_PREFIX = "enc:v1:"
        private const val KEY_ACCESS_TOKEN = "access_token_enc"
        private const val KEY_REFRESH_TOKEN = "refresh_token_enc"
        private const val KEY_BASE_URL = "api_base_url"
        private const val KEY_BRANCH_ID = "selected_branch_id"
        private const val KEY_RESTAURANT_ID = "selected_restaurant_id"
        private const val KEY_PERMISSIONS = "user_permissions"
        private const val KEY_USER_ROLE = "user_role"
        const val DEBUG_DEFAULT_BASE_URL = "http://10.0.2.2:8000/api/v1/"
        const val PROD_DEFAULT_BASE_URL = "https://api.byobpos.com/api/v1/"
    }
}
