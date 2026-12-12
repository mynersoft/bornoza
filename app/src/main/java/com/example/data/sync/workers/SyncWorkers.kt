package com.example.data.sync.workers

import android.content.Context
import android.util.Log
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.core.network.ApiJson
import com.example.core.network.NetworkMonitor
import com.example.core.network.api.BackendResponseUnwrapper
import com.example.core.network.api.CourseApi
import com.example.core.network.api.LearnWordRequestDto
import com.example.core.network.api.LessonProgressRequestDto
import com.example.core.network.api.PatternApi
import com.example.core.network.api.PatternProgressRequestDto
import com.example.core.network.api.QuizSubmitRequestDto
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.ReadingAttemptRequestDto
import com.example.core.network.api.ReadingProgressRequestDto
import com.example.core.network.api.ReadingSaveWordRequestDto
import com.example.core.network.api.ReadingSettingsDto
import com.example.core.network.api.ReviewWordRequestDto
import com.example.core.network.api.StudentActivityRequestDto
import com.example.core.network.api.StudentApi
import com.example.core.network.api.ToggleFavoriteRequestDto
import com.example.core.network.api.VocabSettingsDto
import com.example.core.network.api.VocabularyApi
import com.example.core.network.interceptors.FirebaseTokenProvider
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.LearningProgressEntity
import com.example.data.local.OfflineEntityMappers.toDetailDomain
import com.example.data.local.OfflineEntityMappers.toDomain
import com.example.data.local.OfflineEntityMappers.toEntity
import com.example.data.local.PendingOperationType
import com.example.data.local.PendingSyncEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.repository.BackendApiException
import com.example.data.sync.LessonProgressQueuePayload
import com.example.data.sync.PatternProgressQueuePayload
import com.example.data.sync.ReadingAttemptQueuePayload
import com.example.data.sync.ReadingProgressQueuePayload
import com.example.data.sync.ReadingSaveWordQueuePayload
import com.example.data.sync.StudentActivityQueuePayload
import com.example.data.sync.VocabFavoriteQueuePayload
import com.example.data.sync.VocabLearnQueuePayload
import com.example.data.sync.VocabQuizSubmitQueuePayload
import com.example.data.sync.VocabReviewQueuePayload
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import kotlinx.serialization.SerializationException
import kotlinx.serialization.encodeToString
import java.io.IOException
import java.util.concurrent.ThreadLocalRandom
import javax.inject.Inject
import javax.inject.Singleton

data class PendingSyncDrainResult(
    val syncedCount: Int = 0,
    val retryableCount: Int = 0,
    val permanentFailureCount: Int = 0,
    val rateLimited: Boolean = false
)

