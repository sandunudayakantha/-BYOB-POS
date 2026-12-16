package com.byob.pos.core.network

import com.byob.pos.BuildConfig
import com.byob.pos.core.security.TokenStore
import com.google.gson.Gson
import com.google.gson.JsonParser
import kotlinx.coroutines.flow.MutableSharedFlow
import kotlinx.coroutines.flow.SharedFlow
import kotlinx.coroutines.flow.asSharedFlow
import okhttp3.Authenticator
import okhttp3.Interceptor
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.Route
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class ApiClient(private val tokenStore: TokenStore) {
    private var currentBaseUrl: String = tokenStore.getBaseUrl()
    private var apiService: PosApiService = buildService(currentBaseUrl)

    private val _sessionExpired = MutableSharedFlow<Unit>(extraBufferCapacity = 1)
    val onSessionExpired: SharedFlow<Unit> = _sessionExpired.asSharedFlow()

    private val refreshClient = OkHttpClient.Builder()
        .connectTimeout(5, TimeUnit.SECONDS)
        .readTimeout(8, TimeUnit.SECONDS)
        .writeTimeout(8, TimeUnit.SECONDS)
        .build()

    private fun buildService(baseUrl: String): PosApiService {
        val authInterceptor = Interceptor { chain ->
            val original = chain.request()
            val token = tokenStore.getAccessToken()
            val reqBuilder = original.newBuilder()
                .header("Accept", "application/json")
            if (!token.isNullOrBlank()) {
                reqBuilder.header("Authorization", "Bearer $token")
            }
            chain.proceed(reqBuilder.build())
        }

        val tokenAuthenticator = object : Authenticator {
            override fun authenticate(route: Route?, response: Response): Request? {
                val path = response.request.url.encodedPath
                if (path.endsWith("auth/login") || path.endsWith("auth/refresh")) {
                    return null
                }
                if (responseCount(response) >= 2) {
                    return null
                }

                synchronized(this@ApiClient) {
                    val currentToken = tokenStore.getAccessToken()
                    val requestAuth = response.request.header("Authorization")
                    if (!currentToken.isNullOrBlank() && requestAuth != "Bearer $currentToken") {
                        return response.request.newBuilder()
                            .header("Authorization", "Bearer $currentToken")
                            .build()
                    }

                    val refreshToken = tokenStore.getRefreshToken()
                    if (refreshToken.isNullOrBlank()) {
                        tokenStore.clearTokens()
                        _sessionExpired.tryEmit(Unit)
                        return null
                    }

                    val refreshResult = performSyncRefresh(baseUrl, refreshToken)
                    if (refreshResult != null) {
                        val (newAccess, newRefresh) = refreshResult
                        tokenStore.saveTokens(newAccess, newRefresh)
                        return response.request.newBuilder()
                            .header("Authorization", "Bearer $newAccess")
                            .build()
                    }

                    tokenStore.clearTokens()
                    _sessionExpired.tryEmit(Unit)
                    return null
                }
            }
        }

        val clientBuilder = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .authenticator(tokenAuthenticator)
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .writeTimeout(8, TimeUnit.SECONDS)

        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
                redactHeader("Authorization")
                redactHeader("Cookie")
            }
            clientBuilder.addInterceptor(logging)
        }

        val client = clientBuilder.build()

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(PosApiService::class.java)
    }

    private fun performSyncRefresh(baseUrl: String, refreshToken: String): Pair<String, String?>? {
        return runCatching {
            val payload = Gson().toJson(mapOf("refresh_token" to refreshToken))
            val req = Request.Builder()
                .url("${baseUrl}auth/refresh")
                .post(payload.toRequestBody("application/json; charset=utf-8".toMediaType()))
                .header("Accept", "application/json")
                .build()

            refreshClient.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@runCatching null
                val body = res.body?.string() ?: return@runCatching null
                val root = JsonParser.parseString(body).asJsonObject
                val data = if (root.has("data") && root.get("data").isJsonObject) {
                    root.getAsJsonObject("data")
                } else {
                    root
                }
                val newAccess = data.get("access_token")?.asString ?: return@runCatching null
                val newRefresh = if (data.has("refresh_token") && !data.get("refresh_token").isJsonNull) {
                    data.get("refresh_token").asString
                } else {
                    null
                }
                newAccess to newRefresh
            }
        }.getOrNull()
    }

    private fun responseCount(response: Response): Int {
        var count = 1
        var prior = response.priorResponse
        while (prior != null) {
            count++
            prior = prior.priorResponse
        }
        return count
    }

    @Synchronized
    fun service(): PosApiService {
        val storedUrl = tokenStore.getBaseUrl()
        if (storedUrl != currentBaseUrl) {
            currentBaseUrl = storedUrl
            apiService = buildService(storedUrl)
        }
        return apiService
    }

    companion object {
        fun parseError(throwable: Throwable): String {
            if (throwable is HttpException) {
                val body = throwable.response()?.errorBody()?.string()
                if (!body.isNullOrBlank()) {
                    runCatching {
                        val map = Gson().fromJson(body, Map::class.java)
                        val detail = map["detail"] ?: map["message"]
                        if (detail != null) return detail.toString()
                    }
                }
                return "Server error (${throwable.code()})"
            }
            return throwable.localizedMessage ?: "Network request failed"
        }
    }
}
