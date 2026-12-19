package com.example.data.repository

import android.content.Context
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.OfflineCoreProvider
import com.example.data.local.OfflineEntityMappers.toDetailDomain
import com.example.data.local.OfflineEntityMappers.toEntity
import com.example.data.local.OfflineEntityMappers.toSummaryDomain
import com.example.data.local.PendingOperationType
import com.example.data.sync.PatternProgressQueuePayload
import com.example.data.sync.PendingSyncQueue
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

data class PatternSummary(
    val id: String,
    val title: String,
    val meaning: String,
    val categoryName: String = "All",
    val isPremium: Boolean,
    val order: Int,
    val sentenceCount: Int,
    val isCompleted: Boolean = false,
    val level: String = "A1",
    val locked: Boolean = false
)

data class PatternExample(
    val id: String,
    val en: String,
    val bn: String
)

data class PatternDetail(
    val id: String,
    val title: String,
    val meaning: String,
    val categoryName: String = "All",
    val explanation: String,
    val isPremium: Boolean,
    val order: Int,
    val examples: List<PatternExample>,
    val isCompleted: Boolean = false,
    val level: String = "A1"
)

class PatternRepository(
    context: Context? = null,
    private val databaseOverride: CourseOfflineDatabase? = null,
    private val pendingQueueOverride: PendingSyncQueue? = null
) {
    private val appContext: Context? = context?.applicationContext ?: OfflineCoreProvider.getAppContext()

    private fun db(): CourseOfflineDatabase? = databaseOverride ?: OfflineCoreProvider.databaseOrNull(appContext)
    private fun dao() = db()?.sentencePatternDao()
    private fun pendingQueue(): PendingSyncQueue? =
        pendingQueueOverride ?: OfflineCoreProvider.entryPointOrNull(appContext)?.pendingSyncQueue()

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    fun observePatterns(category: String = ""): Flow<List<PatternSummary>> {
        val d = dao() ?: return flowOf(emptyList())
        return d.observePatterns(currentUid(), category).map { list ->
            list.map { it.toSummaryDomain() }
        }
    }

    fun observePatternDetail(patternId: String): Flow<PatternDetail?> {
        val d = dao() ?: return flowOf(null)
        return d.observePatternById(currentUid(), patternId).map { entity ->
            if (entity != null && entity.hasFullDetail) entity.toDetailDomain() else null
        }
    }

    fun getImmediateCachedDetail(patternId: String): PatternDetail? = getCachedDetail(patternId)

    suspend fun fetchPreferredPatternsLevel(): String? = withContext(Dispatchers.IO) {
        try {
            val json = NetworkClient.executeAuthorizedJson("GET", "/api/v1/student/cefr")
            val raw = json.optString("patternsLevel").trim().uppercase()
            when {
                raw == "ALL" -> "ALL"
                raw in setOf("A1", "A2", "B1", "B2", "C1", "C2") -> raw
                else -> null
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (_: Exception) {
            null
        }
    }

    suspend fun fetchPatterns(forceRefresh: Boolean = false): Result<List<PatternSummary>> = withContext(Dispatchers.IO) {
        val uid = currentUid()
        val localDao = dao()
        try {
            if (!forceRefresh) {
                getCachedPatterns()?.let { cached ->
                    if (localDao != null) {
                        val roomRows = localDao.getAllPatterns(uid)
                        roomRows.forEach { row ->
                            if (row.hasFullDetail && getCachedDetail(row.id) == null) {
                                putCachedDetail(row.id, row.toDetailDomain())
                            }
                        }
                    }
                    return@withContext Result.success(cached)
                }
                if (localDao != null) {
                    val roomRows = localDao.getAllPatterns(uid)
                    if (
                        roomRows.isNotEmpty() &&
                        roomRows.all { it.hasFullDetail } &&
                        !shouldRefreshPatterns(roomRows.maxOf { it.updatedAtMs })
                    ) {
                        val mapped = roomRows.map { row ->
                            putCachedDetail(row.id, row.toDetailDomain())
                            row.toSummaryDomain()
                        }
                        putCachedPatterns(mapped)
                        return@withContext Result.success(mapped)
                    }
                }
            }

            val raw = NetworkClient.executeOptionalAuthGetText("/api/v1/patterns")
            val arr = JSONArray(raw)
            val existingMap = localDao?.getAllPatterns(uid)?.associateBy { it.id }.orEmpty()
            val now = System.currentTimeMillis()
            val entitiesToSave = ArrayList<com.example.data.local.SentencePatternEntity>(arr.length())
            val list = List(arr.length()) { i ->
                val o = arr.getJSONObject(i)
                val id = o.optString("id").ifBlank { o.optString("_id") }
                val cat = (o.optStringOrNull("categoryName") ?: o.optStringOrNull("category") ?: "All")
                    .trim()
                    .ifBlank { "All" }
                val level = normalizeCefr(o.optStringOrNull("level"))
                val title = o.optString("title")
                val meaning = o.optString("meaning")
                val isPremium = o.optBoolean("isPremium", false)
                val locked = o.optBoolean("locked", false)
                val order = o.optInt("order", i)
                val existing = existingMap[id]
                val completed = existing?.isCompleted ?: false

                val hasInlineExamples = !locked && o.has("examples") && !o.isNull("examples")
                val explanation = if (locked) "" else o.optStringOrNull("explanation").orEmpty()
                val exArray = if (hasInlineExamples) o.optJSONArray("examples") else null
                val inlineExamples = if (exArray != null) {
                    List(exArray.length()) { exIdx ->
                        val ex = exArray.getJSONObject(exIdx)
                        PatternExample(
                            id = ex.optString("id").ifBlank { ex.optString("_id", "$exIdx") },
                            en = ex.optString("en"),
                            bn = ex.optString("bn")
                        )
                    }
                } else emptyList()

                val summary = PatternSummary(
                    id = id,
                    title = title,
                    meaning = meaning,
                    categoryName = cat,
                    isPremium = isPremium,
                    order = order,
                    sentenceCount = if (exArray != null) inlineExamples.size else o.optInt("sentenceCount", 0),
                    isCompleted = completed,
                    level = level,
                    locked = locked
                )

                if (!locked && (exArray != null || explanation.isNotBlank())) {
                    val detail = PatternDetail(
                        id = id,
                        title = title,
                        meaning = meaning,
                        categoryName = cat,
                        explanation = explanation,
                        isPremium = isPremium,
                        order = order,
                        examples = inlineExamples,
                        isCompleted = completed,
                        level = level
                    )
                    putCachedDetail(id, detail)
                    entitiesToSave.add(detail.toEntity(uid, existing, now))
                } else {
                    if (locked) {
                        clearCachedDetail(id)
                    }
                    entitiesToSave.add(summary.toEntity(uid, existing, now))
                }
                summary
            }
            if (localDao != null && entitiesToSave.isNotEmpty()) {
                localDao.upsertPatterns(entitiesToSave)
            }
            putCachedPatterns(list)
            Result.success(list)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val cachedRoom = localDao?.getAllPatterns(uid)?.map { row ->
                if (row.hasFullDetail) {
                    putCachedDetail(row.id, row.toDetailDomain())
                }
                row.toSummaryDomain()
            }.orEmpty()
            if (cachedRoom.isNotEmpty()) {
                Result.success(cachedRoom)
            } else {
                getCachedPatterns()?.let { Result.success(it) } ?: Result.failure(e.sanitizeForBackendFailure())
            }
        }
    }

    suspend fun fetchPatternDetail(
        patternId: String,
        forceRefresh: Boolean = false
    ): Result<PatternDetail> = withContext(Dispatchers.IO) {
        val uid = currentUid()
        val localDao = dao()
        try {
            if (!forceRefresh) {
                getCachedDetail(patternId)?.let { return@withContext Result.success(it) }
                if (localDao != null) {
                    val roomEntity = localDao.getPatternById(uid, patternId)
                    if (roomEntity != null && roomEntity.hasFullDetail) {
                        val mapped = roomEntity.toDetailDomain()
                        putCachedDetail(patternId, mapped)
                        return@withContext Result.success(mapped)
                    }
                }
            }

            val raw = NetworkClient.executeOptionalAuthGetText("/api/v1/patterns/$patternId")
            val o = JSONObject(raw)
            val exArray = o.optJSONArray("examples") ?: JSONArray()
            val examples = List(exArray.length()) { i ->
                val ex = exArray.getJSONObject(i)
                PatternExample(
                    id = ex.optString("id").ifBlank { ex.optString("_id", "$i") },
                    en = ex.optString("en"),
                    bn = ex.optString("bn")
                )
            }
            val resolvedId = o.optString("id").ifBlank { o.optString("_id", patternId) }
            val existing = localDao?.getPatternById(uid, resolvedId)
            val cat = o.optStringOrNull("categoryName") ?: o.optStringOrNull("category") ?: "All"
            val detail = PatternDetail(
                id = resolvedId,
                title = o.optString("title"),
                meaning = o.optString("meaning"),
                categoryName = cat.trim().ifBlank { "All" },
                explanation = o.optStringOrNull("explanation").orEmpty(),
                isPremium = o.optBoolean("isPremium", false),
                order = o.optInt("order", 0),
                examples = examples,
                isCompleted = existing?.isCompleted ?: false,
                level = normalizeCefr(o.optStringOrNull("level"))
            )
            if (localDao != null) {
                localDao.upsertPattern(detail.toEntity(uid, existing, System.currentTimeMillis()))
            }
            putCachedDetail(patternId, detail)
            Result.success(detail)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val httpStatus = (e as? BackendApiException)?.httpStatus
            if (httpStatus == 401 || httpStatus == 402 || httpStatus == 403) {
                clearCachedDetail(patternId)
                return@withContext Result.failure(e)
            }
            val cachedRoom = localDao?.getPatternById(uid, patternId)
            if (cachedRoom != null && cachedRoom.hasFullDetail) {
                Result.success(cachedRoom.toDetailDomain())
            } else {
                getCachedDetail(patternId)?.let { Result.success(it) } ?: Result.failure(e.sanitizeForBackendFailure())
            }
        }
    }

    suspend fun markPatternCompleted(patternId: String, completed: Boolean = true): Result<Boolean> =
        withContext(Dispatchers.IO) {
            val uid = currentUid()
            val now = System.currentTimeMillis()
            markCachedPatternCompleted(patternId, completed)
            dao()?.markPatternCompleted(
                userId = uid,
                patternId = patternId,
                completed = completed,
                completedAtMs = if (completed) now else null,
                updatedAtMs = now
            )
            try {
                val payload = JSONObject().put("completed", completed)
                NetworkClient.executeAuthorizedJson(
                    method = "POST",
                    path = "/api/v1/patterns/$patternId/progress",
                    body = payload
                )
                Result.success(completed)
            } catch (ce: CancellationException) {
                throw ce
            } catch (e: Exception) {
                val httpStatus = (e as? BackendApiException)?.httpStatus
                if (httpStatus != null && httpStatus in listOf(401, 402, 403, 404)) {
                    Result.failure(e.sanitizeForBackendFailure())
                } else {
                    if (uid != "default" || Firebase.auth.currentUser != null) {
                        pendingQueue()?.enqueueCoalesced(
                            userId = uid,
                            operationType = PendingOperationType.PATTERN_PROGRESS,
                            entityId = patternId,
                            payloadJson = PendingSyncQueue.encodePayload(
                                PatternProgressQueuePayload(patternId = patternId, completed = completed)
                            ),
                            idempotencyKey = "pattern_progress:$uid:$patternId"
                        )
                    }
                    Result.success(completed)
                }
            }
        }

    private fun shouldRefreshPatterns(lastUpdatedMs: Long): Boolean =
        System.currentTimeMillis() - lastUpdatedMs > CACHE_TTL_MS

    private fun JSONObject.optStringOrNull(key: String): String? {
        if (isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() }
    }

    private fun normalizeCefr(raw: String?): String {
        val normalized = raw?.trim()?.uppercase().orEmpty()
        return if (normalized in setOf("A1", "A2", "B1", "B2", "C1", "C2")) normalized else "A1"
    }

    companion object {
        private const val CACHE_TTL_MS = 120_000L
        private val cacheLock = Any()

        private var cachedPatterns: List<PatternSummary>? = null
        private var cachedPatternsAtMs: Long = 0L

        private data class CachedDetailEntry(val detail: PatternDetail, val savedAtMs: Long)

        private val detailCache = object : LinkedHashMap<String, CachedDetailEntry>(32, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CachedDetailEntry>?): Boolean =
                size > 400
        }

        private fun getCachedPatterns(): List<PatternSummary>? = synchronized(cacheLock) {
            val data = cachedPatterns ?: return null
            if (System.currentTimeMillis() - cachedPatternsAtMs > CACHE_TTL_MS) {
                cachedPatterns = null
                return null
            }
            return data
        }

        private fun putCachedPatterns(list: List<PatternSummary>) = synchronized(cacheLock) {
            cachedPatterns = list
            cachedPatternsAtMs = System.currentTimeMillis()
        }

        private fun getCachedDetail(id: String): PatternDetail? = synchronized(cacheLock) {
            val entry = detailCache[id] ?: return null
            if (System.currentTimeMillis() - entry.savedAtMs > CACHE_TTL_MS) {
                detailCache.remove(id)
                return null
            }
            return entry.detail
        }

        private fun putCachedDetail(id: String, detail: PatternDetail) = synchronized(cacheLock) {
            detailCache[id] = CachedDetailEntry(detail, System.currentTimeMillis())
        }

        private fun clearCachedDetail(id: String) = synchronized(cacheLock) {
            detailCache.remove(id)
        }

        private fun markCachedPatternCompleted(id: String, completed: Boolean) = synchronized(cacheLock) {
            cachedPatterns = cachedPatterns?.map { item ->
                if (item.id == id) item.copy(isCompleted = completed) else item
            }
            detailCache[id]?.let { entry ->
                detailCache[id] = entry.copy(detail = entry.detail.copy(isCompleted = completed))
            }
        }
    }
}
