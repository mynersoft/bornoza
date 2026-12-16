package com.example.feature.listening

import androidx.compose.runtime.Immutable
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.nio.charset.StandardCharsets

@Immutable
data class ListeningVideoItem(
    val id: String,
    val title: String,
    val youtubeId: String,
    val youtubeUrl: String,
    val thumbnailUrl: String,
    val level: String = "A2",
    val category: String = "Daily English",
    val durationLabel: String = "",
    val description: String = "",
    val banglaNote: String = "",
    val transcript: String = "",
    val sortOrder: Int = 0,
    val isPublished: Boolean = true,
    val completed: Boolean = false,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Immutable
data class ListeningSummary(
    val total: Int = 0,
    val completed: Int = 0,
    val remaining: Int = 0
)

@Immutable
data class ListeningFeedResponse(
    val videos: List<ListeningVideoItem> = emptyList(),
    val categories: List<String> = emptyList(),
    val summary: ListeningSummary = ListeningSummary()
)

@Immutable
data class ListeningCompleteResponse(
    val videoId: String,
    val completed: Boolean,
    val completedAt: String? = null
)

@Immutable
data class AdminListeningSummary(
    val total: Int = 0,
    val published: Int = 0,
    val draft: Int = 0
)

@Immutable
data class AdminListeningListResponse(
    val videos: List<ListeningVideoItem> = emptyList(),
    val summary: AdminListeningSummary = AdminListeningSummary()
)

@Immutable
data class ListeningVideoDraft(
    val title: String,
    val youtubeUrl: String,
    val level: String = "A2",
    val category: String = "Daily English",
    val durationLabel: String = "",
    val description: String = "",
    val banglaNote: String = "",
    val transcript: String = "",
    val sortOrder: Int = 0,
    val isPublished: Boolean = true
)

@Immutable
data class AdminListeningMutationResult(
    val video: ListeningVideoItem,
    val message: String
)

object ListeningApi {

    private const val NOT_FOUND_HINT =
        "Listening API is not live on the server yet. Redeploy the web backend to enable it."

    suspend fun listVideos(
        level: String = "",
        category: String = "",
        search: String = ""
    ): Result<ListeningFeedResponse> = safeCall {
        val params = mutableListOf<String>()
        if (level.isNotBlank() && !level.equals("ALL", ignoreCase = true)) {
            params += "level=${urlEnc(level.trim().uppercase())}"
        }
        if (category.isNotBlank() && !category.equals("ALL", ignoreCase = true)) {
            params += "category=${urlEnc(category.trim())}"
        }
        if (search.isNotBlank()) {
            params += "search=${urlEnc(search.trim())}"
        }
        val query = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        val data = NetworkClient.executeAuthorizedJson(
            method = "GET",
            path = "/api/v1/listening$query",
            client = NetworkClient.standard,
            notFoundHint = NOT_FOUND_HINT
        )
        val videos = parseVideoArray(data.optJSONArray("videos"))
        val categories = parseStringArray(data.optJSONArray("categories"))
        val sumObj = data.optJSONObject("summary")
        val summary = ListeningSummary(
            total = sumObj?.optInt("total", videos.size) ?: videos.size,
            completed = sumObj?.optInt("completed", videos.count { it.completed })
                ?: videos.count { it.completed },
            remaining = sumObj?.optInt("remaining", videos.count { !it.completed })
                ?: videos.count { !it.completed }
        )
        ListeningFeedResponse(videos = videos, categories = categories, summary = summary)
    }

    suspend fun setCompleted(
        videoId: String,
        completed: Boolean
    ): Result<ListeningCompleteResponse> = safeCall {
        val body = JSONObject().put("completed", completed)
        val data = NetworkClient.executeAuthorizedJson(
            method = "POST",
            path = "/api/v1/listening/${urlEnc(videoId)}/complete",
            body = body,
            client = NetworkClient.standard,
            notFoundHint = NOT_FOUND_HINT
        )
        ListeningCompleteResponse(
            videoId = data.optCleanString("videoId", videoId),
            completed = data.optBoolean("completed", completed),
            completedAt = data.optCleanNullableString("completedAt")
        )
    }

    suspend fun listAdminVideos(
        level: String = "",
        status: String = "all",
        search: String = ""
    ): Result<AdminListeningListResponse> = safeCall {
        val params = mutableListOf<String>()
        if (level.isNotBlank() && !level.equals("ALL", ignoreCase = true)) {
            params += "level=${urlEnc(level.trim().uppercase())}"
        }
        if (status.isNotBlank() && !status.equals("all", ignoreCase = true)) {
            params += "status=${urlEnc(status.trim().lowercase())}"
        }
        if (search.isNotBlank()) {
            params += "search=${urlEnc(search.trim())}"
        }
        val query = if (params.isEmpty()) "" else "?${params.joinToString("&")}"
        val data = NetworkClient.executeAuthorizedJson(
            method = "GET",
            path = "/api/v1/admin/listening$query",
            client = NetworkClient.admin,
            notFoundHint = NOT_FOUND_HINT
        )
        val videos = parseVideoArray(data.optJSONArray("videos"))
        val sumObj = data.optJSONObject("summary")
        val summary = AdminListeningSummary(
            total = sumObj?.optInt("total", videos.size) ?: videos.size,
            published = sumObj?.optInt("published", videos.count { it.isPublished })
                ?: videos.count { it.isPublished },
            draft = sumObj?.optInt("draft", videos.count { !it.isPublished })
                ?: videos.count { !it.isPublished }
        )
        AdminListeningListResponse(videos = videos, summary = summary)
    }

    suspend fun createVideo(draft: ListeningVideoDraft): Result<AdminListeningMutationResult> = safeCall {
        val data = NetworkClient.executeAuthorizedJson(
            method = "POST",
            path = "/api/v1/admin/listening",
            body = draft.toJson(),
            client = NetworkClient.admin,
            notFoundHint = NOT_FOUND_HINT
        )
        val videoObj = data.optJSONObject("video") ?: data
        AdminListeningMutationResult(
            video = parseVideo(videoObj),
            message = data.optCleanString("message", "Listening video added.")
        )
    }

    suspend fun updateVideo(
        videoId: String,
        draft: ListeningVideoDraft
    ): Result<AdminListeningMutationResult> = safeCall {
        val data = NetworkClient.executeAuthorizedJson(
            method = "PATCH",
            path = "/api/v1/admin/listening/${urlEnc(videoId)}",
            body = draft.toJson(),
            client = NetworkClient.admin,
            notFoundHint = NOT_FOUND_HINT
        )
        val videoObj = data.optJSONObject("video") ?: data
        AdminListeningMutationResult(
            video = parseVideo(videoObj),
            message = data.optCleanString("message", "Listening video updated.")
        )
    }

    suspend fun setPublished(
        videoId: String,
        isPublished: Boolean
    ): Result<AdminListeningMutationResult> = safeCall {
        val body = JSONObject().put("isPublished", isPublished)
        val data = NetworkClient.executeAuthorizedJson(
            method = "PATCH",
            path = "/api/v1/admin/listening/${urlEnc(videoId)}",
            body = body,
            client = NetworkClient.admin,
            notFoundHint = NOT_FOUND_HINT
        )
        val videoObj = data.optJSONObject("video") ?: data
        AdminListeningMutationResult(
            video = parseVideo(videoObj),
            message = data.optCleanString(
                "message",
                if (isPublished) "Video published." else "Video moved to draft."
            )
        )
    }

    suspend fun deleteVideo(videoId: String): Result<String> = safeCall {
        val data = NetworkClient.executeAuthorizedJson(
            method = "DELETE",
            path = "/api/v1/admin/listening/${urlEnc(videoId)}",
            client = NetworkClient.admin,
            notFoundHint = NOT_FOUND_HINT
        )
        data.optCleanString("message", "Listening video deleted.")
    }

    private fun ListeningVideoDraft.toJson(): JSONObject = JSONObject()
        .put("title", title.trim())
        .put("youtubeUrl", youtubeUrl.trim())
        .put("level", level.trim().uppercase())
        .put("category", category.trim().ifEmpty { "Daily English" })
        .put("durationLabel", durationLabel.trim())
        .put("description", description.trim())
        .put("banglaNote", banglaNote.trim())
        .put("transcript", transcript.trim())
        .put("sortOrder", sortOrder)
        .put("isPublished", isPublished)

    private fun parseVideoArray(arr: JSONArray?): List<ListeningVideoItem> {
        if (arr == null || arr.length() == 0) return emptyList()
        val list = ArrayList<ListeningVideoItem>(arr.length())
        for (i in 0 until arr.length()) {
            val obj = arr.optJSONObject(i) ?: continue
            val item = parseVideo(obj)
            if (item.id.isNotBlank() && YouTubeUrlParser.isValidVideoId(item.youtubeId)) {
                list += item
            }
        }
        return list
    }

    private fun parseVideo(obj: JSONObject): ListeningVideoItem {
        val rawId = obj.optCleanString("id").ifEmpty { obj.optCleanString("_id") }
        val ytId = obj.optCleanString("youtubeId")
            .takeIf { YouTubeUrlParser.isValidVideoId(it) }
            ?: YouTubeUrlParser.extractVideoId(obj.optCleanString("youtubeUrl"))
            ?: ""
        val canonicalWatch = YouTubeUrlParser.watchUrl(ytId)
        val canonicalThumb = YouTubeUrlParser.thumbnailUrl(ytId)
        return ListeningVideoItem(
            id = rawId,
            title = obj.optCleanString("title", "Listening Lesson"),
            youtubeId = ytId,
            youtubeUrl = canonicalWatch,
            thumbnailUrl = canonicalThumb,
            level = obj.optCleanString("level", "A2").uppercase(),
            category = obj.optCleanString("category", "Daily English"),
            durationLabel = obj.optCleanString("durationLabel"),
            description = obj.optCleanString("description"),
            banglaNote = obj.optCleanString("banglaNote"),
            transcript = obj.optCleanString("transcript"),
            sortOrder = obj.optInt("sortOrder", 0),
            isPublished = obj.optBoolean("isPublished", true),
            completed = obj.optBoolean("completed", false),
            createdAt = obj.optCleanNullableString("createdAt"),
            updatedAt = obj.optCleanNullableString("updatedAt")
        )
    }

    private fun parseStringArray(arr: JSONArray?): List<String> {
        if (arr == null || arr.length() == 0) return emptyList()
        val list = ArrayList<String>(arr.length())
        for (i in 0 until arr.length()) {
            if (!arr.isNull(i)) {
                val value = arr.optString(i, "").trim()
                if (value.isNotEmpty()) list += value
            }
        }
        return list
    }

    private suspend inline fun <T> safeCall(crossinline block: suspend () -> T): Result<T> {
        return try {
            Result.success(withContext(Dispatchers.IO) { block() })
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            Result.failure(t.sanitizeForBackendFailure())
        }
    }

    private fun urlEnc(value: String): String =
        URLEncoder.encode(value, StandardCharsets.UTF_8.name())

    private fun JSONObject.optCleanString(key: String, fallback: String = ""): String {
        if (isNull(key)) return fallback
        return optString(key, fallback).trim().ifEmpty { fallback }
    }

    private fun JSONObject.optCleanNullableString(key: String): String? {
        if (isNull(key)) return null
        return optString(key, "").trim().takeIf { it.isNotEmpty() }
    }
}
