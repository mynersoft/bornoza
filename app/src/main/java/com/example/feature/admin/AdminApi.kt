package com.example.feature.admin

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
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.util.UUID

// ---------- models ----------

data class AdminPatternSummary(
    val id: String,
    val title: String,
    val meaning: String,
    val categoryName: String = "All",
    val level: String = "A1",
    val isPremium: Boolean,
    val order: Int,
    val sentenceCount: Int
)

data class ExampleForm(
    val key: String = UUID.randomUUID().toString(), // only for LazyColumn keys
    val id: String? = null,                          // null = not saved yet
    val en: String = "",
    val bn: String = ""
)

data class PatternForm(
    val id: String? = null,
    val title: String = "",
    val meaning: String = "",
    val categoryName: String = "All",
    val level: String = "A1",
    val explanation: String = "",
    val isPremium: Boolean = false,
    val order: String = "0",
    val examples: List<ExampleForm> = listOf(ExampleForm())
)

data class PatternCsvImportSummary(
    val totalRows: Int = 0,
    val inserted: Int = 0,
    val duplicates: Int = 0,
    val errors: List<String> = emptyList()
)

// ---------- API ----------

object AdminApi {
    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    private suspend fun idToken(forceRefresh: Boolean = false): String {
        val user = Firebase.auth.currentUser
            ?: throw BackendApiException("Not signed in", "UNAUTHORIZED", 401)
        return user.getIdToken(forceRefresh).await().token
            ?: throw BackendApiException("No auth token", "UNAUTHORIZED", 401)
    }

    private suspend fun call(path: String, method: String, body: RequestBody? = null): String {
        val baseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
        if (baseUrl.isBlank()) {
            throw BackendApiException("Backend URL is not configured yet.", "CONFIG_MISSING", 500)
        }
        val upperMethod = method.uppercase()
        var token = idToken(false)
        var refreshed = false
        var attempt = 0
        val maxAttempts = if (upperMethod == "GET") 2 else 1

        return withContext(Dispatchers.IO) {
            while (true) {
                attempt += 1
                val request = Request.Builder()
                    .url("$baseUrl/api/v1/$path")
                    .header("Authorization", "Bearer $token")
                    .header("Accept", "application/json")
                    .method(upperMethod, body)
                    .build()

                try {
                    NetworkClient.admin.newCall(request).execute().use { res ->
                        val text = res.body?.string().orEmpty()
                        if (res.code == 401 && !refreshed) {
                            refreshed = true
                            val next = runCatching { idToken(true) }.getOrNull()
                            if (!next.isNullOrBlank()) {
                                token = next
                                attempt -= 1
                                return@use
                            }
                        }
                        if (upperMethod == "GET" && res.code in setOf(408, 502, 503, 504) && attempt < maxAttempts) {
                            delay(180L)
                            return@use
                        }
                        if (!res.isSuccessful) {
                            val jsonErr = runCatching { JSONObject(text) }.getOrNull()
                            val code = jsonErr?.optJSONObject("error")?.optString("code")?.takeIf { it.isNotBlank() }
                                ?: jsonErr?.optString("code")?.takeIf { it.isNotBlank() }
                            val msg = jsonErr?.optJSONObject("error")?.optString("message")?.takeIf { it.isNotBlank() }
                                ?: jsonErr?.optString("error")?.takeIf { it.isNotBlank() }
                                .orEmpty()
                            val fallback = when (res.code) {
                                401, 403 -> "Unauthorized (${res.code}): Ensure your backend is updated and your account has admin access."
                                else -> "Error ${res.code}"
                            }
                            throw BackendApiException(
                                if (msg.isNotBlank() && res.code != 401 && res.code != 403) msg else fallback,
                                code,
                                res.code
                            ).sanitizeForBackendFailure()
                        }
                        return@withContext text
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: IOException) {
                    if (e is BackendApiException) throw e
                    if (upperMethod == "GET" && attempt < maxAttempts) {
                        delay(180L)
                        continue
                    }
                    throw e.sanitizeForBackendFailure()
                }
            }
            @Suppress("UNREACHABLE_CODE")
            ""
        }
    }

    private fun json(o: JSONObject) = o.toString().toRequestBody(JSON_TYPE)

    // ----- admin check -----
    suspend fun isAdmin(): Boolean = runCatching {
        JSONObject(call("admin/me", "GET")).optBoolean("admin", false)
    }.getOrDefault(false)

    private fun normalizeCefr(raw: String?): String {
        val value = raw?.trim()?.uppercase().orEmpty()
        return if (value in setOf("A1", "A2", "B1", "B2", "C1", "C2")) value else "A1"
    }

    // ----- patterns -----
    suspend fun listPatterns(): List<AdminPatternSummary> {
        val arr = JSONArray(call("patterns", "GET"))
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            AdminPatternSummary(
                id = o.getString("id"),
                title = o.optString("title"),
                meaning = o.optString("meaning"),
                categoryName = o.optString("categoryName").trim().ifBlank { "All" },
                level = normalizeCefr(o.optString("level")),
                isPremium = o.optBoolean("isPremium"),
                order = o.optInt("order"),
                sentenceCount = o.optInt("sentenceCount")
            )
        }
    }

