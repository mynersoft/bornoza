package com.example.feature.admin

import android.content.ContentResolver
import android.net.Uri
import android.provider.OpenableColumns
import androidx.compose.runtime.Immutable
import com.example.BuildConfig
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import com.example.data.repository.BackendApiException
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.MultipartBody
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.util.UUID

@Immutable
data class AdminCourseSummary(
    val id: String = "",
    val title: String = "",
    val slug: String = "",
    val subtitle: String = "",
    val description: String = "",
    val level: String = "beginner",
    val durationDays: Int = 60,
    val coverImageUrl: String? = null,
    val isPremium: Boolean = false,
    val isPublished: Boolean = false,
    val sortOrder: Int = 0,
    val lessonCount: Int = 0,
    val publishedLessonCount: Int = 0,
    val daysCovered: Int = 0,
    val attachmentCount: Int = 0,
    val quizQuestionCount: Int = 0,
    val updatedAt: String = ""
)

@Immutable
data class AdminCourseLessonSummary(
    val id: String = "",
    val courseId: String = "",
    val dayNumber: Int = 1,
    val orderInDay: Int = 1,
    val title: String = "",
    val summary: String = "",
    val estimatedMinutes: Int = 15,
    val isFreePreview: Boolean = false,
    val isPublished: Boolean = false,
    val hasTextContent: Boolean = false,
    val hasGrammar: Boolean = false,
    val grammarTitle: String = "",
    val vocabCount: Int = 0,
    val quizCount: Int = 0,
    val pdfCount: Int = 0,
    val videoCount: Int = 0,
    val imageCount: Int = 0,
    val audioCount: Int = 0,
    val linkCount: Int = 0,
    val attachmentsCount: Int = 0,
    val updatedAt: String = ""
)

@Immutable
data class AdminCourseAttachment(
    val attachmentId: String = UUID.randomUUID().toString().take(12),
    val type: String = "pdf", // pdf | video | image | audio | link
    val title: String = "",
    val url: String = "",
    val publicId: String? = null,
    val mimeType: String = "",
    val sizeBytes: Long = 0L
)

@Immutable
data class AdminCourseVocabItem(
    val key: String = UUID.randomUUID().toString(),
    val word: String = "",
    val meaningBn: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "noun",
    val exampleEn: String = "",
    val exampleBn: String = ""
)

@Immutable
data class AdminCourseGrammarExample(
    val key: String = UUID.randomUUID().toString(),
    val en: String = "",
    val bn: String = ""
)

@Immutable
data class AdminCourseGrammarTopic(
    val title: String = "",
    val formula: String = "",
    val explanation: String = "",
    val examples: List<AdminCourseGrammarExample> = emptyList()
)

@Immutable
data class AdminCourseQuizQuestion(
    val questionId: String = UUID.randomUUID().toString().take(12),
    val type: String = "mcq", // mcq | true_false | short_answer
    val prompt: String = "",
    val options: List<String> = listOf("", "", "", ""),
    val correctAnswer: String = "",
    val explanationBn: String = ""
)

@Immutable
data class AdminCourseLessonDetail(
    val id: String? = null,
    val courseId: String = "",
    val dayNumber: Int = 1,
    val orderInDay: Int = 1,
    val title: String = "",
    val summary: String = "",
    val textContent: String = "",
    val estimatedMinutes: Int = 15,
    val isFreePreview: Boolean = false,
    val isPublished: Boolean = false,
    val grammarTopic: AdminCourseGrammarTopic = AdminCourseGrammarTopic(),
    val vocabularyItems: List<AdminCourseVocabItem> = emptyList(),
    val quizQuestions: List<AdminCourseQuizQuestion> = emptyList(),
    val attachments: List<AdminCourseAttachment> = emptyList()
)

@Immutable
data class AdminCourseDetail(
    val course: AdminCourseSummary,
    val lessons: List<AdminCourseLessonSummary> = emptyList(),
    val createdCount: Int = 0
)

object AdminCoursesApi {

    suspend fun listCourses(search: String = ""): Result<List<AdminCourseSummary>> = safeCall {
        val q = if (search.isNotBlank()) "?search=${URLEncoder.encode(search.trim(), "UTF-8")}" else ""
        val data = requestJson("GET", "/api/v1/admin/courses$q")
        val arr = data.optJSONArray("items") ?: JSONArray()
        List(arr.length()) { i -> parseCourseSummary(arr.getJSONObject(i)) }
    }

