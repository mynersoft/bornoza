package com.example.data.local

import android.content.Context
import com.example.core.network.BackendUrlConfig
import com.example.core.network.NetworkClient
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.Request
import org.json.JSONObject
import java.io.File
import java.net.URLEncoder
import java.security.MessageDigest

object CourseMediaFileCache {
    private const val DIR_NAME = "course_offline_media"

    private fun cacheDir(context: Context): File {
        val dir = File(context.applicationContext.filesDir, DIR_NAME)
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun hashKey(key: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(key.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }.take(32)
    }

    private fun extensionFor(url: String, defaultExt: String): String {
        val clean = url.substringBefore("?").substringAfterLast("/", "")
        val ext = clean.substringAfterLast(".", "").lowercase()
        return if (ext.matches(Regex("[a-z0-9]{2,5}"))) ".$ext" else defaultExt
    }

    fun hasPdfHeader(bytes: ByteArray): Boolean {
        if (bytes.size < 5) return false
        val limit = bytes.size.coerceAtMost(1024)
        val header = String(bytes, 0, limit, Charsets.ISO_8859_1)
        return header.contains("%PDF-")
    }

    fun isValidPdfFile(file: File?): Boolean {
        if (file == null || !file.exists() || file.length() < 8L) return false
        return runCatching {
            file.inputStream().use { input ->
                val buf = ByteArray(1024)
                val read = input.read(buf)
                if (read <= 0) false else hasPdfHeader(buf.copyOf(read))
            }
        }.getOrDefault(false)
    }

    fun getCachedFileIfExists(context: Context, url: String, defaultExt: String = ".bin"): File? {
        if (url.isBlank()) return null
        val file = File(cacheDir(context), "${hashKey(url)}${extensionFor(url, defaultExt)}")
        return if (file.exists() && file.length() > 0L) file else null
    }

    fun getCachedPdfIfExists(
        context: Context,
        lessonId: String,
        blockId: String,
        url: String,
        publicId: String = ""
    ): File? {
        val key = buildPdfCacheKey(lessonId, blockId, url, publicId) ?: return null
        val file = File(cacheDir(context), "${hashKey(key)}.pdf")
        if (isValidPdfFile(file)) return file
        if (file.exists()) file.delete()
        return null
    }

    private fun buildPdfCacheKey(
        lessonId: String,
        blockId: String,
        url: String,
        publicId: String
    ): String? {
        val cleanUrl = url.trim()
        val cleanPublicId = publicId.trim()
        val cleanLesson = lessonId.trim()
        val cleanBlock = blockId.trim()
        return when {
            cleanUrl.isNotBlank() -> "pdf:$cleanUrl"
            cleanPublicId.isNotBlank() -> "pdf:$cleanPublicId"
            cleanLesson.isNotBlank() && cleanBlock.isNotBlank() -> "pdf:$cleanLesson:$cleanBlock"
            else -> null
        }
    }

    suspend fun downloadAndCache(
        context: Context,
        url: String,
        defaultExt: String = ".bin"
    ): File = withContext(Dispatchers.IO) {
        val existing = getCachedFileIfExists(context, url, defaultExt)
        if (existing != null) return@withContext existing

        val target = File(cacheDir(context), "${hashKey(url)}${extensionFor(url, defaultExt)}")
        val temp = File(cacheDir(context), "${target.name}.tmp")
        val req = Request.Builder().url(url).get().build()

        NetworkClient.admin.newCall(req).execute().use { res ->
            if (!res.isSuccessful) {
                throw IllegalStateException("Download failed (${res.code})")
            }
            val body = res.body ?: throw IllegalStateException("Empty download body")
            body.byteStream().use { input ->
                temp.outputStream().use { output ->
                    input.copyTo(output)
                }
            }
        }
        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            temp.copyTo(target, overwrite = true)
            temp.delete()
        }
        target
    }

