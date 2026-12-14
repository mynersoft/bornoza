package com.example.data.repository

import android.content.Context
import android.util.Log
import androidx.paging.ExperimentalPagingApi
import androidx.paging.Pager
import androidx.paging.PagingConfig
import androidx.paging.PagingData
import androidx.paging.map
import com.example.R
import com.example.core.common.OperationType
import com.example.core.common.handleFirestoreError
import com.example.core.network.NetworkClient
import com.example.core.network.NetworkMonitor
import com.example.core.network.api.QuizAnswerDto
import com.example.core.network.api.VocabSettingsDto
import com.example.core.network.sanitizeForBackendFailure
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.LearningProgressEntity
import com.example.data.local.OfflineCoreProvider
import com.example.data.local.OfflineEntityMappers.toDomain
import com.example.data.local.OfflineEntityMappers.toEntity
import com.example.data.local.PendingOperationType
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.paging.VocabularyRemoteMediator
import com.example.data.sync.PendingSyncQueue
import com.example.data.sync.VocabFavoriteQueuePayload
import com.example.data.sync.VocabLearnQueuePayload
import com.example.data.sync.VocabQuizSubmitQueuePayload
import com.example.data.sync.VocabReviewQueuePayload
import com.example.domain.model.CsvImportSummary
import com.example.domain.model.DailyWordsData
import com.example.domain.model.PaginatedWordsData
import com.example.domain.model.QuizMatchingLeft
import com.example.domain.model.QuizMatchingRight
import com.example.domain.model.QuizQuestionItem
import com.example.domain.model.QuizResultData
import com.example.domain.model.QuizResultRow
import com.example.domain.model.QuizSessionData
import com.example.domain.model.QuizSubmissionAnswer
import com.example.domain.model.ReviewCounts
import com.example.domain.model.ReviewTabData
import com.example.domain.model.SentenceCheckIssue
import com.example.domain.model.SentenceCheckResult
import com.example.domain.model.SentenceDictionaryInfo
import com.example.domain.model.SentenceToolsStatus
import com.example.domain.model.VocabCategorySummary
import com.example.domain.model.VocabDashboardData
import com.example.domain.model.VocabExample
import com.example.domain.model.VocabProgressAnalytics
import com.example.domain.model.VocabRecentActivity
import com.example.domain.model.VocabSettings
import com.example.domain.model.VocabSpeakingOverview
import com.example.domain.model.VocabSpeakingSession
import com.example.domain.model.VocabVerbForms
import com.example.domain.model.VocabWord
import com.example.domain.model.VocabWordProgress
import com.example.domain.model.WeeklyActivityPoint
import com.example.feature.vocabulary.SentenceRuleChecker
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.flowOf
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException
import java.net.URLEncoder
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import java.util.UUID
import java.util.concurrent.ConcurrentHashMap
import kotlin.math.roundToInt

class BackendApiException(
    message: String,
    val code: String? = null,
    val httpStatus: Int = 500
) : IOException(message)

