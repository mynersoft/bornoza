package com.example.data.local

import android.content.Context
import com.example.core.network.ApiJson
import kotlinx.serialization.encodeToString
import java.io.File
import java.util.concurrent.ConcurrentHashMap

/**
 * Two-tier (L1 in-memory ConcurrentHashMap + L2 per-UID disk JSON) cache for ultra-fast
 * stale-while-revalidate startup, instant tab switching, and offline resilience.
 */
object FastJsonCache {
    @PublishedApi
    internal data class MemoryEntry(
        val rawJson: String,
        val savedAtMs: Long
    )

    @PublishedApi
    internal val memoryCache = ConcurrentHashMap<String, MemoryEntry>()

    @PublishedApi
    internal fun sanitizeSegment(raw: String): String =
        raw.trim().ifBlank { "default" }.replace(Regex("[^a-zA-Z0-9._-]"), "_")

    @PublishedApi
    internal fun compoundKey(userId: String, key: String): String =
        "${sanitizeSegment(userId)}::${sanitizeSegment(key)}"

    @PublishedApi
    internal fun cacheFile(context: Context, userId: String, key: String): File {
        val dir = File(
            context.applicationContext.cacheDir,
            "fast_api_cache/${sanitizeSegment(userId)}"
        )
        if (!dir.exists()) {
            dir.mkdirs()
        }
        return File(dir, "${sanitizeSegment(key)}.json")
    }

    inline fun <reified T> get(
        context: Context,
        userId: String,
        key: String,
        maxAgeMs: Long = Long.MAX_VALUE
    ): T? {
        val now = System.currentTimeMillis()
        val memKey = compoundKey(userId, key)
        memoryCache[memKey]?.let { entry ->
            if (maxAgeMs == Long.MAX_VALUE || (now - entry.savedAtMs) <= maxAgeMs) {
                val decoded = runCatching {
                    ApiJson.instance.decodeFromString<T>(entry.rawJson)
                }.getOrNull()
                if (decoded != null) return decoded
            }
        }

        val file = cacheFile(context, userId, key)
        if (!file.exists() || !file.isFile) return null
        val modifiedAt = file.lastModified()
        if (maxAgeMs != Long.MAX_VALUE && modifiedAt > 0L && (now - modifiedAt) > maxAgeMs) {
            return null
        }

        val rawJson = runCatching { file.readText(Charsets.UTF_8) }.getOrNull()?.takeIf { it.isNotBlank() }
            ?: return null
        val decoded = runCatching {
            ApiJson.instance.decodeFromString<T>(rawJson)
        }.getOrNull() ?: return null

        memoryCache[memKey] = MemoryEntry(rawJson = rawJson, savedAtMs = if (modifiedAt > 0L) modifiedAt else now)
        return decoded
    }

    inline fun <reified T> put(
        context: Context,
        userId: String,
        key: String,
        value: T
    ) {
        val rawJson = runCatching { ApiJson.instance.encodeToString(value) }.getOrNull() ?: return
        val now = System.currentTimeMillis()
        val memKey = compoundKey(userId, key)
        memoryCache[memKey] = MemoryEntry(rawJson = rawJson, savedAtMs = now)
        runCatching {
            val file = cacheFile(context, userId, key)
            val tmp = File(file.parentFile, "${file.name}.tmp")
            tmp.writeText(rawJson, Charsets.UTF_8)
            if (!tmp.renameTo(file)) {
                file.writeText(rawJson, Charsets.UTF_8)
                tmp.delete()
            }
        }
    }

    fun remove(context: Context, userId: String, key: String) {
        memoryCache.remove(compoundKey(userId, key))
        runCatching {
            val file = cacheFile(context, userId, key)
            if (file.exists()) file.delete()
        }
    }

    fun clearUser(context: Context, userId: String) {
        val prefix = "${sanitizeSegment(userId)}::"
        memoryCache.keys.filter { it.startsWith(prefix) }.forEach { memoryCache.remove(it) }
        runCatching {
            val dir = File(
                context.applicationContext.cacheDir,
                "fast_api_cache/${sanitizeSegment(userId)}"
            )
            if (dir.exists()) dir.deleteRecursively()
        }
    }

    fun clearAll(context: Context) {
        memoryCache.clear()
        runCatching {
            val root = File(context.applicationContext.cacheDir, "fast_api_cache")
            if (root.exists()) root.deleteRecursively()
        }
    }
}
