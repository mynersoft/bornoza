package com.example.data.local

import android.content.Context
import androidx.datastore.core.DataStore
import androidx.datastore.preferences.core.Preferences
import androidx.datastore.preferences.core.booleanPreferencesKey
import androidx.datastore.preferences.core.edit
import androidx.datastore.preferences.core.longPreferencesKey
import androidx.datastore.preferences.core.stringPreferencesKey
import androidx.datastore.preferences.preferencesDataStore
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.flow.map
import javax.inject.Inject
import javax.inject.Singleton

private val Context.syncPreferencesDataStore: DataStore<Preferences> by preferencesDataStore(
    name = "english_ai_offline_sync_prefs"
)

data class SyncSettingsSnapshot(
    val lastSuccessfulSyncMs: Long = 0L,
    val lastVocabSyncMs: Long = 0L,
    val lastReadingSyncMs: Long = 0L,
    val lastPatternSyncMs: Long = 0L,
    val lastCourseSyncMs: Long = 0L,
    val lastCourseServerTimestamp: String = "",
    val wifiOnlyDownloads: Boolean = false,
    val wifiOnlyAutoSync: Boolean = false,
    val autoSyncEnabled: Boolean = true,
    val activeUserId: String = ""
)

@Singleton
class SyncPreferencesDataStore @Inject constructor(
    @ApplicationContext context: Context
) {
    private val dataStore = context.applicationContext.syncPreferencesDataStore

    val settingsFlow: Flow<SyncSettingsSnapshot> = dataStore.data.map { prefs ->
        SyncSettingsSnapshot(
            lastSuccessfulSyncMs = prefs[KEY_LAST_SUCCESSFUL_SYNC_MS] ?: 0L,
            lastVocabSyncMs = prefs[KEY_LAST_VOCAB_SYNC_MS] ?: 0L,
            lastReadingSyncMs = prefs[KEY_LAST_READING_SYNC_MS] ?: 0L,
            lastPatternSyncMs = prefs[KEY_LAST_PATTERN_SYNC_MS] ?: 0L,
            lastCourseSyncMs = prefs[KEY_LAST_COURSE_SYNC_MS] ?: 0L,
            lastCourseServerTimestamp = prefs[KEY_LAST_COURSE_SERVER_TS].orEmpty(),
            wifiOnlyDownloads = prefs[KEY_WIFI_ONLY_DOWNLOADS] ?: false,
            wifiOnlyAutoSync = prefs[KEY_WIFI_ONLY_AUTO_SYNC] ?: false,
            autoSyncEnabled = prefs[KEY_AUTO_SYNC_ENABLED] ?: true,
            activeUserId = prefs[KEY_ACTIVE_USER_ID].orEmpty()
        )
    }

    suspend fun getSnapshot(): SyncSettingsSnapshot = settingsFlow.first()

    suspend fun setLastSuccessfulSyncMs(timeMs: Long) {
        dataStore.edit { it[KEY_LAST_SUCCESSFUL_SYNC_MS] = timeMs }
    }

    suspend fun markModuleSynced(module: String, timeMs: Long, serverTimestamp: String? = null) {
        dataStore.edit { prefs ->
            when (module) {
                MODULE_VOCAB -> prefs[KEY_LAST_VOCAB_SYNC_MS] = timeMs
                MODULE_READING -> prefs[KEY_LAST_READING_SYNC_MS] = timeMs
                MODULE_PATTERNS -> prefs[KEY_LAST_PATTERN_SYNC_MS] = timeMs
                MODULE_COURSES -> {
                    prefs[KEY_LAST_COURSE_SYNC_MS] = timeMs
                    if (!serverTimestamp.isNullOrBlank()) {
                        prefs[KEY_LAST_COURSE_SERVER_TS] = serverTimestamp
                    }
                }
            }
            prefs[KEY_LAST_SUCCESSFUL_SYNC_MS] = timeMs
        }
    }

    suspend fun setWifiOnlyDownloads(wifiOnly: Boolean) {
        dataStore.edit { it[KEY_WIFI_ONLY_DOWNLOADS] = wifiOnly }
    }

    suspend fun setWifiOnlyAutoSync(wifiOnly: Boolean) {
        dataStore.edit { it[KEY_WIFI_ONLY_AUTO_SYNC] = wifiOnly }
    }

    suspend fun setAutoSyncEnabled(enabled: Boolean) {
        dataStore.edit { it[KEY_AUTO_SYNC_ENABLED] = enabled }
    }

    suspend fun setActiveUserId(userId: String) {
        dataStore.edit { it[KEY_ACTIVE_USER_ID] = userId }
    }

    suspend fun clearAllSyncTimestamps() {
        dataStore.edit { prefs ->
            prefs.remove(KEY_LAST_SUCCESSFUL_SYNC_MS)
            prefs.remove(KEY_LAST_VOCAB_SYNC_MS)
            prefs.remove(KEY_LAST_READING_SYNC_MS)
            prefs.remove(KEY_LAST_PATTERN_SYNC_MS)
            prefs.remove(KEY_LAST_COURSE_SYNC_MS)
            prefs.remove(KEY_LAST_COURSE_SERVER_TS)
            prefs.remove(KEY_ACTIVE_USER_ID)
        }
    }

    companion object {
        const val MODULE_VOCAB = "vocab"
        const val MODULE_READING = "reading"
        const val MODULE_PATTERNS = "patterns"
        const val MODULE_COURSES = "courses"

        private val KEY_LAST_SUCCESSFUL_SYNC_MS = longPreferencesKey("last_successful_sync_ms")
        private val KEY_LAST_VOCAB_SYNC_MS = longPreferencesKey("last_vocab_sync_ms")
        private val KEY_LAST_READING_SYNC_MS = longPreferencesKey("last_reading_sync_ms")
        private val KEY_LAST_PATTERN_SYNC_MS = longPreferencesKey("last_pattern_sync_ms")
        private val KEY_LAST_COURSE_SYNC_MS = longPreferencesKey("last_course_sync_ms")
        private val KEY_LAST_COURSE_SERVER_TS = stringPreferencesKey("last_course_server_ts")
        private val KEY_WIFI_ONLY_DOWNLOADS = booleanPreferencesKey("wifi_only_downloads")
        private val KEY_WIFI_ONLY_AUTO_SYNC = booleanPreferencesKey("wifi_only_auto_sync")
        private val KEY_AUTO_SYNC_ENABLED = booleanPreferencesKey("auto_sync_enabled")
        private val KEY_ACTIVE_USER_ID = stringPreferencesKey("active_user_id")
    }
}
