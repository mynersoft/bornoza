package com.example

import android.content.Context
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import androidx.paging.ExperimentalPagingApi
import androidx.paging.LoadType
import androidx.paging.PagingConfig
import androidx.paging.PagingState
import androidx.paging.RemoteMediator
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import androidx.work.ListenableWorker
import androidx.work.WorkerFactory
import androidx.work.WorkerParameters
import androidx.work.testing.TestListenableWorkerBuilder
import androidx.work.workDataOf
import com.example.core.network.ApiJson
import com.example.core.network.api.CourseApi
import com.example.core.network.api.PatternApi
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.StudentApi
import com.example.core.network.api.VocabularyApi
import com.example.core.network.interceptors.FirebaseTokenProvider
import com.example.data.download.ContentDownloadExecutor
import com.example.data.download.ContentDownloadWorker
import com.example.data.download.ContentIntegrityVerifier
import com.example.data.download.StorageQuotaChecker
import com.example.data.local.CachedCourseEntity
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import com.example.data.local.PendingOperationType
import com.example.data.local.ReadingEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.local.VocabularyEntity
import com.example.data.paging.CourseRemoteMediator
import com.example.data.paging.ReadingRemoteMediator
import com.example.data.paging.VocabularyRemoteMediator
import com.example.data.sync.PatternProgressQueuePayload
import com.example.data.sync.PendingSyncQueue
import com.example.data.sync.workers.PendingOperationExecutor
import com.example.data.sync.workers.SyncPendingOperationsWorker
import kotlinx.coroutines.test.runTest
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okio.Buffer
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.Shadows.shadowOf
import org.robolectric.annotation.Config
import org.robolectric.shadows.ShadowNetworkCapabilities
import retrofit2.Retrofit
import retrofit2.converter.kotlinx.serialization.asConverterFactory
import java.io.File