@Singleton
class PendingOperationExecutor @Inject constructor(
    private val database: CourseOfflineDatabase,
    private val syncPrefs: SyncPreferencesDataStore,
    private val vocabularyApi: VocabularyApi,
    private val readingApi: ReadingApi,
    private val patternApi: PatternApi,
    private val courseApi: CourseApi,
    private val studentApi: StudentApi,
    private val tokenProvider: FirebaseTokenProvider
) {
    private val drainMutex = Mutex()
    private val pendingDao get() = database.pendingSyncDao()

    suspend fun drainPendingOperations(explicitUserId: String? = null): PendingSyncDrainResult =
        drainMutex.withLock {
            withContext(Dispatchers.IO) {
                val now = System.currentTimeMillis()
                pendingDao.resetStuckInProgress(now)

                val activeUid = explicitUserId?.takeIf { it.isNotBlank() }
                    ?: runCatching { Firebase.auth.currentUser?.uid }.getOrNull()?.takeIf { it.isNotBlank() }
                    ?: syncPrefs.getSnapshot().activeUserId.takeIf { it.isNotBlank() }

                val readyOps = if (!activeUid.isNullOrBlank()) {
                    pendingDao.getReadyOperations(activeUid, now)
                } else {
                    pendingDao.getAllReadyOperations(now)
                }

                if (readyOps.isEmpty()) {
                    pendingDao.pruneSynced(now - SEVEN_DAYS_MS)
                    return@withContext PendingSyncDrainResult()
                }

                if (tokenProvider.getToken(false).isNullOrBlank()) {
                    Log.d(TAG, "Skipping pending sync drain: Firebase ID token not available yet.")
                    return@withContext PendingSyncDrainResult(retryableCount = readyOps.size)
                }

                var synced = 0
                var retryable = 0
                var permanent = 0
                var rateLimited = false

                for (op in readyOps) {
                    val stepNow = System.currentTimeMillis()
                    pendingDao.updateStatus(op.operationId, SyncStatus.IN_PROGRESS, stepNow)
                    try {
                        executeSingle(op)
                        pendingDao.markRetryOrFailed(
                            operationId = op.operationId,
                            status = SyncStatus.SYNCED,
                            retryCount = op.retryCount,
                            lastError = null,
                            nextRetryAtMs = 0L,
                            updatedAtMs = System.currentTimeMillis()
                        )
                        synced += 1
                    } catch (ce: CancellationException) {
                        pendingDao.updateStatus(op.operationId, SyncStatus.PENDING, System.currentTimeMillis())
                        throw ce
                    } catch (t: Throwable) {
                        val nextRetryCount = op.retryCount + 1
                        val httpStatus = (t as? BackendApiException)?.httpStatus
                        val isSerialization = t is SerializationException || t is IllegalArgumentException
                        val isPermanentHttp = httpStatus in setOf(400, 404, 409, 422)
                        val isRateLimited = httpStatus == 429

                        if (isSerialization || isPermanentHttp || nextRetryCount > op.maxRetries) {
                            pendingDao.markRetryOrFailed(
                                operationId = op.operationId,
                                status = SyncStatus.FAILED_PERMANENT,
                                retryCount = nextRetryCount,
                                lastError = t.message?.take(250),
                                nextRetryAtMs = 0L,
                                updatedAtMs = System.currentTimeMillis()
                            )
                            permanent += 1
                        } else {
                            val delayMs = computeBackoffMs(nextRetryCount, isRateLimited)
                            pendingDao.markRetryOrFailed(
                                operationId = op.operationId,
                                status = SyncStatus.FAILED_RETRYABLE,
                                retryCount = nextRetryCount,
                                lastError = t.message?.take(250),
                                nextRetryAtMs = System.currentTimeMillis() + delayMs,
                                updatedAtMs = System.currentTimeMillis()
                            )
                            retryable += 1
                            if (isRateLimited) {
                                rateLimited = true
                                break
                            }
                        }
                    }
                }

                val finishedNow = System.currentTimeMillis()
                if (synced > 0) {
                    syncPrefs.setLastSuccessfulSyncMs(finishedNow)
                }
                pendingDao.pruneSynced(finishedNow - SEVEN_DAYS_MS)

                PendingSyncDrainResult(
                    syncedCount = synced,
                    retryableCount = retryable,
                    permanentFailureCount = permanent,
                    rateLimited = rateLimited
                )
            }
        }

    private suspend fun executeSingle(op: PendingSyncEntity) {
        when (op.operationType) {
            PendingOperationType.VOCAB_LEARN -> {
                val payload = ApiJson.instance.decodeFromString<VocabLearnQueuePayload>(op.payloadJson)
                if (payload.knowsWord) {
                    // Known words stay local-only and are never stored in MongoDB.
                    return
                }
                try {
                    val res = BackendResponseUnwrapper.unwrapEnvelope(
                        vocabularyApi.submitLearnWord(
                            LearnWordRequestDto(
                                vocabularyId = payload.vocabularyId,
                                knowsWord = payload.knowsWord
                            )
                        )
                    )
                    res.progress?.let { remoteProg ->
                        val existing = database.vocabularyDao().getWordById(op.userId, payload.vocabularyId)
                        if (existing != null) {
                            database.vocabularyDao().upsertWords(
                                listOf(
                                    existing.copy(
                                        status = remoteProg.status,
                                        isFavorite = remoteProg.isFavorite,
                                        isKnown = remoteProg.isKnown || payload.knowsWord,
                                        intervalDays = remoteProg.intervalDays,
                                        easeFactor = remoteProg.easeFactor,
                                        repetition = remoteProg.repetition,
                                        nextReviewAt = remoteProg.nextReviewAt,
                                        learnedAt = remoteProg.learnedAt,
                                        updatedAtMs = System.currentTimeMillis()
                                    )
                                )
                            )
                        }
                    }
                } catch (err: BackendApiException) {
                    val isDailyCap = err.code == "DAILY_LIMIT_REACHED" ||
                        err.httpStatus == 409 ||
                        err.message.orEmpty().contains("Daily limit", ignoreCase = true)
                    if (!isDailyCap) throw err
                    BackendResponseUnwrapper.unwrapEnvelope(
                        vocabularyApi.submitReview(
                            ReviewWordRequestDto(
                                vocabularyId = payload.vocabularyId,
                                quality = if (payload.knowsWord) 4 else 1
                            )
                        )
                    )
                }
            }

            PendingOperationType.VOCAB_REVIEW -> {
                val payload = ApiJson.instance.decodeFromString<VocabReviewQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    vocabularyApi.submitReview(
                        ReviewWordRequestDto(
                            vocabularyId = payload.vocabularyId,
                            quality = payload.quality
                        )
                    )
                )
            }

            PendingOperationType.VOCAB_FAVORITE -> {
                val payload = ApiJson.instance.decodeFromString<VocabFavoriteQueuePayload>(op.payloadJson)
                if (!payload.isFavorite) {
                    try {
                        BackendResponseUnwrapper.unwrapEnvelope(
                            vocabularyApi.removeFavorite(payload.vocabularyId)
                        )
                    } catch (err: BackendApiException) {
                        if (err.httpStatus == 405) {
                            BackendResponseUnwrapper.unwrapEnvelope(
                                vocabularyApi.toggleFavorite(
                                    ToggleFavoriteRequestDto(
                                        vocabularyId = payload.vocabularyId,
                                        isFavorite = false
                                    )
                                )
                            )
                        } else {
                            throw err
                        }
                    }
                } else {
                    BackendResponseUnwrapper.unwrapEnvelope(
                        vocabularyApi.toggleFavorite(
                            ToggleFavoriteRequestDto(
                                vocabularyId = payload.vocabularyId,
                                isFavorite = true
                            )
                        )
                    )
                }
            }

            PendingOperationType.VOCAB_QUIZ_SUBMIT -> {
                val payload = ApiJson.instance.decodeFromString<VocabQuizSubmitQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    vocabularyApi.submitQuiz(
                        QuizSubmitRequestDto(
                            quizType = payload.quizType,
                            timeTaken = payload.timeTaken,
                            answers = payload.answers
                        )
                    )
                )
            }

            PendingOperationType.VOCAB_SETTINGS_UPDATE -> {
                val dto = ApiJson.instance.decodeFromString<VocabSettingsDto>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(vocabularyApi.updateSettings(dto))
            }

            PendingOperationType.READING_PROGRESS -> {
                val payload = ApiJson.instance.decodeFromString<ReadingProgressQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    readingApi.saveProgress(
                        passageId = payload.passageId,
                        body = ReadingProgressRequestDto(
                            lastSentenceIndex = payload.lastSentenceIndex,
                            lastSentenceId = payload.lastSentenceId,
                            readSentenceIds = payload.readSentenceIds,
                            elapsedDeltaSeconds = payload.elapsedDeltaSeconds,
                            clientSequence = payload.clientSequence,
                            markCompleted = payload.markCompleted
                        )
                    )
                )
            }

            PendingOperationType.READING_ATTEMPT -> {
                val payload = ApiJson.instance.decodeFromString<ReadingAttemptQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    readingApi.submitAttempt(
                        passageId = payload.passageId,
                        body = ReadingAttemptRequestDto(
                            mode = payload.mode,
                            answers = payload.answers,
                            matchedWords = payload.matchedWords,
                            missingWords = payload.missingWords,
                            extraWords = payload.extraWords,
                            mismatchedWords = payload.mismatchedWords
                        )
                    )
                )
            }

            PendingOperationType.READING_SAVE_WORD -> {
                val payload = ApiJson.instance.decodeFromString<ReadingSaveWordQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    readingApi.saveWordToVocabulary(
                        ReadingSaveWordRequestDto(
                            word = payload.word,
                            passageId = payload.passageId,
                            meaningBn = payload.meaningBn,
                            pronunciation = payload.pronunciation,
                            partOfSpeech = payload.partOfSpeech,
                            example = payload.example,
                            level = payload.level
                        )
                    )
                )
            }

            PendingOperationType.READING_SETTINGS_UPDATE -> {
                val dto = ApiJson.instance.decodeFromString<ReadingSettingsDto>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(readingApi.updateSettings(dto))
            }

            PendingOperationType.PATTERN_PROGRESS -> {
                val payload = ApiJson.instance.decodeFromString<PatternProgressQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapDirect(
                    patternApi.savePatternProgress(
                        patternId = payload.patternId,
                        body = PatternProgressRequestDto(completed = payload.completed)
                    )
                )
            }

            PendingOperationType.LESSON_PROGRESS -> {
                val payload = ApiJson.instance.decodeFromString<LessonProgressQueuePayload>(op.payloadJson)
                val res = BackendResponseUnwrapper.unwrapEnvelope(
                    courseApi.saveLessonProgress(
                        lessonId = payload.lessonId,
                        body = LessonProgressRequestDto(
                            isCompleted = payload.isCompleted,
                            progressPercentage = payload.progressPercentage,
                            lastContentId = payload.lastContentId,
                            lastPositionSeconds = payload.lastPositionSeconds
                        )
                    )
                )
                val existing = database.courseDao().getLessonProgress(op.userId, payload.lessonId)
                val p = res.progress
                if (existing != null) {
                    database.courseDao().upsertSingleProgress(
                        existing.copy(
                            isCompleted = p.isCompleted,
                            progressPercentage = p.progressPercentage,
                            lastContentId = p.lastContentId,
                            lastPositionSeconds = p.lastPositionSeconds,
                            startedAt = p.startedAt ?: existing.startedAt,
                            completedAt = p.completedAt ?: existing.completedAt,
                            updatedAt = p.updatedAt ?: existing.updatedAt,
                            pendingSync = false
                        )
                    )
                }
            }

            PendingOperationType.STUDENT_ACTIVITY -> {
                val payload = ApiJson.instance.decodeFromString<StudentActivityQueuePayload>(op.payloadJson)
                BackendResponseUnwrapper.unwrapEnvelope(
                    studentApi.recordActivity(
                        StudentActivityRequestDto(
                            type = payload.type,
                            patternId = payload.patternId,
                            durationSeconds = payload.durationSeconds,
                            topic = payload.topic
                        )
                    )
                )
            }

            else -> {
                throw IllegalArgumentException("Unsupported operationType: ${op.operationType}")
            }
        }
    }

    private fun computeBackoffMs(retryCount: Int, rateLimited: Boolean): Long {
        val base = if (rateLimited) 60_000L else 15_000L
        val exp = base * (1L shl (retryCount - 1).coerceAtMost(4))
        val jitter = ThreadLocalRandom.current().nextLong(0L, 4_000L)
        return (exp + jitter).coerceAtMost(300_000L)
    }

    private companion object {
        const val TAG = "PendingOpExecutor"
        const val SEVEN_DAYS_MS = 7L * 24L * 60L * 60L * 1000L
    }
}

