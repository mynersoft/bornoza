package com.example.data.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.example.core.network.ApiJson
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.PendingSyncDao
import com.example.data.local.PendingSyncEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.serialization.Serializable
import kotlinx.serialization.encodeToString
import java.util.UUID
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

@Serializable
data class VocabLearnQueuePayload(
    val vocabularyId: String,
    val knowsWord: Boolean
)

@Serializable
data class VocabReviewQueuePayload(
    val vocabularyId: String,
    val quality: Int
)

@Serializable
data class VocabFavoriteQueuePayload(
    val vocabularyId: String,
    val isFavorite: Boolean
)

@Serializable
data class VocabQuizSubmitQueuePayload(
    val quizType: String,
    val timeTaken: Int,
    val answers: List<com.example.core.network.api.QuizAnswerDto>,
    val clientAttemptId: String
)

@Serializable
data class ReadingProgressQueuePayload(
    val passageId: String,
    val lastSentenceIndex: Int,
    val lastSentenceId: String,
    val readSentenceIds: List<String>,
    val elapsedDeltaSeconds: Int,
    val clientSequence: Int,
    val markCompleted: Boolean
)

@Serializable
data class ReadingAttemptQueuePayload(
    val passageId: String,
    val mode: String,
    val answers: List<com.example.core.network.api.ReadingAttemptAnswerInputDto>? = null,
    val matchedWords: Int? = null,
    val missingWords: Int? = null,
    val extraWords: Int? = null,
    val mismatchedWords: Int? = null,
    val clientAttemptId: String
)

@Serializable
data class ReadingSaveWordQueuePayload(
    val word: String,
    val passageId: String = "",
    val meaningBn: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val example: String = "",
    val level: String = "A1"
)

@Serializable
data class PatternProgressQueuePayload(
    val patternId: String,
    val completed: Boolean
)

@Serializable
data class LessonProgressQueuePayload(
    val lessonId: String,
    val courseId: String,
    val moduleId: String,
    val isCompleted: Boolean? = null,
    val progressPercentage: Int? = null,
    val lastContentId: String? = null,
    val lastPositionSeconds: Int? = null
)

@Serializable
data class StudentActivityQueuePayload(
    val type: String,
    val patternId: String? = null,
    val durationSeconds: Int? = null,
    val topic: String? = null
)

@Singleton
class PendingSyncQueue @Inject constructor(
    @ApplicationContext private val context: Context,
    private val pendingSyncDao: PendingSyncDao,
    private val syncPrefs: SyncPreferencesDataStore
) {
    fun observePendingCount(userId: String): Flow<Int> =
        pendingSyncDao.observePendingCount(userId)

    suspend fun getPendingCount(userId: String): Int =
        pendingSyncDao.getPendingCount(userId)

    suspend fun enqueueCoalesced(
        userId: String,
        operationType: String,
        entityId: String,
        payloadJson: String,
        idempotencyKey: String
    ): String {
        val now = System.currentTimeMillis()
        val existing = pendingSyncDao.findActiveByIdempotencyKey(idempotencyKey)
        val opId = existing?.operationId ?: UUID.randomUUID().toString()
        val entity = PendingSyncEntity(
            operationId = opId,
            userId = userId,
            operationType = operationType,
            entityId = entityId,
            payloadJson = payloadJson,
            idempotencyKey = idempotencyKey,
            createdAtMs = existing?.createdAtMs ?: now,
            syncStatus = SyncStatus.PENDING,
            retryCount = 0,
            maxRetries = 6,
            lastError = null,
            nextRetryAtMs = 0L,
            updatedAtMs = now
        )
        pendingSyncDao.upsert(entity)
        scheduleBackgroundSyncIfEnabled()
        return opId
    }

    suspend fun enqueueAppendOnly(
        userId: String,
        operationType: String,
        entityId: String,
        payloadJson: String,
        idempotencyKey: String = UUID.randomUUID().toString()
    ): String {
        val existing = pendingSyncDao.findActiveByIdempotencyKey(idempotencyKey)
        if (existing != null) {
            return existing.operationId
        }
        val now = System.currentTimeMillis()
        val opId = UUID.randomUUID().toString()
        val entity = PendingSyncEntity(
            operationId = opId,
            userId = userId,
            operationType = operationType,
            entityId = entityId,
            payloadJson = payloadJson,
            idempotencyKey = idempotencyKey,
            createdAtMs = now,
            syncStatus = SyncStatus.PENDING,
            retryCount = 0,
            maxRetries = 6,
            lastError = null,
            nextRetryAtMs = 0L,
            updatedAtMs = now
        )
        pendingSyncDao.upsert(entity)
        scheduleBackgroundSyncIfEnabled()
        return opId
    }

    suspend fun scheduleBackgroundSyncIfEnabled() {
        val prefs = syncPrefs.getSnapshot()
        if (!prefs.autoSyncEnabled) return
        enqueueSyncWorker(context = context, wifiOnly = prefs.wifiOnlyAutoSync)
    }

    companion object {
        const val UNIQUE_PENDING_SYNC_WORK = "offline_pending_sync"

        inline fun <reified T> encodePayload(payload: T): String =
            ApiJson.instance.encodeToString(payload)

        fun enqueueSyncWorker(context: Context, wifiOnly: Boolean = false) {
            val netType = if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
            val constraints = Constraints.Builder()
                .setRequiredNetworkType(netType)
                .build()
            val req = OneTimeWorkRequestBuilder<com.example.data.sync.workers.SyncPendingOperationsWorker>()
                .setConstraints(constraints)
                .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
                .addTag(UNIQUE_PENDING_SYNC_WORK)
                .build()
            runCatching {
                WorkManager.getInstance(context.applicationContext).enqueueUniqueWork(
                    UNIQUE_PENDING_SYNC_WORK,
                    ExistingWorkPolicy.REPLACE,
                    req
                )
            }
        }
    }
}
