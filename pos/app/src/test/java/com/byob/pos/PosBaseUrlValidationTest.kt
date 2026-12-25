package com.byob.pos

import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Test

/**
 * Mirrors the exact URL validation/normalization policy enforced by TokenStore.validateAndNormalizeBaseUrl.
 */
class PosBaseUrlValidationTest {

    private fun validateAndNormalizeBaseUrl(url: String, isDebug: Boolean): String {
        val candidate = url.trim().let { if (it.endsWith("/")) it else "$it/" }
        val parsed = candidate.toHttpUrlOrNull()
            ?: throw IllegalArgumentException("Invalid server URL format")
        if (!parsed.isHttps) {
            val isDebugLoopback = isDebug &&
                parsed.host in setOf("10.0.2.2", "127.0.0.1", "localhost")
            if (!isDebugLoopback) {
                throw IllegalArgumentException("Cloud POS requires an HTTPS server URL (https://...)")
            }
        }
        return parsed.toString()
    }

    @Test
    fun normalizesValidHttpsUrlWithTrailingSlash() {
        assertEquals(
            "https://api.byobpos.com/api/v1/",
            validateAndNormalizeBaseUrl("  https://api.byobpos.com/api/v1  ", isDebug = false)
        )
    }

    @Test
    fun allowsLoopbackHttpOnlyInDebugMode() {
        assertEquals(
            "http://10.0.2.2:8000/api/v1/",
            validateAndNormalizeBaseUrl("http://10.0.2.2:8000/api/v1", isDebug = true)
        )
        assertThrows(IllegalArgumentException::class.java) {
            validateAndNormalizeBaseUrl("http://10.0.2.2:8000/api/v1", isDebug = false)
        }
    }

    @Test
    fun rejectsRemotePlainHttpAndMalformedUrls() {
        assertThrows(IllegalArgumentException::class.java) {
            validateAndNormalizeBaseUrl("http://evil.example.com/api/v1", isDebug = true)
        }
        assertThrows(IllegalArgumentException::class.java) {
            validateAndNormalizeBaseUrl("not-a-valid-url", isDebug = true)
        }
    }
}
