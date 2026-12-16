package com.example.feature.listening

import java.net.URI
import java.net.URLDecoder
import java.nio.charset.StandardCharsets

/**
 * Pure Kotlin YouTube URL parser and allowlist matching bornoza/src/lib/youtubeUtils.js.
 * Kept free of Android framework types so unit tests run directly on the JVM.
 */
object YouTubeUrlParser {

    val ALLOWED_LEVELS: List<String> = listOf("A1", "A2", "B1", "B2", "C1", "C2")

    val CATEGORY_SUGGESTIONS: List<String> = listOf(
        "Daily English",
        "Conversation",
        "IELTS Listening",
        "Pronunciation",
        "Stories & News",
        "Job & Interview"
    )

    val ALLOWED_HOSTS: Set<String> = setOf(
        "youtube.com",
        "www.youtube.com",
        "m.youtube.com",
        "music.youtube.com",
        "youtu.be",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com"
    )

    private val EMBED_HOSTS: Set<String> = setOf(
        "youtube.com",
        "www.youtube.com",
        "youtube-nocookie.com",
        "www.youtube-nocookie.com"
    )

    private val VIDEO_ID_REGEX = Regex("^[A-Za-z0-9_-]{11}$")

    fun isValidVideoId(videoId: String?): Boolean {
        return videoId != null && VIDEO_ID_REGEX.matches(videoId)
    }

    fun extractVideoId(raw: String?): String? {
        if (raw.isNullOrBlank()) return null
        val trimmed = raw.trim()
        if (trimmed.length > 500) return null

        if (VIDEO_ID_REGEX.matches(trimmed)) {
            return trimmed
        }

        val uri = runCatching { URI(trimmed) }.getOrNull() ?: return null
        val scheme = uri.scheme?.lowercase() ?: return null
        if (scheme != "https" && scheme != "http") return null
        if (!uri.rawUserInfo.isNullOrEmpty()) return null

        val host = uri.host?.lowercase() ?: return null
        if (host !in ALLOWED_HOSTS) return null

        val path = uri.rawPath.orEmpty()
        val segments = path.split('/').filter { it.isNotEmpty() }

        val candidate = when {
            host == "youtu.be" -> segments.firstOrNull().orEmpty()
            path == "/watch" || path == "/watch/" -> extractQueryParam(uri.rawQuery, "v").orEmpty()
            segments.size >= 2 && segments[0] in setOf("embed", "shorts", "live", "v") -> segments[1]
            else -> ""
        }

        return candidate.takeIf { VIDEO_ID_REGEX.matches(it) }
    }

    fun embedUrl(videoId: String): String {
        if (!isValidVideoId(videoId)) return ""
        return "https://www.youtube-nocookie.com/embed/$videoId?rel=0&modestbranding=1&playsinline=1"
    }

    fun watchUrl(videoId: String): String {
        if (!isValidVideoId(videoId)) return ""
        return "https://www.youtube.com/watch?v=$videoId"
    }

    fun thumbnailUrl(videoId: String): String {
        if (!isValidVideoId(videoId)) return ""
        return "https://i.ytimg.com/vi/$videoId/hqdefault.jpg"
    }

    /**
     * Strictly allows only canonical HTTPS YouTube embed URLs referencing a valid 11-char video ID.
     */
    fun isAllowedEmbedUrl(url: String?): Boolean {
        if (url.isNullOrBlank() || url.length > 500) return false
        val uri = runCatching { URI(url.trim()) }.getOrNull() ?: return false
        if (uri.scheme?.lowercase() != "https") return false
        if (!uri.rawUserInfo.isNullOrEmpty()) return false
        val host = uri.host?.lowercase() ?: return false
        if (host !in EMBED_HOSTS) return false
        val segments = uri.rawPath.orEmpty().split('/').filter { it.isNotEmpty() }
        return segments.size == 2 && segments[0] == "embed" && isValidVideoId(segments[1])
    }

    /**
     * Strictly allows only HTTPS YouTube watch/share URLs referencing a valid 11-char video ID.
     */
    fun isAllowedWatchUrl(url: String?): Boolean {
        if (url.isNullOrBlank() || url.length > 500) return false
        val uri = runCatching { URI(url.trim()) }.getOrNull() ?: return false
        if (uri.scheme?.lowercase() != "https") return false
        if (!uri.rawUserInfo.isNullOrEmpty()) return false
        val host = uri.host?.lowercase() ?: return false
        if (host !in ALLOWED_HOSTS) return false
        return extractVideoId(url) != null
    }

    private fun extractQueryParam(rawQuery: String?, name: String): String? {
        if (rawQuery.isNullOrEmpty()) return null
        for (pair in rawQuery.split('&')) {
            if (pair.isEmpty()) continue
            val eq = pair.indexOf('=')
            val key = if (eq >= 0) pair.substring(0, eq) else pair
            if (key == name) {
                val rawValue = if (eq >= 0) pair.substring(eq + 1) else ""
                return runCatching {
                    URLDecoder.decode(rawValue, StandardCharsets.UTF_8.name())
                }.getOrNull()
            }
        }
        return null
    }
}
