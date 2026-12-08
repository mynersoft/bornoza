package com.example.data.repository

import android.content.Context
import androidx.paging.ExperimentalPagingApi
import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.PagingData
import androidx.paging.map
import com.example.core.network.ApiJson
import com.example.core.network.NetworkClient
import com.example.core.network.api.ReadingAttemptAnswerInputDto
import com.example.core.network.api.ReadingAttemptRecordDto
import com.example.core.network.api.ReadingSettingsDto
import com.example.core.network.sanitizeForBackendFailure
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.LearningProgressEntity
import com.example.data.local.OfflineCoreProvider
import com.example.data.local.OfflineEntityMappers.toBundleDomain
import com.example.data.local.OfflineEntityMappers.toDomain
import com.example.data.local.OfflineEntityMappers.toEntity
import com.example.data.local.OfflineEntityMappers.toSummaryDomain
import com.example.data.local.PendingOperationType
import com.example.data.local.StoredVocabExample
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.local.VocabularyEntity
import com.example.data.paging.ReadingRemoteMediator
import com.example.data.sync.PendingSyncQueue
import com.example.data.sync.ReadingAttemptQueuePayload
import com.example.data.sync.ReadingProgressQueuePayload
import com.example.data.sync.ReadingSaveWordQueuePayload
import com.example.domain.model.PaginatedReadingPassages
import com.example.domain.model.ReadingAttemptAnswerResult
import com.example.domain.model.ReadingAttemptRecord
import com.example.domain.model.ReadingCategory
import com.example.domain.model.ReadingCsvImportSummary
import com.example.domain.model.ReadingDashboardData
import com.example.domain.model.ReadingDashboardStats
import com.example.domain.model.ReadingPassageBundle
import com.example.domain.model.ReadingPassageDetail
import com.example.domain.model.ReadingPassageSummary
import com.example.domain.model.ReadingQuestion
import com.example.domain.model.ReadingQuestionType
import com.example.domain.model.ReadingSaveWordResult
import com.example.domain.model.ReadingSentence
import com.example.domain.model.ReadingSettings
import com.example.domain.model.ReadingUserProgress
import com.example.domain.model.ReadingVocabItem
import com.example.domain.model.ReadingWeeklyDay
import com.example.domain.model.ReadingWordLookup
import com.example.domain.model.TextMatchingSummary
import com.example.feature.reading.ReadingSentenceSplitter
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import kotlinx.serialization.encodeToString
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.UUID
import kotlin.math.roundToInt