@OptIn(ExperimentalPagingApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class OfflineWorkersAndPagingTest {

    private lateinit var context: Context
    private lateinit var db: CourseOfflineDatabase
    private lateinit var syncPrefs: SyncPreferencesDataStore
    private lateinit var server: MockWebServer
    private lateinit var retrofit: Retrofit

    @Before
    fun setUp() = runTest {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, CourseOfflineDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        syncPrefs = SyncPreferencesDataStore(context)
        syncPrefs.clearAllSyncTimestamps()
        syncPrefs.setAutoSyncEnabled(false)
        syncPrefs.setActiveUserId("u_worker")

        server = MockWebServer()
        server.start()
        retrofit = Retrofit.Builder()
            .baseUrl(server.url("/"))
            .client(OkHttpClient.Builder().build())
            .addConverterFactory(ApiJson.instance.asConverterFactory("application/json".toMediaType()))
            .build()
    }

    @After
    fun tearDown() {
        runCatching { server.shutdown() }
        File(context.filesDir, "offline_content").deleteRecursively()
        db.close()
    }

    @Suppress("DEPRECATION")
    private fun setDeviceOnline(online: Boolean) {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
        val shadowCm = shadowOf(cm)
        if (!online) {
            shadowCm.setDefaultNetworkActive(false)
            shadowCm.setActiveNetworkInfo(null)
            cm.activeNetwork?.let { shadowCm.setNetworkCapabilities(it, null) }
        } else {
            val netInfo = org.robolectric.shadows.ShadowNetworkInfo.newInstance(
                android.net.NetworkInfo.DetailedState.CONNECTED,
                ConnectivityManager.TYPE_WIFI,
                0,
                true,
                android.net.NetworkInfo.State.CONNECTED
            )
            shadowCm.setActiveNetworkInfo(netInfo)
            shadowCm.setDefaultNetworkActive(true)
            val caps = ShadowNetworkCapabilities.newInstance()
            shadowOf(caps).addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            shadowOf(caps).addCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            shadowOf(caps).addTransportType(NetworkCapabilities.TRANSPORT_WIFI)
            val activeNet = cm.activeNetwork
            if (activeNet != null) {
                shadowCm.setNetworkCapabilities(activeNet, caps)
            }
        }
    }

    @Test
    fun `SyncPendingOperationsWorker retries when offline and succeeds when online`() = runTest {
        val queue = PendingSyncQueue(context, db.pendingSyncDao(), syncPrefs)
        val opId = queue.enqueueCoalesced(
            userId = "u_worker",
            operationType = PendingOperationType.PATTERN_PROGRESS,
            entityId = "pat_w1",
            payloadJson = PendingSyncQueue.encodePayload(PatternProgressQueuePayload("pat_w1", true)),
            idempotencyKey = "pat_w1_key"
        )

        val executor = PendingOperationExecutor(
            database = db,
            syncPrefs = syncPrefs,
            vocabularyApi = retrofit.create(VocabularyApi::class.java),
            readingApi = retrofit.create(ReadingApi::class.java),
            patternApi = retrofit.create(PatternApi::class.java),
            courseApi = retrofit.create(CourseApi::class.java),
            studentApi = retrofit.create(StudentApi::class.java),
            tokenProvider = object : FirebaseTokenProvider {
                override fun getToken(forceRefresh: Boolean): String? = "token_ok"
            }
        )

        val factory = object : WorkerFactory() {
            override fun createWorker(
                appContext: Context,
                workerClassName: String,
                workerParameters: WorkerParameters
            ): ListenableWorker {
                return SyncPendingOperationsWorker(appContext, workerParameters, executor)
            }
        }

        // Offline -> Result.retry() without hitting server
        setDeviceOnline(false)
        val offlineWorker = TestListenableWorkerBuilder<SyncPendingOperationsWorker>(context)
            .setWorkerFactory(factory)
            .build()
        assertEquals(ListenableWorker.Result.retry(), offlineWorker.doWork())
        assertEquals(0, server.requestCount)

        // Online -> drains queue and returns Result.success()
        setDeviceOnline(true)
        server.enqueue(MockResponse().setResponseCode(200).setBody("""{"completed":true}"""))
        val onlineWorker = TestListenableWorkerBuilder<SyncPendingOperationsWorker>(context)
            .setWorkerFactory(factory)
            .build()
        assertEquals(ListenableWorker.Result.success(), onlineWorker.doWork())
        assertEquals(SyncStatus.SYNCED, db.pendingSyncDao().getById(opId)?.syncStatus)
    }

    @Test
    fun `ContentDownloadWorker downloads queued file to app storage and returns success`() = runTest {
        val pdfBytes = "%PDF-1.4\nhello world\n%%EOF".toByteArray()
        val destFile = File(context.filesDir, "offline_content/u_worker/worker_note.pdf")
        db.downloadedContentDao().upsert(
            DownloadedContentEntity(
                userId = "u_worker",
                contentId = "w_dl_1",
                mediaType = "pdf",
                title = "Worker PDF",
                remoteUrl = server.url("/worker.pdf").toString(),
                localPath = destFile.absolutePath,
                fileSizeBytes = pdfBytes.size.toLong(),
                status = DownloadState.QUEUED,
                isAuthorizedOffline = true
            )
        )
        server.enqueue(MockResponse().setResponseCode(200).setBody(Buffer().write(pdfBytes)))

        val executor = ContentDownloadExecutor(
            database = db,
            downloadClient = OkHttpClient.Builder().build(),
            storageQuotaChecker = StorageQuotaChecker(context, 1024L) { 100L * 1024L * 1024L },
            integrityVerifier = ContentIntegrityVerifier()
        )
        val factory = object : WorkerFactory() {
            override fun createWorker(
                appContext: Context,
                workerClassName: String,
                workerParameters: WorkerParameters
            ): ListenableWorker {
                return ContentDownloadWorker(appContext, workerParameters, executor)
            }
        }

        val worker = TestListenableWorkerBuilder<ContentDownloadWorker>(context)
            .setInputData(
                workDataOf(
                    ContentDownloadWorker.KEY_USER_ID to "u_worker",
                    ContentDownloadWorker.KEY_CONTENT_ID to "w_dl_1"
                )
            )
            .setWorkerFactory(factory)
            .build()

        assertEquals(ListenableWorker.Result.success(), worker.doWork())
        assertTrue(destFile.exists())
        assertEquals(DownloadState.COMPLETED, db.downloadedContentDao().getById("u_worker", "w_dl_1")?.status)
    }

    @Test
    fun `RemoteMediators populate Room on success and preserve cached Room data on server failure`() = runTest {
        val vocabApi = retrofit.create(VocabularyApi::class.java)
        val readingApi = retrofit.create(ReadingApi::class.java)
        val courseApi = retrofit.create(CourseApi::class.java)

        // 1. VocabularyRemoteMediator
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {"success":true,"data":{
                  "items":[{"_id":"v_p1","word":"resilient","meaning":"স্থিতিস্থাপক","level":"B1","partOfSpeech":"adjective"}],
                  "total":1,"page":1,"limit":20,"totalPages":1
                }}
                """.trimIndent()
            )
        )
        val vocabMediator = VocabularyRemoteMediator("u_worker", "ALL", "", "", db, vocabApi)
        val vocabRes1 = vocabMediator.load(
            LoadType.REFRESH,
            PagingState(emptyList(), null, PagingConfig(20), 0)
        )
        assertTrue(vocabRes1 is RemoteMediator.MediatorResult.Success)
        assertEquals(1, db.vocabularyDao().countWords("u_worker", "ALL", "", 0, ""))

        server.enqueue(MockResponse().setResponseCode(500).setBody("""{"success":false}"""))
        val vocabRes2 = vocabMediator.load(
            LoadType.REFRESH,
            PagingState(emptyList(), null, PagingConfig(20), 0)
        )
        assertTrue(vocabRes2 is RemoteMediator.MediatorResult.Success)
        assertTrue((vocabRes2 as RemoteMediator.MediatorResult.Success).endOfPaginationReached)
        assertEquals(1, db.vocabularyDao().countWords("u_worker", "ALL", "", 0, ""))

        // 2. ReadingRemoteMediator
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {"success":true,"data":{
                  "items":[{"id":"r_p1","title":"City Rain","level":"A2","estimatedMinutes":4,"sentenceCount":5}],
                  "total":1,"page":1,"limit":15,"totalPages":1
                }}
                """.trimIndent()
            )
        )
        val readingMediator = ReadingRemoteMediator("u_worker", "ALL", "", "", db, readingApi)
        val readRes1 = readingMediator.load(
            LoadType.REFRESH,
            PagingState<Int, ReadingEntity>(emptyList(), null, PagingConfig(15), 0)
        )
        assertTrue(readRes1 is RemoteMediator.MediatorResult.Success)
        assertEquals(1, db.readingDao().countPassages("u_worker", "ALL", "", ""))

        server.enqueue(MockResponse().setResponseCode(500))
        val readRes2 = readingMediator.load(
            LoadType.REFRESH,
            PagingState<Int, ReadingEntity>(emptyList(), null, PagingConfig(15), 0)
        )
        assertTrue(readRes2 is RemoteMediator.MediatorResult.Success)
        assertEquals(1, db.readingDao().countPassages("u_worker", "ALL", "", ""))

        // 3. CourseRemoteMediator
        server.enqueue(
            MockResponse().setResponseCode(200).setBody(
                """
                {"success":true,"data":{
                  "courses":[{"id":"c_p1","title":"IELTS Writing","level":"B2","category":"Writing","hasAccess":true,"isPublished":true}],
                  "pagination":{"page":1,"limit":20,"total":1,"totalPages":1}
                }}
                """.trimIndent()
            )
        )
        val courseMediator = CourseRemoteMediator("u_worker", "ALL", "", "", db, courseApi)
        val crsRes1 = courseMediator.load(
            LoadType.REFRESH,
            PagingState<Int, CachedCourseEntity>(emptyList(), null, PagingConfig(20), 0)
        )
        assertTrue(crsRes1 is RemoteMediator.MediatorResult.Success)
        assertFalse(db.courseDao().getCourses("u_worker").isEmpty())

        server.enqueue(MockResponse().setResponseCode(500))
        val crsRes2 = courseMediator.load(
            LoadType.REFRESH,
            PagingState<Int, CachedCourseEntity>(emptyList(), null, PagingConfig(20), 0)
        )
        assertTrue(crsRes2 is RemoteMediator.MediatorResult.Success)
        assertEquals(1, db.courseDao().getCourses("u_worker").size)
    }
}
