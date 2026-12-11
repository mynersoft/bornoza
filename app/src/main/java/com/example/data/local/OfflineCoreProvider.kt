package com.example.data.local

import android.content.Context
import com.example.core.network.api.CommunityApi
import com.example.core.network.api.CourseApi
import com.example.core.network.api.DailyPlanApi
import com.example.core.network.api.NotificationApi
import com.example.core.network.api.PatternApi
import com.example.core.network.api.ReadingApi
import com.example.core.network.api.StudentApi
import com.example.core.network.api.VocabularyApi
import com.example.core.network.api.WritingAssistantApi
import com.example.data.sync.PendingSyncQueue
import dagger.hilt.EntryPoint
import dagger.hilt.InstallIn
import dagger.hilt.android.EntryPointAccessors
import dagger.hilt.components.SingletonComponent

/**
 * Lightweight bridge allowing legacy no-arg repository/ViewModel constructors AND WorkManager/Hilt
 * components to share the exact same singleton Room DB, DataStore, Retrofit APIs, and PendingSyncQueue.
 */
object OfflineCoreProvider {

    @EntryPoint
    @InstallIn(SingletonComponent::class)
    interface OfflineCoreEntryPoint {
        fun database(): CourseOfflineDatabase
        fun syncPreferences(): SyncPreferencesDataStore
        fun pendingSyncQueue(): PendingSyncQueue
        fun vocabularyApi(): VocabularyApi
        fun readingApi(): ReadingApi
        fun patternApi(): PatternApi
        fun courseApi(): CourseApi
        fun studentApi(): StudentApi
        fun communityApi(): CommunityApi
        fun writingAssistantApi(): WritingAssistantApi
        fun dailyPlanApi(): DailyPlanApi
        fun notificationApi(): NotificationApi
        fun sessionCleaner(): UserSessionDataCleaner
        fun offlineSyncManager(): com.example.data.sync.OfflineSyncManager
        fun contentDownloadManager(): com.example.data.download.ContentDownloadManager
        fun contentDownloadExecutor(): com.example.data.download.ContentDownloadExecutor
    }

    @Volatile
    private var appContext: Context? = null

    fun init(context: Context) {
        appContext = context.applicationContext
    }

    fun getAppContext(): Context? = appContext

    fun entryPointOrNull(context: Context? = appContext): OfflineCoreEntryPoint? {
        val ctx = (context ?: appContext)?.applicationContext ?: return null
        return runCatching {
            EntryPointAccessors.fromApplication(ctx, OfflineCoreEntryPoint::class.java)
        }.getOrNull()
    }

    fun databaseOrNull(context: Context? = appContext): CourseOfflineDatabase? {
        val ep = entryPointOrNull(context)
        if (ep != null) return ep.database()
        val ctx = (context ?: appContext)?.applicationContext ?: return null
        return CourseOfflineDatabase.getInstance(ctx)
    }

    fun syncPrefsOrNull(context: Context? = appContext): SyncPreferencesDataStore? {
        val ep = entryPointOrNull(context)
        if (ep != null) return ep.syncPreferences()
        val ctx = (context ?: appContext)?.applicationContext ?: return null
        return SyncPreferencesDataStore(ctx)
    }
}
