package com.example.data.sync

import android.content.Context
import androidx.work.BackoffPolicy
import androidx.work.Constraints
import androidx.work.ExistingPeriodicWorkPolicy
import androidx.work.ExistingWorkPolicy
import androidx.work.NetworkType
import androidx.work.OneTimeWorkRequestBuilder
import androidx.work.PeriodicWorkRequestBuilder
import androidx.work.WorkInfo
import androidx.work.WorkManager
import com.example.core.network.NetworkMonitor
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.sync.workers.RefreshContentWorker
import dagger.hilt.android.qualifiers.ApplicationContext
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Job
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.distinctUntilChanged
import kotlinx.coroutines.launch
import java.util.concurrent.TimeUnit
import javax.inject.Inject
import javax.inject.Singleton

data class OfflineSyncUiState(
    val isOnline: Boolean = true,
    val pendingCount: Int = 0,
    val isSyncing: Boolean = false,
    val lastSuccessfulSyncMs: Long = 0L,
    val wifiOnlyDownloads: Boolean = false,
    val wifiOnlyAutoSync: Boolean = false,
    val autoSyncEnabled: Boolean = true
)

@Singleton
class OfflineSyncManager @Inject constructor(
    @ApplicationContext private val context: Context,
    private val pendingSyncQueue: PendingSyncQueue,
    private val syncPrefs: SyncPreferencesDataStore
) {
    private val appContext = context.applicationContext
    private var reconnectObserverJob: Job? = null

    fun observeSyncUiState(userId: String): Flow<OfflineSyncUiState> {
        val workManager = runCatching { WorkManager.getInstance(appContext) }.getOrNull()
        val pendingWorkFlow = workManager?.getWorkInfosForUniqueWorkFlow(PendingSyncQueue.UNIQUE_PENDING_SYNC_WORK)
            ?: kotlinx.coroutines.flow.flowOf(emptyList())
        val manualWorkFlow = workManager?.getWorkInfosForUniqueWorkFlow(UNIQUE_MANUAL_REFRESH_WORK)
            ?: kotlinx.coroutines.flow.flowOf(emptyList())

        return combine(
            NetworkMonitor.observeIsOnline(appContext),
            pendingSyncQueue.observePendingCount(userId),
            syncPrefs.settingsFlow,
            pendingWorkFlow,
            manualWorkFlow
        ) { isOnline, pendingCount, prefs, pendingInfos, manualInfos ->
            val activeSync = (pendingInfos + manualInfos).any {
                it.state == WorkInfo.State.RUNNING
            }
            OfflineSyncUiState(
                isOnline = isOnline,
                pendingCount = pendingCount,
                isSyncing = activeSync,
                lastSuccessfulSyncMs = prefs.lastSuccessfulSyncMs,
                wifiOnlyDownloads = prefs.wifiOnlyDownloads,
                wifiOnlyAutoSync = prefs.wifiOnlyAutoSync,
                autoSyncEnabled = prefs.autoSyncEnabled
            )
        }.distinctUntilChanged()
    }

    fun schedulePeriodicSync(wifiOnly: Boolean = false) {
        val netType = if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(netType)
            .setRequiresBatteryNotLow(true)
            .build()

        val request = PeriodicWorkRequestBuilder<RefreshContentWorker>(6, TimeUnit.HOURS)
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 30, TimeUnit.SECONDS)
            .addTag(UNIQUE_PERIODIC_SYNC_WORK)
            .build()

        runCatching {
            WorkManager.getInstance(appContext).enqueueUniquePeriodicWork(
                UNIQUE_PERIODIC_SYNC_WORK,
                ExistingPeriodicWorkPolicy.KEEP,
                request
            )
        }
    }

    fun triggerImmediateSync(wifiOnly: Boolean = false) {
        val netType = if (wifiOnly) NetworkType.UNMETERED else NetworkType.CONNECTED
        val constraints = Constraints.Builder()
            .setRequiredNetworkType(netType)
            .build()

        val request = OneTimeWorkRequestBuilder<RefreshContentWorker>()
            .setConstraints(constraints)
            .setBackoffCriteria(BackoffPolicy.EXPONENTIAL, 15, TimeUnit.SECONDS)
            .addTag(UNIQUE_MANUAL_REFRESH_WORK)
            .build()

        runCatching {
            WorkManager.getInstance(appContext).enqueueUniqueWork(
                UNIQUE_MANUAL_REFRESH_WORK,
                ExistingWorkPolicy.KEEP,
                request
            )
        }
    }

    fun triggerPendingSyncNow(wifiOnly: Boolean = false) {
        PendingSyncQueue.enqueueSyncWorker(appContext, wifiOnly = wifiOnly)
    }

    fun startNetworkReconnectObserver(scope: CoroutineScope) {
        if (reconnectObserverJob?.isActive == true) return
        reconnectObserverJob = scope.launch {
            var wasOffline = !NetworkMonitor.isDeviceOnline(appContext)
            NetworkMonitor.observeIsOnline(appContext).collect { online ->
                if (online && wasOffline) {
                    val prefs = syncPrefs.getSnapshot()
                    if (prefs.autoSyncEnabled) {
                        val uid = prefs.activeUserId
                        val pending = if (uid.isNotBlank()) pendingSyncQueue.getPendingCount(uid) else 0
                        if (pending > 0) {
                            triggerPendingSyncNow(wifiOnly = prefs.wifiOnlyAutoSync)
                        }
                    }
                }
                wasOffline = !online
            }
        }
    }

    fun cancelUserBackgroundWork() {
        runCatching {
            val wm = WorkManager.getInstance(appContext)
            wm.cancelUniqueWork(PendingSyncQueue.UNIQUE_PENDING_SYNC_WORK)
            wm.cancelUniqueWork(UNIQUE_MANUAL_REFRESH_WORK)
        }
    }

    companion object {
        const val UNIQUE_PERIODIC_SYNC_WORK = "offline_periodic_content_sync"
        const val UNIQUE_MANUAL_REFRESH_WORK = "offline_manual_content_refresh"
    }
}