class ReadingRepository(
    context: Context? = null,
    private val databaseOverride: CourseOfflineDatabase? = null,
    private val pendingQueueOverride: PendingSyncQueue? = null,
    private val syncPrefsOverride: SyncPreferencesDataStore? = null
) {
    private val appContext: Context? = context?.applicationContext ?: OfflineCoreProvider.getAppContext()

    private fun db(): CourseOfflineDatabase? = databaseOverride ?: OfflineCoreProvider.databaseOrNull(appContext)
    private fun readingDao() = db()?.readingDao()
    private fun vocabDao() = db()?.vocabularyDao()
    private fun progressDao() = db()?.learningProgressDao()
    private fun pendingQueue(): PendingSyncQueue? =
        pendingQueueOverride ?: OfflineCoreProvider.entryPointOrNull(appContext)?.pendingSyncQueue()
    private fun syncPrefs(): SyncPreferencesDataStore? =
        syncPrefsOverride ?: OfflineCoreProvider.syncPrefsOrNull(appContext)

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    fun observePassages(
        level: String = "",
        categoryId: String = "",
        search: String = ""
    ): Flow<List<ReadingPassageSummary>> {
        val dao = readingDao() ?: return flowOf(emptyList())
        return dao.observePassages(currentUid(), level, categoryId, search).map { list ->
            list.map { it.toSummaryDomain() }
        }
    }

    fun observePassageBundle(passageId: String): Flow<ReadingPassageBundle?> {
        val dao = readingDao() ?: return flowOf(null)
        return dao.observePassageById(currentUid(), passageId).map { entity ->
            if (entity != null && (entity.hasFullDetail || entity.englishText.isNotBlank())) {
                entity.toBundleDomain()
            } else null
        }
    }

    fun observePendingSyncCount(userId: String = currentUid()): Flow<Int> =
        pendingQueue()?.observePendingCount(userId) ?: flowOf(0)

    @OptIn(ExperimentalPagingApi::class)
    fun pagingPassages(
        level: String = "ALL",
        categoryId: String = "",
        search: String = ""
    ): Flow<PagingData<ReadingPassageSummary>> {
        val database = db() ?: return flowOf(PagingData.empty())
        val uid = currentUid()
        val api = OfflineCoreProvider.entryPointOrNull(appContext)?.readingApi()
        val mediator = api?.let {
            ReadingRemoteMediator(
                userId = uid,
                level = level,
                categoryId = categoryId,
                search = search,
                database = database,
                readingApi = it
            )
        }
        return Pager(
            config = PagingConfig(pageSize = 15, enablePlaceholders = false, prefetchDistance = 4),
            remoteMediator = mediator,
            pagingSourceFactory = {
                database.readingDao().pagingPassages(
                    userId = uid,
                    level = level,
                    categoryId = categoryId,
                    search = search
                )
            }
        ).flow.map { paging -> paging.map { it.toSummaryDomain() } }
    }

    suspend fun fetchDashboard(forceRefresh: Boolean = false): Result<ReadingDashboardData> = safeCall {
        val uid = currentUid()
        if (!forceRefresh) {
            getCachedDashboard(uid)?.let { return@safeCall it }
        }
        try {
            val data = requestJson("GET", "/api/v1/reading/dashboard")
            val dashboard = parseDashboard(data)
            putCachedDashboard(uid, dashboard)
            val nowMs = System.currentTimeMillis()
            progressDao()?.upsert(
                LearningProgressEntity(
                    userId = uid,
                    progressKey = KEY_ROOM_DASHBOARD,
                    moduleType = "reading",
                    entityId = KEY_ROOM_DASHBOARD,
                    status = "active",
                    progressPercent = 0,
                    payloadJson = data.toString(),
                    syncState = SyncStatus.SYNCED,
                    updatedAtMs = nowMs
                )
            )
            progressDao()?.upsert(
                LearningProgressEntity(
                    userId = uid,
                    progressKey = KEY_ROOM_SETTINGS,
                    moduleType = "reading",
                    entityId = KEY_ROOM_SETTINGS,
                    status = "active",
                    progressPercent = 0,
                    payloadJson = ApiJson.instance.encodeToString(dashboard.settings.toDto()),
                    syncState = SyncStatus.SYNCED,
                    updatedAtMs = nowMs
                )
            )
            val summaries = (listOfNotNull(dashboard.continueReading) + dashboard.recent + dashboard.recommended)
                .filter { it.id.isNotBlank() }
                .distinctBy { it.id }
            persistPassageSummaries(uid, summaries, nowMs)
            syncPrefs()?.markModuleSynced(SyncPreferencesDataStore.MODULE_READING, nowMs)
            dashboard
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                getCachedDashboardSuspend(uid)?.let { return@safeCall it }
            }
            throw e
        }
    }

    suspend fun getCachedDashboardSuspend(uid: String = currentUid()): ReadingDashboardData? =
        withContext(Dispatchers.IO) {
            getCachedDashboard(uid)?.let { return@withContext it }
            val storedJson = progressDao()?.getByKey(uid, KEY_ROOM_DASHBOARD)?.payloadJson
            if (!storedJson.isNullOrBlank()) {
                runCatching { parseDashboard(JSONObject(storedJson)) }.getOrNull()?.let { dash ->
                    putCachedDashboard(uid, dash)
                    return@withContext dash
                }
            }
            val cachedPassages = readingDao()?.getPassagesPage(uid, "ALL", "", "", 20, 0)
                ?.map { it.toSummaryDomain() }
                .orEmpty()
            if (cachedPassages.isNotEmpty()) {
                val completedCount = cachedPassages.count { it.status == "completed" }
                val inProgress = cachedPassages.firstOrNull { it.status == "in_progress" } ?: cachedPassages.firstOrNull()
                return@withContext ReadingDashboardData(
                    stats = ReadingDashboardStats(
                        completedPassagesCount = completedCount,
                        totalPublishedPassages = cachedPassages.size
                    ),
                    continueReading = inProgress,
                    recent = cachedPassages.take(5),
                    recommended = cachedPassages.take(5)
                )
            }
            null
        }

    private fun parseDashboard(data: JSONObject): ReadingDashboardData {
        val statsObj = data.optJSONObject("stats") ?: JSONObject()
        val weekArr = data.optJSONArray("weeklyActivity") ?: JSONArray()
        val catsArr = data.optJSONArray("categories") ?: JSONArray()

        return ReadingDashboardData(
            stats = ReadingDashboardStats(
                dailyGoalMinutes = statsObj.optInt("dailyGoalMinutes", 15),
                todayMinutes = statsObj.optInt("todayMinutes", 0),
                completedPassagesCount = statsObj.optInt("completedPassagesCount", 0),
                totalPublishedPassages = statsObj.optInt("totalPublishedPassages", 0),
                streakDays = statsObj.optInt("streakDays", 0),
                longestStreak = statsObj.optInt("longestStreak", 0),
                totalReadingMinutes = statsObj.optInt("totalReadingMinutes", 0)
            ),
            continueReading = data.optJSONObject("continueReading")?.let(::parsePassageSummary),
            recent = parsePassageList(data.optJSONArray("recent")),
            recommended = parsePassageList(data.optJSONArray("recommended")),
            history = parseAttemptList(data.optJSONArray("history")),
            weekRangeLabel = data.optString("weekRangeLabel"),
            weeklyActivity = List(weekArr.length()) { i ->
                val w = weekArr.getJSONObject(i)
                ReadingWeeklyDay(
                    date = w.optString("date"),
                    dayNumber = w.optString("dayNumber"),
                    dayShort = w.optString("dayShort"),
                    isToday = w.optBoolean("isToday", false),
                    minutes = w.optInt("minutes", 0),
                    completedCount = w.optInt("completedCount", 0),
                    isActive = w.optBoolean("isActive", false)
                )
            },
            categories = parseCategoryList(catsArr),
            settings = parseSettings(data.optJSONObject("settings"))
        )
    }

    suspend fun fetchPassages(
        page: Int = 1,
        limit: Int = 15,
        level: String = "ALL",
        categoryId: String = "",
        search: String = ""
    ): Result<PaginatedReadingPassages> = safeCall {
        val uid = currentUid()
        try {
            val q = buildString {
                append("?page=").append(page)
                append("&limit=").append(limit)
                if (level.isNotBlank() && level != "ALL") append("&level=").append(urlEnc(level))
                if (categoryId.isNotBlank()) append("&categoryId=").append(urlEnc(categoryId))
                if (search.isNotBlank()) append("&search=").append(urlEnc(search))
            }
            val data = requestJson("GET", "/api/v1/reading/passages$q")
            val items = parsePassageList(data.optJSONArray("items"))
            persistPassageSummaries(uid, items, System.currentTimeMillis())
            PaginatedReadingPassages(
                items = items,
                page = data.optInt("page", page),
                limit = data.optInt("limit", limit),
                total = data.optInt("total", 0),
                totalPages = data.optInt("totalPages", 1)
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            val dao = readingDao()
            if (!isAuthOrMissingFailure(e) && dao != null && dao.countPassages(uid, "ALL", "", "") > 0) {
                val offset = ((page - 1).coerceAtLeast(0)) * limit
                val rows = dao.getPassagesPage(uid, level, categoryId, search, limit, offset)
                val total = dao.countPassages(uid, level, categoryId, search)
                val totalPages = ((total + limit - 1) / limit).coerceAtLeast(1)
                return@safeCall PaginatedReadingPassages(
                    items = rows.map { it.toSummaryDomain() },
                    page = page,
                    limit = limit,
                    total = total,
                    totalPages = totalPages
                )
            }
            throw e
        }
    }

    suspend fun fetchPassageDetail(passageId: String): Result<ReadingPassageBundle> = safeCall {
        val uid = currentUid()
        try {
            val data = requestJson("GET", "/api/v1/reading/passages/$passageId")
            val bundle = parsePassageBundle(data)
            val dao = readingDao()
            if (dao != null) {
                val existing = dao.getPassageById(uid, bundle.passage.summary.id)
                dao.upsertPassage(bundle.toEntity(uid, existing, System.currentTimeMillis()))
            }
            bundle
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                val cached = readingDao()?.getPassageById(uid, passageId)
                if (cached != null && (cached.hasFullDetail || cached.englishText.isNotBlank())) {
                    return@safeCall cached.toBundleDomain()
                }
            }
            throw e
        }
    }

    suspend fun saveProgress(
        passageId: String,
        lastSentenceIndex: Int,
        lastSentenceId: String,
        readSentenceIds: List<String>,
        elapsedDeltaSeconds: Int,
        clientSequence: Int,
        markCompleted: Boolean
    ): Result<ReadingUserProgress> = safeCall {
        val uid = currentUid()
        val nowMs = System.currentTimeMillis()
        val dao = readingDao()
        val existing = dao?.getPassageById(uid, passageId)
        val totalSentences = (existing?.sentenceCount ?: readSentenceIds.size).coerceAtLeast(1)
        val computedPct = if (markCompleted) {
            100
        } else {
            ((readSentenceIds.size.toFloat() / totalSentences.toFloat()) * 100f)
                .roundToInt()
                .coerceIn(existing?.progressPercent ?: 0, 100)
        }
        val computedStatus = when {
            markCompleted || existing?.status == "completed" -> "completed"
            readSentenceIds.isNotEmpty() || elapsedDeltaSeconds > 0 -> "in_progress"
            else -> existing?.status ?: "not_started"
        }
        val optimistic = ReadingUserProgress(
            status = computedStatus,
            lastSentenceIndex = lastSentenceIndex,
            lastSentenceId = lastSentenceId,
            readSentenceIds = readSentenceIds,
            progressPercent = computedPct,
            totalSeconds = (existing?.totalSeconds ?: 0) + elapsedDeltaSeconds.coerceAtLeast(0)
        )
        if (existing != null) {
            dao.upsertPassage(
                existing.copy(
                    status = optimistic.status,
                    lastSentenceIndex = optimistic.lastSentenceIndex,
                    lastSentenceId = optimistic.lastSentenceId,
                    readSentenceIdsJson = ApiJson.instance.encodeToString(optimistic.readSentenceIds),
                    progressPercent = optimistic.progressPercent,
                    totalSeconds = optimistic.totalSeconds,
                    updatedAtMs = nowMs
                )
            )
        }

        val payload = JSONObject()
            .put("lastSentenceIndex", lastSentenceIndex)
            .put("lastSentenceId", lastSentenceId)
            .put("readSentenceIds", JSONArray(readSentenceIds))
            .put("elapsedDeltaSeconds", elapsedDeltaSeconds)
            .put("clientSequence", clientSequence)
            .put("markCompleted", markCompleted)

        try {
            val data = requestJson("POST", "/api/v1/reading/passages/$passageId/progress", payload)
            invalidateDashboardCache()
            val remote = parseUserProgress(data)
            if (existing != null) {
                dao.upsertPassage(
                    existing.copy(
                        status = remote.status,
                        lastSentenceIndex = remote.lastSentenceIndex,
                        lastSentenceId = remote.lastSentenceId,
                        readSentenceIdsJson = ApiJson.instance.encodeToString(remote.readSentenceIds),
                        progressPercent = remote.progressPercent,
                        totalSeconds = remote.totalSeconds,
                        updatedAtMs = System.currentTimeMillis()
                    )
                )
            }
            remote
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.READING_PROGRESS,
                entityId = passageId,
                payloadJson = PendingSyncQueue.encodePayload(
                    ReadingProgressQueuePayload(
                        passageId = passageId,
                        lastSentenceIndex = lastSentenceIndex,
                        lastSentenceId = lastSentenceId,
                        readSentenceIds = readSentenceIds,
                        elapsedDeltaSeconds = elapsedDeltaSeconds,
                        clientSequence = clientSequence,
                        markCompleted = markCompleted
                    )
                ),
                idempotencyKey = "reading_progress:$uid:$passageId"
            )
            invalidateDashboardCache()
            optimistic
        }
    }

    suspend fun submitComprehensionAttempt(
        passageId: String,
        answers: Map<String, String>
    ): Result<ReadingAttemptRecord> = safeCall {
        val uid = currentUid()
        val arr = JSONArray()
        answers.forEach { (qid, ans) ->
            arr.put(JSONObject().put("questionId", qid).put("answer", ans))
        }
        val payload = JSONObject()
            .put("mode", "comprehension")
            .put("answers", arr)
        try {
            val data = requestJson("POST", "/api/v1/reading/passages/$passageId/attempt", payload)
            invalidateDashboardCache()
            val attempt = parseAttempt(data.getJSONObject("attempt"))
            saveAttemptToRoom(uid, passageId, attempt)
            attempt
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val attempt = gradeComprehensionOffline(uid, passageId, answers)
            saveAttemptToRoom(uid, passageId, attempt)
            val attemptId = "offline_reading_${UUID.randomUUID()}"
            pendingQueue()?.enqueueAppendOnly(
                userId = uid,
                operationType = PendingOperationType.READING_ATTEMPT,
                entityId = passageId,
                payloadJson = PendingSyncQueue.encodePayload(
                    ReadingAttemptQueuePayload(
                        passageId = passageId,
                        mode = "comprehension",
                        answers = answers.map { (qid, ans) -> ReadingAttemptAnswerInputDto(qid, ans) },
                        clientAttemptId = attemptId
                    )
                ),
                idempotencyKey = "reading_attempt:$attemptId"
            )
            invalidateDashboardCache()
            attempt
        }
    }

    suspend fun submitReadAloudAttempt(
        passageId: String,
        matchedWords: Int,
        missingWords: Int,
        extraWords: Int,
        mismatchedWords: Int
    ): Result<ReadingAttemptRecord> = safeCall {
        val uid = currentUid()
        val payload = JSONObject()
            .put("mode", "read_aloud")
            .put("matchedWords", matchedWords)
            .put("missingWords", missingWords)
            .put("extraWords", extraWords)
            .put("mismatchedWords", mismatchedWords)
        try {
            val data = requestJson("POST", "/api/v1/reading/passages/$passageId/attempt", payload)
            invalidateDashboardCache()
            val attempt = parseAttempt(data.getJSONObject("attempt"))
            saveAttemptToRoom(uid, passageId, attempt)
            attempt
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val totalExpected = (matchedWords + missingWords + mismatchedWords).coerceAtLeast(1)
            val scorePct = ((matchedWords * 100.0) / totalExpected).roundToInt().coerceIn(0, 100)
            val cachedPassage = readingDao()?.getPassageById(uid, passageId)
            val attemptId = "offline_aloud_${UUID.randomUUID()}"
            val localAttempt = ReadingAttemptRecord(
                id = attemptId,
                passageId = passageId,
                passageTitle = cachedPassage?.title.orEmpty(),
                level = cachedPassage?.level ?: "A1",
                mode = "read_aloud",
                scorePercent = scorePct,
                correctCount = matchedWords,
                totalCount = totalExpected,
                textMatchingSummary = TextMatchingSummary(
                    matchedWords = matchedWords,
                    missingWords = missingWords,
                    extraWords = extraWords,
                    mismatchedWords = mismatchedWords
                )
            )
            saveAttemptToRoom(uid, passageId, localAttempt)
            pendingQueue()?.enqueueAppendOnly(
                userId = uid,
                operationType = PendingOperationType.READING_ATTEMPT,
                entityId = passageId,
                payloadJson = PendingSyncQueue.encodePayload(
                    ReadingAttemptQueuePayload(
                        passageId = passageId,
                        mode = "read_aloud",
                        matchedWords = matchedWords,
                        missingWords = missingWords,
                        extraWords = extraWords,
                        mismatchedWords = mismatchedWords,
                        clientAttemptId = attemptId
                    )
                ),
                idempotencyKey = "reading_attempt:$attemptId"
            )
            invalidateDashboardCache()
            localAttempt
        }
    }

    suspend fun lookupWord(word: String, passageId: String?): Result<ReadingWordLookup> = safeCall {
        val cacheKey = "${passageId.orEmpty()}:${word.trim().lowercase()}"
        getCachedWordLookup(cacheKey)?.let { return@safeCall it }

        val candidates = WordLookupCandidates.build(word)
        val primary = candidates.firstOrNull() ?: word.trim()
        val q = buildString {
            append("?word=").append(urlEnc(primary))
            if (!passageId.isNullOrBlank()) append("&passageId=").append(urlEnc(passageId))
        }
        var lastError: Throwable? = null
        val direct = try {
            val data = requestJson("GET", "/api/v1/reading/word-lookup$q")
            ReadingWordLookup(
                word = data.optString("word", primary),
                found = data.optBoolean("found", false),
                meaningBn = data.optStringOrNull("meaningBn"),
                pronunciation = data.optString("pronunciation"),
                partOfSpeech = data.optString("partOfSpeech"),
                example = data.optString("example"),
                existingVocabularyId = data.optStringOrNull("existingVocabularyId"),
                inUserVocabulary = data.optBoolean("inUserVocabulary", false)
            )
        } catch (t: Throwable) {
            if (t is CancellationException) throw t
            lastError = t
            null
        }

        if (direct != null && direct.found && !direct.meaningBn.isNullOrBlank()) {
            putCachedWordLookup(cacheKey, direct)
            return@safeCall direct
        }

        // Fall back to /api/vocabulary/words across exact & primary base candidate.
        val vocabHit = lookupFromVocabularyCatalog(candidates)
        if (vocabHit != null) {
            putCachedWordLookup(cacheKey, vocabHit)
            return@safeCall vocabHit
        }

        // Offline fallback: check cached passage glossary and Room VocabularyDao.
        val offlineHit = lookupWordOffline(candidates, passageId)
        if (offlineHit != null) {
            putCachedWordLookup(cacheKey, offlineHit)
            return@safeCall offlineHit
        }

        if (direct != null) {
            putCachedWordLookup(cacheKey, direct)
            return@safeCall direct
        }
        throw lastError ?: BackendApiException("Could not look up word.", "LOOKUP_FAILED", 500)
    }

    private suspend fun lookupWordOffline(candidates: List<String>, passageId: String?): ReadingWordLookup? {
        val uid = currentUid()
        if (!passageId.isNullOrBlank()) {
            val passageVocab = readingDao()?.getPassageById(uid, passageId)?.toBundleDomain()?.passage?.vocabulary.orEmpty()
            val hit = passageVocab.firstOrNull { item ->
                val norm = item.word.trim().lowercase()
                candidates.any { it == norm }
            }
            if (hit != null && hit.meaningBn.isNotBlank()) {
                val existingVocab = vocabDao()?.findByExactWord(uid, hit.word)
                return ReadingWordLookup(
                    word = hit.word,
                    found = true,
                    meaningBn = hit.meaningBn,
                    pronunciation = hit.pronunciation,
                    partOfSpeech = hit.partOfSpeech,
                    example = hit.example,
                    existingVocabularyId = existingVocab?.id,
                    inUserVocabulary = existingVocab != null
                )
            }
        }
        val vDao = vocabDao() ?: return null
        for (candidate in candidates) {
            val exact = vDao.findByExactWord(uid, candidate)
                ?: vDao.searchByPrefix(uid, candidate).firstOrNull()
            if (exact != null && exact.meaning.isNotBlank()) {
                val domain = exact.toDomain()
                return ReadingWordLookup(
                    word = domain.word,
                    found = true,
                    meaningBn = domain.meaning,
                    pronunciation = domain.pronunciation,
                    partOfSpeech = domain.partOfSpeech,
                    example = domain.examples.firstOrNull()?.en.orEmpty(),
                    existingVocabularyId = domain.id,
                    inUserVocabulary = true
                )
            }
        }
        return null
    }

    private suspend fun lookupFromVocabularyCatalog(candidates: List<String>): ReadingWordLookup? {
        for (candidate in candidates.take(2)) {
            val res = runCatching {
                requestJson("GET", "/api/vocabulary/words?search=${urlEnc(candidate)}&limit=15")
            }.getOrNull() ?: continue
            val items = res.optJSONArray("items") ?: continue
            var bestObj: JSONObject? = null
            for (i in 0 until items.length()) {
                val obj = items.optJSONObject(i) ?: continue
                val w = obj.optString("word").trim().lowercase()
                val meaning = obj.optString("meaning").trim()
                if (meaning.isBlank()) continue
                if (candidates.any { it == w }) {
                    bestObj = obj
                    break
                }
                if (bestObj == null && w.startsWith(candidate)) {
                    bestObj = obj
                }
            }
            if (bestObj != null) {
                val meaning = bestObj.optString("meaning").trim()
                val examples = bestObj.optJSONArray("examples")
                val firstExampleEn = examples?.optJSONObject(0)?.optString("en")?.trim().orEmpty()
                return ReadingWordLookup(
                    word = bestObj.optString("word").ifBlank { candidate },
                    found = meaning.isNotBlank(),
                    meaningBn = meaning.ifBlank { null },
                    pronunciation = bestObj.optString("pronunciation"),
                    partOfSpeech = bestObj.optString("partOfSpeech"),
                    example = firstExampleEn,
                    existingVocabularyId = bestObj.optStringOrNull("id"),
                    inUserVocabulary = !bestObj.isNull("progress") && bestObj.optJSONObject("progress") != null
                )
            }
        }
        return null
    }

    suspend fun saveWordToVocabulary(
        word: String,
        passageId: String?,
        meaningBn: String?,
        pronunciation: String = "",
        partOfSpeech: String = "",
        example: String = "",
        level: String = "A1"
    ): Result<ReadingSaveWordResult> = safeCall {
        val uid = currentUid()
        val payload = JSONObject()
            .put("word", word)
            .put("passageId", passageId ?: "")
            .put("meaningBn", meaningBn ?: "")
            .put("pronunciation", pronunciation)
            .put("partOfSpeech", partOfSpeech)
            .put("example", example)
            .put("level", level)
        try {
            val data = requestJson("POST", "/api/v1/reading/vocabulary/save", payload)
            invalidateWordLookup("${passageId.orEmpty()}:${word.trim().lowercase()}")
            ReadingSaveWordResult(
                saved = data.optBoolean("saved", true),
                alreadyExisted = data.optBoolean("alreadyExisted", false),
                vocabularyId = data.optString("vocabularyId"),
                word = data.optString("word", word)
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val existing = vocabDao()?.findByExactWord(uid, word)
            val tempId = existing?.id ?: "offline_word_${word.trim().lowercase()}_${UUID.randomUUID()}"
            val offlineExamplesJson = buildReadingSavedExamplesJson(
                example = example,
                meaningBn = meaningBn,
                existingExamplesJson = existing?.examplesJson
            )
            vocabDao()?.upsertWords(
                listOf(
                    VocabularyEntity(
                        userId = uid,
                        id = tempId,
                        word = word.trim(),
                        slug = word.trim().lowercase(),
                        meaning = meaningBn.orEmpty(),
                        pronunciation = pronunciation,
                        partOfSpeech = partOfSpeech.ifBlank { "noun" },
                        level = level,
                        categoryName = existing?.categoryName?.ifBlank { "Reading Practice" } ?: "Reading Practice",
                        examplesJson = offlineExamplesJson,
                        status = "learning",
                        isFavorite = true,
                        updatedAtMs = System.currentTimeMillis()
                    )
                )
            )
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.READING_SAVE_WORD,
                entityId = word.trim().lowercase(),
                payloadJson = PendingSyncQueue.encodePayload(
                    ReadingSaveWordQueuePayload(
                        word = word,
                        passageId = passageId.orEmpty(),
                        meaningBn = meaningBn.orEmpty(),
                        pronunciation = pronunciation,
                        partOfSpeech = partOfSpeech,
                        example = example,
                        level = level
                    )
                ),
                idempotencyKey = "reading_save_word:$uid:${word.trim().lowercase()}"
            )
            invalidateWordLookup("${passageId.orEmpty()}:${word.trim().lowercase()}")
            ReadingSaveWordResult(
                saved = true,
                alreadyExisted = existing != null,
                vocabularyId = tempId,
                word = word
            )
        }
    }

    suspend fun fetchSettings(): Result<ReadingSettings> = safeCall {
        val uid = currentUid()
        try {
            val data = requestJson("GET", "/api/v1/reading/settings")
            val settings = parseSettings(data.optJSONObject("settings"))
            progressDao()?.upsert(
                LearningProgressEntity(
                    userId = uid,
                    progressKey = KEY_ROOM_SETTINGS,
                    moduleType = "reading",
                    entityId = KEY_ROOM_SETTINGS,
                    status = "active",
                    progressPercent = 0,
                    payloadJson = ApiJson.instance.encodeToString(settings.toDto()),
                    syncState = SyncStatus.SYNCED,
                    updatedAtMs = System.currentTimeMillis()
                )
            )
            settings
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                val cachedJson = progressDao()?.getByKey(uid, KEY_ROOM_SETTINGS)?.payloadJson
                if (!cachedJson.isNullOrBlank()) {
                    runCatching {
                        ApiJson.instance.decodeFromString<ReadingSettingsDto>(cachedJson).toDomain()
                    }.getOrNull()?.let { return@safeCall it }
                }
            }
            throw e
        }
    }

    suspend fun updateSettings(settings: ReadingSettings): Result<ReadingSettings> = safeCall {
        val uid = currentUid()
        val nowMs = System.currentTimeMillis()
        progressDao()?.upsert(
            LearningProgressEntity(
                userId = uid,
                progressKey = KEY_ROOM_SETTINGS,
                moduleType = "reading",
                entityId = KEY_ROOM_SETTINGS,
                status = "active",
                progressPercent = 0,
                payloadJson = ApiJson.instance.encodeToString(settings.toDto()),
                syncState = SyncStatus.SYNCED,
                updatedAtMs = nowMs
            )
        )
        val payload = JSONObject()
            .put("preferredLevel", settings.preferredLevel)
            .put("accent", settings.accent)
            .put("voiceName", settings.voiceName)
            .put("defaultSpeed", settings.defaultSpeed.toDouble())
            .put("showBengali", settings.showBengali)
            .put("dailyGoalMinutes", settings.dailyGoalMinutes)
            .put("reminderEnabled", settings.reminderEnabled)
            .put("reminderTime", settings.reminderTime)
        try {
            val data = requestJson("PUT", "/api/v1/reading/settings", payload)
            invalidateDashboardCache()
            parseSettings(data.optJSONObject("settings"))
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.READING_SETTINGS_UPDATE,
                entityId = KEY_ROOM_SETTINGS,
                payloadJson = ApiJson.instance.encodeToString(settings.toDto()),
                idempotencyKey = "reading_settings:$uid"
            )
            invalidateDashboardCache()
            settings
        }
    }

    suspend fun updateVoicePreferences(accent: String, voiceName: String): Result<ReadingSettings> = safeCall {
        val uid = currentUid()
        val payload = JSONObject()
            .put("accent", accent)
            .put("voiceName", voiceName)
        try {
            val data = requestJson("PUT", "/api/v1/reading/settings", payload)
            invalidateDashboardCache()
            parseSettings(data.optJSONObject("settings"))
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val existingSettings = progressDao()?.getByKey(uid, KEY_ROOM_SETTINGS)?.payloadJson?.let { raw ->
                runCatching { ApiJson.instance.decodeFromString<ReadingSettingsDto>(raw).toDomain() }.getOrNull()
            } ?: ReadingSettings()
            val updated = existingSettings.copy(accent = accent, voiceName = voiceName)
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.READING_SETTINGS_UPDATE,
                entityId = KEY_ROOM_SETTINGS,
                payloadJson = ApiJson.instance.encodeToString(updated.toDto()),
                idempotencyKey = "reading_settings:$uid"
            )
            updated
        }
    }

    private fun isAuthOrMissingFailure(error: Throwable?): Boolean {
        val http = (error as? BackendApiException)?.httpStatus ?: return false
        return http == 401 || http == 403 || http == 404
    }

    private fun shouldQueueOffline(error: Throwable?): Boolean {
        val http = (error as? BackendApiException)?.httpStatus ?: return true
        return http >= 500 || http == 408 || http == 429
    }

    private suspend fun persistPassageSummaries(
        userId: String,
        summaries: List<ReadingPassageSummary>,
        nowMs: Long
    ) {
        val dao = readingDao() ?: return
        if (summaries.isEmpty()) return
        val entities = summaries.filter { it.id.isNotBlank() }.map { summary ->
            val existing = dao.getPassageById(userId, summary.id)
            summary.toEntity(userId = userId, existing = existing, nowMs = nowMs)
        }
        if (entities.isNotEmpty()) {
            dao.upsertPassages(entities)
        }
    }

    private suspend fun saveAttemptToRoom(userId: String, passageId: String, attempt: ReadingAttemptRecord) {
        val dao = readingDao() ?: return
        val existing = dao.getPassageById(userId, passageId) ?: return
        val currentBundle = existing.toBundleDomain()
        val updatedBundle = currentBundle.copy(attempts = (listOf(attempt) + currentBundle.attempts).distinctBy { it.id })
        dao.upsertPassage(updatedBundle.toEntity(userId, existing, System.currentTimeMillis()))
    }

    private suspend fun gradeComprehensionOffline(
        userId: String,
        passageId: String,
        answers: Map<String, String>
    ): ReadingAttemptRecord {
        val bundle = readingDao()?.getPassageById(userId, passageId)?.toBundleDomain()
        val questions = bundle?.passage?.questions.orEmpty()
        var correct = 0
        val graded = questions.map { q ->
            val userAns = answers[q.questionId].orEmpty()
            val ok = q.correctAnswer.isNotBlank() && userAns.trim().equals(q.correctAnswer.trim(), ignoreCase = true)
            if (ok) correct += 1
            ReadingAttemptAnswerResult(
                questionId = q.questionId,
                userAnswer = userAns,
                isCorrect = ok,
                correctAnswer = q.correctAnswer,
                explanationBn = q.explanationBn
            )
        }
        val total = questions.size.coerceAtLeast(1)
        val pct = ((correct * 100.0) / total).roundToInt().coerceIn(0, 100)
        return ReadingAttemptRecord(
            id = "offline_comp_${UUID.randomUUID()}",
            passageId = passageId,
            passageTitle = bundle?.passage?.summary?.title.orEmpty(),
            level = bundle?.passage?.summary?.level ?: "A1",
            mode = "comprehension",
            scorePercent = pct,
            correctCount = correct,
            totalCount = questions.size,
            answers = graded
        )
    }

    private fun ReadingSettings.toDto(): ReadingSettingsDto = ReadingSettingsDto(
        preferredLevel = preferredLevel,
        accent = accent,
        voiceName = voiceName,
        defaultSpeed = defaultSpeed,
        showBengali = showBengali,
        dailyGoalMinutes = dailyGoalMinutes,
        reminderEnabled = reminderEnabled,
        reminderTime = reminderTime,
        timezone = timezone
    )

    // ---------- ADMIN API ----------

    suspend fun adminFetchCategories(): Result<List<ReadingCategory>> = safeCall {
        val data = requestJson("GET", "/api/v1/admin/reading/categories", useAdminClient = true)
        parseCategoryList(data.optJSONArray("categories"))
    }

    suspend fun adminSaveCategory(
        id: String?,
        name: String,
        description: String,
        isActive: Boolean
    ): Result<ReadingCategory> = safeCall {
        val payload = JSONObject()
            .put("name", name)
            .put("description", description)
            .put("isActive", isActive)
        val data = if (id.isNullOrBlank()) {
            requestJson("POST", "/api/v1/admin/reading/categories", payload, useAdminClient = true)
        } else {
            requestJson("PUT", "/api/v1/admin/reading/categories/$id", payload, useAdminClient = true)
        }
        parseCategory(data.getJSONObject("category"))
    }

    suspend fun adminDeleteCategory(id: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/v1/admin/reading/categories/$id", useAdminClient = true).let { }
    }

    suspend fun adminFetchPassages(
        page: Int = 1,
        level: String = "ALL",
        categoryId: String = "",
        published: String = "all",
        search: String = ""
    ): Result<PaginatedReadingPassages> = safeCall {
        val q = buildString {
            append("?page=").append(page)
            append("&limit=20")
            if (level.isNotBlank() && level != "ALL") append("&level=").append(urlEnc(level))
            if (categoryId.isNotBlank()) append("&categoryId=").append(urlEnc(categoryId))
            if (published != "all") append("&published=").append(urlEnc(published))
            if (search.isNotBlank()) append("&search=").append(urlEnc(search))
        }
        val data = requestJson("GET", "/api/v1/admin/reading/passages$q", useAdminClient = true)
        PaginatedReadingPassages(
            items = parsePassageList(data.optJSONArray("items")),
            page = data.optInt("page", page),
            limit = data.optInt("limit", 20),
            total = data.optInt("total", 0),
            totalPages = data.optInt("totalPages", 1)
        )
    }

    suspend fun adminFetchPassageDetail(id: String): Result<ReadingPassageBundle> = safeCall {
        val data = requestJson("GET", "/api/v1/admin/reading/passages/$id", useAdminClient = true)
        parsePassageBundle(data)
    }

    suspend fun adminSavePassage(
        id: String?,
        detail: ReadingPassageDetail
    ): Result<ReadingPassageBundle> = safeCall {
        val payload = JSONObject()
            .put("title", detail.summary.title)
            .put("level", detail.summary.level)
            .put("categoryId", detail.summary.categoryId)
            .put("englishText", detail.englishText)
            .put("bengaliTranslation", detail.bengaliTranslation)
            .put("estimatedMinutes", detail.summary.estimatedMinutes)
            .put("isPublished", detail.summary.isPublished)
            .put("vocabulary", JSONArray().apply {
                detail.vocabulary.forEach { v ->
                    put(
                        JSONObject()
                            .put("word", v.word)
                            .put("meaningBn", v.meaningBn)
                            .put("pronunciation", v.pronunciation)
                            .put("partOfSpeech", v.partOfSpeech)
                            .put("example", v.example)
                    )
                }
            })
            .put("questions", JSONArray().apply {
                detail.questions.forEach { q ->
                    put(
                        JSONObject()
                            .put("questionId", q.questionId)
                            .put("type", q.type.wire)
                            .put("prompt", q.prompt)
                            .put("options", JSONArray(q.options))
                            .put("correctAnswer", q.correctAnswer)
                            .put("explanationBn", q.explanationBn)
                    )
                }
            })

        if (detail.sentences.isNotEmpty()) {
            payload.put("sentences", JSONArray().apply {
                detail.sentences.forEachIndexed { idx, s ->
                    put(
                        JSONObject()
                            .put("sentenceId", s.sentenceId)
                            .put("order", idx)
                            .put("en", s.en)
                            .put("bn", s.bn)
                    )
                }
            })
        }

        val data = if (id.isNullOrBlank()) {
            requestJson("POST", "/api/v1/admin/reading/passages", payload, useAdminClient = true)
        } else {
            requestJson("PUT", "/api/v1/admin/reading/passages/$id", payload, useAdminClient = true)
        }
        parsePassageBundle(data)
    }

    suspend fun adminDeletePassage(id: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/v1/admin/reading/passages/$id", useAdminClient = true).let { }
    }

    suspend fun adminImportPassagesCsv(
        csvText: String,
        defaultCategoryId: String = "",
        defaultIsPublished: Boolean = true
    ): Result<ReadingCsvImportSummary> = safeCall {
        val payload = JSONObject()
            .put("csv", csvText)
            .put("defaultIsPublished", defaultIsPublished)
        if (defaultCategoryId.isNotBlank()) {
            payload.put("defaultCategoryId", defaultCategoryId)
        }
        val data = requestJson(
            method = "POST",
            path = "/api/v1/admin/reading/passages/import",
            body = payload,
            useAdminClient = true
        )
        val errArr = data.optJSONArray("errors") ?: JSONArray()
        ReadingCsvImportSummary(
            totalRows = data.optInt("totalRows", 0),
            inserted = data.optInt("inserted", 0),
            duplicates = data.optInt("duplicates", 0),
            createdCategories = data.optInt("createdCategories", 0),
            errors = List(errArr.length()) { i -> errArr.optString(i) }.filter { it.isNotBlank() }
        )
    }

    // ---------- PARSING & NETWORK ----------

    private fun parsePassageBundle(data: JSONObject): ReadingPassageBundle {
        val pObj = data.getJSONObject("passage")
        val summary = parsePassageSummary(pObj)
        val sArr = pObj.optJSONArray("sentences") ?: JSONArray()
        val vArr = pObj.optJSONArray("vocabulary") ?: JSONArray()
        val qArr = pObj.optJSONArray("questions") ?: JSONArray()

        val bengaliTranslation = pObj.optString("bengaliTranslation")
        val rawSentences = List(sArr.length()) { i ->
            val s = sArr.getJSONObject(i)
            ReadingSentence(
                sentenceId = s.optString("sentenceId", "s_$i"),
                order = s.optInt("order", i),
                en = s.optString("en"),
                bn = s.optString("bn")
            )
        }
        val detail = ReadingPassageDetail(
            summary = summary,
            englishText = pObj.optString("englishText"),
            bengaliTranslation = bengaliTranslation,
            sentences = ReadingSentenceSplitter.alignSentenceTranslations(rawSentences, bengaliTranslation),
            vocabulary = List(vArr.length()) { i ->
                val v = vArr.getJSONObject(i)
                ReadingVocabItem(
                    word = v.optString("word"),
                    meaningBn = v.optString("meaningBn"),
                    pronunciation = v.optString("pronunciation"),
                    partOfSpeech = v.optString("partOfSpeech"),
                    example = v.optString("example")
                )
            },
            questions = List(qArr.length()) { i ->
                val q = qArr.getJSONObject(i)
                val optArr = q.optJSONArray("options") ?: JSONArray()
                ReadingQuestion(
                    questionId = q.optString("questionId", "q_$i"),
                    type = ReadingQuestionType.fromWire(q.optString("type", "mcq")),
                    prompt = q.optString("prompt"),
                    options = List(optArr.length()) { idx -> optArr.optString(idx) },
                    correctAnswer = q.optString("correctAnswer"),
                    explanationBn = q.optString("explanationBn")
                )
            }
        )

        return ReadingPassageBundle(
            passage = detail,
            progress = data.optJSONObject("progress")?.let(::parseUserProgress),
            attempts = parseAttemptList(data.optJSONArray("attempts"))
        )
    }

    private fun parsePassageList(arr: JSONArray?): List<ReadingPassageSummary> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i -> parsePassageSummary(arr.getJSONObject(i)) }
    }

    private fun parsePassageSummary(o: JSONObject): ReadingPassageSummary = ReadingPassageSummary(
        id = o.optString("id"),
        title = o.optString("title"),
        slug = o.optString("slug"),
        level = o.optString("level", "A1"),
        categoryId = o.optString("categoryId"),
        categoryName = o.optString("categoryName"),
        estimatedMinutes = o.optInt("estimatedMinutes", 3),
        sentenceCount = o.optInt("sentenceCount", 0),
        vocabCount = o.optInt("vocabCount", 0),
        questionCount = o.optInt("questionCount", 0),
        isPublished = o.optBoolean("isPublished", true),
        status = o.optString("status", "not_started"),
        lastSentenceIndex = o.optInt("lastSentenceIndex", 0),
        progressPercent = o.optInt("progressPercent", 0),
        totalSeconds = o.optInt("totalSeconds", 0),
        lastReadAt = o.optStringOrNull("lastReadAt"),
        completedAt = o.optStringOrNull("completedAt")
    )

    private fun parseCategoryList(arr: JSONArray?): List<ReadingCategory> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i -> parseCategory(arr.getJSONObject(i)) }
    }

    private fun parseCategory(c: JSONObject): ReadingCategory = ReadingCategory(
        id = c.optString("id"),
        name = c.optString("name"),
        slug = c.optString("slug"),
        description = c.optString("description"),
        icon = c.optString("icon", "menu_book"),
        isActive = c.optBoolean("isActive", true),
        passageCount = c.optInt("passageCount", 0)
    )

    private fun parseUserProgress(p: JSONObject): ReadingUserProgress {
        val idsArr = p.optJSONArray("readSentenceIds") ?: JSONArray()
        return ReadingUserProgress(
            status = p.optString("status", "not_started"),
            lastSentenceIndex = p.optInt("lastSentenceIndex", 0),
            lastSentenceId = p.optString("lastSentenceId"),
            readSentenceIds = List(idsArr.length()) { i -> idsArr.optString(i) },
            progressPercent = p.optInt("progressPercent", 0),
            totalSeconds = p.optInt("totalSeconds", 0)
        )
    }

    private fun parseAttemptList(arr: JSONArray?): List<ReadingAttemptRecord> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i -> parseAttempt(arr.getJSONObject(i)) }
    }

    private fun parseAttempt(a: JSONObject): ReadingAttemptRecord {
        val ansArr = a.optJSONArray("answers") ?: JSONArray()
        val tmObj = a.optJSONObject("textMatchingSummary")
        return ReadingAttemptRecord(
            id = a.optString("id"),
            passageId = a.optString("passageId"),
            passageTitle = a.optString("passageTitle"),
            level = a.optString("level", "A1"),
            mode = a.optString("mode", "comprehension"),
            scorePercent = a.optInt("scorePercent", 0),
            correctCount = a.optInt("correctCount", 0),
            totalCount = a.optInt("totalCount", 0),
            answers = List(ansArr.length()) { i ->
                val ans = ansArr.getJSONObject(i)
                ReadingAttemptAnswerResult(
                    questionId = ans.optString("questionId"),
                    userAnswer = ans.optString("userAnswer"),
                    isCorrect = ans.optBoolean("isCorrect", false),
                    correctAnswer = ans.optString("correctAnswer"),
                    explanationBn = ans.optString("explanationBn")
                )
            },
            textMatchingSummary = tmObj?.let {
                TextMatchingSummary(
                    matchedWords = it.optInt("matchedWords", 0),
                    missingWords = it.optInt("missingWords", 0),
                    extraWords = it.optInt("extraWords", 0),
                    mismatchedWords = it.optInt("mismatchedWords", 0)
                )
            },
            createdAt = a.optString("createdAt")
        )
    }

    private fun parseSettings(s: JSONObject?): ReadingSettings {
        if (s == null) return ReadingSettings()
        return ReadingSettings(
            preferredLevel = s.optString("preferredLevel", "ALL"),
            accent = s.optString("accent", "en-US"),
            voiceName = s.optString("voiceName", ""),
            defaultSpeed = s.optDouble("defaultSpeed", 1.0).toFloat(),
            showBengali = s.optBoolean("showBengali", true),
            dailyGoalMinutes = s.optInt("dailyGoalMinutes", 15),
            reminderEnabled = s.optBoolean("reminderEnabled", false),
            reminderTime = s.optString("reminderTime", "20:00"),
            timezone = s.optString("timezone", "Asia/Dhaka")
        )
    }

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
        body: JSONObject? = null,
        useAdminClient: Boolean = false
    ): JSONObject = NetworkClient.executeAuthorizedJson(
        method = method,
        path = path,
        body = body,
        client = if (useAdminClient) NetworkClient.admin else NetworkClient.standard,
        notFoundHint = "Reading API not found on server (404). Deploy latest backend to Vercel."
    )

    private fun JSONObject.optStringOrNull(key: String): String? {
        if (isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() && it != "null" }
    }

    private fun urlEnc(value: String): String = URLEncoder.encode(value, "UTF-8")

    internal companion object {
        private const val KEY_ROOM_DASHBOARD = "reading_dashboard"
        private const val KEY_ROOM_SETTINGS = "reading_settings"
        private const val DASHBOARD_TTL_MS = 45_000L
        private const val LOOKUP_TTL_MS = 600_000L
        private val cacheLock = Any()

        private var cachedDashboard: ReadingDashboardData? = null
        private var cachedDashboardUid: String = ""
        private var cachedDashboardAtMs: Long = 0L

        internal data class CachedLookupEntry(val result: ReadingWordLookup, val savedAtMs: Long)

        private val wordLookupCache =
            object : LinkedHashMap<String, CachedLookupEntry>(64, 0.75f, true) {
                override fun removeEldestEntry(eldest: MutableMap.MutableEntry<String, CachedLookupEntry>?): Boolean =
                    size > 160
            }

        fun getCachedDashboard(uid: String): ReadingDashboardData? = synchronized(cacheLock) {
            val data = cachedDashboard ?: return null
            if (uid != cachedDashboardUid || System.currentTimeMillis() - cachedDashboardAtMs > DASHBOARD_TTL_MS) {
                cachedDashboard = null
                return null
            }
            return data
        }

        fun putCachedDashboard(uid: String, data: ReadingDashboardData) = synchronized(cacheLock) {
            cachedDashboard = data
            cachedDashboardUid = uid
            cachedDashboardAtMs = System.currentTimeMillis()
        }

        fun invalidateDashboardCache() = synchronized(cacheLock) {
            cachedDashboard = null
            cachedDashboardAtMs = 0L
        }

        fun getCachedWordLookup(key: String): ReadingWordLookup? = synchronized(cacheLock) {
            val entry = wordLookupCache[key] ?: return null
            if (System.currentTimeMillis() - entry.savedAtMs > LOOKUP_TTL_MS) {
                wordLookupCache.remove(key)
                return null
            }
            return entry.result
        }

        fun putCachedWordLookup(key: String, result: ReadingWordLookup) = synchronized(cacheLock) {
            wordLookupCache[key] = CachedLookupEntry(result, System.currentTimeMillis())
        }

        fun invalidateWordLookup(key: String) = synchronized(cacheLock) {
            wordLookupCache.remove(key)
        }

        fun buildReadingSavedExamplesJson(
            example: String,
            meaningBn: String?,
            existingExamplesJson: String?
        ): String {
            val cleanEx = example.trim()
            if (cleanEx.isNotBlank()) {
                val existingList = runCatching {
                    existingExamplesJson?.takeIf { it.isNotBlank() }?.let {
                        ApiJson.instance.decodeFromString<List<StoredVocabExample>>(it)
                    }
                }.getOrNull().orEmpty()
                val alreadyHas = existingList.any { it.en.equals(cleanEx, ignoreCase = true) }
                val merged = if (alreadyHas) {
                    existingList
                } else {
                    listOf(StoredVocabExample(en = cleanEx, bn = meaningBn.orEmpty().trim())) + existingList
                }
                return ApiJson.instance.encodeToString(merged)
            }
            return existingExamplesJson?.takeIf { it.isNotBlank() } ?: "[]"
        }
    }
}

