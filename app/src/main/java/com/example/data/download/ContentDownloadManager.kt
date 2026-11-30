package com.example.data.download

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.Data
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.WorkManager
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.domain.model.ContentBlockType
import com.example.domain.model.CourseDetailPayload
import com.example.domain.model.LessonContentBlock
import com.example.domain.model.LessonSummary
import com.example.domain.model.ModuleWithLessons
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.withContext
import java.io.File
import java.security.MessageDigest
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

data class CourseDownloadSummary(
    val totalItems: Int = 0,
    val completedItems: Int = 0,
    val activeItems: Int = 0,
    val pausedItems: Int = 0,
    val failedItems: Int = 0,
    val totalDownloadedBytes: Long = 0L,
    val overallProgressPercent: Int = 0
) {
    val isFullyDownloaded: Boolean get() = totalItems > 0 && completedItems == totalItems
    val isDownloading: Boolean get() = activeItems > 0
}

@Singleton
class ContentDownloadManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val database: CourseOfflineDatabase,
    private val syncPrefs: SyncPreferencesDataStore,
    private val storageQuotaChecker: StorageQuotaChecker,
    private val integrityVerifier: ContentIntegrityVerifier,
    private val executor: ContentDownloadExecutor
) {
    private val appContext = context.applicationContext
    private val dao get() = database.downloadedContentDao()

    fun observeAllDownloads(userId: String): Flow<List<DownloadedContentEntity>> =
        dao.observeAllForUser(userId)

    fun observeCourseDownloads(userId: String, courseId: String): Flow<List<DownloadedContentEntity>> =
        dao.observeByCourse(userId, courseId)

    fun observeLessonDownloads(userId: String, lessonId: String): Flow<List<DownloadedContentEntity>> =
        dao.observeByLesson(userId, lessonId)

    fun observeCourseDownloadSummary(userId: String, courseId: String): Flow<CourseDownloadSummary> =
        dao.observeByCourse(userId, courseId).map { list ->
            if (list.isEmpty()) {
                CourseDownloadSummary()
            } else {
                val total = list.size
                val completed = list.count { it.status == DownloadState.COMPLETED }
                val active = list.count {
                    it.status == DownloadState.QUEUED || it.status == DownloadState.DOWNLOADING
                }
                val paused = list.count { it.status == DownloadState.PAUSED }
                val failed = list.count { it.status == DownloadState.FAILED }
                val bytes = list.sumOf { it.downloadedBytes }
                val pct = (list.sumOf { it.progressPercent } / total).coerceIn(0, 100)
                CourseDownloadSummary(
                    totalItems = total,
                    completedItems = completed,
                    activeItems = active,
                    pausedItems = paused,
                    failedItems = failed,
                    totalDownloadedBytes = bytes,
                    overallProgressPercent = pct
                )
            }
        }

    suspend fun downloadLesson(
        userId: String,
        courseId: String,
        moduleId: String,
        lesson: LessonSummary,
        hasCourseAccess: Boolean,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ): List<DownloadedContentEntity> = withContext(Dispatchers.IO) {
        if (lesson.isLocked || (lesson.isPremium && !hasCourseAccess)) {
            return@withContext emptyList()
        }
        val items = mutableListOf<DownloadedContentEntity>()
        val wifiOnly = wifiOnlyOverride ?: syncPrefs.getSnapshot().wifiOnlyDownloads

        for (block in lesson.content) {
            if (block.url.isBlank()) continue
            val mediaType = mediaTypeForBlock(block) ?: continue
            // Streaming by default for video: offline download is allowed ONLY when authorized & licensed
            if (block.type == ContentBlockType.VIDEO && !(block.isDownloadable && hasCourseAccess)) {
                continue
            }
            val entity = prepareOrReuseDownloadEntry(
                userId = userId,
                contentId = buildContentId("lesson", lesson.id, block.id, block.url),
                parentId = lesson.id,
                courseId = courseId,
                moduleId = moduleId,
                lessonId = lesson.id,
                contentType = "lesson",
                mediaType = mediaType,
                title = block.title.ifBlank { lesson.title },
                remoteUrl = block.url,
                expectedBytes = 0L,
                isAuthorizedOffline = true
            )
            items.add(entity)
            if (enqueueWorkManager && entity.status == DownloadState.QUEUED) {
                enqueueDownloadWork(userId, entity.contentId, wifiOnly)
            }
        }
        items
    }

    suspend fun downloadModule(
        userId: String,
        courseId: String,
        module: ModuleWithLessons,
        hasCourseAccess: Boolean,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ): List<DownloadedContentEntity> = withContext(Dispatchers.IO) {
        val result = mutableListOf<DownloadedContentEntity>()
        for (lesson in module.lessons) {
            if (!lesson.isLocked) {
                result += downloadLesson(
                    userId = userId,
                    courseId = courseId,
                    moduleId = module.id,
                    lesson = lesson,
                    hasCourseAccess = hasCourseAccess,
                    wifiOnlyOverride = wifiOnlyOverride,
                    enqueueWorkManager = enqueueWorkManager
                )
            }
        }
        result
    }

    suspend fun downloadCourse(
        userId: String,
        bundle: CourseDetailPayload,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ): List<DownloadedContentEntity> = withContext(Dispatchers.IO) {
        val hasAccess = bundle.hasPremiumAccess || bundle.course.hasAccess || !bundle.course.isPremium
        val wifiOnly = wifiOnlyOverride ?: syncPrefs.getSnapshot().wifiOnlyDownloads
        val result = mutableListOf<DownloadedContentEntity>()

        if (bundle.course.thumbnailUrl.isNotBlank()) {
            val thumb = prepareOrReuseDownloadEntry(
                userId = userId,
                contentId = buildContentId("course_thumb", bundle.course.id, "thumb", bundle.course.thumbnailUrl),
                parentId = bundle.course.id,
                courseId = bundle.course.id,
                moduleId = "",
                lessonId = "",
                contentType = "course",
                mediaType = "image",
                title = bundle.course.title,
                remoteUrl = bundle.course.thumbnailUrl,
                expectedBytes = 0L,
                isAuthorizedOffline = true
            )
            result.add(thumb)
            if (enqueueWorkManager && thumb.status == DownloadState.QUEUED) {
                enqueueDownloadWork(userId, thumb.contentId, wifiOnly)
            }
        }

        for (module in bundle.modules) {
            result += downloadModule(
                userId = userId,
                courseId = bundle.course.id,
                module = module,
                hasCourseAccess = hasAccess,
                wifiOnlyOverride = wifiOnly,
                enqueueWorkManager = enqueueWorkManager
            )
        }
        if (result.isEmpty()) {
            database.courseDao().setCourseOfflineAvailable(userId, bundle.course.id, true)
        }
        result
    }

    suspend fun downloadReadingAudio(
        userId: String,
        passageId: String,
        title: String,
        audioUrl: String,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ): DownloadedContentEntity? = withContext(Dispatchers.IO) {
        if (audioUrl.isBlank()) return@withContext null
        val wifiOnly = wifiOnlyOverride ?: syncPrefs.getSnapshot().wifiOnlyDownloads
        val entity = prepareOrReuseDownloadEntry(
            userId = userId,
            contentId = buildContentId("reading", passageId, "audio", audioUrl),
            parentId = passageId,
            courseId = "",
            moduleId = "",
            lessonId = "",
            contentType = "reading",
            mediaType = "audio",
            title = title,
            remoteUrl = audioUrl,
            expectedBytes = 0L,
            isAuthorizedOffline = true
        )
        if (enqueueWorkManager && entity.status == DownloadState.QUEUED) {
            enqueueDownloadWork(userId, entity.contentId, wifiOnly)
        }
        entity
    }

    /**
     * Explicit single-file download entry point (enforces authorization & storage check).
     */
    suspend fun enqueueFileDownload(
        userId: String,
        contentId: String,
        parentId: String = "",
        courseId: String = "",
        moduleId: String = "",
        lessonId: String = "",
        contentType: String = "lesson",
        mediaType: String,
        title: String,
        remoteUrl: String,
        expectedSha256: String = "",
        expectedSizeBytes: Long = 0L,
        isAuthorizedOffline: Boolean = true,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ): DownloadedContentEntity = withContext(Dispatchers.IO) {
        require(isAuthorizedOffline) {
            "Offline download is not authorized for this $mediaType resource."
        }
        val entry = prepareOrReuseDownloadEntry(
            userId = userId,
            contentId = contentId,
            parentId = parentId,
            courseId = courseId,
            moduleId = moduleId,
            lessonId = lessonId,
            contentType = contentType,
            mediaType = mediaType,
            title = title,
            remoteUrl = remoteUrl,
            expectedSha256 = expectedSha256,
            expectedBytes = expectedSizeBytes,
            isAuthorizedOffline = true
        )
        if (enqueueWorkManager && entry.status == DownloadState.QUEUED) {
            val wifiOnly = wifiOnlyOverride ?: syncPrefs.getSnapshot().wifiOnlyDownloads
            enqueueDownloadWork(userId, entry.contentId, wifiOnly)
        }
        entry
    }

    suspend fun executeDownloadSynchronously(userId: String, contentId: String): DownloadExecutionOutcome =
        executor.execute(userId, contentId)

    suspend fun pauseDownload(userId: String, contentId: String) = withContext(Dispatchers.IO) {
        val row = dao.getById(userId, contentId) ?: return@withContext
        if (row.status == DownloadState.COMPLETED) return@withContext
        dao.updateProgress(
            userId = userId,
            contentId = contentId,
            status = DownloadState.PAUSED,
            progressPercent = row.progressPercent,
            downloadedBytes = row.downloadedBytes,
            errorMessage = null,
            updatedAtMs = System.currentTimeMillis()
        )
        cancelWork(userId, contentId)
    }

    suspend fun resumeDownload(
        userId: String,
        contentId: String,
        wifiOnlyOverride: Boolean? = null,
        enqueueWorkManager: Boolean = true
    ) = withContext(Dispatchers.IO) {
        val row = dao.getById(userId, contentId) ?: return@withContext
        if (row.status == DownloadState.COMPLETED && File(row.localPath).exists()) return@withContext
        dao.updateProgress(
            userId = userId,
            contentId = contentId,
            status = DownloadState.QUEUED,
            progressPercent = row.progressPercent,
            downloadedBytes = row.downloadedBytes,
            errorMessage = null,
            updatedAtMs = System.currentTimeMillis()
        )
        if (enqueueWorkManager) {
            val wifiOnly = wifiOnlyOverride ?: syncPrefs.getSnapshot().wifiOnlyDownloads
            enqueueDownloadWork(userId, contentId, wifiOnly, replaceExisting = true)
        }
    }

    suspend fun cancelDownload(userId: String, contentId: String) = withContext(Dispatchers.IO) {
        val row = dao.getById(userId, contentId)
        dao.updateProgress(
            userId = userId,
            contentId = contentId,
            status = DownloadState.CANCELLED,
            progressPercent = 0,
            downloadedBytes = 0L,
            errorMessage = null,
            updatedAtMs = System.currentTimeMillis()
        )
        cancelWork(userId, contentId)
        row?.localPath?.takeIf { it.isNotBlank() }?.let { path ->
            runCatching { File(path).delete() }
            runCatching { File("$path.tmp").delete() }
        }
        dao.deleteById(userId, contentId)
    }

    suspend fun deleteContent(userId: String, contentId: String) = withContext(Dispatchers.IO) {
        val row = dao.getById(userId, contentId) ?: return@withContext
        cancelWork(userId, contentId)
        if (row.localPath.isNotBlank()) {
            runCatching { File(row.localPath).delete() }
            runCatching { File("${row.localPath}.tmp").delete() }
        }
        dao.deleteById(userId, contentId)
        if (row.courseId.isNotBlank()) {
            val remaining = dao.getByCourse(userId, row.courseId)
            val allComplete = remaining.isNotEmpty() && remaining.all { it.status == DownloadState.COMPLETED }
            database.courseDao().setCourseOfflineAvailable(userId, row.courseId, allComplete)
        }
    }

    suspend fun deleteLessonDownloads(userId: String, lessonId: String) = withContext(Dispatchers.IO) {
        val rows = dao.getByLesson(userId, lessonId)
        rows.forEach { row ->
            cancelWork(userId, row.contentId)
            deleteFilesSafely(row.localPath)
        }
        dao.deleteByLesson(userId, lessonId)
        val courseId = rows.firstOrNull { it.courseId.isNotBlank() }?.courseId
        if (!courseId.isNullOrBlank()) {
            val remaining = dao.getByCourse(userId, courseId)
            val allComplete = remaining.isNotEmpty() && remaining.all { it.status == DownloadState.COMPLETED }
            database.courseDao().setCourseOfflineAvailable(userId, courseId, allComplete)
        }
    }

    suspend fun deleteModuleDownloads(userId: String, moduleId: String) = withContext(Dispatchers.IO) {
        val rows = dao.getByModule(userId, moduleId)
        rows.forEach { row ->
            cancelWork(userId, row.contentId)
            deleteFilesSafely(row.localPath)
        }
        dao.deleteByModule(userId, moduleId)
        val courseId = rows.firstOrNull { it.courseId.isNotBlank() }?.courseId
        if (!courseId.isNullOrBlank()) {
            val remaining = dao.getByCourse(userId, courseId)
            val allComplete = remaining.isNotEmpty() && remaining.all { it.status == DownloadState.COMPLETED }
            database.courseDao().setCourseOfflineAvailable(userId, courseId, allComplete)
        }
    }

    suspend fun deleteCourseDownloads(userId: String, courseId: String) = withContext(Dispatchers.IO) {
        val rows = dao.getByCourse(userId, courseId)
        rows.forEach { row ->
            cancelWork(userId, row.contentId)
            deleteFilesSafely(row.localPath)
        }
        dao.deleteByCourse(userId, courseId)
        database.courseDao().setCourseOfflineAvailable(userId, courseId, false)
    }

    suspend fun resolveLocalFilePath(userId: String, remoteUrl: String): String? =
        withContext(Dispatchers.IO) {
            if (remoteUrl.isBlank()) return@withContext null
            val row = dao.findCompletedByUrl(userId, remoteUrl) ?: return@withContext null
            val file = File(row.localPath)
            if (file.exists() && file.length() > 0L) file.absolutePath else null
        }

    private suspend fun prepareOrReuseDownloadEntry(
        userId: String,
        contentId: String,
        parentId: String,
        courseId: String,
        moduleId: String,
        lessonId: String,
        contentType: String,
        mediaType: String,
        title: String,
        remoteUrl: String,
        expectedSha256: String = "",
        expectedBytes: Long = 0L,
        isAuthorizedOffline: Boolean
    ): DownloadedContentEntity {
        val now = System.currentTimeMillis()
        val existingById = dao.getById(userId, contentId)
        if (existingById != null) {
            val existingFile = File(existingById.localPath)
            if (existingById.status == DownloadState.COMPLETED &&
                integrityVerifier.verify(existingFile, existingById.mediaType, expectedSha256).isValid
            ) {
                return existingById
            }
            if (existingById.status == DownloadState.QUEUED || existingById.status == DownloadState.DOWNLOADING) {
                return existingById
            }
        }

        // Prevent duplicate download of the exact same remote URL for this user
        val completedSameUrl = dao.findCompletedByUrl(userId, remoteUrl)
        if (completedSameUrl != null) {
            val existingFile = File(completedSameUrl.localPath)
            if (integrityVerifier.verify(existingFile, mediaType, expectedSha256).isValid) {
                val reused = DownloadedContentEntity(
                    userId = userId,
                    contentId = contentId,
                    parentId = parentId,
                    courseId = courseId,
                    moduleId = moduleId,
                    lessonId = lessonId,
                    contentType = contentType,
                    mediaType = mediaType,
                    title = title,
                    remoteUrl = remoteUrl,
                    localPath = completedSameUrl.localPath,
                    fileSizeBytes = completedSameUrl.fileSizeBytes,
                    downloadedBytes = completedSameUrl.fileSizeBytes,
                    progressPercent = 100,
                    checksumSha256 = completedSameUrl.checksumSha256,
                    status = DownloadState.COMPLETED,
                    errorMessage = null,
                    isAuthorizedOffline = isAuthorizedOffline,
                    createdAtMs = existingById?.createdAtMs ?: now,
                    updatedAtMs = now
                )
                dao.upsert(reused)
                return reused
            }
        }

        val targetDir = resolveStorageDir(userId, contentType, courseId, lessonId, parentId)
        val space = storageQuotaChecker.checkSpace(targetDir, expectedBytes)
        val targetPath = existingById?.localPath?.takeIf { it.isNotBlank() }
            ?: File(targetDir, "${hashShort(contentId)}${extensionFor(remoteUrl, mediaType)}").absolutePath

        if (!space.hasEnoughSpace) {
            val failed = DownloadedContentEntity(
                userId = userId,
                contentId = contentId,
                parentId = parentId,
                courseId = courseId,
                moduleId = moduleId,
                lessonId = lessonId,
                contentType = contentType,
                mediaType = mediaType,
                title = title,
                remoteUrl = remoteUrl,
                localPath = targetPath,
                fileSizeBytes = expectedBytes,
                downloadedBytes = 0L,
                progressPercent = 0,
                checksumSha256 = expectedSha256,
                status = DownloadState.FAILED,
                errorMessage = "Insufficient device storage space.",
                isAuthorizedOffline = isAuthorizedOffline,
                createdAtMs = existingById?.createdAtMs ?: now,
                updatedAtMs = now
            )
            dao.upsert(failed)
            return failed
        }

        val partialLen = File("$targetPath.tmp").let { if (it.exists()) it.length() else 0L }
        val queued = DownloadedContentEntity(
            userId = userId,
            contentId = contentId,
            parentId = parentId,
            courseId = courseId,
            moduleId = moduleId,
            lessonId = lessonId,
            contentType = contentType,
            mediaType = mediaType,
            title = title,
            remoteUrl = remoteUrl,
            localPath = targetPath,
            fileSizeBytes = expectedBytes,
            downloadedBytes = partialLen,
            progressPercent = if (expectedBytes > 0L) ((partialLen * 100L) / expectedBytes).toInt().coerceIn(0, 99) else 0,
            checksumSha256 = expectedSha256,
            status = DownloadState.QUEUED,
            errorMessage = null,
            isAuthorizedOffline = isAuthorizedOffline,
            createdAtMs = existingById?.createdAtMs ?: now,
            updatedAtMs = now
        )
        dao.upsert(queued)
        return queued
    }

    private fun enqueueDownloadWork(
        userId: String,
        contentId: String,
        wifiOnly: Boolean,
        replaceExisting: Boolean = false
    ) {
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED)
            .setRequiresStorageNotLow(true)
            .build()

        val input = Data.Builder()
            .putString(ContentDownloadWorker.KEY_USER_ID, userId)
            .putString(ContentDownloadWorker.KEY_CONTENT_ID, contentId)
            .build()

        val req = OneTimeWorkRequestBuilder<ContentDownloadWorker>()
            .setConstraints(constraints)
            .setInputData(input)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .addTag(WORK_TAG_DOWNLOAD)
            .build()

        runCatching {
            WorkManager.getInstance(appContext).enqueueUniqueWork(
                uniqueWorkName(userId, contentId),
                if (replaceExisting) ExistingWorkPolicy.REPLACE else ExistingWorkPolicy.KEEP,
                req
            )
        }
    }

    private fun cancelWork(userId: String, contentId: String) {
        runCatching {
            WorkManager.getInstance(appContext).cancelUniqueWork(uniqueWorkName(userId, contentId))
        }
    }

    private fun resolveStorageDir(
        userId: String,
        contentType: String,
        courseId: String,
        lessonId: String,
        parentId: String
    ): File {
        val safeUser = userId.replace(Regex("[^a-zA-Z0-9_-]"), "_")
        val sub = when {
            courseId.isNotBlank() && lessonId.isNotBlank() ->
                "courses/${sanitizeSegment(courseId)}/${sanitizeSegment(lessonId)}"
            courseId.isNotBlank() -> "courses/${sanitizeSegment(courseId)}"
            contentType == "reading" -> "reading/${sanitizeSegment(parentId.ifBlank { "misc" })}"
            else -> "${sanitizeSegment(contentType)}/${sanitizeSegment(parentId.ifBlank { "misc" })}"
        }
        val dir = File(appContext.filesDir, "offline_content/$safeUser/$sub")
        if (!dir.exists()) dir.mkdirs()
        return dir
    }

    private fun deleteFilesSafely(path: String) {
        if (path.isBlank()) return
        runCatching { File(path).delete() }
        runCatching { File("$path.tmp").delete() }
    }

    private fun mediaTypeForBlock(block: LessonContentBlock): String? = when (block.type) {
        ContentBlockType.IMAGE -> "image"
        ContentBlockType.PDF -> "pdf"
        ContentBlockType.VIDEO -> "video"
        ContentBlockType.TEXT -> null
    }

    private fun buildContentId(prefix: String, scopeId: String, itemId: String, url: String): String =
        "${prefix}_${sanitizeSegment(scopeId)}_${sanitizeSegment(itemId.ifBlank { hashShort(url) })}"

    private fun sanitizeSegment(raw: String): String =
        raw.replace(Regex("[^a-zA-Z0-9_-]"), "_").take(48).ifBlank { "item" }

    private fun hashShort(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray())
        return digest.joinToString("") { "%02x".format(it) }.take(24)
    }

    private fun extensionFor(url: String, mediaType: String): String {
        val clean = url.substringBefore("?").substringAfterLast("/", "")
        val ext = clean.substringAfterLast(".", "").lowercase()
        if (ext.matches(Regex("[a-z0-9]{2,5}"))) return ".$ext"
        return when (mediaType.lowercase()) {
            "pdf" -> ".pdf"
            "image" -> ".jpg"
            "audio" -> ".mp3"
            "video" -> ".mp4"
            else -> ".bin"
        }
    }

    companion object {
        const val WORK_TAG_DOWNLOAD = "offline_content_download"

        fun uniqueWorkName(userId: String, contentId: String): String =
            "download_${userId}_$contentId"
    }
}
