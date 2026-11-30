package com.example

import android.content.Context
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.data.download.ContentDownloadExecutor
import com.example.data.download.ContentDownloadManager
import com.example.data.download.ContentIntegrityVerifier
import com.example.data.download.DownloadExecutionOutcome
import com.example.data.download.StorageQuotaChecker
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.domain.model.ContentBlockType
import com.example.domain.model.LessonContentBlock
import com.example.domain.model.LessonSummary
import kotlinx.coroutines.test.runTest
import okhttp3.OkHttpClient
import okhttp3.mockwebserver.MockResponse
import okhttp3.mockwebserver.MockWebServer
import okio.Buffer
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
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ContentDownloadManagerTest {

    private lateinit var context: Context
    private lateinit var db: CourseOfflineDatabase
    private lateinit var syncPrefs: SyncPreferencesDataStore
    private lateinit var server: MockWebServer
    private lateinit var verifier: ContentIntegrityVerifier

    @Before
    fun setUp() = runTest {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, CourseOfflineDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        syncPrefs = SyncPreferencesDataStore(context)
        syncPrefs.clearAllSyncTimestamps()
        syncPrefs.setWifiOnlyDownloads(false)
        verifier = ContentIntegrityVerifier()
        server = MockWebServer()
        server.start()
        File(context.filesDir, "offline_content").deleteRecursively()
    }

    @After
    fun tearDown() {
        runCatching { server.shutdown() }
        File(context.filesDir, "offline_content").deleteRecursively()
        db.close()
    }

    private fun createManager(
        quotaChecker: StorageQuotaChecker = StorageQuotaChecker(
            context = context,
            safetyBufferBytes = 1_024L,
            availableBytesProvider = { 500L * 1024L * 1024L }
        )
    ): ContentDownloadManager {
        val client = OkHttpClient.Builder().build()
        val executor = ContentDownloadExecutor(
            database = db,
            downloadClient = client,
            storageQuotaChecker = quotaChecker,
            integrityVerifier = verifier
        )
        return ContentDownloadManager(
            context = context,
            database = db,
            syncPrefs = syncPrefs,
            storageQuotaChecker = quotaChecker,
            integrityVerifier = verifier,
            executor = executor
        )
    }

    private fun samplePdfBytes(): ByteArray =
        "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\n%%EOF\n".toByteArray()

    @Test
    fun `downloads verified PDF, resolves local file, prevents duplicate download, and deletes cleanly`() = runTest {
        val pdfBytes = samplePdfBytes()
        val tempChecksumFile = File(context.cacheDir, "expected.pdf").apply { writeBytes(pdfBytes) }
        val expectedSha = verifier.computeSha256(tempChecksumFile)
        tempChecksumFile.delete()

        val url = server.url("/files/grammar_guide.pdf").toString()
        server.enqueue(
            MockResponse()
                .setResponseCode(200)
                .setBody(Buffer().write(pdfBytes))
        )

        val manager = createManager()
        val queued = manager.enqueueFileDownload(
            userId = "u_dl",
            contentId = "dl_pdf_1",
            courseId = "c_1",
            moduleId = "m_1",
            lessonId = "l_1",
            contentType = "lesson",
            mediaType = "pdf",
            title = "Grammar PDF",
            remoteUrl = url,
            expectedSha256 = expectedSha,
            expectedSizeBytes = pdfBytes.size.toLong(),
            enqueueWorkManager = false
        )
        assertEquals(DownloadState.QUEUED, queued.status)

        val outcome = manager.executeDownloadSynchronously("u_dl", "dl_pdf_1")
        assertTrue(outcome is DownloadExecutionOutcome.Completed)
        assertEquals(1, server.requestCount)

        val resolvedPath = manager.resolveLocalFilePath("u_dl", url)
        assertNotNull(resolvedPath)
        assertTrue(File(resolvedPath!!).exists())

        // Re-enqueue same URL under a different contentId -> reuses local file without network call
        val dedup = manager.enqueueFileDownload(
            userId = "u_dl",
            contentId = "dl_pdf_2_dup",
            courseId = "c_1",
            moduleId = "m_1",
            lessonId = "l_2",
            contentType = "lesson",
            mediaType = "pdf",
            title = "Same Grammar PDF",
            remoteUrl = url,
            expectedSha256 = expectedSha,
            enqueueWorkManager = false
        )
        assertEquals(DownloadState.COMPLETED, dedup.status)
        assertEquals(resolvedPath, dedup.localPath)
        assertEquals(1, server.requestCount)

        // Delete downloads cleans Room + files
        manager.deleteCourseDownloads("u_dl", "c_1")
        assertNull(manager.resolveLocalFilePath("u_dl", url))
        assertFalse(File(resolvedPath).exists())
        assertTrue(db.downloadedContentDao().getByCourse("u_dl", "c_1").isEmpty())
    }

    @Test
    fun `pause and resume uses HTTP 206 Range header against existing partial file`() = runTest {
        val fullBytes = samplePdfBytes()
        val splitIndex = 12
        val firstHalf = fullBytes.copyOfRange(0, splitIndex)
        val secondHalf = fullBytes.copyOfRange(splitIndex, fullBytes.size)
        val url = server.url("/files/resumable.pdf").toString()

        val manager = createManager()
        val entry = manager.enqueueFileDownload(
            userId = "u_dl",
            contentId = "dl_resume_1",
            courseId = "c_2",
            lessonId = "l_2",
            contentType = "lesson",
            mediaType = "pdf",
            title = "Resumable PDF",
            remoteUrl = url,
            expectedSizeBytes = fullBytes.size.toLong(),
            enqueueWorkManager = false
        )

        // Simulate partial download before pause
        val targetFile = File(entry.localPath)
        targetFile.parentFile?.mkdirs()
        File("${targetFile.absolutePath}.tmp").writeBytes(firstHalf)
        manager.pauseDownload("u_dl", entry.contentId)
        assertEquals(DownloadState.PAUSED, db.downloadedContentDao().getById("u_dl", entry.contentId)?.status)

        // While paused, executor skips without issuing HTTP calls
        val pausedOutcome = manager.executeDownloadSynchronously("u_dl", entry.contentId)
        assertEquals(DownloadExecutionOutcome.SkippedOrPaused, pausedOutcome)
        assertEquals(0, server.requestCount)

        // Resume -> MockWebServer responds 206 Partial Content for remaining range
        server.enqueue(
            MockResponse()
                .setResponseCode(206)
                .setHeader("Content-Range", "bytes $splitIndex-${fullBytes.size - 1}/${fullBytes.size}")
                .setBody(Buffer().write(secondHalf))
        )
        manager.resumeDownload("u_dl", entry.contentId, enqueueWorkManager = false)
        val resumedOutcome = manager.executeDownloadSynchronously("u_dl", entry.contentId)
        assertEquals(DownloadExecutionOutcome.Completed, resumedOutcome)

        val recordedReq = server.takeRequest()
        assertEquals("bytes=$splitIndex-", recordedReq.getHeader("Range"))
        assertTrue(targetFile.exists())
        assertEquals(fullBytes.size.toLong(), targetFile.length())
    }

    @Test
    fun `rejects HTML error payloads, insufficient storage, and unauthorized offline videos`() = runTest {
        val manager = createManager()
        val badUrl = server.url("/files/error.pdf").toString()
        server.enqueue(MockResponse().setResponseCode(200).setBody("<!DOCTYPE html><html><body>404</body></html>"))

        val entry = manager.enqueueFileDownload(
            userId = "u_dl",
            contentId = "dl_html",
            contentType = "lesson",
            mediaType = "pdf",
            title = "Corrupt PDF",
            remoteUrl = badUrl,
            enqueueWorkManager = false
        )
        val outcome = manager.executeDownloadSynchronously("u_dl", entry.contentId)
        assertTrue(outcome is DownloadExecutionOutcome.PermanentError)
        assertEquals(DownloadState.FAILED, db.downloadedContentDao().getById("u_dl", entry.contentId)?.status)
        assertFalse(File(entry.localPath).exists())

        // Insufficient storage test
        val lowSpaceManager = createManager(
            quotaChecker = StorageQuotaChecker(
                context = context,
                safetyBufferBytes = 50L * 1024L * 1024L,
                availableBytesProvider = { 1_024L }
            )
        )
        val lowSpaceEntry = lowSpaceManager.enqueueFileDownload(
            userId = "u_dl",
            contentId = "dl_low_space",
            contentType = "lesson",
            mediaType = "pdf",
            title = "Large PDF",
            remoteUrl = server.url("/files/huge.pdf").toString(),
            expectedSizeBytes = 10_000_000L,
            enqueueWorkManager = false
        )
        assertEquals(DownloadState.FAILED, lowSpaceEntry.status)
        assertTrue(lowSpaceEntry.errorMessage.orEmpty().contains("storage", ignoreCase = true))

        // Unauthorized video gate: downloadLesson skips VIDEO unless authorized, and executor enforces flag
        val lesson = LessonSummary(
            id = "les_vid",
            moduleId = "mod_1",
            courseId = "crs_1",
            title = "Video + PDF",
            content = listOf(
                LessonContentBlock(id = "b_vid", type = ContentBlockType.VIDEO, url = "https://cdn/v.mp4", order = 1),
                LessonContentBlock(id = "b_pdf", type = ContentBlockType.PDF, url = server.url("/files/notes.pdf").toString(), order = 2)
            )
        )
        val queuedFromLesson = manager.downloadLesson(
            userId = "u_dl",
            courseId = "crs_1",
            moduleId = "mod_1",
            lesson = lesson,
            hasCourseAccess = true,
            enqueueWorkManager = false
        )
        assertEquals(1, queuedFromLesson.size)
        assertEquals("pdf", queuedFromLesson.first().mediaType)

        // Direct unauthorized entry rejected by executor
        db.downloadedContentDao().upsert(
            DownloadedContentEntity(
                userId = "u_dl",
                contentId = "unauth_vid",
                mediaType = "video",
                remoteUrl = server.url("/v.mp4").toString(),
                localPath = File(context.filesDir, "offline_content/unauth.mp4").absolutePath,
                isAuthorizedOffline = false,
                status = DownloadState.QUEUED
            )
        )
        val unauthOutcome = manager.executeDownloadSynchronously("u_dl", "unauth_vid")
        assertTrue(unauthOutcome is DownloadExecutionOutcome.PermanentError)
        assertEquals(DownloadState.FAILED, db.downloadedContentDao().getById("u_dl", "unauth_vid")?.status)
    }
}