internal object WordLookupCandidates {
    private val irregulars = mapOf(
        "am" to "be",
        "is" to "be",
        "are" to "be",
        "was" to "be",
        "were" to "be",
        "been" to "be",
        "has" to "have",
        "had" to "have",
        "does" to "do",
        "did" to "do",
        "done" to "do",
        "went" to "go",
        "gone" to "go",
        "goes" to "go",
        "ate" to "eat",
        "eaten" to "eat",
        "drank" to "drink",
        "drunk" to "drink",
        "slept" to "sleep",
        "woke" to "wake",
        "wrote" to "write",
        "written" to "write",
        "spoke" to "speak",
        "spoken" to "speak",
        "took" to "take",
        "taken" to "take",
        "made" to "make",
        "came" to "come",
        "saw" to "see",
        "seen" to "see",
        "gave" to "give",
        "given" to "give",
        "got" to "get",
        "ran" to "run",
        "sat" to "sit",
        "stood" to "stand",
        "said" to "say",
        "told" to "tell",
        "taught" to "teach",
        "bought" to "buy",
        "brought" to "bring",
        "thought" to "think",
        "felt" to "feel",
        "found" to "find",
        "kept" to "keep",
        "left" to "leave",
        "met" to "meet",
        "paid" to "pay",
        "children" to "child",
        "men" to "man",
        "women" to "woman",
        "teeth" to "tooth",
        "feet" to "foot",
        "people" to "person",
        "better" to "good",
        "best" to "good",
        "worse" to "bad",
        "worst" to "bad"
    )

