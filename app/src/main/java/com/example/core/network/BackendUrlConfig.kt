package com.example.core.network

import com.example.BuildConfig
import java.net.URI

/**
 * Normalizes and provides the active Bornoza backend base URL at runtime.
 * Ensures a valid HTTP/HTTPS origin without trailing slashes or duplicate /api suffixes,
 * and upgrades the retired legacy engwithai.vercel.app domain if injected via stale build env.
 */
object BackendUrlConfig {
    const val DEFAULT_BACKEND_BASE_URL = "https://bornoza.vercel.app"
    private const val LEGACY_RETIRED_HOST = "engwithai.vercel.app"

    fun baseUrl(): String = normalizeBaseUrl(BuildConfig.BACKEND_BASE_URL)

    fun normalizeBaseUrl(raw: String?): String {
        val trimmed = raw.orEmpty().trim().trim('"', '\'').trimEnd('/')
        if (trimmed.isBlank()) return DEFAULT_BACKEND_BASE_URL

        val withScheme = if (
            trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) {
            trimmed
        } else {
            val isLocal = trimmed.startsWith("localhost", ignoreCase = true) ||
                trimmed.startsWith("127.0.0.1")
            "${if (isLocal) "http" else "https"}://$trimmed"
        }

        return try {
            val uri = URI(withScheme)
            val rawHost = uri.host?.lowercase().orEmpty()
            if (rawHost == LEGACY_RETIRED_HOST) {
                return DEFAULT_BACKEND_BASE_URL
            }
            val fixedHost = if (rawHost.endsWith(".vercel.cpp")) {
                rawHost.removeSuffix(".vercel.cpp") + ".vercel.app"
            } else {
                uri.host.orEmpty()
            }
            if (fixedHost.isBlank()) return DEFAULT_BACKEND_BASE_URL

            val cleanPath = (uri.path ?: "")
                .trimEnd('/')
                .let { path ->
                    when {
                        path.equals("/api", ignoreCase = true) -> ""
                        path.endsWith("/api", ignoreCase = true) -> path.dropLast(4)
                        else -> path
                    }
                }
                .trimEnd('/')

            val scheme = (uri.scheme ?: "https").lowercase()
            val portPart = if (uri.port != -1) ":${uri.port}" else ""
            "$scheme://$fixedHost$portPart$cleanPath".trimEnd('/')
        } catch (_: Exception) {
            DEFAULT_BACKEND_BASE_URL
        }
    }
}