class VocabularyRepository(
    context: Context? = null,
    private val databaseOverride: CourseOfflineDatabase? = null,
    private val pendingQueueOverride: PendingSyncQueue? = null,
    private val syncPrefsOverride: SyncPreferencesDataStore? = null
) {
    private val appContext: Context? = context?.applicationContext ?: OfflineCoreProvider.getAppContext()
    private val prefs = appContext?.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    private val firestore: FirebaseFirestore? = appContext?.let { appCtx ->
        runCatching {
            FirebaseFirestore.getInstance(appCtx.getString(R.string.firestore_database_id))
        }.getOrNull()
    }

    private fun db(): CourseOfflineDatabase? = databaseOverride ?: OfflineCoreProvider.databaseOrNull(appContext)
    private fun vocabDao() = db()?.vocabularyDao()
    private fun progressDao() = db()?.learningProgressDao()
    private fun pendingQueue(): PendingSyncQueue? =
        pendingQueueOverride ?: OfflineCoreProvider.entryPointOrNull(appContext)?.pendingSyncQueue()
    private fun syncPrefs(): SyncPreferencesDataStore? =
        syncPrefsOverride ?: OfflineCoreProvider.syncPrefsOrNull(appContext)

    fun observeDashboard(userId: String = currentUidOrDefault()): Flow<VocabDashboardData?> {
        val dao = progressDao() ?: return flowOf(null)
        return dao.observeByKey(userId, KEY_ROOM_DASHBOARD).map { entity ->
            val raw = entity?.payloadJson ?: return@map null
            runCatching {
                val parsed = parseDashboard(JSONObject(raw), fromCache = true)
                applyLocalDashboardOverrides(parsed)
            }.getOrNull()
        }
    }

    fun observeDailyWords(userId: String = currentUidOrDefault()): Flow<List<VocabWord>> {
        val dao = vocabDao() ?: return flowOf(emptyList())
        return dao.observeDailyWords(userId).map { list -> list.map { it.toDomain() } }
    }

    fun observePendingSyncCount(userId: String = currentUidOrDefault()): Flow<Int> =
        pendingQueue()?.observePendingCount(userId) ?: flowOf(0)

    @OptIn(ExperimentalPagingApi::class)
    fun pagingWords(
        level: String = "ALL",
        categoryId: String = "",
        search: String = "",
        favoritesOnly: Boolean = false
    ): Flow<PagingData<VocabWord>> {
        val database = db() ?: return flowOf(PagingData.empty())
        val uid = currentUidOrDefault()
        val api = OfflineCoreProvider.entryPointOrNull(appContext)?.vocabularyApi()
        val mediator = if (!favoritesOnly && api != null) {
            VocabularyRemoteMediator(
                userId = uid,
                level = level,
                categoryId = categoryId,
                search = search,
                database = database,
                vocabularyApi = api
            )
        } else null
        return Pager(
            config = PagingConfig(pageSize = 20, enablePlaceholders = false, prefetchDistance = 5),
            remoteMediator = mediator,
            pagingSourceFactory = {
                database.vocabularyDao().pagingWords(
                    userId = uid,
                    level = level,
                    topic = categoryId,
                    favoritesOnly = if (favoritesOnly) 1 else 0,
                    search = search
                )
            }
        ).flow.map { pagingData -> pagingData.map { it.toDomain() } }
    }

    suspend fun fetchDashboard(): Result<VocabDashboardData> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/dashboard")
            cacheDashboardJson(data.toString())
            val parsed = parseDashboard(data, fromCache = false)
            val effective = applyLocalDashboardOverrides(parsed)
            val nowMs = System.currentTimeMillis()
            progressDao()?.upsert(
                LearningProgressEntity(
                    userId = uid,
                    progressKey = KEY_ROOM_DASHBOARD,
                    moduleType = "vocabulary",
                    entityId = KEY_ROOM_DASHBOARD,
                    status = if (effective.isGoalCompleted) "completed" else "active",
                    progressPercent = if (effective.dailyGoal > 0) {
                        ((effective.newWordsDone * 100) / effective.dailyGoal).coerceIn(0, 100)
                    } else 0,
                    payloadJson = data.toString(),
                    syncState = SyncStatus.SYNCED,
                    updatedAtMs = nowMs
                )
            )
            if (parsed.categories.isNotEmpty()) {
                vocabDao()?.upsertCategories(parsed.categories.map { it.toEntity(uid, nowMs) })
            }
            syncPrefs()?.markModuleSynced(SyncPreferencesDataStore.MODULE_VOCAB, nowMs)
            effective
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                getCachedDashboardSuspend()?.let { return@safeCall it.copy(isFromOfflineCache = true) }
            }
            throw e
        }
    }

    fun getCachedDashboard(): VocabDashboardData? {
        val raw = prefs?.getString(KEY_DASHBOARD_CACHE, null) ?: return null
        return runCatching {
            val parsed = parseDashboard(JSONObject(raw), fromCache = true)
            val localGoal = getCachedSettingsLocally()?.dailyGoal
                ?.takeIf { it in MIN_DAILY_GOAL..MAX_DAILY_GOAL }
                ?: parsed.dailyGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
            val dateKey = resolveTodayDateKey(parsed.date, parsed.timezone)
            val effectiveDone = mergeTodayDoneCount(dateKey, parsed.newWordsDone, localGoal)
            parsed.copy(
                dailyGoal = localGoal,
                newWordsDone = effectiveDone,
                isGoalCompleted = effectiveDone >= localGoal
            )
        }.getOrNull()
    }

    suspend fun getCachedDashboardSuspend(): VocabDashboardData? = withContext(Dispatchers.IO) {
        getCachedDashboard()?.let { return@withContext it }
        val uid = currentUidOrDefault()
        val roomJson = progressDao()?.getByKey(uid, KEY_ROOM_DASHBOARD)?.payloadJson
        if (!roomJson.isNullOrBlank()) {
            runCatching {
                val parsed = parseDashboard(JSONObject(roomJson), fromCache = true)
                cacheDashboardJson(roomJson)
                return@withContext applyLocalDashboardOverrides(parsed)
            }
        }
        val dao = vocabDao() ?: return@withContext null
        val cachedWords = dao.getAnyCachedWords(uid, 500)
        val cachedCats = dao.getCategories(uid).map { it.toDomain() }
        if (cachedWords.isEmpty() && cachedCats.isEmpty()) return@withContext null
        val learnedCount = cachedWords.count { it.isKnown || !it.status.equals("new", ignoreCase = true) }
        val masteredCount = cachedWords.count { it.status.equals("mastered", ignoreCase = true) || it.isKnown }
        val bookmarksCount = cachedWords.count { it.isFavorite }
        val dueReviews = cachedWords.count { it.status == "learning" || it.status == "review" }
        val effectiveGoal = getCachedSettingsLocally()?.dailyGoal?.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL) ?: MIN_DAILY_GOAL
        val dateKey = resolveTodayDateKey(null)
        val todayDone = mergeTodayDoneCount(dateKey, 0, effectiveGoal)
        VocabDashboardData(
            greetingName = Firebase.auth.currentUser?.displayName?.takeIf { it.isNotBlank() } ?: "Learner",
            date = dateKey,
            timezone = getCachedSettingsLocally()?.timezone ?: "Asia/Dhaka",
            dailyGoal = effectiveGoal,
            newWordsDone = todayDone,
            isGoalCompleted = todayDone >= effectiveGoal,
            dueReviews = dueReviews,
            totalLearned = learnedCount,
            masteredCount = masteredCount,
            bookmarksCount = bookmarksCount,
            categories = cachedCats,
            isFromOfflineCache = true
        )
    }

    private suspend fun applyLocalDashboardOverrides(parsed: VocabDashboardData): VocabDashboardData {
        val effectiveGoal = resolveEffectiveDailyGoal(parsed.dailyGoal)
        val dateKey = resolveTodayDateKey(parsed.date, parsed.timezone)
        val effectiveDone = mergeTodayDoneCount(dateKey, parsed.newWordsDone, effectiveGoal)
        return parsed.copy(
            dailyGoal = effectiveGoal,
            newWordsDone = effectiveDone,
            isGoalCompleted = effectiveDone >= effectiveGoal
        )
    }

    suspend fun fetchCategories(): Result<List<VocabCategorySummary>> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/categories")
            val cats = parseCategoryArray(data.optJSONArray("categories"))
            if (cats.isNotEmpty()) {
                val nowMs = System.currentTimeMillis()
                vocabDao()?.upsertCategories(cats.map { it.toEntity(uid, nowMs) })
            }
            cats
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                val cached = vocabDao()?.getCategories(uid)?.map { it.toDomain() }.orEmpty()
                if (cached.isNotEmpty()) return@safeCall cached
            }
            throw e
        }
    }

    suspend fun fetchWords(
        page: Int = 1,
        limit: Int = 20,
        level: String = "ALL",
        categoryId: String = "",
        search: String = ""
    ): Result<PaginatedWordsData> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val q = buildString {
                append("?page=").append(page)
                append("&limit=").append(limit)
                if (level.isNotBlank() && level != "ALL") append("&level=").append(urlEnc(level))
                if (categoryId.isNotBlank()) append("&categoryId=").append(urlEnc(categoryId))
                if (search.isNotBlank()) append("&search=").append(urlEnc(search))
            }
            val data = requestJson("GET", "/api/vocabulary/words$q")
            val items = parseWordArray(data.optJSONArray("items"))
            persistWordsInRoom(uid, items)
            PaginatedWordsData(
                items = items,
                page = data.optInt("page", page),
                limit = data.optInt("limit", limit),
                total = data.optInt("total", 0),
                totalPages = data.optInt("totalPages", 1)
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val dao = vocabDao()
            if (!isAuthOrMissingFailure(e) && dao != null && dao.getAnyCachedWords(uid, 1).isNotEmpty()) {
                val offset = ((page - 1).coerceAtLeast(0)) * limit
                val rows = dao.getWordsPage(uid, level, categoryId, 0, search, limit, offset)
                val total = dao.countWords(uid, level, categoryId, 0, search)
                val totalPages = ((total + limit - 1) / limit).coerceAtLeast(1)
                return@safeCall PaginatedWordsData(
                    items = rows.map { it.toDomain() },
                    page = page,
                    limit = limit,
                    total = total,
                    totalPages = totalPages
                )
            }
            throw e
        }
    }

    suspend fun fetchWordDetail(wordId: String): Result<VocabWord> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/words/$wordId")
            val word = parseWord(data.getJSONObject("word"))
            persistWordsInRoom(uid, listOf(word))
            word
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                vocabDao()?.getWordById(uid, wordId)?.toDomain()?.let { return@safeCall it }
            }
            throw e
        }
    }

    suspend fun fetchDailyWords(
        level: String? = null,
        categoryId: String? = null
    ): Result<DailyWordsData> = safeCall {
        val uid = currentUidOrDefault()
        val cachedGoal = resolveEffectiveDailyGoal(MIN_DAILY_GOAL)
        val cleanLevel = level?.trim()?.uppercase()?.takeIf { it.isNotBlank() }
        val cleanCategoryId = categoryId?.trim()?.takeIf { it.isNotBlank() }
        val isTemporaryFilter = cleanLevel != null || cleanCategoryId != null

        if (isTemporaryFilter) {
            try {
                val queryParts = buildList {
                    if (cleanLevel != null) add("level=${urlEnc(cleanLevel)}")
                    if (cleanCategoryId != null) add("categoryId=${urlEnc(cleanCategoryId)}")
                }
                val endpoint = if (queryParts.isEmpty()) {
                    "/api/vocabulary/daily"
                } else {
                    "/api/vocabulary/daily?${queryParts.joinToString("&")}"
                }
                val data = requestJson("GET", endpoint)
                val timezone = data.optString("timezone", "Asia/Dhaka")
                val dateKey = resolveTodayDateKey(data.optString("date"), timezone)
                val remoteGoal = data.optInt("dailyGoal", cachedGoal).coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
                val words = parseWordArray(data.optJSONArray("words"))
                persistWordsInRoom(uid, words)
                val sorted = words.sortedBy { isWordKnownOrLearned(it) }
                return@safeCall DailyWordsData(
                    date = dateKey,
                    timezone = timezone,
                    dailyGoal = remoteGoal,
                    newWordsDone = 0,
                    isGoalCompleted = false,
                    words = sorted
                )
            } catch (e: CancellationException) {
                throw e
            } catch (e: Exception) {
                val dao = vocabDao()
                if (!isAuthOrMissingFailure(e) && dao != null) {
                    val rows = dao.getWordsPage(
                        userId = uid,
                        level = cleanLevel ?: "ALL",
                        topic = cleanCategoryId.orEmpty(),
                        favoritesOnly = 0,
                        search = "",
                        limit = cachedGoal.coerceAtLeast(MIN_DAILY_GOAL),
                        offset = 0
                    ).map { it.toDomain() }
                    if (rows.isNotEmpty()) {
                        return@safeCall DailyWordsData(
                            date = resolveTodayDateKey(null),
                            timezone = getCachedSettingsLocally()?.timezone ?: "Asia/Dhaka",
                            dailyGoal = cachedGoal,
                            newWordsDone = 0,
                            isGoalCompleted = false,
                            words = rows.sortedBy { isWordKnownOrLearned(it) }
                        )
                    }
                }
                throw e
            }
        }

        try {
            val data = requestJson("GET", "/api/vocabulary/daily")
            val remoteGoal = data.optInt("dailyGoal", MIN_DAILY_GOAL)
            val effectiveGoal = resolveEffectiveDailyGoal(remoteGoal)
            val timezone = data.optString("timezone", "Asia/Dhaka")
            val dateKey = resolveTodayDateKey(data.optString("date"), timezone)
            val newWordsDone = mergeTodayDoneCount(dateKey, data.optInt("newWordsDone", 0), effectiveGoal)
            val remoteLearningIds = fetchAllLearningWordIds()
            val assignedWords = parseWordArray(data.optJSONArray("words"))
            val unlearnedAssigned = assignedWords.filter { word ->
                word.id.isNotBlank() &&
                    word.id !in remoteLearningIds &&
                    !isWordKnownOrLearned(word) &&
                    !isMarkedDailyLocally(word.id, dateKey)
            }
            val targetUnlearnedCount = (effectiveGoal - newWordsDone).coerceAtLeast(MIN_DAILY_GOAL)
            val combinedWords = supplementDailyWordsIfNeeded(
                initialUnlearned = unlearnedAssigned,
                targetCount = targetUnlearnedCount,
                dateKey = dateKey,
                initialExcludedIds = assignedWords.map { it.id }.toSet() + remoteLearningIds
            )
            persistDailyWordsInRoom(uid, dateKey, assignedWords + combinedWords, combinedWords.map { it.id }.toSet())
            DailyWordsData(
                date = dateKey,
                timezone = timezone,
                dailyGoal = effectiveGoal,
                newWordsDone = newWordsDone,
                isGoalCompleted = newWordsDone >= effectiveGoal,
                words = combinedWords
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            val dao = vocabDao()
            if (!isAuthOrMissingFailure(e) && dao != null) {
                val dateKey = resolveTodayDateKey(null)
                val newWordsDone = mergeTodayDoneCount(dateKey, 0, cachedGoal)
                val cachedDaily = dao.getDailyWords(uid).map { it.toDomain() }
                val candidates = if (cachedDaily.isNotEmpty()) {
                    cachedDaily
                } else {
                    dao.getAnyCachedWords(uid, cachedGoal * 2).map { it.toDomain() }
                }
                val filtered = candidates.filter { w ->
                    w.id.isNotBlank() &&
                        !w.progress.status.equals("learning", ignoreCase = true) &&
                        !isMarkedDailyLocally(w.id, dateKey)
                }
                if (candidates.isNotEmpty()) {
                    return@safeCall DailyWordsData(
                        date = dateKey,
                        timezone = getCachedSettingsLocally()?.timezone ?: "Asia/Dhaka",
                        dailyGoal = cachedGoal,
                        newWordsDone = newWordsDone,
                        isGoalCompleted = newWordsDone >= cachedGoal,
                        words = filtered
                    )
                }
            }
            throw e
        }
    }

    suspend fun recordLearned(vocabularyId: String, knowsWord: Boolean): Result<DailyWordsData> = safeCall {
        val uid = currentUidOrDefault()
        val effectiveGoal = resolveEffectiveDailyGoal(MIN_DAILY_GOAL)
        if (knowsWord) {
            // Known words remain local-only and are never stored in MongoDB.
            val dateKey = resolveTodayDateKey(null)
            saveKnownWordLocally(vocabularyId, true)
            updateWordLearnedInRoom(uid, vocabularyId, true, dateKey)
            val updatedDone = recordDailyLearnedLocally(
                wordId = vocabularyId,
                dateKey = dateKey,
                remoteFloor = 0,
                isOverflow = false,
                effectiveGoal = effectiveGoal
            )
            updateCachedDashboardProgress(effectiveGoal, updatedDone)
            return@safeCall DailyWordsData(
                date = dateKey,
                dailyGoal = effectiveGoal,
                newWordsDone = updatedDone,
                isGoalCompleted = updatedDone >= effectiveGoal
            )
        }

        val payload = JSONObject()
            .put("vocabularyId", vocabularyId)
            .put("knowsWord", false)

        try {
            val data = requestJson("POST", "/api/vocabulary/learn", payload)
            saveKnownWordLocally(vocabularyId, knowsWord)
            val daily = data.optJSONObject("daily") ?: JSONObject()
            val dateKey = resolveTodayDateKey(daily.optString("date"))
            updateWordLearnedInRoom(uid, vocabularyId, knowsWord, dateKey)
            val updatedDone = recordDailyLearnedLocally(
                wordId = vocabularyId,
                dateKey = dateKey,
                remoteFloor = daily.optInt("newWordsDone", 0),
                isOverflow = false,
                effectiveGoal = effectiveGoal
            )
            updateCachedDashboardProgress(effectiveGoal, updatedDone)
            DailyWordsData(
                date = dateKey,
                dailyGoal = effectiveGoal,
                newWordsDone = updatedDone,
                isGoalCompleted = updatedDone >= effectiveGoal
            )
        } catch (err: CancellationException) {
            throw err
        } catch (err: Exception) {
            val backendErr = err as? BackendApiException
            val isDailyCapError = backendErr != null && (
                backendErr.code == "DAILY_LIMIT_REACHED" ||
                    backendErr.httpStatus == 409 ||
                    backendErr.message.orEmpty().contains("Daily limit", ignoreCase = true)
                )

            if (isDailyCapError) {
                if (effectiveGoal <= MIN_DAILY_GOAL) throw err
                val reviewPayload = JSONObject()
                    .put("vocabularyId", vocabularyId)
                    .put("quality", if (knowsWord) 4 else 1)
                val reviewRes = runCatching { requestJson("POST", "/api/vocabulary/review", reviewPayload) }
                if (reviewRes.isFailure && shouldQueueOffline(reviewRes.exceptionOrNull())) {
                    pendingQueue()?.enqueueCoalesced(
                        userId = uid,
                        operationType = PendingOperationType.VOCAB_REVIEW,
                        entityId = vocabularyId,
                        payloadJson = PendingSyncQueue.encodePayload(
                            VocabReviewQueuePayload(vocabularyId, if (knowsWord) 4 else 1)
                        ),
                        idempotencyKey = "vocab_review:$uid:$vocabularyId"
                    )
                }
                val dateKey = resolveTodayDateKey(null)
                saveKnownWordLocally(vocabularyId, knowsWord)
                updateWordLearnedInRoom(uid, vocabularyId, knowsWord, dateKey)
                val updatedDone = recordDailyLearnedLocally(
                    wordId = vocabularyId,
                    dateKey = dateKey,
                    remoteFloor = MIN_DAILY_GOAL,
                    isOverflow = true,
                    effectiveGoal = effectiveGoal
                )
                updateCachedDashboardProgress(effectiveGoal, updatedDone)
                return@safeCall DailyWordsData(
                    date = dateKey,
                    dailyGoal = effectiveGoal,
                    newWordsDone = updatedDone,
                    isGoalCompleted = updatedDone >= effectiveGoal
                )
            }

            if (shouldQueueOffline(err)) {
                val dateKey = resolveTodayDateKey(null)
                saveKnownWordLocally(vocabularyId, knowsWord)
                updateWordLearnedInRoom(uid, vocabularyId, knowsWord, dateKey)
                val updatedDone = recordDailyLearnedLocally(
                    wordId = vocabularyId,
                    dateKey = dateKey,
                    remoteFloor = 0,
                    isOverflow = false,
                    effectiveGoal = effectiveGoal
                )
                updateCachedDashboardProgress(effectiveGoal, updatedDone)
                pendingQueue()?.enqueueCoalesced(
                    userId = uid,
                    operationType = PendingOperationType.VOCAB_LEARN,
                    entityId = vocabularyId,
                    payloadJson = PendingSyncQueue.encodePayload(
                        VocabLearnQueuePayload(vocabularyId = vocabularyId, knowsWord = knowsWord)
                    ),
                    idempotencyKey = "vocab_learn:$uid:$vocabularyId"
                )
                DailyWordsData(
                    date = dateKey,
                    dailyGoal = effectiveGoal,
                    newWordsDone = updatedDone,
                    isGoalCompleted = updatedDone >= effectiveGoal
                )
            } else {
                throw err
            }
        }
    }

    suspend fun submitReview(vocabularyId: String, quality: Int): Result<VocabWordProgress> = safeCall {
        val uid = currentUidOrDefault()
        val payload = JSONObject()
            .put("vocabularyId", vocabularyId)
            .put("quality", quality)
        try {
            val data = requestJson("POST", "/api/vocabulary/review", payload)
            val progress = parseProgress(data.optJSONObject("progress"), wordId = vocabularyId)
            applyReviewProgressLocally(uid, vocabularyId, quality, progress)
            progress
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val existing = vocabDao()?.getWordById(uid, vocabularyId)
            val localProg = computeLocalSm2Progress(existing, quality)
            applyReviewProgressLocally(uid, vocabularyId, quality, localProg)
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.VOCAB_REVIEW,
                entityId = vocabularyId,
                payloadJson = PendingSyncQueue.encodePayload(
                    VocabReviewQueuePayload(vocabularyId = vocabularyId, quality = quality)
                ),
                idempotencyKey = "vocab_review:$uid:$vocabularyId"
            )
            localProg
        }
    }

    suspend fun fetchReviewTab(tab: String = "due", page: Int = 1): Result<ReviewTabData> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/review/due?tab=${urlEnc(tab)}&page=$page&limit=30")
            val countsObj = data.optJSONObject("counts") ?: JSONObject()
            val items = parseWordArray(data.optJSONArray("items"))
            persistWordsInRoom(uid, items)
            ReviewTabData(
                tab = data.optString("tab", tab),
                counts = ReviewCounts(
                    due = countsObj.optInt("due", 0),
                    difficult = countsObj.optInt("difficult", 0),
                    learning = countsObj.optInt("learning", 0),
                    mastered = countsObj.optInt("mastered", 0)
                ),
                items = items
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            val dao = vocabDao()
            if (!isAuthOrMissingFailure(e) && dao != null && dao.getAnyCachedWords(uid, 1).isNotEmpty()) {
                val dueAndLearning = dao.getDueAndLearningWords(uid).map { it.toDomain() }
                val difficult = dao.getDifficultWords(uid).map { it.toDomain() }
                val mastered = dao.getMasteredWords(uid).map { it.toDomain() }
                val learning = dueAndLearning.filter { it.progress.status.equals("learning", ignoreCase = true) }
                val items = when (tab.lowercase()) {
                    "difficult" -> difficult
                    "learning" -> learning
                    "mastered" -> mastered
                    else -> dueAndLearning
                }
                return@safeCall ReviewTabData(
                    tab = tab,
                    counts = ReviewCounts(
                        due = dueAndLearning.size,
                        difficult = difficult.size,
                        learning = learning.size,
                        mastered = mastered.size
                    ),
                    items = items
                )
            }
            throw e
        }
    }

    suspend fun toggleFavorite(vocabularyId: String, isFavorite: Boolean? = null): Result<Boolean> = safeCall {
        val uid = currentUidOrDefault()
        val existingFav = vocabDao()?.getWordById(uid, vocabularyId)?.isFavorite ?: false
        val desiredFav = isFavorite ?: !existingFav
        vocabDao()?.updateFavorite(uid, vocabularyId, desiredFav, System.currentTimeMillis())

        try {
            val data = if (!desiredFav) {
                try {
                    requestJson("DELETE", "/api/vocabulary/favorites?vocabularyId=${urlEnc(vocabularyId)}")
                } catch (err: BackendApiException) {
                    if (err.httpStatus == 405) {
                        val fallbackPayload = JSONObject()
                            .put("vocabularyId", vocabularyId)
                            .put("isFavorite", false)
                        requestJson("POST", "/api/vocabulary/favorites", fallbackPayload)
                    } else {
                        throw err
                    }
                }
            } else {
                val payload = JSONObject()
                    .put("vocabularyId", vocabularyId)
                    .put("isFavorite", true)
                requestJson("POST", "/api/vocabulary/favorites", payload)
            }
            val finalFav = data.optBoolean("isFavorite", desiredFav)
            vocabDao()?.updateFavorite(uid, vocabularyId, finalFav, System.currentTimeMillis())
            updateCachedDashboardBookmarksDelta(if (finalFav == existingFav) 0 else if (finalFav) 1 else -1)
            finalFav
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.VOCAB_FAVORITE,
                entityId = vocabularyId,
                payloadJson = PendingSyncQueue.encodePayload(
                    VocabFavoriteQueuePayload(vocabularyId = vocabularyId, isFavorite = desiredFav)
                ),
                idempotencyKey = "vocab_fav:$uid:$vocabularyId"
            )
            updateCachedDashboardBookmarksDelta(if (desiredFav == existingFav) 0 else if (desiredFav) 1 else -1)
            desiredFav
        }
    }

    suspend fun fetchFavorites(): Result<List<VocabWord>> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/favorites?limit=50")
            val items = parseWordArray(data.optJSONArray("items")).map { w ->
                if (w.progress.isFavorite) w else w.copy(progress = w.progress.copy(isFavorite = true))
            }
            val totalRemote = data.optInt("total", items.size)
            val dao = vocabDao()
            if (dao != null && totalRemote <= 50) {
                val fetchedIds = items.map { it.id }.toSet()
                val cachedFavs = dao.getWordsPage(uid, "ALL", "", 1, "", 200, 0)
                val nowMs = System.currentTimeMillis()
                cachedFavs.forEach { old ->
                    if (old.id !in fetchedIds) {
                        dao.updateFavorite(uid, old.id, false, nowMs)
                    }
                }
            }
            persistWordsInRoom(uid, items)
            items
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            val dao = vocabDao()
            if (!isAuthOrMissingFailure(e) && dao != null && dao.getAnyCachedWords(uid, 1).isNotEmpty()) {
                return@safeCall dao.getWordsPage(uid, "ALL", "", 1, "", 100, 0).map { it.toDomain() }
            }
            throw e
        }
    }

    suspend fun generateQuiz(
        quizType: String = "mixed",
        count: Int = 5,
        level: String = "ALL",
        categoryId: String = ""
    ): Result<QuizSessionData> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val q = buildString {
                append("?type=").append(urlEnc(quizType))
                append("&count=").append(count)
                if (level.isNotBlank() && level != "ALL") append("&level=").append(urlEnc(level))
                if (categoryId.isNotBlank()) append("&categoryId=").append(urlEnc(categoryId))
            }
            val data = requestJson("GET", "/api/vocabulary/quiz$q")
            val qArr = data.optJSONArray("questions") ?: JSONArray()
            val questions = List(qArr.length()) { i ->
                val o = qArr.getJSONObject(i)
                val opts = o.optJSONArray("options").toStringList()
                val leftArr = o.optJSONArray("leftItems") ?: JSONArray()
                val rightArr = o.optJSONArray("rightItems") ?: JSONArray()
                QuizQuestionItem(
                    vocabularyId = o.optString("vocabularyId"),
                    questionType = o.optString("questionType"),
                    prompt = o.optString("prompt"),
                    hint = o.optString("hint"),
                    options = opts,
                    leftItems = List(leftArr.length()) { j ->
                        val l = leftArr.getJSONObject(j)
                        QuizMatchingLeft(
                            vocabularyId = l.optString("vocabularyId"),
                            word = l.optString("word"),
                            pronunciation = l.optString("pronunciation")
                        )
                    },
                    rightItems = List(rightArr.length()) { j ->
                        val r = rightArr.getJSONObject(j)
                        QuizMatchingRight(
                            optionId = r.optString("optionId"),
                            meaning = r.optString("meaning")
                        )
                    }
                )
            }
            QuizSessionData(quizType = data.optString("quizType", quizType), questions = questions)
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                buildOfflineQuizSession(uid, quizType, count, level, categoryId)?.let { return@safeCall it }
            }
            throw e
        }
    }

    suspend fun submitQuiz(
        quizType: String,
        timeTakenSeconds: Int,
        answers: List<QuizSubmissionAnswer>
    ): Result<QuizResultData> = safeCall {
        val uid = currentUidOrDefault()
        val arr = JSONArray()
        answers.forEach { a ->
            arr.put(
                JSONObject()
                    .put("vocabularyId", a.vocabularyId)
                    .put("questionType", a.questionType)
                    .put("selectedAnswer", a.selectedAnswer)
            )
        }
        val payload = JSONObject()
            .put("quizType", quizType)
            .put("timeTaken", timeTakenSeconds)
            .put("answers", arr)
        try {
            val data = requestJson("POST", "/api/vocabulary/quiz", payload)
            val resArr = data.optJSONArray("results") ?: JSONArray()
            QuizResultData(
                attemptId = data.optString("attemptId"),
                quizType = data.optString("quizType", quizType),
                totalQuestions = data.optInt("totalQuestions", answers.size),
                correctAnswers = data.optInt("correctAnswers", 0),
                wrongAnswers = data.optInt("wrongAnswers", 0),
                score = data.optInt("score", 0),
                timeTaken = data.optInt("timeTaken", timeTakenSeconds),
                results = List(resArr.length()) { i ->
                    val r = resArr.getJSONObject(i)
                    QuizResultRow(
                        vocabularyId = r.optString("vocabularyId"),
                        questionType = r.optString("questionType"),
                        word = r.optString("word"),
                        meaning = r.optString("meaning"),
                        selectedAnswer = r.optString("selectedAnswer"),
                        correctAnswer = r.optString("correctAnswer"),
                        isCorrect = r.optBoolean("isCorrect", false)
                    )
                }
            )
        } catch (ce: CancellationException) {
            throw ce
        } catch (err: Exception) {
            if (!shouldQueueOffline(err)) throw err
            val localResult = gradeQuizOffline(uid, quizType, timeTakenSeconds, answers)
            pendingQueue()?.enqueueAppendOnly(
                userId = uid,
                operationType = PendingOperationType.VOCAB_QUIZ_SUBMIT,
                entityId = localResult.attemptId,
                payloadJson = PendingSyncQueue.encodePayload(
                    VocabQuizSubmitQueuePayload(
                        quizType = quizType,
                        timeTaken = timeTakenSeconds,
                        answers = answers.map {
                            QuizAnswerDto(
                                vocabularyId = it.vocabularyId,
                                questionType = it.questionType,
                                selectedAnswer = it.selectedAnswer
                            )
                        },
                        clientAttemptId = localResult.attemptId
                    )
                ),
                idempotencyKey = "vocab_quiz:${localResult.attemptId}"
            )
            localResult
        }
    }

    suspend fun checkSentence(
        vocabularyId: String,
        sentence: String,
        targetWord: String = "",
        targetMeaning: String = ""
    ): Result<SentenceCheckResult> = runCatching {
        val isOnline = appContext?.let { NetworkMonitor.isDeviceOnline(it) } ?: true
        if (isOnline) {
            val remoteAttempt = runCatching {
                val payload = JSONObject()
                    .put("vocabularyId", vocabularyId)
                    .put("sentence", sentence)
                requestJson("POST", "/api/vocabulary/sentence-check", payload, NetworkClient.speaking)
            }
            remoteAttempt.getOrNull()?.let { remote ->
                val mode = remote.optString("checkerMode")
                if (mode == "ai" || mode == "rule_and_tool" || remote.optBoolean("usesAi", false)) {
                    return@runCatching parseSentenceCheckResponse(remote)
                }
            }
            remoteAttempt.exceptionOrNull()?.let { err ->
                if (err is BackendApiException) {
                    throw err.sanitizeForBackendFailure("Could not check sentence with AI right now. Please try again.")
                }
            }
        }

        val resolvedWord: Pair<String, String> = if (targetWord.isNotBlank()) {
            targetWord to targetMeaning
        } else {
            val cachedEntity = runCatching {
                vocabDao()?.getWordById(currentUidOrDefault(), vocabularyId)
            }.getOrNull()
            (cachedEntity?.word.orEmpty()) to (cachedEntity?.meaning.orEmpty())
        }

        SentenceRuleChecker.evaluate(
            targetWord = resolvedWord.first,
            targetMeaning = resolvedWord.second,
            sentence = sentence,
            isOnline = isOnline,
            httpClient = if (isOnline) NetworkClient.standard else null
        )
    }

    internal fun parseSentenceCheckResponse(remote: JSONObject): SentenceCheckResult {
        val issuesArr = remote.optJSONArray("issues") ?: JSONArray()
        val issues = List(issuesArr.length()) { idx ->
            val o = issuesArr.getJSONObject(idx)
            SentenceCheckIssue(
                source = o.optString("source", "ai"),
                ruleId = o.optString("ruleId"),
                category = o.optString("category", "Grammar"),
                title = o.optString("title"),
                message = o.optString("message"),
                messageBn = o.optString("messageBn"),
                original = o.optString("original"),
                suggestion = o.optString("suggestion"),
                severity = o.optString("severity", "warning")
            )
        }
        val mode = remote.optString("checkerMode", "ai")
        val usesAi = remote.optBoolean("usesAi", mode == "ai")
        val toolsObj = remote.optJSONObject("toolsUsed")
        val toolsUsed = SentenceToolsStatus(
            aiTeacher = toolsObj?.optString(
                "aiTeacher",
                if (usesAi) "active" else "unavailable"
            ) ?: if (usesAi) "active" else "unavailable",
            ruleValidator = toolsObj?.optString("ruleValidator", "active") ?: "active",
            customGrammar = toolsObj?.optString("customGrammar", "active") ?: "active",
            languageTool = toolsObj?.optString("languageTool", "unavailable") ?: "unavailable",
            dictionaryApi = toolsObj?.optString("dictionaryApi", "unavailable") ?: "unavailable"
        )
        val dictObj = remote.optJSONObject("dictionaryInfo")
        val dictInfo = dictObj?.let { d ->
            val posArr = d.optJSONArray("partsOfSpeech") ?: JSONArray()
            SentenceDictionaryInfo(
                word = d.optString("word"),
                phonetic = d.optString("phonetic"),
                partsOfSpeech = List(posArr.length()) { i -> posArr.optString(i) }.filter { it.isNotBlank() },
                definition = d.optString("definition")
            )
        }
        return SentenceCheckResult(
            aiConfigured = remote.optBoolean("aiConfigured", true),
            usesAi = usesAi,
            checkerMode = mode.ifBlank { if (usesAi) "ai" else "rule_and_tool" },
            score = remote.optInt("score", if (remote.optBoolean("isCorrect")) 100 else 65),
            isValidBasic = remote.optBoolean("isValidBasic", false),
            containsWord = remote.optBoolean("containsWord", false),
            isCorrect = remote.optBoolean("isCorrect", false),
            correctedSentence = remote.optString("correctedSentence"),
            feedbackBn = remote.optString("feedbackBn"),
            issues = issues,
            toolsUsed = toolsUsed,
            dictionaryInfo = dictInfo
        )
    }

    suspend fun fetchSpeakingOverview(): Result<VocabSpeakingOverview> = safeCall {
        val data = requestJson("GET", "/api/vocabulary/speaking")
        val arr = data.optJSONArray("sessions") ?: JSONArray()
        VocabSpeakingOverview(
            aiConfigured = data.optBoolean("aiConfigured", false),
            sessions = List(arr.length()) { i -> parseSpeakingSession(arr.getJSONObject(i)) }
        )
    }

    suspend fun submitSpeakingPractice(
        transcript: String,
        durationSeconds: Int,
        vocabularyIds: List<String>
    ): Result<VocabSpeakingSession> = safeCall(client = NetworkClient.speaking) {
        val payload = JSONObject()
            .put("transcript", transcript)
            .put("duration", durationSeconds)
            .put("vocabularyIds", JSONArray(vocabularyIds))
        val data = requestJson("POST", "/api/vocabulary/speaking", payload, NetworkClient.speaking)
        parseSpeakingSession(data.getJSONObject("session"))
    }

    suspend fun fetchProgressAnalytics(): Result<VocabProgressAnalytics> = safeCall {
        val uid = currentUidOrDefault()
        try {
            val data = requestJson("GET", "/api/vocabulary/progress")
            progressDao()?.upsert(
                LearningProgressEntity(
                    userId = uid,
                    progressKey = KEY_ROOM_PROGRESS_ANALYTICS,
                    moduleType = "vocabulary",
                    entityId = KEY_ROOM_PROGRESS_ANALYTICS,
                    status = "active",
                    progressPercent = 0,
                    payloadJson = data.toString(),
                    syncState = SyncStatus.SYNCED,
                    updatedAtMs = System.currentTimeMillis()
                )
            )
            parseProgressAnalytics(data)
        } catch (ce: CancellationException) {
            throw ce
        } catch (e: Exception) {
            if (!isAuthOrMissingFailure(e)) {
                val cachedJson = progressDao()?.getByKey(uid, KEY_ROOM_PROGRESS_ANALYTICS)?.payloadJson
                if (!cachedJson.isNullOrBlank()) {
                    return@safeCall parseProgressAnalytics(JSONObject(cachedJson))
                }
                val words = vocabDao()?.getAnyCachedWords(uid, 500).orEmpty()
                if (words.isNotEmpty()) {
                    return@safeCall VocabProgressAnalytics(
                        timezone = getCachedSettingsLocally()?.timezone ?: "Asia/Dhaka",
                        newCount = words.count { it.status == "new" },
                        learningCount = words.count { it.status == "learning" },
                        reviewCount = words.count { it.status == "review" },
                        masteredCount = words.count { it.status == "mastered" || it.isKnown }
                    )
                }
            }
            throw e
        }
    }

    private fun parseProgressAnalytics(data: JSONObject): VocabProgressAnalytics {
        val weeklyArr = data.optJSONArray("weeklyActivity") ?: JSONArray()
        val breakdown = data.optJSONObject("statusBreakdown") ?: JSONObject()
        val quizStats = data.optJSONObject("quizStats") ?: JSONObject()
        val speakingStats = data.optJSONObject("speakingStats") ?: JSONObject()
        return VocabProgressAnalytics(
            timezone = data.optString("timezone", "Asia/Dhaka"),
            streak = data.optInt("streak", 0),
            weeklyActivity = List(weeklyArr.length()) { i ->
                val w = weeklyArr.getJSONObject(i)
                WeeklyActivityPoint(
                    date = w.optString("date"),
                    newWords = w.optInt("newWords", 0),
                    reviewedWords = w.optInt("reviewedWords", 0),
                    quizCount = w.optInt("quizCount", 0),
                    speakingMinutes = w.optInt("speakingMinutes", 0),
                    isGoalCompleted = w.optBoolean("isGoalCompleted", false)
                )
            },
            newCount = breakdown.optInt("new", 0),
            learningCount = breakdown.optInt("learning", 0),
            reviewCount = breakdown.optInt("review", 0),
            masteredCount = breakdown.optInt("mastered", 0),
            totalQuizzes = quizStats.optInt("totalQuizzes", 0),
            averageQuizScore = quizStats.optInt("averageScore", 0),
            quizAccuracyPercent = quizStats.optInt("accuracyPercent", 0),
            totalSpeakingSessions = speakingStats.optInt("totalSessions", 0),
            avgGrammarScore = speakingStats.optInt("avgGrammarScore", 0),
            avgVocabularyScore = speakingStats.optInt("avgVocabularyScore", 0),
            avgFluencyScore = speakingStats.optInt("avgFluencyScore", 0)
        )
    }

    suspend fun fetchSettings(): Result<VocabSettings> = safeCall {
        val firestoreSettings = readSettingsFromFirestore()
        if (firestoreSettings != null) {
            cacheSettingsLocally(firestoreSettings)
            return@safeCall firestoreSettings
        }

        val remoteResult = runCatching {
            val data = requestJson("GET", "/api/vocabulary/settings")
            parseSettings(data.getJSONObject("settings"))
        }
        val localCached = getCachedSettingsLocally()
        val remote = remoteResult.getOrNull()

        when {
            remote != null && remote.dailyGoal > MIN_DAILY_GOAL -> {
                cacheSettingsLocally(remote)
                remote
            }
            localCached != null -> localCached
            remote != null -> {
                cacheSettingsLocally(remote)
                remote
            }
            else -> throw (remoteResult.exceptionOrNull()
                ?: IllegalStateException("Failed to load vocabulary settings."))
        }
    }

    suspend fun saveSettings(settings: VocabSettings): Result<VocabSettings> = safeCall {
        val uid = currentUidOrDefault()
        val normalized = normalizeVocabSettings(settings)
        cacheSettingsLocally(normalized)
        updateCachedDashboardGoal(normalized.dailyGoal)

        val firestoreResult = saveSettingsToFirestore(normalized)
        val backendResult = syncSettingsToBackend(normalized)

        if (backendResult.isFailure && shouldQueueOffline(backendResult.exceptionOrNull())) {
            pendingQueue()?.enqueueCoalesced(
                userId = uid,
                operationType = PendingOperationType.VOCAB_SETTINGS_UPDATE,
                entityId = "vocab_settings",
                payloadJson = PendingSyncQueue.encodePayload(
                    VocabSettingsDto(
                        dailyGoal = normalized.dailyGoal,
                        preferredLevel = normalized.preferredLevel,
                        preferredCategoryIds = normalized.preferredCategoryIds,
                        autoPronounce = normalized.autoPronounce,
                        reminderEnabled = normalized.reminderEnabled,
                        reminderTime = normalized.reminderTime,
                        timezone = normalized.timezone
                    )
                ),
                idempotencyKey = "vocab_settings:$uid"
            )
        } else if (firestoreResult.isFailure && backendResult.isFailure && prefs == null && db() == null) {
            throw (firestoreResult.exceptionOrNull()
                ?: backendResult.exceptionOrNull()
                ?: IllegalStateException("Could not save settings."))
        }
        normalized
    }

    // ---------- Admin Vocabulary APIs ----------

    suspend fun checkIsAdmin(): Boolean = withContext(Dispatchers.IO) {
        runCatching {
            requestJson("GET", "/api/v1/admin/me").optBoolean("admin", false)
        }.getOrDefault(false)
    }

    suspend fun adminListWords(
        page: Int = 1,
        search: String = "",
        level: String = "ALL",
        categoryId: String = "",
        published: String = "all"
    ): Result<PaginatedWordsData> = safeCall {
        val q = buildString {
            append("?page=").append(page).append("&limit=20")
            if (search.isNotBlank()) append("&search=").append(urlEnc(search))
            if (level.isNotBlank() && level != "ALL") append("&level=").append(urlEnc(level))
            if (categoryId.isNotBlank()) append("&categoryId=").append(urlEnc(categoryId))
            if (published != "all") append("&published=").append(urlEnc(published))
        }
        val data = requestJson("GET", "/api/admin/vocabulary/words$q")
        PaginatedWordsData(
            items = parseWordArray(data.optJSONArray("items")),
            page = data.optInt("page", page),
            limit = data.optInt("limit", 20),
            total = data.optInt("total", 0),
            totalPages = data.optInt("totalPages", 1)
        )
    }

    suspend fun adminSaveWord(word: VocabWord): Result<String> = safeCall {
        val exArr = JSONArray()
        word.examples.forEach { ex ->
            if (ex.en.isNotBlank() || ex.bn.isNotBlank()) {
                exArr.put(JSONObject().put("en", ex.en.trim()).put("bn", ex.bn.trim()))
            }
        }
        val payload = JSONObject()
            .put("word", word.word.trim())
            .put("meaning", word.meaning.trim())
            .put("partOfSpeech", word.partOfSpeech.trim())
            .put(
                "verbForms",
                JSONObject()
                    .put("v1", word.verbForms.v1.trim())
                    .put("v2", word.verbForms.v2.trim())
                    .put("v3", word.verbForms.v3.trim())
            )
            .put("level", word.level)
            .put("examples", exArr)
            .put("antonyms", JSONArray(word.antonyms))
            .put("difficulty", word.difficulty)
            .put("isPublished", word.isPublished)
            .put("sortOrder", word.sortOrder)

        if (word.categoryId.isNotBlank()) {
            payload.put("categoryId", word.categoryId)
        } else if (word.categoryName.isNotBlank()) {
            payload.put("category", word.categoryName.trim())
        }

        val data = if (word.id.isBlank()) {
            requestJson("POST", "/api/admin/vocabulary/words", payload)
        } else {
            requestJson("PUT", "/api/admin/vocabulary/words/${word.id}", payload)
        }
        data.optString("id", word.id)
    }

    suspend fun adminTogglePublish(wordId: String, isPublished: Boolean): Result<Boolean> = safeCall {
        val payload = JSONObject().put("isPublished", isPublished)
        val data = requestJson("PUT", "/api/admin/vocabulary/words/$wordId", payload)
        data.optBoolean("isPublished", isPublished)
    }

    suspend fun adminDeleteWord(wordId: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/admin/vocabulary/words/$wordId").let { }
    }

    suspend fun adminListCategories(): Result<List<VocabCategorySummary>> = safeCall {
        val data = requestJson("GET", "/api/admin/vocabulary/categories")
        parseCategoryArray(data.optJSONArray("categories"))
    }

    suspend fun adminSaveCategory(
        id: String?,
        name: String,
        description: String,
        parentId: String?,
        isActive: Boolean
    ): Result<String> = safeCall {
        val payload = JSONObject()
            .put("name", name.trim())
            .put("description", description.trim())
            .put("isActive", isActive)
        if (!parentId.isNullOrBlank()) payload.put("parentId", parentId) else payload.put("parentId", JSONObject.NULL)
        val data = if (id.isNullOrBlank()) {
            requestJson("POST", "/api/admin/vocabulary/categories", payload)
        } else {
            requestJson("PUT", "/api/admin/vocabulary/categories/$id", payload)
        }
        data.optString("id", id.orEmpty())
    }

    suspend fun adminDeleteCategory(categoryId: String): Result<Unit> = safeCall {
        requestJson("DELETE", "/api/admin/vocabulary/categories/$categoryId").let { }
    }

    suspend fun adminImportCsv(csvText: String): Result<CsvImportSummary> = safeCall {
        val payload = JSONObject().put("csv", csvText)
        val data = requestJson("POST", "/api/admin/vocabulary/import", payload, NetworkClient.admin)
        CsvImportSummary(
            totalRows = data.optInt("totalRows", 0),
            inserted = data.optInt("inserted", 0),
            duplicates = data.optInt("duplicates", 0),
            errors = data.optJSONArray("errors").toStringList(),
            updated = data.optInt("updated", 0)
        )
    }

    // ---------- Room Persistence & Offline Helpers ----------

    private fun isAuthOrMissingFailure(error: Throwable?): Boolean {
        val http = (error as? BackendApiException)?.httpStatus ?: return false
        return http == 401 || http == 403 || http == 404
    }

    private fun shouldQueueOffline(error: Throwable?): Boolean {
        val http = (error as? BackendApiException)?.httpStatus ?: return true
        return http >= 500 || http == 408 || http == 429
    }

    private suspend fun persistWordsInRoom(userId: String, words: List<VocabWord>) {
        val dao = vocabDao() ?: return
        if (words.isEmpty()) return
        val nowMs = System.currentTimeMillis()
        val entities = words.filter { it.id.isNotBlank() }.map { word ->
            val existing = dao.getWordById(userId, word.id)
            word.toEntity(userId = userId, existing = existing, nowMs = nowMs)
        }
        if (entities.isNotEmpty()) {
            dao.upsertWords(entities)
        }
    }

    private suspend fun persistDailyWordsInRoom(
        userId: String,
        dateKey: String,
        allFetched: List<VocabWord>,
        dailyIds: Set<String>
    ) {
        val dao = vocabDao() ?: return
        if (allFetched.isEmpty()) return
        val nowMs = System.currentTimeMillis()
        val distinct = allFetched.filter { it.id.isNotBlank() }.distinctBy { it.id }
        val dailyEntities = distinct.filter { it.id in dailyIds }.map { word ->
            val existing = dao.getWordById(userId, word.id)
            word.toEntity(
                userId = userId,
                existing = existing,
                isInDailyList = true,
                dailyListDate = dateKey,
                nowMs = nowMs
            )
        }
        val nonDailyEntities = distinct.filter { it.id !in dailyIds }.map { word ->
            val existing = dao.getWordById(userId, word.id)
            word.toEntity(
                userId = userId,
                existing = existing,
                isInDailyList = false,
                dailyListDate = existing?.dailyListDate,
                nowMs = nowMs
            )
        }
        dao.replaceDailySessionWords(userId, dailyEntities)
        if (nonDailyEntities.isNotEmpty()) {
            dao.upsertWords(nonDailyEntities)
        }
    }

    private suspend fun updateWordLearnedInRoom(
        userId: String,
        vocabularyId: String,
        knowsWord: Boolean,
        dateKey: String
    ) {
        val dao = vocabDao() ?: return
        val existing = dao.getWordById(userId, vocabularyId) ?: return
        dao.upsertWords(
            listOf(
                existing.copy(
                    status = if (knowsWord) "mastered" else "learning",
                    isKnown = knowsWord,
                    learnedAt = existing.learnedAt ?: dateKey,
                    isInDailyList = false,
                    updatedAtMs = System.currentTimeMillis()
                )
            )
        )
    }

    private suspend fun applyReviewProgressLocally(
        userId: String,
        vocabularyId: String,
        quality: Int,
        progress: VocabWordProgress
    ) {
        if (progress.status.equals("mastered", ignoreCase = true) || progress.isKnown) {
            saveKnownWordLocally(vocabularyId, true)
        } else if (progress.status.equals("learning", ignoreCase = true) || quality < 3) {
            saveKnownWordLocally(vocabularyId, false)
        }
        val dao = vocabDao() ?: return
        val existing = dao.getWordById(userId, vocabularyId) ?: return
        dao.upsertWords(
            listOf(
                existing.copy(
                    status = progress.status,
                    isFavorite = progress.isFavorite,
                    isKnown = progress.isKnown,
                    correctCount = maxOf(existing.correctCount, progress.correctCount),
                    wrongCount = maxOf(existing.wrongCount, progress.wrongCount),
                    reviewCount = maxOf(existing.reviewCount, progress.reviewCount),
                    intervalDays = progress.intervalDays,
                    easeFactor = progress.easeFactor,
                    repetition = progress.repetition,
                    lastQuality = progress.lastQuality ?: quality,
                    nextReviewAt = progress.nextReviewAt,
                    learnedAt = progress.learnedAt ?: existing.learnedAt,
                    updatedAtMs = System.currentTimeMillis()
                )
            )
        )
    }

    private fun computeLocalSm2Progress(
        existing: com.example.data.local.VocabularyEntity?,
        quality: Int
    ): VocabWordProgress {
        val q = quality.coerceIn(0, 5)
        val prevEase = existing?.easeFactor ?: 2.5
        val prevRep = existing?.repetition ?: 0
        val prevInterval = existing?.intervalDays ?: 0
        val nextRep = if (q < 3) 0 else prevRep + 1
        val nextInterval = when {
            q < 3 -> 1
            nextRep == 1 -> 1
            nextRep == 2 -> 6
            else -> (prevInterval.coerceAtLeast(1) * prevEase).roundToInt().coerceAtLeast(1)
        }
        val nextEase = (prevEase + (0.1 - (5 - q) * (0.08 + (5 - q) * 0.02))).coerceAtLeast(1.3)
        val nextStatus = when {
            q < 3 -> "learning"
            nextRep >= 3 && nextInterval >= 14 -> "mastered"
            else -> "review"
        }
        val nextReviewIso = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }.format(Date(System.currentTimeMillis() + nextInterval * 86_400_000L))

        return VocabWordProgress(
            status = nextStatus,
            isFavorite = existing?.isFavorite ?: false,
            correctCount = (existing?.correctCount ?: 0) + if (q >= 3) 1 else 0,
            wrongCount = (existing?.wrongCount ?: 0) + if (q < 3) 1 else 0,
            reviewCount = (existing?.reviewCount ?: 0) + 1,
            intervalDays = nextInterval,
            easeFactor = nextEase,
            repetition = nextRep,
            lastQuality = q,
            nextReviewAt = nextReviewIso,
            learnedAt = existing?.learnedAt,
            isKnown = nextStatus == "mastered" || (existing?.isKnown == true && q >= 3)
        )
    }

    private suspend fun buildOfflineQuizSession(
        userId: String,
        quizType: String,
        count: Int,
        level: String,
        categoryId: String
    ): QuizSessionData? {
        val dao = vocabDao() ?: return null
        val filtered = dao.getWordsPage(userId, level, categoryId, 0, "", 60, 0)
        val pool = (if (filtered.size >= 4) filtered else dao.getAnyCachedWords(userId, 60))
            .map { it.toDomain() }
            .filter { it.word.isNotBlank() && it.meaning.isNotBlank() }
        if (pool.size < 4) return null

        val chosen = pool.shuffled().take(count.coerceIn(1, pool.size))
        if (quizType == "matching") {
            val left = chosen.map {
                offlineQuizCorrectAnswers[it.id] = it.id
                QuizMatchingLeft(vocabularyId = it.id, word = it.word, pronunciation = it.pronunciation)
            }
            val right = chosen.shuffled().map {
                QuizMatchingRight(optionId = it.id, meaning = it.meaning)
            }
            return QuizSessionData(
                quizType = quizType,
                questions = listOf(
                    QuizQuestionItem(
                        vocabularyId = "matching",
                        questionType = "matching",
                        prompt = "Match each English word with its Bangla meaning",
                        leftItems = left,
                        rightItems = right
                    )
                )
            )
        }

        val questions = chosen.mapIndexed { idx, w ->
            val qType = when (quizType) {
                "en_to_bn", "bn_to_en" -> quizType
                else -> if (idx % 2 == 0) "en_to_bn" else "bn_to_en"
            }
            val distractors = pool.filter { it.id != w.id }.shuffled().take(3)
            if (qType == "bn_to_en") {
                offlineQuizCorrectAnswers[w.id] = w.word
                val opts = (listOf(w.word) + distractors.map { it.word }).shuffled()
                QuizQuestionItem(
                    vocabularyId = w.id,
                    questionType = qType,
                    prompt = w.meaning,
                    hint = w.partOfSpeech,
                    options = opts
                )
            } else {
                offlineQuizCorrectAnswers[w.id] = w.meaning
                val opts = (listOf(w.meaning) + distractors.map { it.meaning }).shuffled()
                QuizQuestionItem(
                    vocabularyId = w.id,
                    questionType = qType,
                    prompt = w.word,
                    hint = w.pronunciation,
                    options = opts
                )
            }
        }
        return QuizSessionData(quizType = quizType, questions = questions)
    }

    private suspend fun gradeQuizOffline(
        userId: String,
        quizType: String,
        timeTakenSeconds: Int,
        answers: List<QuizSubmissionAnswer>
    ): QuizResultData {
        val dao = vocabDao()
        var correct = 0
        val rows = answers.map { ans ->
            val entity = dao?.getWordById(userId, ans.vocabularyId)
            val expected = offlineQuizCorrectAnswers[ans.vocabularyId] ?: when (ans.questionType) {
                "bn_to_en" -> entity?.word.orEmpty()
                "matching" -> ans.vocabularyId
                else -> entity?.meaning.orEmpty()
            }
            val isRight = expected.isNotBlank() && ans.selectedAnswer.trim().equals(expected.trim(), ignoreCase = true)
            if (isRight) correct += 1
            QuizResultRow(
                vocabularyId = ans.vocabularyId,
                questionType = ans.questionType,
                word = entity?.word.orEmpty(),
                meaning = entity?.meaning.orEmpty(),
                selectedAnswer = ans.selectedAnswer,
                correctAnswer = expected,
                isCorrect = isRight
            )
        }
        val total = answers.size.coerceAtLeast(1)
        val wrong = (answers.size - correct).coerceAtLeast(0)
        val scorePct = ((correct * 100.0) / total).roundToInt()
        return QuizResultData(
            attemptId = "offline_quiz_${UUID.randomUUID()}",
            quizType = quizType,
            totalQuestions = answers.size,
            correctAnswers = correct,
            wrongAnswers = wrong,
            score = scorePct,
            timeTaken = timeTakenSeconds,
            results = rows
        )
    }

    // ---------- Helpers ----------

    private suspend fun <T> safeCall(
        client: OkHttpClient = NetworkClient.standard,
        block: suspend () -> T
    ): Result<T> = withContext(Dispatchers.IO) {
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
        client: OkHttpClient = NetworkClient.standard
    ): JSONObject = NetworkClient.executeAuthorizedJson(
        method = method,
        path = path,
        body = body,
        client = client,
        notFoundHint = "Vocabulary API not found on server (404). Deploy latest backend to Vercel."
    )

    private fun normalizeVocabSettings(settings: VocabSettings): VocabSettings =
        Companion.normalizeVocabSettings(settings)

    private fun isPermissionDenied(error: Throwable): Boolean =
        generateSequence(error) { it.cause }
            .filterIsInstance<FirebaseFirestoreException>()
            .any { it.code == FirebaseFirestoreException.Code.PERMISSION_DENIED }

    private suspend fun saveSettingsToFirestore(settings: VocabSettings): Result<Unit> {
        if (firestorePrefsUnavailable) {
            return Result.failure(IllegalStateException("Firestore vocabulary preferences unavailable"))
        }
        val db = firestore ?: return Result.failure(IllegalStateException("Firestore unavailable"))
        val uid = Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() }
            ?: return Result.failure(IllegalStateException("User must be signed in before saving settings."))
        val docPath = "users/$uid/preferences/vocabulary"
        return try {
            val docRef = db.collection("users")
                .document(uid)
                .collection("preferences")
                .document("vocabulary")
            val snapshot = docRef.get().await()
            val payload = hashMapOf<String, Any>(
                "userId" to uid,
                "dailyGoal" to settings.dailyGoal,
                "preferredLevel" to settings.preferredLevel,
                "preferredCategoryIds" to settings.preferredCategoryIds,
                "autoPronounce" to settings.autoPronounce,
                "reminderEnabled" to settings.reminderEnabled,
                "reminderTime" to settings.reminderTime,
                "timezone" to settings.timezone,
                "updatedAt" to FieldValue.serverTimestamp()
            )
            if (!snapshot.exists() || snapshot.getTimestamp("createdAt") == null) {
                payload["createdAt"] = FieldValue.serverTimestamp()
                docRef.set(payload).await()
            } else {
                docRef.update(payload).await()
            }
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (isPermissionDenied(e)) {
                firestorePrefsUnavailable = true
                Log.w(TAG, "Firestore vocabulary preferences write skipped (rules not deployed on remote project).")
            } else {
                handleFirestoreError(e, OperationType.WRITE, docPath)
            }
            Result.failure(e)
        }
    }

    private suspend fun readSettingsFromFirestore(): VocabSettings? {
        if (firestorePrefsUnavailable) return null
        val db = firestore ?: return null
        val uid = Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } ?: return null
        val docPath = "users/$uid/preferences/vocabulary"
        return try {
            val snap = db.collection("users")
                .document(uid)
                .collection("preferences")
                .document("vocabulary")
                .get()
                .await()
            if (!snap.exists()) return null
            val rawCategories = (snap.get("preferredCategoryIds") as? List<*>)
                ?.mapNotNull { it as? String }
                ?.filter { it.isNotBlank() }
                .orEmpty()
            normalizeVocabSettings(
                VocabSettings(
                    dailyGoal = snap.getLong("dailyGoal")?.toInt() ?: MIN_DAILY_GOAL,
                    preferredLevel = snap.getString("preferredLevel") ?: "A1",
                    preferredCategoryIds = rawCategories,
                    autoPronounce = snap.getBoolean("autoPronounce") ?: true,
                    reminderEnabled = snap.getBoolean("reminderEnabled") ?: false,
                    reminderTime = snap.getString("reminderTime") ?: "20:00",
                    timezone = snap.getString("timezone") ?: "Asia/Dhaka"
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            if (isPermissionDenied(e)) {
                firestorePrefsUnavailable = true
                Log.w(TAG, "Firestore vocabulary preferences read skipped (rules not deployed on remote project).")
            } else {
                handleFirestoreError(e, OperationType.GET, docPath)
            }
            null
        }
    }

    private suspend fun syncSettingsToBackend(settings: VocabSettings): Result<VocabSettings> {
        fun buildPayload(goal: Int): JSONObject = JSONObject()
            .put("dailyGoal", goal)
            .put("preferredLevel", settings.preferredLevel)
            .put("preferredCategoryIds", JSONArray(settings.preferredCategoryIds))
            .put("autoPronounce", settings.autoPronounce)
            .put("reminderEnabled", settings.reminderEnabled)
            .put("reminderTime", settings.reminderTime)
            .put("timezone", settings.timezone)

        return runCatching {
            val data = requestJson("PUT", "/api/vocabulary/settings", buildPayload(settings.dailyGoal))
            parseSettings(data.getJSONObject("settings"))
        }.recoverCatching { err ->
            // If an older deployed backend still rejects dailyGoal > 5 with HTTP 400,
            // keep the remaining preferences synced in MongoDB with dailyGoal = 5.
            if (settings.dailyGoal > MIN_DAILY_GOAL && err is BackendApiException && err.httpStatus == 400) {
                val data = requestJson("PUT", "/api/vocabulary/settings", buildPayload(MIN_DAILY_GOAL))
                parseSettings(data.getJSONObject("settings"))
            } else {
                throw err
            }
        }
    }

    private suspend fun resolveEffectiveDailyGoal(remoteGoal: Int): Int {
        val localGoal = getCachedSettingsLocally()?.dailyGoal
        if (localGoal != null) return localGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
        val firestoreSettings = readSettingsFromFirestore()
        if (firestoreSettings != null) {
            cacheSettingsLocally(firestoreSettings)
            return firestoreSettings.dailyGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
        }
        return remoteGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
    }

    private suspend fun fetchAllLearningWordIds(): Set<String> {
        val collected = mutableSetOf<String>()
        var page = 1
        var succeeded = false
        while (page <= 4) {
            val res = try {
                requestJson("GET", "/api/vocabulary/review/due?tab=learning&page=$page&limit=50")
            } catch (e: CancellationException) {
                throw e
            } catch (_: Exception) {
                break
            }
            succeeded = true
            val arr = res.optJSONArray("items") ?: break
            if (arr.length() == 0) break
            for (i in 0 until arr.length()) {
                val id = arr.optJSONObject(i)?.optString("id").orEmpty()
                if (id.isNotBlank()) collected.add(id)
            }
            val total = res.optInt("total", collected.size)
            if (collected.size >= total || arr.length() < 50) break
            page += 1
        }
        if (succeeded && prefs != null) {
            prefs.edit().putStringSet("${KEY_LEARNING_WORD_IDS_PREFIX}${currentUidOrDefault()}", collected).apply()
        }
        return collected
    }

    private suspend fun supplementDailyWordsIfNeeded(
        initialUnlearned: List<VocabWord>,
        targetCount: Int,
        dateKey: String,
        initialExcludedIds: Set<String> = emptySet()
    ): List<VocabWord> {
        if (initialUnlearned.size >= targetCount) return initialUnlearned.take(targetCount)
        val settings = getCachedSettingsLocally() ?: readSettingsFromFirestore()
        val level = settings?.preferredLevel?.takeIf { it.isNotBlank() && it != "ALL" }
        val seenIds = (initialExcludedIds + initialUnlearned.map { it.id })
            .filter { it.isNotBlank() }
            .toMutableSet()
        val combined = initialUnlearned.toMutableList()

        suspend fun fetchMore(levelFilter: String?) {
            if (combined.size >= targetCount) return
            var page = 1
            val maxPagesToScan = 6
            val pageSize = targetCount.coerceIn(25, 50)
            while (combined.size < targetCount && page <= maxPagesToScan) {
                val q = buildString {
                    append("?page=").append(page)
                    append("&limit=").append(pageSize)
                    if (!levelFilter.isNullOrBlank()) append("&level=").append(urlEnc(levelFilter))
                }
                val pageData = runCatching { requestJson("GET", "/api/vocabulary/words$q") }.getOrNull() ?: break
                val candidates = parseWordArray(pageData.optJSONArray("items"))
                if (candidates.isEmpty()) break
                for (word in candidates) {
                    if (combined.size >= targetCount) break
                    if (
                        word.id.isNotBlank() &&
                        seenIds.add(word.id) &&
                        !isWordKnownOrLearned(word) &&
                        !isMarkedDailyLocally(word.id, dateKey)
                    ) {
                        combined.add(word)
                    }
                }
                val totalPages = pageData.optInt("totalPages", 1).coerceAtLeast(1)
                if (page >= totalPages) break
                page += 1
            }
        }

        fetchMore(level)
        if (combined.size < targetCount && level != null) {
            fetchMore(null)
        }
        return combined
    }

    private fun settingsCacheKey(): String = "${KEY_SETTINGS_PREFIX}${currentUidOrDefault()}"

    private fun cacheSettingsLocally(settings: VocabSettings) {
        if (prefs == null) return
        val json = JSONObject()
            .put("dailyGoal", settings.dailyGoal)
            .put("preferredLevel", settings.preferredLevel)
            .put("preferredCategoryIds", JSONArray(settings.preferredCategoryIds))
            .put("autoPronounce", settings.autoPronounce)
            .put("reminderEnabled", settings.reminderEnabled)
            .put("reminderTime", settings.reminderTime)
            .put("timezone", settings.timezone)
        prefs.edit().putString(settingsCacheKey(), json.toString()).apply()
    }

    private fun getCachedSettingsLocally(): VocabSettings? {
        val raw = prefs?.getString(settingsCacheKey(), null) ?: return null
        return runCatching { parseSettings(JSONObject(raw)) }.getOrNull()
    }

    private fun updateCachedDashboardGoal(dailyGoal: Int) {
        val raw = prefs?.getString(KEY_DASHBOARD_CACHE, null) ?: return
        runCatching {
            val obj = JSONObject(raw)
            obj.put("dailyGoal", dailyGoal)
            obj.put("isGoalCompleted", obj.optInt("newWordsDone", 0) >= dailyGoal)
            cacheDashboardJson(obj.toString())
        }
    }

    private fun updateCachedDashboardProgress(dailyGoal: Int, newWordsDone: Int) {
        val raw = prefs?.getString(KEY_DASHBOARD_CACHE, null) ?: return
        runCatching {
            val obj = JSONObject(raw)
            obj.put("dailyGoal", dailyGoal)
            obj.put("newWordsDone", newWordsDone)
            obj.put("isGoalCompleted", newWordsDone >= dailyGoal)
            cacheDashboardJson(obj.toString())
        }
    }

    private fun updateCachedDashboardBookmarksDelta(delta: Int) {
        if (delta == 0) return
        val raw = prefs?.getString(KEY_DASHBOARD_CACHE, null) ?: return
        runCatching {
            val obj = JSONObject(raw)
            val nextCount = (obj.optInt("bookmarksCount", 0) + delta).coerceAtLeast(0)
            obj.put("bookmarksCount", nextCount)
            cacheDashboardJson(obj.toString())
        }
    }

    private fun currentUidOrDefault(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    private fun resolveTodayDateKey(serverDate: String?, timezoneOverride: String? = null): String {
        val uid = currentUidOrDefault()
        val trimmed = serverDate?.trim().orEmpty()
        if (Regex("^\\d{4}-\\d{2}-\\d{2}$").matches(trimmed)) {
            prefs?.edit()?.putString("${KEY_LAST_DATE_PREFIX}$uid", trimmed)?.apply()
            return trimmed
        }
        val cachedDate = prefs?.getString("${KEY_LAST_DATE_PREFIX}$uid", null)
        val tzId = timezoneOverride?.takeIf { it.isNotBlank() }
            ?: getCachedSettingsLocally()?.timezone
            ?: "Asia/Dhaka"
        val localToday = runCatching {
            SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
                timeZone = TimeZone.getTimeZone(tzId)
            }.format(Date())
        }.getOrElse {
            SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Date())
        }
        return if (!cachedDate.isNullOrBlank() && cachedDate == localToday) cachedDate else localToday
    }

    private fun recordDailyLearnedLocally(
        wordId: String,
        dateKey: String,
        remoteFloor: Int,
        isOverflow: Boolean,
        effectiveGoal: Int
    ): Int {
        if (prefs == null || wordId.isBlank()) {
            return remoteFloor.coerceIn(0, effectiveGoal)
        }
        val uid = currentUidOrDefault()
        val allKey = "${KEY_DAILY_LEARNED_PREFIX}${uid}_$dateKey"
        val extraKey = "${KEY_DAILY_EXTRA_PREFIX}${uid}_$dateKey"
        val floorKey = "${KEY_DAILY_FLOOR_PREFIX}${uid}_$dateKey"

        val allIds = prefs.getStringSet(allKey, emptySet()).orEmpty().toMutableSet()
        allIds.add(wordId)

        val extraIds = prefs.getStringSet(extraKey, emptySet()).orEmpty().toMutableSet()
        if (isOverflow) {
            extraIds.add(wordId)
        } else {
            extraIds.remove(wordId)
        }

        val updatedFloor = maxOf(prefs.getInt(floorKey, 0), remoteFloor)

        prefs.edit()
            .putStringSet(allKey, allIds)
            .putStringSet(extraKey, extraIds)
            .putInt(floorKey, updatedFloor)
            .apply()

        return computeEffectiveDoneCount(
            remoteDone = updatedFloor,
            localAllCount = allIds.size,
            overflowCount = extraIds.size,
            effectiveGoal = effectiveGoal
        )
    }

    private fun mergeTodayDoneCount(dateKey: String, remoteDone: Int, effectiveGoal: Int): Int {
        if (prefs == null) return remoteDone.coerceIn(0, effectiveGoal)
        val uid = currentUidOrDefault()
        val allCount = prefs.getStringSet("${KEY_DAILY_LEARNED_PREFIX}${uid}_$dateKey", emptySet()).orEmpty().size
        val extraCount = prefs.getStringSet("${KEY_DAILY_EXTRA_PREFIX}${uid}_$dateKey", emptySet()).orEmpty().size
        val storedFloor = prefs.getInt("${KEY_DAILY_FLOOR_PREFIX}${uid}_$dateKey", 0)
        val bestRemote = maxOf(remoteDone, storedFloor)
        if (remoteDone > storedFloor) {
            prefs.edit().putInt("${KEY_DAILY_FLOOR_PREFIX}${uid}_$dateKey", remoteDone).apply()
        }
        return computeEffectiveDoneCount(
            remoteDone = bestRemote,
            localAllCount = allCount,
            overflowCount = extraCount,
            effectiveGoal = effectiveGoal
        )
    }

    private fun cacheDashboardJson(raw: String) {
        prefs?.edit()?.putString(KEY_DASHBOARD_CACHE, raw)?.apply()
    }

    private fun saveKnownWordLocally(wordId: String, knowsWord: Boolean) {
        if (prefs == null || wordId.isBlank()) return
        val uid = currentUidOrDefault()
        val knownKey = "${KEY_KNOWN_WORD_IDS_PREFIX}$uid"
        val knownSet = prefs.getStringSet(knownKey, emptySet()).orEmpty().toMutableSet()
        val learningKey = "${KEY_LEARNING_WORD_IDS_PREFIX}$uid"
        val learningSet = prefs.getStringSet(learningKey, emptySet()).orEmpty().toMutableSet()
        if (knowsWord) {
            knownSet.add(wordId)
            learningSet.remove(wordId)
        } else {
            knownSet.remove(wordId)
            learningSet.add(wordId)
        }
        prefs.edit()
            .putStringSet(knownKey, knownSet)
            .putStringSet(learningKey, learningSet)
            .apply()
    }

    private fun isLocallyMarkedKnown(wordId: String): Boolean {
        if (prefs == null || wordId.isBlank()) return false
        val uid = currentUidOrDefault()
        val uidSet = prefs.getStringSet("${KEY_KNOWN_WORD_IDS_PREFIX}$uid", null)
        if (uidSet != null) return uidSet.contains(wordId)
        return prefs.getStringSet(KEY_KNOWN_WORD_IDS, emptySet()).orEmpty().contains(wordId)
    }

    private fun isLocallyMarkedLearning(wordId: String): Boolean {
        if (prefs == null || wordId.isBlank()) return false
        return prefs.getStringSet("${KEY_LEARNING_WORD_IDS_PREFIX}${currentUidOrDefault()}", emptySet())
            .orEmpty()
            .contains(wordId)
    }

    private fun isMarkedDailyLocally(wordId: String, dateKey: String): Boolean {
        if (prefs == null || wordId.isBlank()) return false
        val uid = currentUidOrDefault()
        return prefs.getStringSet("${KEY_DAILY_LEARNED_PREFIX}${uid}_$dateKey", emptySet())
            .orEmpty()
            .contains(wordId) ||
            prefs.getStringSet("${KEY_DAILY_EXTRA_PREFIX}${uid}_$dateKey", emptySet())
                .orEmpty()
                .contains(wordId)
    }

    private fun parseDashboard(data: JSONObject, fromCache: Boolean): VocabDashboardData {
        val actArr = data.optJSONArray("recentActivity") ?: JSONArray()
        return VocabDashboardData(
            greetingName = data.optString("greetingName", "Learner"),
            date = data.optString("date"),
            timezone = data.optString("timezone", "Asia/Dhaka"),
            dailyGoal = data.optInt("dailyGoal", MIN_DAILY_GOAL).coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL),
            newWordsDone = data.optInt("newWordsDone", 0),
            isGoalCompleted = data.optBoolean("isGoalCompleted", false),
            reviewedToday = data.optInt("reviewedToday", 0),
            dueReviews = data.optInt("dueReviews", 0),
            totalLearned = data.optInt("totalLearned", 0),
            masteredCount = data.optInt("masteredCount", 0),
            bookmarksCount = data.optInt("bookmarksCount", 0),
            streak = data.optInt("streak", 0),
            preferredLevel = data.optString("preferredLevel", "A1").ifBlank { "A1" }.uppercase(),
            categories = parseCategoryArray(data.optJSONArray("categories")),
            recentActivity = List(actArr.length()) { i ->
                val a = actArr.getJSONObject(i)
                VocabRecentActivity(
                    type = a.optString("type"),
                    title = a.optString("title"),
                    subtitle = a.optString("subtitle"),
                    timestamp = a.optString("timestamp")
                )
            },
            isFromOfflineCache = fromCache
        )
    }

    private fun parseCategoryArray(arr: JSONArray?): List<VocabCategorySummary> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i ->
            val o = arr.getJSONObject(i)
            VocabCategorySummary(
                id = o.optString("id"),
                name = o.optString("name"),
                slug = o.optString("slug"),
                description = o.optString("description"),
                icon = o.optString("icon", "menu_book"),
                parentId = o.optStringOrNull("parentId"),
                wordCount = o.optInt("wordCount", 0),
                totalWordCount = o.optInt("totalWordCount", o.optInt("wordCount", 0)),
                isActive = o.optBoolean("isActive", true),
                subcategories = parseCategoryArray(o.optJSONArray("subcategories"))
            )
        }
    }

    private fun parseWordArray(arr: JSONArray?): List<VocabWord> {
        if (arr == null) return emptyList()
        return List(arr.length()) { i -> parseWord(arr.getJSONObject(i)) }
    }

    private fun parseWord(o: JSONObject): VocabWord {
        val progressObj = o.optJSONObject("progress") ?: run {
            val flatStatus = o.optStringOrNull("status")
            val hasFlatFav = o.has("isFavorite") && !o.isNull("isFavorite")
            if (flatStatus != null || hasFlatFav) {
                JSONObject().apply {
                    if (flatStatus != null) put("status", flatStatus)
                    if (hasFlatFav) put("isFavorite", o.optBoolean("isFavorite", false))
                }
            } else null
        }
        return VocabWord(
            id = o.optString("id"),
            word = o.optString("word"),
            slug = o.optString("slug"),
            meaning = o.optString("meaning"),
            pronunciation = o.optString("pronunciation"),
            imageUrl = o.optStringOrNull("imageUrl"),
            partOfSpeech = o.optString("partOfSpeech", "noun"),
            verbForms = parseVocabVerbForms(o),
            level = o.optString("level", "A1"),
            categoryId = o.optString("categoryId"),
            categoryName = o.optString("categoryName"),
            examples = parseVocabExamples(o),
            synonyms = o.optJSONArray("synonyms").toStringList(),
            antonyms = o.optJSONArray("antonyms").toStringList(),
            tags = o.optJSONArray("tags").toStringList(),
            difficulty = o.optInt("difficulty", 1),
            isPublished = o.optBoolean("isPublished", true),
            sortOrder = o.optInt("sortOrder", 0),
            progress = parseProgress(progressObj, wordId = o.optString("id"))
        )
    }

    private fun parseProgress(p: JSONObject?, wordId: String = ""): VocabWordProgress {
        val localKnown = isLocallyMarkedKnown(wordId)
        val localLearning = isLocallyMarkedLearning(wordId)
        if (p == null) {
            return VocabWordProgress(
                status = when {
                    localKnown -> "mastered"
                    localLearning -> "learning"
                    else -> "new"
                },
                isKnown = localKnown
            )
        }
        val rawStatus = p.optString("status", "new")
        val remoteKnown = p.optBoolean("isKnown", false) ||
            p.optBoolean("knowsWord", false) ||
            rawStatus.equals("mastered", ignoreCase = true) ||
            rawStatus.equals("known", ignoreCase = true)
        val known = remoteKnown || localKnown
        val resolvedStatus = when {
            known && rawStatus.equals("new", ignoreCase = true) -> "mastered"
            !known && localLearning && rawStatus.equals("new", ignoreCase = true) -> "learning"
            else -> rawStatus
        }
        return VocabWordProgress(
            status = resolvedStatus,
            isFavorite = p.optBoolean("isFavorite", false),
            correctCount = p.optInt("correctCount", 0),
            wrongCount = p.optInt("wrongCount", 0),
            reviewCount = p.optInt("reviewCount", 0),
            intervalDays = p.optInt("intervalDays", 0),
            easeFactor = p.optDouble("easeFactor", 2.5),
            repetition = p.optInt("repetition", 0),
            lastQuality = if (p.has("lastQuality") && !p.isNull("lastQuality")) p.optInt("lastQuality") else null,
            nextReviewAt = p.optStringOrNull("nextReviewAt"),
            learnedAt = p.optStringOrNull("learnedAt"),
            isKnown = known
        )
    }

    private fun parseSpeakingSession(s: JSONObject): VocabSpeakingSession {
        return VocabSpeakingSession(
            id = s.optString("id"),
            transcript = s.optString("transcript"),
            duration = s.optInt("duration", 0),
            grammarScore = s.optInt("grammarScore", 0),
            vocabularyScore = s.optInt("vocabularyScore", 0),
            fluencyScore = s.optInt("fluencyScore", 0),
            feedback = s.optString("feedback"),
            createdAt = s.optString("createdAt")
        )
    }

    private fun parseSettings(s: JSONObject): VocabSettings {
        return normalizeVocabSettings(
            VocabSettings(
                dailyGoal = s.optInt("dailyGoal", MIN_DAILY_GOAL),
                preferredLevel = s.optString("preferredLevel", "A1"),
                preferredCategoryIds = s.optJSONArray("preferredCategoryIds").toStringList(),
                autoPronounce = s.optBoolean("autoPronounce", true),
                reminderEnabled = s.optBoolean("reminderEnabled", false),
                reminderTime = s.optString("reminderTime", "20:00"),
                timezone = s.optString("timezone", "Asia/Dhaka")
            )
        )
    }

    private fun JSONObject.optStringOrNull(key: String): String? {
        if (!has(key) || isNull(key)) return null
        return optString(key).takeIf { it.isNotBlank() && it != "null" }
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) return emptyList()
        return List(length()) { i -> optString(i) }.filter { it.isNotBlank() }
    }

    private fun urlEnc(s: String): String = URLEncoder.encode(s, "UTF-8")

    internal companion object {
        private const val TAG = "VocabularyRepository"
        private const val PREFS_NAME = "english_ai_vocab_cache"
        private const val KEY_DASHBOARD_CACHE = "last_dashboard_json"
        private const val KEY_ROOM_DASHBOARD = "vocab_dashboard"
        private const val KEY_ROOM_PROGRESS_ANALYTICS = "vocab_progress_analytics"
        private const val KEY_KNOWN_WORD_IDS = "known_word_ids"
        private const val KEY_KNOWN_WORD_IDS_PREFIX = "known_word_ids_"
        private const val KEY_LEARNING_WORD_IDS_PREFIX = "learning_word_ids_"
        private const val KEY_SETTINGS_PREFIX = "vocab_settings_"
        private const val KEY_LAST_DATE_PREFIX = "vocab_last_date_"
        private const val KEY_DAILY_LEARNED_PREFIX = "vocab_daily_learned_"
        private const val KEY_DAILY_EXTRA_PREFIX = "vocab_daily_extra_"
        private const val KEY_DAILY_FLOOR_PREFIX = "vocab_daily_floor_"
        const val MIN_DAILY_GOAL = 5
        const val MAX_DAILY_GOAL = 500
        private val VALID_LEVELS = setOf("A1", "A2", "B1", "B2", "C1", "C2")
        private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()
        private val offlineQuizCorrectAnswers = ConcurrentHashMap<String, String>()
        @Volatile
        private var firestorePrefsUnavailable = false

        fun isWordKnownOrLearned(word: VocabWord): Boolean {
            val p = word.progress
            return p.isKnown ||
                !p.learnedAt.isNullOrBlank() ||
                p.reviewCount > 0 ||
                p.correctCount > 0 ||
                p.wrongCount > 0 ||
                !p.status.equals("new", ignoreCase = true)
        }

        fun computeEffectiveDoneCount(
            remoteDone: Int,
            localAllCount: Int,
            overflowCount: Int,
            effectiveGoal: Int
        ): Int {
            val safeGoal = effectiveGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL)
            val raw = maxOf(remoteDone, localAllCount, remoteDone + overflowCount)
            return raw.coerceIn(0, safeGoal)
        }

        fun parseVocabExamples(o: JSONObject): List<VocabExample> {
            val parsed = mutableListOf<VocabExample>()
            val exArr = o.optJSONArray("examples")
            if (exArr != null) {
                for (i in 0 until exArr.length()) {
                    val item = exArr.opt(i)
                    when (item) {
                        is JSONObject -> {
                            val en = item.optString("en")
                                .ifBlank { item.optString("exampleEn") }
                                .ifBlank { item.optString("example") }
                                .ifBlank { item.optString("sentence") }
                                .trim()
                            val bn = item.optString("bn")
                                .ifBlank { item.optString("exampleBn") }
                                .trim()
                            if (en.isNotBlank() || bn.isNotBlank()) {
                                parsed.add(VocabExample(en = en, bn = bn))
                            }
                        }
                        is String -> {
                            val text = item.trim()
                            if (text.isNotBlank()) {
                                parsed.add(VocabExample(en = text, bn = ""))
                            }
                        }
                    }
                }
            }
            if (parsed.isEmpty()) {
                val topEn = o.optString("exampleEn")
                    .ifBlank { o.optString("example") }
                    .trim()
                val topBn = o.optString("exampleBn").trim()
                if (topEn.isNotBlank() || topBn.isNotBlank()) {
                    parsed.add(VocabExample(en = topEn, bn = topBn))
                }
            }
            return parsed
        }

        fun parseVocabVerbForms(o: JSONObject): VocabVerbForms {
            val vfObj = o.optJSONObject("verbForms")
            if (vfObj != null) {
                return VocabVerbForms(
                    v1 = vfObj.optString("v1", "").trim(),
                    v2 = vfObj.optString("v2", "").trim(),
                    v3 = vfObj.optString("v3", "").trim()
                )
            }
            val rawStr = o.optString("verbForms", "").trim()
            if (rawStr.isNotBlank() && !rawStr.startsWith("{")) {
                val parts = rawStr.split(Regex("\\s*[-–—|/>,]\\s*")).filter { it.isNotBlank() }
                return VocabVerbForms(
                    v1 = parts.getOrNull(0).orEmpty().trim(),
                    v2 = parts.getOrNull(1).orEmpty().trim(),
                    v3 = parts.getOrNull(2).orEmpty().trim()
                )
            }
            return VocabVerbForms(
                v1 = o.optString("v1", "").ifBlank { o.optString("verb1", "") }.trim(),
                v2 = o.optString("v2", "").ifBlank { o.optString("verb2", "") }.trim(),
                v3 = o.optString("v3", "").ifBlank { o.optString("verb3", "") }.trim()
            )
        }

        fun normalizeVocabSettings(settings: VocabSettings): VocabSettings {
            val level = settings.preferredLevel.trim().uppercase()
            val safeLevel = if (level == "ALL" || level in VALID_LEVELS) level else "A1"
            val time = settings.reminderTime.trim()
            val safeTime = if (Regex("^(?:[01]\\d|2[0-3]):[0-5]\\d$").matches(time)) time else "20:00"
            return VocabSettings(
                dailyGoal = settings.dailyGoal.coerceIn(MIN_DAILY_GOAL, MAX_DAILY_GOAL),
                preferredLevel = safeLevel,
                preferredCategoryIds = settings.preferredCategoryIds
                    .map { it.trim() }
                    .filter { it.isNotBlank() }
                    .distinct()
                    .take(100),
                autoPronounce = settings.autoPronounce,
                reminderEnabled = settings.reminderEnabled,
                reminderTime = safeTime,
                timezone = settings.timezone.trim().ifBlank { "Asia/Dhaka" }.take(80)
            )
        }
    }
}
