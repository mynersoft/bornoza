package com.example.core.network.interceptors

import com.example.BuildConfig
import com.example.core.network.api.HEADER_IDEMPOTENT
import com.example.core.network.api.HEADER_NO_AUTH
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.runBlocking
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.tasks.await
import okhttp3.Interceptor
import okhttp3.Response
import okhttp3.logging.HttpLoggingInterceptor
import java.io.EOFException
import java.io.IOException
import java.net.SocketTimeoutException
import java.util.concurrent.ThreadLocalRandom
import javax.inject.Inject
import javax.inject.Singleton

interface FirebaseTokenProvider {
    fun getToken(forceRefresh: Boolean): String?
}

@Singleton
class FirebaseAuthTokenProvider @Inject constructor() : FirebaseTokenProvider {
    private val refreshMutex = Mutex()

    override fun getToken(forceRefresh: Boolean): String? {
        val user = runCatching { Firebase.auth.currentUser }.getOrNull() ?: return null
        return runBlocking {
            if (forceRefresh) {
                refreshMutex.withLock {
                    runCatching { user.getIdToken(true).await().token }.getOrNull()
                }
            } else {
                runCatching { user.getIdToken(false).await().token }.getOrNull()
            }
        }
    }
}

/**
 * Attaches the Firebase ID token as `Authorization: Bearer <token>` on authenticated requests
 * (unless `X-No-Auth` header is set), and transparently performs a single serialized token refresh
 * and retry when the server responds with HTTP 401.
 */
@Singleton
class AuthHeaderInterceptor @Inject constructor(
    private val tokenProvider: FirebaseTokenProvider
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val noAuth = original.header(HEADER_NO_AUTH) != null

        val cleanedBuilder = original.newBuilder()
            .removeHeader(HEADER_NO_AUTH)
            .header("Accept", "application/json")

        if (noAuth) {
            return chain.proceed(cleanedBuilder.build())
        }

        val initialToken = tokenProvider.getToken(forceRefresh = false)
        val authedRequest = if (!initialToken.isNullOrBlank()) {
            cleanedBuilder.header("Authorization", "Bearer $initialToken").build()
        } else {
            cleanedBuilder.build()
        }

        val response = chain.proceed(authedRequest)
        if (response.code == 401 && original.header(HEADER_AUTH_RETRIED) == null) {
            val freshToken = tokenProvider.getToken(forceRefresh = true)
            if (!freshToken.isNullOrBlank() && freshToken != initialToken) {
                response.close()
                val retryRequest = authedRequest.newBuilder()
                    .header("Authorization", "Bearer $freshToken")
                    .header(HEADER_AUTH_RETRIED, "1")
                    .build()
                return chain.proceed(retryRequest)
            }
        }
        return response
    }

    private companion object {
        const val HEADER_AUTH_RETRIED = "X-Auth-Retried"
    }
}

/**
 * Retries idempotent requests (GET or requests carrying `X-Idempotent: true`) on transient
 * network hiccups (`SocketTimeoutException`, `EOFException`) or HTTP 408/429/502/503/504 using
 * capped jittered exponential backoff.
 */
class ExponentialBackoffRetryInterceptor(
    private val maxRetries: Int = 2,
    private val baseDelayMs: Long = 250L
) : Interceptor {

    override fun intercept(chain: Interceptor.Chain): Response {
        val original = chain.request()
        val isIdempotent = original.method.equals("GET", ignoreCase = true) ||
            original.header(HEADER_IDEMPOTENT).equals("true", ignoreCase = true)
        val request = original.newBuilder().removeHeader(HEADER_IDEMPOTENT).build()

        if (!isIdempotent) {
            return chain.proceed(request)
        }

        var attempt = 0
        var lastException: IOException? = null
        while (true) {
            if (chain.call().isCanceled()) {
                throw IOException("Canceled")
            }
            try {
                val response = chain.proceed(request)
                if (response.code !in RETRYABLE_CODES || attempt >= maxRetries) {
                    return response
                }
                val retryAfterSec = response.header("Retry-After")?.toLongOrNull()
                response.close()
                val delayMs = computeBackoffMs(attempt, retryAfterSec)
                sleepQuietly(delayMs, chain)
                attempt += 1
            } catch (e: IOException) {
                lastException = e
                val retryableIo = e is SocketTimeoutException ||
                    e is EOFException ||
                    e.message.orEmpty().contains("reset", ignoreCase = true)
                if (!retryableIo || attempt >= maxRetries || chain.call().isCanceled()) {
                    throw e
                }
                val delayMs = computeBackoffMs(attempt, null)
                sleepQuietly(delayMs, chain)
                attempt += 1
            }
        }
    }

    private fun computeBackoffMs(attempt: Int, retryAfterSeconds: Long?): Long {
        if (retryAfterSeconds != null && retryAfterSeconds in 1..5) {
            return retryAfterSeconds * 1000L
        }
        val exp = baseDelayMs * (1L shl attempt)
        val jitter = ThreadLocalRandom.current().nextLong(0, 120L)
        return (exp + jitter).coerceAtMost(4_000L)
    }

    private fun sleepQuietly(delayMs: Long, chain: Interceptor.Chain) {
        if (delayMs <= 0L) return
        try {
            Thread.sleep(delayMs)
        } catch (_: InterruptedException) {
            Thread.currentThread().interrupt()
            if (chain.call().isCanceled()) {
                throw IOException("Canceled")
            }
        }
    }

    private companion object {
        val RETRYABLE_CODES = setOf(408, 429, 502, 503, 504)
    }
}

object DebugRedactedLogging {
    fun create(): HttpLoggingInterceptor {
        return HttpLoggingInterceptor().apply {
            level = if (BuildConfig.DEBUG) {
                HttpLoggingInterceptor.Level.BASIC
            } else {
                HttpLoggingInterceptor.Level.NONE
            }
            redactHeader("Authorization")
            redactHeader("Cookie")
        }
    }
}
