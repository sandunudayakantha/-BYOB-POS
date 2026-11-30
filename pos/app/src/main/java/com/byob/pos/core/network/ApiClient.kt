package com.byob.pos.core.network

import com.byob.pos.core.security.TokenStore
import com.google.gson.Gson
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.HttpException
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.util.concurrent.TimeUnit

class ApiClient(private val tokenStore: TokenStore) {
    private var currentBaseUrl: String = tokenStore.getBaseUrl()
    private var apiService: PosApiService = buildService(currentBaseUrl)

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

        val logging = HttpLoggingInterceptor().apply {
            level = HttpLoggingInterceptor.Level.BASIC
        }

        val client = OkHttpClient.Builder()
            .addInterceptor(authInterceptor)
            .addInterceptor(logging)
            .connectTimeout(5, TimeUnit.SECONDS)
            .readTimeout(8, TimeUnit.SECONDS)
            .writeTimeout(8, TimeUnit.SECONDS)
            .build()

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(client)
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(PosApiService::class.java)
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