    suspend fun createCourse(
        title: String,
        subtitle: String,
        description: String,
        level: String,
        durationDays: Int,
        coverImageUrl: String?,
        isPremium: Boolean,
        isPublished: Boolean
    ): Result<AdminCourseSummary> = safeCall {
        val body = JSONObject()
            .put("title", title.trim())
            .put("subtitle", subtitle.trim())
            .put("description", description.trim())
            .put("level", level)
            .put("durationDays", durationDays)
            .put("isPremium", isPremium)
            .put("isPublished", isPublished)
        if (!coverImageUrl.isNullOrBlank()) {
            body.put("coverImageUrl", coverImageUrl.trim())
        }
        val data = requestJson("POST", "/api/v1/admin/courses", body)
        parseCourseSummary(data.getJSONObject("course"))
    }

    suspend fun updateCourse(
        courseId: String,
        title: String? = null,
        subtitle: String? = null,
        description: String? = null,
        level: String? = null,
        durationDays: Int? = null,
        coverImageUrl: String? = null,
        clearCoverImage: Boolean = false,
        isPremium: Boolean? = null,
        isPublished: Boolean? = null
    ): Result<AdminCourseDetail> = safeCall {
        val body = JSONObject().apply {
            title?.let { put("title", it.trim()) }
            subtitle?.let { put("subtitle", it.trim()) }
            description?.let { put("description", it.trim()) }
            level?.let { put("level", it) }
            durationDays?.let { put("durationDays", it) }
            if (clearCoverImage) put("coverImageUrl", JSONObject.NULL)
            else if (!coverImageUrl.isNullOrBlank()) put("coverImageUrl", coverImageUrl.trim())
            isPremium?.let { put("isPremium", it) }
            isPublished?.let { put("isPublished", it) }
        }
        val data = requestJson("PATCH", "/api/v1/admin/courses/$courseId", body)
        parseCourseDetail(data)
    }

    suspend fun deleteCourse(courseId: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/v1/admin/courses/$courseId")
        Unit
    }

    suspend fun getCourseDetail(courseId: String): Result<AdminCourseDetail> = safeCall {
        val data = requestJson("GET", "/api/v1/admin/courses/$courseId")
        parseCourseDetail(data)
    }

    suspend fun seed60DaySyllabus(courseId: String): Result<AdminCourseDetail> = safeCall {
        val body = JSONObject().put("action", "seed_60_days")
        val data = requestJson("POST", "/api/v1/admin/courses/$courseId/lessons", body)
        parseCourseDetail(data)
    }

    suspend fun getLessonDetail(courseId: String, lessonId: String): Result<AdminCourseLessonDetail> = safeCall {
        val data = requestJson("GET", "/api/v1/admin/courses/$courseId/lessons/$lessonId")
        parseLessonDetail(data.getJSONObject("lesson"))
    }

    suspend fun saveLesson(lesson: AdminCourseLessonDetail): Result<AdminCourseLessonDetail> = safeCall {
        val body = lessonToJson(lesson)
        val data = if (lesson.id.isNullOrBlank()) {
            requestJson("POST", "/api/v1/admin/courses/${lesson.courseId}/lessons", body)
        } else {
            requestJson("PATCH", "/api/v1/admin/courses/${lesson.courseId}/lessons/${lesson.id}", body)
        }
        parseLessonDetail(data.getJSONObject("lesson"))
    }

    suspend fun toggleLessonPublish(
        courseId: String,
        lessonId: String,
        isPublished: Boolean
    ): Result<AdminCourseLessonDetail> = safeCall {
        val body = JSONObject().put("isPublished", isPublished)
        val data = requestJson("PATCH", "/api/v1/admin/courses/$courseId/lessons/$lessonId", body)
        parseLessonDetail(data.getJSONObject("lesson"))
    }

    suspend fun deleteLesson(courseId: String, lessonId: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/v1/admin/courses/$courseId/lessons/$lessonId")
        Unit
    }

