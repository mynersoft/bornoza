package com.example.data.local

import android.content.Context
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import java.io.File
import javax.inject.Inject
import javax.inject.Singleton

/**
 * Handles user-scoped local persistence hygiene on sign-out and account switch.
 * All Room rows are partitioned by `userId`, so switching accounts naturally isolates users.
 * When explicit wipe-on-sign-out is requested, user-specific rows and downloaded files are removed
 * cleanly without disturbing other accounts or global shared assets.
 */
@Singleton
class UserSessionDataCleaner @Inject constructor(
    @ApplicationContext private val context: Context,
    private val database: CourseOfflineDatabase,
    private val syncPrefs: SyncPreferencesDataStore
) {
    suspend fun onUserAuthenticated(userId: String) {
        if (userId.isBlank()) return
        val previous = syncPrefs.getSnapshot().activeUserId
        if (previous.isNotBlank() && previous != userId) {
            // Clear sync cursors tied to the previous account so incremental sync fetches cleanly for the new user
            syncPrefs.clearAllSyncTimestamps()
        }
        syncPrefs.setActiveUserId(userId)
    }

    suspend fun clearVolatileSessionOnSignOut(
        userId: String,
        deleteDownloadedFiles: Boolean = false
    ) = withContext(Dispatchers.IO) {
        if (userId.isBlank()) {
            syncPrefs.clearAllSyncTimestamps()
            return@withContext
        }
        if (deleteDownloadedFiles) {
            val downloads = database.downloadedContentDao().getCompletedForUser(userId)
            downloads.forEach { item ->
                if (item.localPath.isNotBlank()) {
                    runCatching { File(item.localPath).delete() }
                    runCatching { File("${item.localPath}.tmp").delete() }
                }
            }
            val safeUser = userId.replace(Regex("[^a-zA-Z0-9_-]"), "_")
            runCatching { File(context.applicationContext.filesDir, "offline_content/$safeUser").deleteRecursively() }
            database.downloadedContentDao().deleteAllForUser(userId)
        }
        database.pendingSyncDao().deleteAllForUser(userId)
        database.learningProgressDao().deleteAllForUser(userId)
        database.vocabularyDao().deleteAllForUser(userId)
        database.vocabularyDao().deleteCategoriesForUser(userId)
        database.readingDao().deleteAllForUser(userId)
        database.sentencePatternDao().deleteAllForUser(userId)
        database.courseDao().deleteProgressForUser(userId)
        database.courseDao().deleteLessonsForUser(userId)
        database.courseDao().deleteModulesForUser(userId)
        database.courseDao().deleteCoursesForUser(userId)
        syncPrefs.clearAllSyncTimestamps()
        FastJsonCache.clearUser(context, userId)
    }
}
