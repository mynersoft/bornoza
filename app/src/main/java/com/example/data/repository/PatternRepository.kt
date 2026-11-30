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
    val audioTotal: Int,
    val audioReady: Int,
    val titleAudioUrl: String?,
    val meaningAudioUrl: String?,
    val isCompleted: Boolean = false
)

data class PatternExample(
    val id: String,
    val en: String,
    val bn: String,
    val enAudioUrl: String?,
    val bnAudioUrl: String?
)

data class PatternDetail(
    val id: String,
    val title: String,
    val meaning: String,
    val categoryName: String = "All",
    val explanation: String,
    val isPremium: Boolean,
    val order: Int,
    val titleAudioUrl: String?,
    val meaningAudioUrl: String?,
    val examples: List<PatternExample>,
    val isCompleted: Boolean = false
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

    suspend fun fetchPatterns(forceRefresh: Boolean = false): Result<List<PatternSummary>> = withContext(Dispatchers.IO) {
        val uid = currentUid()
        val localDao = dao()
        try {
            if (!forceRefresh) {
                getCachedPatterns()?.let { return@withContext Result.success(it) }
                if (localDao != null) {
                    val roomRows = localDao.getAllPatterns(uid)
                    if (roomRows.isNotEmpty() && !shouldRefreshPatterns(roomRows.maxOf { it.updatedAtMs })) {
                        val mapped = roomRows.map { it.toSummaryDomain() }
                        putCachedPatterns(mapped)
                        return@withContext Result.success(mapped)
                    }
                }
            }

            val raw = NetworkClient.executePublicGetText("/api/v1/patterns")
            val arr = JSONArray(raw)
            val existingMap = localDao?.getAllPatterns(uid)?.associateBy { it.id }.orEmpty()
            val list = List(arr.length()) { i ->
                val o = arr.getJSONObject(i)
                val id = o.optString("id").ifBlank { o.optString("_id") }
                PatternSummary(
                    id = id,
                    title = o.optString("title"),
                    meaning = o.optString("meaning"),
                    categoryName = o.optString("categoryName").trim().ifBlank { "All" },
                    isPremium = o.optBoolean("isPremium", false),
                    order = o.optInt("order", i),
                    sentenceCount = o.optInt("sentenceCount", 0),
                    audioTotal = o.optInt("audioTotal", 0),
                    audioReady = o.optInt("audioReady", 0),
                    titleAudioUrl = o.optStringOrNull("titleAudioUrl"),
                    meaningAudioUrl = o.optStringOrNull("meaningAudioUrl"),
                    isCompleted = existingMap[id]?.isCompleted ?: false
                )
            }
            if (localDao != null && list.isNotEmpty()) {
                val now = System.currentTimeMillis()
                localDao.upsertPatterns(list.map { it.toEntity(uid, existingMap[it.id], now) })
            }
            putCachedPatterns(list)
            Result.success(list)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val cachedRoom = localDao?.getAllPatterns(uid)?.map { it.toSummaryDomain() }.orEmpty()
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
                    if (roomEntity != null && roomEntity.hasFullDetail && !shouldRefreshPatterns(roomEntity.updatedAtMs)) {
                        val mapped = roomEntity.toDetailDomain()
                        putCachedDetail(patternId, mapped)
                        return@withContext Result.success(mapped)
                    }
                }
            }

            val raw = NetworkClient.executePublicGetText("/api/v1/patterns/$patternId")
            val o = JSONObject(raw)
            val exArray = o.optJSONArray("examples") ?: JSONArray()
            val examples = List(exArray.length()) { i ->
                val ex = exArray.getJSONObject(i)
                PatternExample(
                    id = ex.optString("id").ifBlank { ex.optString("_id", "$i") },
                    en = ex.optString("en"),
                    bn = ex.optString("bn"),
                    enAudioUrl = ex.optJSONObject("enAudio")?.optStringOrNull("url"),
                    bnAudioUrl = ex.optJSONObject("bnAudio")?.optStringOrNull("url")
                )
            }
            val resolvedId = o.optString("id").ifBlank { o.optString("_id", patternId) }
            val existing = localDao?.getPatternById(uid, resolvedId)
            val detail = PatternDetail(
                id = resolvedId,
                title = o.optString("title"),
                meaning = o.optString("meaning"),
                categoryName = o.optString("categoryName").trim().ifBlank { "All" },
                explanation = o.optStringOrNull("explanation").orEmpty(),
                isPremium = o.optBoolean("isPremium", false),
                order = o.optInt("order", 0),
                titleAudioUrl = o.optJSONObject("titleAudio")?.optStringOrNull("url"),
                meaningAudioUrl = o.optJSONObject("meaningAudio")?.optStringOrNull("url"),
                examples = examples,
                isCompleted = existing?.isCompleted ?: false
            )
            if (localDao != null) {
                localDao.upsertPattern(detail.toEntity(uid, existing, System.currentTimeMillis()))
            }
            putCachedDetail(patternId, detail)
            Result.success(detail)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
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
                if (httpStatus != null && httpStatus in listOf(401, 403, 404)) {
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

    companion object {
        private const val CACHE_TTL_MS = 120_000L
        private val cacheLock = Any()

        private var cachedPatterns: List<PatternSummary>? = null
        private var cachedPatternsAtMs: Long = 0L

        private data class CachedDetailEntry(val detail: PatternDetail, val savedAtMs: Long)

        private val detailCache = object : LinkedHashMap<String, CachedDetailEntry>(32, 0.75f, true) {
            override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CachedDetailEntry>?): Boolean =
                size > 40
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
    }
}