    fun build(rawWord: String): List<String> {
        val cleaned = rawWord
            .trim()
            .replace(Regex("^[^a-zA-Z]+|[^a-zA-Z'’-]+$"), "")
            .replace('’', '\'')
            .replace('‘', '\'')
            .lowercase()
        if (cleaned.isBlank()) return emptyList()

        val result = linkedSetOf<String>()
        fun add(w: String) {
            val s = w.trim().lowercase()
            if (s.isNotEmpty() && s.matches(Regex("[a-z][a-z'-]*"))) {
                result.add(s)
            }
        }

        add(cleaned)
        val noPossessive = cleaned
            .removeSuffix("'s")
            .let { if (it.endsWith("s'")) it.dropLast(1) else it }
            .trimEnd('\'')
        add(noPossessive)

        val base = noPossessive.ifBlank { cleaned }
        irregulars[base]?.let(::add)

        if (base.length > 4 && base.endsWith("ies")) add(base.dropLast(3) + "y")
        if (base.length > 4 && base.endsWith("ves")) {
            add(base.dropLast(3) + "f")
            add(base.dropLast(3) + "fe")
        }
        if (base.length > 3 && base.endsWith("es")) {
            if (base.endsWith("ches") || base.endsWith("shes") || base.endsWith("xes") ||
                base.endsWith("zes") || base.endsWith("sses") || base.endsWith("oes")
            ) {
                add(base.dropLast(2))
            }
            add(base.dropLast(1))
        }
        if (base.length > 2 && base.endsWith("s") && !base.endsWith("ss")) {
            add(base.dropLast(1))
        }
        if (base.length > 4 && base.endsWith("ied")) add(base.dropLast(3) + "y")
        if (base.length > 3 && base.endsWith("ed")) {
            val stem = base.dropLast(2)
            add(stem)
            add(stem + "e")
            if (stem.length >= 3 && stem.last() == stem[stem.length - 2]) add(stem.dropLast(1))
        }
        if (base.length > 4 && base.endsWith("ing")) {
            if (base.endsWith("ying")) add(base.dropLast(4) + "ie")
            val stem = base.dropLast(3)
            add(stem)
            add(stem + "e")
            if (stem.length >= 3 && stem.last() == stem[stem.length - 2]) add(stem.dropLast(1))
        }
        if (base.length > 4 && base.endsWith("ier")) add(base.dropLast(3) + "y")
        if (base.length > 5 && base.endsWith("iest")) add(base.dropLast(4) + "y")
        if (base.length > 3 && base.endsWith("er")) {
            val stem = base.dropLast(2)
            add(stem)
            add(stem + "e")
        }
        if (base.length > 4 && base.endsWith("est")) {
            val stem = base.dropLast(3)
            add(stem)
            add(stem + "e")
        }
        if (base.length > 4 && base.endsWith("ily")) add(base.dropLast(3) + "y")
        if (base.length > 3 && base.endsWith("ly")) {
            add(base.dropLast(2))
            add(base.dropLast(2) + "le")
        }
        return result.toList()
    }
}

