package com.example.data.download

import android.content.Context
import androidx.hilt.work.HiltWorker
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import com.example.core.network.di.DownloadOkHttpClient
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import dagger.assisted.Assisted
import dagger.assisted.AssistedInject
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import okhttp3.Request
import java.io.File
import java.io.FileOutputStream
import java.io.IOException
import javax.inject.Inject
import javax.inject.Singleton

sealed class DownloadExecutionOutcome {
    data object Completed : DownloadExecutionOutcome()
    data object SkippedOrPaused : DownloadExecutionOutcome()
    data class RetryableError(val message: String) : DownloadExecutionOutcome()
    data class PermanentError(val message: String) : DownloadExecutionOutcome()
}

@Singleton
class ContentDownloadExecutor @Inject constructor(
    private val database: CourseOfflineDatabase,
    @DownloadOkHttpClient private val downloadClient: OkHttpClient,
    private val storageQuotaChecker: StorageQuotaChecker,
    private val integrityVerifier: ContentIntegrityVerifier
) {
    private val dao get() = database.downloadedContentDao()

    suspend fun execute(
        userId: String,
        contentId: String,
        isStoppedCheck: () -> Boolean = { false }
    ): DownloadExecutionOutcome = withContext(Dispatchers.IO) {
        val item = dao.getById(userId, contentId)
            ?: return@withContext DownloadExecutionOutcome.PermanentError("Download entry not found.")

        if (item.status == DownloadState.CANCELLED || item.status == DownloadState.PAUSED) {
            return@withContext DownloadExecutionOutcome.SkippedOrPaused
        }

        if (!item.isAuthorizedOffline) {
            val reason = "Offline download is not authorized for this content."
            dao.updateProgress(
                userId = userId,
                contentId = contentId,
                status = DownloadState.FAILED,
                progressPercent = 0,
                downloadedBytes = 0L,
                errorMessage = reason,
                updatedAtMs = System.currentTimeMillis()
            )
            return@withContext DownloadExecutionOutcome.PermanentError(reason)
        }

        val finalFile = File(item.localPath)
        finalFile.parentFile?.mkdirs()

        if (item.status == DownloadState.COMPLETED &&
            integrityVerifier.verify(finalFile, item.mediaType, item.checksumSha256).isValid
        ) {
            return@withContext DownloadExecutionOutcome.Completed
        }

        val tempFile = File("${finalFile.absolutePath}.tmp")
        var resumeOffset = if (tempFile.exists() && tempFile.length() > 0L) tempFile.length() else 0L

        val spaceDir = finalFile.parentFile ?: finalFile
        val preCheck = storageQuotaChecker.checkSpace(spaceDir, item.fileSizeBytes)
        if (!preCheck.hasEnoughSpace) {
            val reason = "Insufficient storage space (${preCheck.availableBytes / (1024 * 1024)} MB available)."
            dao.updateProgress(
                userId = userId,
                contentId = contentId,
                status = DownloadState.FAILED,
                progressPercent = item.progressPercent,
                downloadedBytes = resumeOffset,
                errorMessage = reason,
                updatedAtMs = System.currentTimeMillis()
            )
            return@withContext DownloadExecutionOutcome.PermanentError(reason)
        }

        dao.updateProgress(
            userId = userId,
            contentId = contentId,
            status = DownloadState.DOWNLOADING,
            progressPercent = item.progressPercent,
            downloadedBytes = resumeOffset,
            errorMessage = null,
            updatedAtMs = System.currentTimeMillis()
        )

        try {
            var requestBuilder = Request.Builder().url(item.remoteUrl).get()
            if (resumeOffset > 0L) {
                requestBuilder = requestBuilder.header("Range", "bytes=$resumeOffset-")
            }

            downloadClient.newCall(requestBuilder.build()).execute().use { initialResponse ->
                val response = if (initialResponse.code == 416 && resumeOffset > 0L) {
                    initialResponse.close()
                    if (tempFile.exists()) tempFile.delete()
                    resumeOffset = 0L
                    downloadClient.newCall(Request.Builder().url(item.remoteUrl).get().build()).execute()
                } else {
                    initialResponse
                }

                response.use { res ->
                    if (!res.isSuccessful) {
                        val code = res.code
                        val msg = "Download failed (HTTP $code)"
                        val isPermanent = code in setOf(400, 401, 403, 404, 410)
                        dao.updateProgress(
                            userId = userId,
                            contentId = contentId,
                            status = DownloadState.FAILED,
                            progressPercent = item.progressPercent,
                            downloadedBytes = resumeOffset,
                            errorMessage = msg,
                            updatedAtMs = System.currentTimeMillis()
                        )
                        return@withContext if (isPermanent) {
                            DownloadExecutionOutcome.PermanentError(msg)
                        } else {
                            DownloadExecutionOutcome.RetryableError(msg)
                        }
                    }

                    val body = res.body ?: return@withContext DownloadExecutionOutcome.RetryableError("Empty download body")
                    val appendMode = res.code == 206 && resumeOffset > 0L
                    if (!appendMode && tempFile.exists()) {
                        tempFile.delete()
                        resumeOffset = 0L
                    }

                    val responseLength = body.contentLength()
                    val totalExpectedBytes = when {
                        responseLength > 0L && appendMode -> resumeOffset + responseLength
                        responseLength > 0L -> responseLength
                        item.fileSizeBytes > 0L -> item.fileSizeBytes
                        else -> 0L
                    }

                    if (totalExpectedBytes > 0L) {
                        val remainingBytes = (totalExpectedBytes - resumeOffset).coerceAtLeast(0L)
                        val exactCheck = storageQuotaChecker.checkSpace(spaceDir, remainingBytes)
                        if (!exactCheck.hasEnoughSpace) {
                            val reason = "Insufficient storage space for download."
                            dao.updateProgress(
                                userId = userId,
                                contentId = contentId,
                                status = DownloadState.FAILED,
                                progressPercent = item.progressPercent,
                                downloadedBytes = resumeOffset,
                                errorMessage = reason,
                                updatedAtMs = System.currentTimeMillis()
                            )
                            return@withContext DownloadExecutionOutcome.PermanentError(reason)
                        }
                    }

                    var currentBytes = resumeOffset
                    var lastReportMs = 0L
                    var lastReportedPct = -1

                    body.byteStream().use { input ->
                        FileOutputStream(tempFile, appendMode).use { output ->
                            val buffer = ByteArray(8192)
                            var bytesRead: Int
                            while (input.read(buffer).also { bytesRead = it } != -1) {
                                val latestRow = dao.getById(userId, contentId)
                                if (isStoppedCheck() ||
                                    latestRow?.status == DownloadState.PAUSED ||
                                    latestRow?.status == DownloadState.CANCELLED
                                ) {
                                    output.flush()
                                    if (latestRow?.status == DownloadState.CANCELLED) {
                                        tempFile.delete()
                                    } else {
                                        val pausedPct = if (totalExpectedBytes > 0L) {
                                            ((currentBytes * 100L) / totalExpectedBytes).toInt().coerceIn(0, 99)
                                        } else {
                                            item.progressPercent
                                        }
                                        dao.updateProgress(
                                            userId = userId,
                                            contentId = contentId,
                                            status = DownloadState.PAUSED,
                                            progressPercent = pausedPct,
                                            downloadedBytes = currentBytes,
                                            errorMessage = null,
                                            updatedAtMs = System.currentTimeMillis()
                                        )
                                    }
                                    return@withContext DownloadExecutionOutcome.SkippedOrPaused
                                }

                                output.write(buffer, 0, bytesRead)
                                currentBytes += bytesRead

                                val nowMs = System.currentTimeMillis()
                                val pct = if (totalExpectedBytes > 0L) {
                                    ((currentBytes * 100L) / totalExpectedBytes).toInt().coerceIn(0, 99)
                                } else {
                                    0
                                }
                                if (nowMs - lastReportMs >= 250L || pct >= lastReportedPct + 5) {
                                    lastReportMs = nowMs
                                    lastReportedPct = pct
                                    dao.updateProgress(
                                        userId = userId,
                                        contentId = contentId,
                                        status = DownloadState.DOWNLOADING,
                                        progressPercent = pct,
                                        downloadedBytes = currentBytes,
                                        errorMessage = null,
                                        updatedAtMs = nowMs
                                    )
                                }
                            }
                            output.flush()
                        }
                    }

                    val expectedSizeForVerify = if (totalExpectedBytes > 0L) totalExpectedBytes else 0L
                    val check = integrityVerifier.verify(
                        file = tempFile,
                        mediaType = item.mediaType,
                        expectedSha256 = item.checksumSha256,
                        expectedSizeBytes = expectedSizeForVerify
                    )
                    if (!check.isValid) {
                        tempFile.delete()
                        val reason = check.failureReason ?: "Downloaded file verification failed."
                        dao.updateProgress(
                            userId = userId,
                            contentId = contentId,
                            status = DownloadState.FAILED,
                            progressPercent = 0,
                            downloadedBytes = 0L,
                            errorMessage = reason,
                            updatedAtMs = System.currentTimeMillis()
                        )
                        return@withContext DownloadExecutionOutcome.PermanentError(reason)
                    }

                    if (finalFile.exists()) finalFile.delete()
                    if (!tempFile.renameTo(finalFile)) {
                        tempFile.copyTo(finalFile, overwrite = true)
                        tempFile.delete()
                    }

                    val nowDone = System.currentTimeMillis()
                    dao.upsert(
                        item.copy(
                            localPath = finalFile.absolutePath,
                            fileSizeBytes = check.actualSizeBytes,
                            downloadedBytes = check.actualSizeBytes,
                            progressPercent = 100,
                            checksumSha256 = check.actualSha256,
                            status = DownloadState.COMPLETED,
                            errorMessage = null,
                            updatedAtMs = nowDone
                        )
                    )
                    applyPostCompletionHooks(item, finalFile.absolutePath, nowDone)
                    return@withContext DownloadExecutionOutcome.Completed
                }
            }
        } catch (ce: CancellationException) {
            val latestRow = dao.getById(userId, contentId)
            if (latestRow?.status == DownloadState.CANCELLED) {
                tempFile.delete()
            } else if (latestRow?.status == DownloadState.PAUSED) {
                dao.updateProgress(
                    userId = userId,
                    contentId = contentId,
                    status = DownloadState.PAUSED,
                    progressPercent = latestRow.progressPercent,
                    downloadedBytes = if (tempFile.exists()) tempFile.length() else latestRow.downloadedBytes,
                    errorMessage = null,
                    updatedAtMs = System.currentTimeMillis()
                )
            }
            throw ce
        } catch (io: IOException) {
            val partialLen = if (tempFile.exists()) tempFile.length() else resumeOffset
            dao.updateProgress(
                userId = userId,
                contentId = contentId,
                status = DownloadState.FAILED,
                progressPercent = item.progressPercent,
                downloadedBytes = partialLen,
                errorMessage = io.message ?: "Network error during download.",
                updatedAtMs = System.currentTimeMillis()
            )
            return@withContext DownloadExecutionOutcome.RetryableError(io.message ?: "Network error")
        } catch (t: Throwable) {
            dao.updateProgress(
                userId = userId,
                contentId = contentId,
                status = DownloadState.FAILED,
                progressPercent = item.progressPercent,
                downloadedBytes = if (tempFile.exists()) tempFile.length() else resumeOffset,
                errorMessage = t.message ?: "Download failed.",
                updatedAtMs = System.currentTimeMillis()
            )
            return@withContext DownloadExecutionOutcome.PermanentError(t.message ?: "Download failed.")
        }
    }

    private suspend fun applyPostCompletionHooks(
        item: DownloadedContentEntity,
        localPath: String,
        nowMs: Long
    ) {
        if (item.contentType == "reading" && item.parentId.isNotBlank()) {
            database.readingDao().updateLocalAudioPath(
                userId = item.userId,
                passageId = item.parentId,
                localAudioPath = localPath,
                updatedAtMs = nowMs
            )
        }
        if (item.courseId.isNotBlank()) {
            val courseItems = dao.getByCourse(item.userId, item.courseId)
            val allComplete = courseItems.isNotEmpty() && courseItems.all { it.status == DownloadState.COMPLETED }
            if (allComplete) {
                database.courseDao().setCourseOfflineAvailable(item.userId, item.courseId, true)
            }
        }
    }
}

@HiltWorker
class ContentDownloadWorker @AssistedInject constructor(
    @Assisted appContext: Context,
    @Assisted workerParams: WorkerParameters,
    private val executor: ContentDownloadExecutor
) : CoroutineWorker(appContext, workerParams) {

    override suspend fun doWork(): Result {
        val userId = inputData.getString(KEY_USER_ID).orEmpty()
        val contentId = inputData.getString(KEY_CONTENT_ID).orEmpty()
        if (userId.isBlank() || contentId.isBlank()) {
            return Result.failure()
        }
        return when (executor.execute(userId, contentId) { isStopped }) {
            DownloadExecutionOutcome.Completed,
            DownloadExecutionOutcome.SkippedOrPaused -> Result.success()
            is DownloadExecutionOutcome.RetryableError ->
                if (runAttemptCount < 3) Result.retry() else Result.failure()
            is DownloadExecutionOutcome.PermanentError -> Result.failure()
        }
    }

    companion object {
        const val KEY_USER_ID = "download_user_id"
        const val KEY_CONTENT_ID = "download_content_id"
    }
}