    suspend fun uploadLessonMediaFromUri(
        resolver: ContentResolver,
        uri: Uri,
        kind: String
    ): Result<AdminCourseAttachment> = safeCall {
        val mimeType = resolver.getType(uri) ?: defaultMimeForKind(kind)
        val fileName = resolveDisplayName(resolver, uri) ?: "${kind}_${System.currentTimeMillis()}"
        val bytes = resolver.openInputStream(uri)?.use { it.readBytes() }
            ?: throw IllegalStateException("Could not open selected file.")
        if (bytes.isEmpty()) {
            throw IllegalStateException("Selected file is empty.")
        }

        val form = MultipartBody.Builder().setType(MultipartBody.FORM)
            .addFormDataPart("kind", kind)
            .addFormDataPart(
                "file",
                fileName,
                bytes.toRequestBody(mimeType.toMediaType())
            )
            .build()

        val data = uploadMultipart("/api/v1/admin/courses/upload", form)
        parseAttachment(data)
    }

    private fun resolveDisplayName(resolver: ContentResolver, uri: Uri): String? {
        return runCatching {
            resolver.query(uri, arrayOf(OpenableColumns.DISPLAY_NAME), null, null, null)?.use { cursor ->
                if (cursor.moveToFirst()) {
                    val idx = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME)
                    if (idx >= 0) cursor.getString(idx) else null
                } else null
            }
        }.getOrNull()
    }

    private fun defaultMimeForKind(kind: String): String = when (kind) {
        "pdf" -> "application/pdf"
        "video" -> "video/mp4"
        "image" -> "image/jpeg"
        "audio" -> "audio/mpeg"
        else -> "application/octet-stream"
    }

    private suspend fun uploadMultipart(path: String, multipart: MultipartBody): JSONObject {
        val baseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
        if (baseUrl.isBlank()) {
            throw BackendApiException("Backend URL is not configured.", "CONFIG_MISSING", 500)
        }
        val user = Firebase.auth.currentUser
            ?: throw BackendApiException("Please sign in to continue.", "UNAUTHORIZED", 401)
        var token = user.getIdToken(false).await().token
            ?: throw BackendApiException("Could not verify authentication token.", "UNAUTHORIZED", 401)

        var refreshed = false
        while (true) {
            val req = Request.Builder()
                .url("$baseUrl$path")
                .header("Authorization", "Bearer $token")
                .header("Accept", "application/json")
                .post(multipart)
                .build()

            NetworkClient.admin.newCall(req).execute().use { res ->
                val raw = res.body?.string().orEmpty()
                if (res.code == 401 && !refreshed) {
                    refreshed = true
                    val fresh = runCatching { user.getIdToken(true).await().token }.getOrNull()
                    if (!fresh.isNullOrBlank()) {
                        token = fresh
                        return@use
                    }
                }
                val parsed = runCatching { JSONObject(raw) }.getOrNull()
                if (!res.isSuccessful || parsed?.optBoolean("success", true) == false) {
                    val errObj = parsed?.optJSONObject("error")
                    val msg = errObj?.optString("message")?.takeIf { it.isNotBlank() }
                        ?: parsed?.optString("error")?.takeIf { it.isNotBlank() }
                        ?: "Upload failed (${res.code})"
                    val code = errObj?.optString("code")?.takeIf { it.isNotBlank() }
                    throw BackendApiException(msg, code, res.code)
                }
                if (parsed == null) {
                    throw BackendApiException("Invalid server upload response.", "INVALID_RESPONSE", res.code)
                }
                return parsed.optJSONObject("data") ?: parsed
            }
            delay(60L)
        }
    }

    private fun lessonToJson(lesson: AdminCourseLessonDetail): JSONObject {
        val vocabArr = JSONArray().apply {
            lesson.vocabularyItems
                .filter { it.word.isNotBlank() && it.meaningBn.isNotBlank() }
                .forEach { v ->
                    put(
                        JSONObject()
                            .put("word", v.word.trim())
                            .put("meaningBn", v.meaningBn.trim())
                            .put("pronunciation", v.pronunciation.trim())
                            .put("partOfSpeech", v.partOfSpeech.trim().ifBlank { "noun" })
                            .put("exampleEn", v.exampleEn.trim())
                            .put("exampleBn", v.exampleBn.trim())
                    )
                }
        }

        val grammarExamplesArr = JSONArray().apply {
            lesson.grammarTopic.examples
                .filter { it.en.isNotBlank() }
                .forEach { ex ->
                    put(
                        JSONObject()
                            .put("en", ex.en.trim())
                            .put("bn", ex.bn.trim())
                    )
                }
        }

        val grammarObj = JSONObject()
            .put("title", lesson.grammarTopic.title.trim())
            .put("formula", lesson.grammarTopic.formula.trim())
            .put("explanation", lesson.grammarTopic.explanation.trim())
            .put("examples", grammarExamplesArr)

        val quizArr = JSONArray().apply {
            lesson.quizQuestions
                .filter { it.prompt.isNotBlank() && it.correctAnswer.isNotBlank() }
                .forEach { q ->
                    val opts = JSONArray().apply {
                        q.options.map { it.trim() }.filter { it.isNotBlank() }.forEach { put(it) }
                    }
                    put(
                        JSONObject()
                            .put("questionId", q.questionId)
                            .put("type", q.type)
                            .put("prompt", q.prompt.trim())
                            .put("options", opts)
                            .put("correctAnswer", q.correctAnswer.trim())
                            .put("explanationBn", q.explanationBn.trim())
                    )
                }
        }

        val attsArr = JSONArray().apply {
            lesson.attachments
                .filter { it.url.isNotBlank() }
                .forEach { a ->
                    put(
                        JSONObject()
                            .put("attachmentId", a.attachmentId)
                            .put("type", a.type)
                            .put("title", a.title.trim())
                            .put("url", a.url.trim())
                            .put("publicId", a.publicId ?: JSONObject.NULL)
                            .put("mimeType", a.mimeType)
                            .put("sizeBytes", a.sizeBytes)
                    )
                }
        }

        return JSONObject()
            .put("dayNumber", lesson.dayNumber)
            .put("orderInDay", lesson.orderInDay)
            .put("title", lesson.title.trim())
            .put("summary", lesson.summary.trim())
            .put("textContent", lesson.textContent.trim())
            .put("estimatedMinutes", lesson.estimatedMinutes)
            .put("isFreePreview", lesson.isFreePreview)
            .put("isPublished", lesson.isPublished)
            .put("grammarTopic", grammarObj)
            .put("vocabularyItems", vocabArr)
            .put("quizQuestions", quizArr)
            .put("attachments", attsArr)
    }

    private fun parseCourseSummary(o: JSONObject): AdminCourseSummary =
        AdminCourseSummary(
            id = o.optString("id"),
            title = o.optString("title"),
            slug = o.optString("slug"),
            subtitle = o.optString("subtitle"),
            description = o.optString("description"),
            level = o.optString("level", "beginner"),
            durationDays = o.optInt("durationDays", 60),
            coverImageUrl = o.optStringOrNull("coverImageUrl"),
            isPremium = o.optBoolean("isPremium", false),
            isPublished = o.optBoolean("isPublished", false),
            sortOrder = o.optInt("sortOrder", 0),
            lessonCount = o.optInt("lessonCount", 0),
            publishedLessonCount = o.optInt("publishedLessonCount", 0),
            daysCovered = o.optInt("daysCovered", 0),
            attachmentCount = o.optInt("attachmentCount", 0),
            quizQuestionCount = o.optInt("quizQuestionCount", 0),
            updatedAt = o.optString("updatedAt")
        )

    private fun parseCourseDetail(o: JSONObject): AdminCourseDetail {
        val course = parseCourseSummary(o.getJSONObject("course"))
        val lessonsArr = o.optJSONArray("lessons") ?: JSONArray()
        return AdminCourseDetail(
            course = course,
            lessons = List(lessonsArr.length()) { i -> parseLessonSummary(lessonsArr.getJSONObject(i)) },
            createdCount = o.optInt("createdCount", 0)
        )
    }

    private fun parseLessonSummary(o: JSONObject): AdminCourseLessonSummary =
        AdminCourseLessonSummary(
            id = o.optString("id"),
            courseId = o.optString("courseId"),
            dayNumber = o.optInt("dayNumber", 1),
            orderInDay = o.optInt("orderInDay", 1),
            title = o.optString("title"),
            summary = o.optString("summary"),
            estimatedMinutes = o.optInt("estimatedMinutes", 15),
            isFreePreview = o.optBoolean("isFreePreview", false),
            isPublished = o.optBoolean("isPublished", false),
            hasTextContent = o.optBoolean("hasTextContent", false),
            hasGrammar = o.optBoolean("hasGrammar", false),
            grammarTitle = o.optString("grammarTitle"),
            vocabCount = o.optInt("vocabCount", 0),
            quizCount = o.optInt("quizCount", 0),
            pdfCount = o.optInt("pdfCount", 0),
            videoCount = o.optInt("videoCount", 0),
            imageCount = o.optInt("imageCount", 0),
            audioCount = o.optInt("audioCount", 0),
            linkCount = o.optInt("linkCount", 0),
            attachmentsCount = o.optInt("attachmentsCount", 0),
            updatedAt = o.optString("updatedAt")
        )

    private fun parseLessonDetail(o: JSONObject): AdminCourseLessonDetail {
        val gObj = o.optJSONObject("grammarTopic") ?: JSONObject()
        val gExArr = gObj.optJSONArray("examples") ?: JSONArray()
        val vocabArr = o.optJSONArray("vocabularyItems") ?: JSONArray()
        val quizArr = o.optJSONArray("quizQuestions") ?: JSONArray()
        val attArr = o.optJSONArray("attachments") ?: JSONArray()

        return AdminCourseLessonDetail(
            id = o.optStringOrNull("id"),
            courseId = o.optString("courseId"),
            dayNumber = o.optInt("dayNumber", 1),
            orderInDay = o.optInt("orderInDay", 1),
            title = o.optString("title"),
            summary = o.optString("summary"),
            textContent = o.optString("textContent"),
            estimatedMinutes = o.optInt("estimatedMinutes", 15),
            isFreePreview = o.optBoolean("isFreePreview", false),
            isPublished = o.optBoolean("isPublished", false),
            grammarTopic = AdminCourseGrammarTopic(
                title = gObj.optString("title"),
                formula = gObj.optString("formula"),
                explanation = gObj.optString("explanation"),
                examples = List(gExArr.length()) { i ->
                    val ex = gExArr.getJSONObject(i)
                    AdminCourseGrammarExample(en = ex.optString("en"), bn = ex.optString("bn"))
                }
            ),
            vocabularyItems = List(vocabArr.length()) { i ->
                val v = vocabArr.getJSONObject(i)
                AdminCourseVocabItem(
                    word = v.optString("word"),
                    meaningBn = v.optString("meaningBn"),
                    pronunciation = v.optString("pronunciation"),
                    partOfSpeech = v.optString("partOfSpeech", "noun"),
                    exampleEn = v.optString("exampleEn"),
                    exampleBn = v.optString("exampleBn")
                )
            },
            quizQuestions = List(quizArr.length()) { i ->
                val q = quizArr.getJSONObject(i)
                val optsArr = q.optJSONArray("options") ?: JSONArray()
                AdminCourseQuizQuestion(
                    questionId = q.optString("questionId").ifBlank { UUID.randomUUID().toString().take(12) },
                    type = q.optString("type", "mcq"),
                    prompt = q.optString("prompt"),
                    options = List(optsArr.length()) { j -> optsArr.optString(j) },
                    correctAnswer = q.optString("correctAnswer"),
                    explanationBn = q.optString("explanationBn")
                )
            },
            attachments = List(attArr.length()) { i -> parseAttachment(attArr.getJSONObject(i)) }
        )
    }

    private fun parseAttachment(a: JSONObject): AdminCourseAttachment =
        AdminCourseAttachment(
            attachmentId = a.optString("attachmentId").ifBlank { UUID.randomUUID().toString().take(12) },
            type = a.optString("type", "link"),
            title = a.optString("title"),
            url = a.optString("url"),
            publicId = a.optStringOrNull("publicId"),
            mimeType = a.optString("mimeType"),
            sizeBytes = a.optLong("sizeBytes", 0L)
        )

    private suspend inline fun <T> safeCall(crossinline block: suspend () -> T): Result<T> =
        withContext(Dispatchers.IO) {
            try {
                Result.success(block())
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                Result.failure(e.sanitizeForBackendFailure())
            }
        }

    private suspend fun requestJson(
        method: String,
        path: String,
        body: JSONObject? = null
    ): JSONObject = NetworkClient.executeAuthorizedJson(
        method = method,
        path = path,
        body = body,
        client = NetworkClient.admin,
        notFoundHint = "Course Management API not found on server (404). Deploy latest backend."
    )

    private fun JSONObject.optStringOrNull(key: String): String? {
        if (isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() && it != "null" }
    }
}