@HiltWorker
class SyncPendingOperationsWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted params: WorkerParameters,
    private val pendingOperationExecutor: PendingOperationExecutor
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        if (!NetworkMonitor.isDeviceOnline(applicationContext)) {
            return Result.retry()
        }
        return try {
            val outcome = pendingOperationExecutor.drainPendingOperations()
            if (outcome.rateLimited || outcome.retryableCount > 0) {
                Result.retry()
            } else {
                Result.success()
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (io: IOException) {
            Log.w(TAG, "Pending sync paused due to IO error: ${io.message}")
            Result.retry()
        } catch (t: Throwable) {
            Log.w(TAG, "Pending sync failed unexpectedly: ${t.message}")
            if (runAttemptCount < 4) Result.retry() else Result.failure()
        }
    }

    private companion object {
        const val TAG = "SyncPendingWorker"
    }
}

@HiltWorker
class RefreshContentWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted params: WorkerParameters,
    private val pendingOperationExecutor: PendingOperationExecutor,
    private val database: CourseOfflineDatabase,
    private val syncPrefs: SyncPreferencesDataStore,
    private val vocabularyApi: VocabularyApi,
    private val readingApi: ReadingApi,
    private val patternApi: PatternApi,
    private val courseApi: CourseApi,
    private val studentApi: StudentApi,
    private val tokenProvider: FirebaseTokenProvider
) : CoroutineWorker(appContext, params) {

    override suspend fun doWork(): Result {
        if (!NetworkMonitor.isDeviceOnline(applicationContext)) {
            return Result.retry()
        }
        return try {
            // 1. Drain offline mutations first so server responses reflect latest local state
            pendingOperationExecutor.drainPendingOperations()

            val activeUid = runCatching { Firebase.auth.currentUser?.uid }.getOrNull()?.takeIf { it.isNotBlank() }
                ?: syncPrefs.getSnapshot().activeUserId.takeIf { it.isNotBlank() }
                ?: "default"
            val nowMs = System.currentTimeMillis()
            val hasAuth = !tokenProvider.getToken(false).isNullOrBlank()
            var anySucceeded = false

            // 2. Public patterns refresh (always available even before sign-in)
            runCatching {
                val patterns = BackendResponseUnwrapper.unwrapDirect(patternApi.getPatterns())
                val existingMap = database.sentencePatternDao().getAllPatterns(activeUid).associateBy { it.id }
                val entities = patterns.mapIndexed { idx, dto ->
                    val resolvedId = dto.id.ifBlank { dto.mongoId.orEmpty() }
                    val existing = existingMap[resolvedId]
                    if (dto.examples.isNotEmpty() || dto.explanation.isNotBlank()) {
                        dto.toDetailDomain(idx).toEntity(activeUid, existing, nowMs)
                    } else {
                        dto.toDomain(idx).toEntity(activeUid, existing, nowMs)
                    }
                }
                if (entities.isNotEmpty()) {
                    database.sentencePatternDao().upsertPatterns(entities)
                    syncPrefs.markModuleSynced(SyncPreferencesDataStore.MODULE_PATTERNS, nowMs)
                    anySucceeded = true
                }
            }

            if (hasAuth) {
                // 3. Vocabulary dashboard, categories, daily list & page 1 words
                runCatching {
                    val dash = BackendResponseUnwrapper.unwrapEnvelope(vocabularyApi.getDashboard())
                    database.learningProgressDao().upsert(
                        LearningProgressEntity(
                            userId = activeUid,
                            progressKey = "vocab_dashboard",
                            moduleType = "vocabulary",
                            entityId = "vocab_dashboard",
                            status = if (dash.isGoalCompleted) "completed" else "active",
                            progressPercent = if (dash.dailyGoal > 0) ((dash.newWordsDone * 100) / dash.dailyGoal).coerceIn(0, 100) else 0,
                            payloadJson = ApiJson.instance.encodeToString(dash),
                            syncState = SyncStatus.SYNCED,
                            updatedAtMs = nowMs
                        )
                    )
                    if (dash.categories.isNotEmpty()) {
                        database.vocabularyDao().upsertCategories(
                            dash.categories.map { it.toDomain().toEntity(activeUid, nowMs) }
                        )
                    }
                    syncPrefs.markModuleSynced(SyncPreferencesDataStore.MODULE_VOCAB, nowMs)
                    anySucceeded = true
                }

                runCatching {
                    val daily = BackendResponseUnwrapper.unwrapEnvelope(vocabularyApi.getLearnSession(limit = 50))
                    val entities = daily.words.map { dto ->
                        val domain = dto.toDomain()
                        val existing = database.vocabularyDao().getWordById(activeUid, domain.id)
                        domain.toEntity(
                            userId = activeUid,
                            existing = existing,
                            isInDailyList = true,
                            dailyListDate = daily.date.ifBlank { null },
                            nowMs = nowMs
                        )
                    }
                    database.vocabularyDao().replaceDailySessionWords(activeUid, entities)
                    anySucceeded = true
                }

                runCatching {
                    val page1 = BackendResponseUnwrapper.unwrapEnvelope(vocabularyApi.getWords(page = 1, limit = 30))
                    val entities = page1.items.map { dto ->
                        val domain = dto.toDomain()
                        val existing = database.vocabularyDao().getWordById(activeUid, domain.id)
                        domain.toEntity(userId = activeUid, existing = existing, nowMs = nowMs)
                    }
                    if (entities.isNotEmpty()) {
                        database.vocabularyDao().upsertWords(entities)
                    }
                    anySucceeded = true
                }

                // 4. Reading dashboard + page 1 passages
                runCatching {
                    val rDash = BackendResponseUnwrapper.unwrapEnvelope(readingApi.getDashboard())
                    database.learningProgressDao().upsert(
                        LearningProgressEntity(
                            userId = activeUid,
                            progressKey = "reading_dashboard",
                            moduleType = "reading",
                            entityId = "reading_dashboard",
                            status = "active",
                            progressPercent = 0,
                            payloadJson = ApiJson.instance.encodeToString(rDash),
                            syncState = SyncStatus.SYNCED,
                            updatedAtMs = nowMs
                        )
                    )
                    val rPassages = BackendResponseUnwrapper.unwrapEnvelope(readingApi.getPassages(page = 1, limit = 20))
                    if (rPassages.items.isNotEmpty()) {
                        val entities = rPassages.items.map { dto ->
                            val domain = dto.toDomain()
                            val existing = database.readingDao().getPassageById(activeUid, domain.id)
                            domain.toEntity(activeUid, existing, nowMs)
                        }
                        database.readingDao().upsertPassages(entities)
                    }
                    syncPrefs.markModuleSynced(SyncPreferencesDataStore.MODULE_READING, nowMs)
                    anySucceeded = true
                }

                // 5. Courses incremental catalog
                runCatching {
                    val cursor = syncPrefs.getSnapshot().lastCourseServerTimestamp.takeIf { it.isNotBlank() }
                    val cList = BackendResponseUnwrapper.unwrapEnvelope(
                        courseApi.getCourses(page = 1, limit = 25, updatedAfter = cursor)
                    )
                    if (cList.courses.isNotEmpty()) {
                        val existingMap = database.courseDao().getCourses(activeUid).associateBy { it.courseId }
                        val entities = cList.courses.map { c ->
                            com.example.data.local.CachedCourseEntity(
                                userId = activeUid,
                                courseId = c.id,
                                title = c.title,
                                slug = c.slug,
                                subtitle = c.subtitle,
                                description = c.description,
                                thumbnailUrl = c.thumbnailUrl,
                                thumbnailPublicId = c.thumbnailPublicId,
                                level = c.level,
                                category = c.category,
                                durationDays = c.durationDays,
                                isPremium = c.isPremium,
                                price = c.price,
                                isPublished = c.isPublished,
                                totalModules = c.totalModules,
                                totalLessons = c.totalLessons,
                                completedLessons = c.completedLessons,
                                completionPercentage = c.completionPercentage,
                                enrollmentStatus = c.enrollmentStatus,
                                continueLessonId = c.continueLessonId,
                                hasAccess = c.hasAccess,
                                isPurchased = c.isPurchased,
                                isOfflineAvailable = existingMap[c.id]?.isOfflineAvailable == true,
                                updatedAt = c.updatedAt,
                                cachedAtMs = nowMs
                            )
                        }
                        database.courseDao().upsertCourses(entities)
                    }
                    syncPrefs.markModuleSynced(
                        module = SyncPreferencesDataStore.MODULE_COURSES,
                        timeMs = nowMs,
                        serverTimestamp = cList.serverTimestamp
                    )
                    anySucceeded = true
                }

                // 6. Student dashboard JSON
                runCatching {
                    val sDash = BackendResponseUnwrapper.unwrapEnvelope(studentApi.getDashboard())
                    database.learningProgressDao().upsert(
                        LearningProgressEntity(
                            userId = activeUid,
                            progressKey = "student_dashboard",
                            moduleType = "student_dashboard",
                            entityId = "student_dashboard",
                            status = "active",
                            progressPercent = 0,
                            payloadJson = sDash.toString(),
                            syncState = SyncStatus.SYNCED,
                            updatedAtMs = nowMs
                        )
                    )
                    anySucceeded = true
                }
            }

            if (anySucceeded) {
                syncPrefs.setLastSuccessfulSyncMs(nowMs)
                Result.success()
            } else {
                Result.retry()
            }
        } catch (ce: CancellationException) {
            throw ce
        } catch (t: Throwable) {
            Log.w(TAG, "Background content refresh error: ${t.message}")
            if (runAttemptCount < 3) Result.retry() else Result.failure()
        }
    }

    private companion object {
        const val TAG = "RefreshContentWorker"
    }
}
