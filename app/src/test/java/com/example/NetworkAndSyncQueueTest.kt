package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.core.network.ApiJson
import com.example.core.network.api.CourseApi
import com.example.core.network.api.PatternApi
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.StudentApi
import com.example.core.network.api.VocabularyApi
import com.example.core.network.interceptors.AuthHeaderInterceptor
import com.example.core.network.interceptors.ExponentialBackoffRetryInterceptor
import com.example.core.network.interceptors.FirebaseTokenProvider
import com.example.data.local.CachedLessonProgressEntity
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.PendingOperationType
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.local.VocabularyEntity
import com.example.data.sync.LessonProgressQueuePayload
import com.example.data.sync.PatternProgressQueuePayload
import com.example.data.sync.PendingSyncQueue
import com.example.data.sync.ReadingProgressQueuePayload
import com.example.data.sync.VocabLearnQueuePayload
import com.example.data.sync.workers.PendingOperationExecutor
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class NetworkAndSyncQueueTest {

    private lateinit var context: Context
    private lateinit var db: CourseOfflineDatabase
    private lateinit var syncPrefs: SyncPreferencesDataStore
    private lateinit var queue: PendingSyncQueue
    private lateinit var server: MockWebServer

    @Before
    fun setUp() = runTest {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, CourseOfflineDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        syncPrefs = SyncPreferencesDataStore(context)
        syncPrefs.clearAllSyncTimestamps()
        syncPrefs.setAutoSyncEnabled(false)
        syncPrefs.setActiveUserId("user_test")
        queue = PendingSyncQueue(context, db.pendingSyncDao(), syncPrefs)
        server = MockWebServer()
        server.start()
    }

    @After
    fun tearDown() {
        runCatching { server.shutdown() }
        db.close()
    }

    private fun buildExecutor(token: String? = "firebase_jwt_123"): PendingOperationExecutor {
        val provider = object : FirebaseTokenProvider {
            override fun getToken(forceRefresh: Boolean): String? =
                if (forceRefresh) "refreshed_jwt_456" else token
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthHeaderInterceptor(provider))
            .addInterceptor(ExponentialBackoffRetryInterceptor(maxRetries = 1, baseDelayMs = 1L))
            .build()
        val retrofit = Retrofit.Builder()
            .baseUrl(server.url("/"))
            .client(client)
            .addConverterFactory(ApiJson.instance.asConverterFactory("application/json".toMediaType()))
            .build()

        return PendingOperationExecutor(
            database = db,
            syncPrefs = syncPrefs,
            vocabularyApi = retrofit.create(VocabularyApi::class.java),
            readingApi = retrofit.create(ReadingApi::class.java),
            patternApi = retrofit.create(PatternApi::class.java),
            courseApi = retrofit.create(CourseApi::class.java),
            studentApi = retrofit.create(StudentApi::class.java),
            tokenProvider = provider
        )
    }

    @Test
    fun `AuthHeaderInterceptor attaches Bearer token, skips X-No-Auth, and refreshes once on 401`() {
        var refreshCalls = 0
        val tokenProvider = object : FirebaseTokenProvider {
            override fun getToken(forceRefresh: Boolean): String? {
                if (forceRefresh) {
                    refreshCalls += 1
                    return "fresh_token"
                }
                return "stale_token"
            }
        }
        val client = OkHttpClient.Builder()
            .addInterceptor(AuthHeaderInterceptor(tokenProvider))
            .build()

        server.enqueue(MockResponse().setResponseCode(401))
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"ok":true}"""))
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"public":true}"""))

        client.newCall(Request.Builder().url(server.url("/api/private")).build()).execute().use { res ->
            assertEquals(200, res.code)
        }
        val firstAttempt = server.takeRequest()
        val retryAttempt = server.takeRequest()
        assertEquals("Bearer stale_token", firstAttempt.getHeader("Authorization"))
        assertEquals("Bearer fresh_token", retryAttempt.getHeader("Authorization"))
        assertEquals(1, refreshCalls)

        client.newCall(
            Request.Builder()
                .url(server.url("/api/v1/patterns"))
                .header("X-No-Auth", "true")
                .build()
        ).execute().use { res ->
            assertEquals(200, res.code)
        }
        val publicReq = server.takeRequest()
        assertNull(publicReq.getHeader("Authorization"))
        assertNull(publicReq.getHeader("X-No-Auth"))
    }

    @Test
    fun `ExponentialBackoffRetryInterceptor retries idempotent requests on 503 and skips non-idempotent POST`() {
        val client = OkHttpClient.Builder()
            .addInterceptor(ExponentialBackoffRetryInterceptor(maxRetries = 2, baseDelayMs = 1L))
            .build()

        server.enqueue(MockResponse().setResponseCode(503))
        server.enqueue(MockResponse().setResponseCode(200).setBody("ok"))
        client.newCall(Request.Builder().url(server.url("/api/courses")).build()).execute().use { res ->
            assertEquals(200, res.code)
        }
        assertEquals(2, server.requestCount)

        server.enqueue(MockResponse().setResponseCode(503))
        client.newCall(
            Request.Builder()
                .url(server.url("/api/chat/send"))
                .post("{}".toRequestBody("application/json".toMediaType()))
                .build()
        ).execute().use { res ->
            assertEquals(503, res.code)
        }
        assertEquals(3, server.requestCount)
    }

    @Test
    fun `PendingSyncQueue coalesces duplicate idempotency keys and deduplicates append-only entries`() = runTest {
        val op1 = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.VOCAB_LEARN,
            entityId = "word_1",
            payloadJson = PendingSyncQueue.encodePayload(VocabLearnQueuePayload("word_1", false)),
            idempotencyKey = "vocab_learn:user_test:word_1"
        )
        val op2 = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.VOCAB_LEARN,
            entityId = "word_1",
            payloadJson = PendingSyncQueue.encodePayload(VocabLearnQueuePayload("word_1", true)),
            idempotencyKey = "vocab_learn:user_test:word_1"
        )
        assertEquals(op1, op2)
        assertEquals(1, queue.getPendingCount("user_test"))
        val stored = db.pendingSyncDao().getById(op1)
        assertNotNull(stored)
        assertTrue(stored!!.payloadJson.contains("true"))

        val a1 = queue.enqueueAppendOnly("user_test", PendingOperationType.VOCAB_QUIZ_SUBMIT, "q", """{"a":1}""", "quiz_key_1")
        val a2 = queue.enqueueAppendOnly("user_test", PendingOperationType.VOCAB_QUIZ_SUBMIT, "q", """{"a":2}""", "quiz_key_1")
        assertEquals(a1, a2)
        assertEquals(2, queue.getPendingCount("user_test"))
    }

    @Test
    fun `PendingOperationExecutor drains FIFO across modules, clears lesson pendingSync, and updates sync timestamp`() = runTest {
        db.vocabularyDao().upsertWords(
            listOf(VocabularyEntity(userId = "user_test", id = "v1", word = "confident", meaning = "আত্মবিশ্বাসী"))
        )
        db.courseDao().upsertSingleProgress(
            CachedLessonProgressEntity(
                userId = "user_test",
                lessonId = "les_1",
                courseId = "crs_1",
                moduleId = "mod_1",
                isCompleted = true,
                progressPercentage = 100,
                lastContentId = "blk_1",
                lastPositionSeconds = 0,
                startedAt = null,
                completedAt = null,
                updatedAt = null,
                pendingSync = true
            )
        )

        val opVocab = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.VOCAB_LEARN,
            entityId = "v1",
            payloadJson = PendingSyncQueue.encodePayload(VocabLearnQueuePayload("v1", false)),
            idempotencyKey = "vocab_learn:user_test:v1"
        )
        val opReading = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.READING_PROGRESS,
            entityId = "pass_1",
            payloadJson = PendingSyncQueue.encodePayload(
                ReadingProgressQueuePayload("pass_1", 2, "s2", listOf("s0", "s1", "s2"), 15, 1, true)
            ),
            idempotencyKey = "reading_progress:user_test:pass_1"
        )
        val opPattern = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.PATTERN_PROGRESS,
            entityId = "pat_1",
            payloadJson = PendingSyncQueue.encodePayload(PatternProgressQueuePayload("pat_1", true)),
            idempotencyKey = "pattern_progress:user_test:pat_1"
        )
        val opLesson = queue.enqueueCoalesced(
            userId = "user_test",
            operationType = PendingOperationType.LESSON_PROGRESS,
            entityId = "les_1",
            payloadJson = PendingSyncQueue.encodePayload(
                LessonProgressQueuePayload("les_1", "crs_1", "mod_1", true, 100, "blk_1", 0)
            ),
            idempotencyKey = "lesson_progress:user_test:les_1"
        )

        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"success":true,"data":{"progress":{"status":"mastered","isKnown":true,"intervalDays":1,"easeFactor":2.5,"repetition":1}}}"""
            )
        )
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"success":true,"data":{"status":"completed","lastSentenceIndex":2,"lastSentenceId":"s2","readSentenceIds":["s0","s1","s2"],"progressPercent":100,"totalSeconds":15}}"""
            )
        )
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"completed":true}"""
            )
        )
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """{"success":true,"data":{"progress":{"lessonId":"les_1","courseId":"crs_1","moduleId":"mod_1","isCompleted":true,"progressPercentage":100,"lastContentId":"blk_1","lastPositionSeconds":0}}}"""
            )
        )

        val result = buildExecutor().drainPendingOperations("user_test")
        assertEquals(4, result.syncedCount)
        assertEquals(0, result.retryableCount)
        assertEquals(0, result.permanentFailureCount)
        assertEquals(0, queue.getPendingCount("user_test"))

        assertEquals(SyncStatus.SYNCED, db.pendingSyncDao().getById(opVocab)?.syncStatus)
        assertEquals(SyncStatus.SYNCED, db.pendingSyncDao().getById(opReading)?.syncStatus)
        assertEquals(SyncStatus.SYNCED, db.pendingSyncDao().getById(opPattern)?.syncStatus)
        assertEquals(SyncStatus.SYNCED, db.pendingSyncDao().getById(opLesson)?.syncStatus)

        assertFalse(db.courseDao().getLessonProgress("user_test", "les_1")!!.pendingSync)
        assertTrue(syncPrefs.getSnapshot().lastSuccessfulSyncMs > 0L)
        assertEquals("/api/vocabulary/learn", server.takeRequest().path)
        assertEquals("/api/v1/reading/passages/pass_1/progress", server.takeRequest().path)
        assertEquals("/api/v1/patterns/pat_1/progress", server.takeRequest().path)
        assertEquals("/api/lessons/les_1/progress", server.takeRequest().path)
    }

    @Test
    fun `PendingOperationExecutor handles 500 retryable backoff and 400 permanent errors accurately`() = runTest {
        val retryOpId = queue.enqueueAppendOnly(
            userId = "user_test",
            operationType = PendingOperationType.PATTERN_PROGRESS,
            entityId = "pat_retry",
            payloadJson = PendingSyncQueue.encodePayload(PatternProgressQueuePayload("pat_retry", true)),
            idempotencyKey = "retry_key"
        )
        val permOpId = queue.enqueueAppendOnly(
            userId = "user_test",
            operationType = PendingOperationType.READING_PROGRESS,
            entityId = "pass_bad",
            payloadJson = PendingSyncQueue.encodePayload(
                ReadingProgressQueuePayload("pass_bad", 0, "", emptyList(), 1, 1, false)
            ),
            idempotencyKey = "perm_key"
        )

        server.enqueue(MockResponse().setResponseCode(500).setBody("""{"success":false,"error":{"message":"Down"}}"""))
        server.enqueue(MockResponse().setResponseCode(400).setBody("""{"success":false,"error":{"code":"BAD_PAYLOAD","message":"Invalid"}}"""))

        val beforeMs = System.currentTimeMillis()
        val result = buildExecutor().drainPendingOperations("user_test")
        assertEquals(0, result.syncedCount)
        assertEquals(1, result.retryableCount)
        assertEquals(1, result.permanentFailureCount)

        val retryEntity = db.pendingSyncDao().getById(retryOpId)!!
        assertEquals(SyncStatus.FAILED_RETRYABLE, retryEntity.syncStatus)
        assertEquals(1, retryEntity.retryCount)
        assertTrue(retryEntity.nextRetryAtMs > beforeMs)

        val permEntity = db.pendingSyncDao().getById(permOpId)!!
        assertEquals(SyncStatus.FAILED_PERMANENT, permEntity.syncStatus)
        assertEquals(1, permEntity.retryCount)
    }
}