    suspend fun getPattern(id: String): PatternForm {
        val o = JSONObject(call("patterns/$id", "GET"))
        val ex = o.optJSONArray("examples") ?: JSONArray()
        return PatternForm(
            id = o.optString("id").ifBlank { o.getString("_id") },
            title = o.optString("title"),
            meaning = o.optString("meaning"),
            categoryName = o.optString("categoryName").trim().ifBlank { "All" },
            level = normalizeCefr(o.optString("level")),
            explanation = if (o.isNull("explanation")) "" else o.optString("explanation"),
            isPremium = o.optBoolean("isPremium"),
            order = o.optInt("order").toString(),
            examples = List(ex.length()) { i ->
                val e = ex.getJSONObject(i)
                ExampleForm(
                    id = e.optString("id").ifBlank { e.optString("_id").ifBlank { null } },
                    en = e.optString("en"),
                    bn = e.optString("bn")
                )
            }
        )
    }

    /** Creates or updates. Returns the pattern id. */
    suspend fun savePattern(form: PatternForm): String {
        val examples = JSONArray()
        form.examples
            .filter { it.en.isNotBlank() && it.bn.isNotBlank() }
            .forEach {
                examples.put(JSONObject().apply {
                    it.id?.let { id -> put("id", id) }
                    put("en", it.en.trim())
                    put("bn", it.bn.trim())
                })
            }
        val body = JSONObject().apply {
            put("title", form.title.trim())
            put("meaning", form.meaning.trim())
            put("categoryName", form.categoryName.trim().ifBlank { "All" })
            put("level", normalizeCefr(form.level))
            put("explanation", form.explanation)
            put("isPremium", form.isPremium)
            put("order", form.order.toIntOrNull() ?: 0)
            put("examples", examples)
        }
        return if (form.id == null) {
            val created = JSONObject(call("patterns", "POST", json(body)))
            created.optString("_id").ifBlank { created.getString("id") }
        } else {
            call("patterns/${form.id}", "PUT", json(body))
            form.id
        }
    }

    suspend fun deletePattern(id: String) {
        call("patterns/$id", "DELETE")
    }

    suspend fun importPatternsCsv(
        csvText: String,
        defaultCategoryName: String = "All",
        defaultIsPremium: Boolean = false,
        defaultLevel: String = "A1"
    ): PatternCsvImportSummary {
        val body = JSONObject().apply {
            put("csv", csvText)
            put("defaultCategoryName", defaultCategoryName.trim().ifBlank { "All" })
            put("defaultIsPremium", defaultIsPremium)
            put("defaultLevel", normalizeCefr(defaultLevel))
        }
        val root = JSONObject(call("patterns/import", "POST", json(body)))
        val data = root.optJSONObject("data") ?: root
        val errArr = data.optJSONArray("errors") ?: JSONArray()
        val errors = List(errArr.length()) { i -> errArr.optString(i) }.filter { it.isNotBlank() }
        return PatternCsvImportSummary(
            totalRows = data.optInt("totalRows", 0),
            inserted = data.optInt("inserted", 0),
            duplicates = data.optInt("duplicates", 0),
            errors = errors
        )
    }
}