    suspend fun downloadPdfForLessonBlock(
        context: Context,
        lessonId: String,
        blockId: String,
        url: String,
        publicId: String = "",
        title: String = "",
        isPreview: Boolean = false
    ): File = withContext(Dispatchers.IO) {
        getCachedPdfIfExists(context, lessonId, blockId, url, publicId)?.let { return@withContext it }

        val key = buildPdfCacheKey(lessonId, blockId, url, publicId)
            ?: throw IllegalStateException("No PDF source is available.")
        val target = File(cacheDir(context), "${hashKey(key)}.pdf")
        val temp = File(cacheDir(context), "${target.name}.tmp")

        val baseUrl = BackendUrlConfig.baseUrl()
        val currentUser = runCatching { Firebase.auth.currentUser }.getOrNull()

        var downloadedViaBackend = false
        var lastError: Throwable? = null

        if (baseUrl.isNotBlank() && currentUser != null) {
            val encLesson = URLEncoder.encode(lessonId.trim(), "UTF-8")
            val encBlock = URLEncoder.encode(blockId.trim(), "UTF-8")
            val encUrl = URLEncoder.encode(url.trim(), "UTF-8")
            val encPublicId = URLEncoder.encode(publicId.trim(), "UTF-8")
            val encTitle = URLEncoder.encode(title.trim(), "UTF-8")

            val backendEndpoint = when {
                lessonId.isNotBlank() && !lessonId.startsWith("preview_") && blockId.isNotBlank() ->
                    "$baseUrl/api/lessons/$encLesson/pdf?blockId=$encBlock${if (isPreview) "&preview=true" else ""}"
                isPreview && (publicId.isNotBlank() || url.isNotBlank()) ->
                    "$baseUrl/api/admin/courses/media?publicId=$encPublicId&url=$encUrl&title=$encTitle"
                else -> null
            }

            if (backendEndpoint != null) {
                val res = runCatching {
                    streamAuthorizedPdf(backendEndpoint, currentUser, temp)
                }
                if (res.isSuccess && isValidPdfFile(temp)) {
                    downloadedViaBackend = true
                } else {
                    temp.delete()
                    lastError = res.exceptionOrNull()
                }
            }
        }

        if (!downloadedViaBackend) {
            if (url.isBlank()) {
                throw (lastError ?: IllegalStateException("Could not load PDF document."))
            }
            val directRes = runCatching {
                val req = Request.Builder().url(url.trim()).get().build()
                NetworkClient.admin.newCall(req).execute().use { res ->
                    if (!res.isSuccessful) {
                        throw IllegalStateException("Download failed (${res.code})")
                    }
                    val body = res.body ?: throw IllegalStateException("Empty download body")
                    body.byteStream().use { input ->
                        temp.outputStream().use { output -> input.copyTo(output) }
                    }
                }
                if (!isValidPdfFile(temp)) {
                    throw IllegalStateException("File is not a valid PDF document.")
                }
            }
            if (directRes.isFailure) {
                temp.delete()
                throw (lastError ?: directRes.exceptionOrNull()
                    ?: IllegalStateException("Could not load PDF document."))
            }
        }

        if (target.exists()) target.delete()
        if (!temp.renameTo(target)) {
            temp.copyTo(target, overwrite = true)
            temp.delete()
        }
        target
    }

    private suspend fun streamAuthorizedPdf(
        fullUrl: String,
        user: com.google.firebase.auth.FirebaseUser,
        destFile: File
    ) {
        var token = user.getIdToken(false).await().token
            ?: throw IllegalStateException("Authentication required to view PDF.")

        for (attempt in 0..1) {
            val req = Request.Builder()
                .url(fullUrl)
                .header("Authorization", "Bearer $token")
                .header("Accept", "application/pdf, application/json")
                .get()
                .build()

            var retryWithFreshToken = false
            NetworkClient.admin.newCall(req).execute().use { res ->
                if (res.code == 401 && attempt == 0) {
                    val refreshed = runCatching { user.getIdToken(true).await().token }.getOrNull()
                    if (!refreshed.isNullOrBlank()) {
                        token = refreshed
                        retryWithFreshToken = true
                        return@use
                    }
                }
                if (!res.isSuccessful) {
                    val rawErr = runCatching { res.body?.string().orEmpty() }.getOrDefault("")
                    val jsonMsg = runCatching {
                        val obj = JSONObject(rawErr)
                        obj.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                    }.getOrNull()
                    throw IllegalStateException(jsonMsg ?: "Download failed (${res.code})")
                }
                val body = res.body ?: throw IllegalStateException("Empty PDF response")
                body.byteStream().use { input ->
                    destFile.outputStream().use { output -> input.copyTo(output) }
                }
            }
            if (!retryWithFreshToken) break
        }
    }
}
