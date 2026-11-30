package com.example.core.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudOff
import androidx.compose.material.icons.filled.CloudSync
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.DownloadForOffline
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.OfflinePin
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Sync
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.data.download.CourseDownloadSummary
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import com.example.data.sync.OfflineSyncUiState
import com.example.ui.theme.LocalIsDarkTheme
import java.util.Locale

@Composable
fun SyncStatusChip(
    syncState: OfflineSyncUiState,
    onSyncClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val (bg, fg) = when {
        !syncState.isOnline -> (if (isDark) Color(0xFF2B2111) else Color(0xFFFEF3C7)) to
            (if (isDark) Color(0xFFFBBF24) else Color(0xFF92400E))
        syncState.isSyncing -> MaterialTheme.colorScheme.primaryContainer to MaterialTheme.colorScheme.onPrimaryContainer
        syncState.pendingCount > 0 -> MaterialTheme.colorScheme.secondaryContainer to MaterialTheme.colorScheme.onSecondaryContainer
        else -> (if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5)) to
            (if (isDark) Color(0xFF34D399) else Color(0xFF065F46))
    }

    val label = when {
        syncState.isSyncing -> "Syncing..."
        !syncState.isOnline && syncState.pendingCount > 0 -> "Offline · ${syncState.pendingCount} queued"
        !syncState.isOnline -> "Offline cache"
        syncState.pendingCount > 0 -> "${syncState.pendingCount} pending · Sync"
        syncState.lastSuccessfulSyncMs > 0L -> "Synced ${formatRelativeSyncTime(syncState.lastSuccessfulSyncMs)}"
        else -> "Synced"
    }

    Surface(
        shape = RoundedCornerShape(999.dp),
        color = bg,
        border = BorderStroke(1.dp, fg.copy(alpha = 0.25f)),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .clip(RoundedCornerShape(999.dp))
            .clickable(enabled = !syncState.isSyncing, onClick = onSyncClick)
            .testTag("sync_status_chip")
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            if (syncState.isSyncing) {
                CircularProgressIndicator(
                    modifier = Modifier.size(14.dp),
                    strokeWidth = 2.dp,
                    color = fg
                )
            } else {
                Icon(
                    imageVector = when {
                        !syncState.isOnline -> Icons.Filled.CloudOff
                        syncState.pendingCount > 0 -> Icons.Filled.CloudSync
                        else -> Icons.Filled.CloudDone
                    },
                    contentDescription = label,
                    tint = fg,
                    modifier = Modifier.size(16.dp)
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.SemiBold,
                color = fg,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}

@Composable
fun OfflineSyncBanner(
    syncState: OfflineSyncUiState,
    onSyncNow: () -> Unit,
    modifier: Modifier = Modifier,
    cachedHint: String = "Showing cached learning content."
) {
    if (syncState.isOnline && syncState.pendingCount == 0 && !syncState.isSyncing) {
        return
    }
    val isDark = LocalIsDarkTheme.current
    val bg = when {
        !syncState.isOnline -> if (isDark) Color(0xFF14201B) else Color(0xFFEDF7F2)
        else -> MaterialTheme.colorScheme.secondaryContainer.copy(alpha = 0.65f)
    }
    val accent = if (isDark) Color(0xFF34D399) else Color(0xFF0E6B3B)

    Surface(
        shape = RoundedCornerShape(14.dp),
        color = bg,
        border = BorderStroke(1.dp, accent.copy(alpha = 0.3f)),
        modifier = modifier
            .fillMaxWidth()
            .testTag("offline_sync_banner")
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = if (!syncState.isOnline) Icons.Filled.CloudOff else Icons.Filled.CloudSync,
                contentDescription = if (!syncState.isOnline) "Offline mode" else "Sync status",
                tint = accent,
                modifier = Modifier.size(20.dp)
            )
            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = when {
                        syncState.isSyncing -> "Syncing your offline progress..."
                        !syncState.isOnline && syncState.pendingCount > 0 ->
                            "Offline · ${syncState.pendingCount} action(s) queued to sync"
                        !syncState.isOnline -> "Offline Mode"
                        else -> "${syncState.pendingCount} progress update(s) ready to sync"
                    },
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = if (!syncState.isOnline) cachedHint else "Tap Sync Now to upload queued progress.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (syncState.isOnline) {
                TextButton(
                    onClick = onSyncNow,
                    enabled = !syncState.isSyncing,
                    contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("offline_sync_now_button")
                ) {
                    if (syncState.isSyncing) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                    } else {
                        Icon(Icons.Filled.Sync, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Sync Now", fontWeight = FontWeight.Bold)
                    }
                }
            }
        }
    }
}

@Composable
fun CourseDownloadManagerCard(
    summary: CourseDownloadSummary,
    downloads: List<DownloadedContentEntity>,
    isQueueing: Boolean,
    isOfflineAvailable: Boolean,
    onDownloadCourse: () -> Unit,
    onPauseDownload: (String) -> Unit,
    onResumeDownload: (String) -> Unit,
    onDeleteCourseDownloads: () -> Unit,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val greenBg = if (isDark) Color(0xFF133A29) else Color(0xFFD1FAE5)
    val greenFg = if (isDark) Color(0xFF34D399) else Color(0xFF065F46)

    if (summary.totalItems == 0 && !isOfflineAvailable && !isQueueing) {
        return
    }

    val firstActive = downloads.firstOrNull {
        it.status == DownloadState.DOWNLOADING || it.status == DownloadState.QUEUED
    }
    val firstPaused = downloads.firstOrNull { it.status == DownloadState.PAUSED }
    val firstFailed = downloads.firstOrNull { it.status == DownloadState.FAILED }

    Surface(
        shape = RoundedCornerShape(16.dp),
        color = if (summary.isFullyDownloaded || isOfflineAvailable) greenBg.copy(alpha = 0.5f)
        else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.45f),
        border = BorderStroke(
            1.dp,
            if (summary.isFullyDownloaded || isOfflineAvailable) greenFg.copy(alpha = 0.35f)
            else MaterialTheme.colorScheme.outlineVariant
        ),
        modifier = modifier
            .fillMaxWidth()
            .testTag("course_download_manager_card")
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Icon(
                    imageVector = when {
                        summary.isFullyDownloaded || isOfflineAvailable -> Icons.Filled.OfflinePin
                        firstFailed != null -> Icons.Filled.ErrorOutline
                        else -> Icons.Filled.DownloadForOffline
                    },
                    contentDescription = "Offline downloads",
                    tint = when {
                        summary.isFullyDownloaded || isOfflineAvailable -> greenFg
                        firstFailed != null -> MaterialTheme.colorScheme.error
                        else -> MaterialTheme.colorScheme.primary
                    },
                    modifier = Modifier.size(22.dp)
                )
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text(
                        text = when {
                            isQueueing -> "Preparing offline content..."
                            summary.isDownloading -> "Downloading offline content (${summary.overallProgressPercent}%)"
                            summary.pausedItems > 0 -> "Downloads paused (${summary.completedItems}/${summary.totalItems} ready)"
                            summary.isFullyDownloaded || isOfflineAvailable -> "Available Offline"
                            firstFailed != null -> "Some offline files failed (${summary.failedItems})"
                            else -> "Offline Downloads"
                        },
                        style = MaterialTheme.typography.titleSmall,
                        fontWeight = FontWeight.Bold
                    )
                    if (summary.totalItems > 0) {
                        val sizeText = formatBytes(summary.totalDownloadedBytes)
                        Text(
                            text = "${summary.completedItems}/${summary.totalItems} file(s) saved · $sizeText",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    } else if (isOfflineAvailable) {
                        Text(
                            text = "Lesson notes & resources cached locally.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }

            if (summary.totalItems > 0 && !summary.isFullyDownloaded) {
                LinearProgressIndicator(
                    progress = { (summary.overallProgressPercent / 100f).coerceIn(0f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(6.dp)
                        .clip(RoundedCornerShape(3.dp))
                )
            }

            firstFailed?.errorMessage?.takeIf { it.isNotBlank() }?.let { errMsg ->
                Text(
                    text = errMsg,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.error,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (firstActive != null) {
                    OutlinedButton(
                        onClick = { onPauseDownload(firstActive.contentId) },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("course_download_pause_button")
                    ) {
                        Icon(Icons.Filled.Pause, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Pause")
                    }
                } else if (firstPaused != null) {
                    OutlinedButton(
                        onClick = { onResumeDownload(firstPaused.contentId) },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("course_download_resume_button")
                    ) {
                        Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Resume")
                    }
                } else if (firstFailed != null) {
                    OutlinedButton(
                        onClick = { onResumeDownload(firstFailed.contentId) },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("course_download_retry_button")
                    ) {
                        Icon(Icons.Filled.Refresh, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Retry")
                    }
                } else if (!summary.isFullyDownloaded) {
                    OutlinedButton(
                        onClick = onDownloadCourse,
                        enabled = !isQueueing,
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("course_download_all_button")
                    ) {
                        Icon(Icons.Filled.DownloadForOffline, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Download All")
                    }
                }

                Spacer(Modifier.weight(1f))

                if (summary.totalItems > 0 || isOfflineAvailable) {
                    TextButton(
                        onClick = onDeleteCourseDownloads,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("course_download_delete_button")
                    ) {
                        Icon(
                            Icons.Filled.DeleteOutline,
                            contentDescription = "Remove offline downloads",
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(4.dp))
                        Text("Remove", color = MaterialTheme.colorScheme.error)
                    }
                }
            }
        }
    }
}

@Composable
fun CompactDownloadControl(
    downloads: List<DownloadedContentEntity>,
    onDownload: () -> Unit,
    onPause: (String) -> Unit,
    onResume: (String) -> Unit,
    onDelete: () -> Unit,
    tagPrefix: String,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val greenFg = if (isDark) Color(0xFF34D399) else Color(0xFF0E6B3B)
    val active = downloads.firstOrNull {
        it.status == DownloadState.DOWNLOADING || it.status == DownloadState.QUEUED
    }
    val paused = downloads.firstOrNull { it.status == DownloadState.PAUSED }
    val failed = downloads.firstOrNull { it.status == DownloadState.FAILED }
    val allCompleted = downloads.isNotEmpty() && downloads.all { it.status == DownloadState.COMPLETED }

    Row(
        modifier = modifier,
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(2.dp)
    ) {
        when {
            active != null -> {
                IconButton(
                    onClick = { onPause(active.contentId) },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_pause_button")
                ) {
                    CircularProgressIndicator(
                        progress = { (active.progressPercent / 100f).coerceIn(0.05f, 1f) },
                        modifier = Modifier.size(22.dp),
                        strokeWidth = 2.4.dp
                    )
                }
            }
            paused != null -> {
                IconButton(
                    onClick = { onResume(paused.contentId) },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_resume_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.PlayArrow,
                        contentDescription = "Resume offline download",
                        tint = MaterialTheme.colorScheme.primary
                    )
                }
            }
            failed != null -> {
                IconButton(
                    onClick = { onResume(failed.contentId) },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_retry_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Refresh,
                        contentDescription = "Retry offline download",
                        tint = MaterialTheme.colorScheme.error
                    )
                }
            }
            allCompleted -> {
                IconButton(
                    onClick = onDelete,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_delete_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.OfflinePin,
                        contentDescription = "Saved offline, tap to remove",
                        tint = greenFg
                    )
                }
            }
            else -> {
                IconButton(
                    onClick = onDownload,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("${tagPrefix}_download_button")
                ) {
                    Icon(
                        imageVector = Icons.Filled.DownloadForOffline,
                        contentDescription = "Download for offline use",
                        tint = MaterialTheme.colorScheme.primary
                    )
                }
            }
        }
    }
}

private fun formatRelativeSyncTime(timestampMs: Long): String {
    if (timestampMs <= 0L) return ""
    val diffSec = ((System.currentTimeMillis() - timestampMs) / 1000L).coerceAtLeast(0L)
    return when {
        diffSec < 60L -> "just now"
        diffSec < 3600L -> "${diffSec / 60L}m ago"
        diffSec < 86400L -> "${diffSec / 3600L}h ago"
        else -> "${diffSec / 86400L}d ago"
    }
}

private fun formatBytes(bytes: Long): String {
    if (bytes <= 0L) return "0 KB"
    val kb = bytes / 1024.0
    val mb = kb / 1024.0
    return if (mb >= 1.0) {
        String.format(Locale.US, "%.1f MB", mb)
    } else {
        String.format(Locale.US, "%.0f KB", kb.coerceAtLeast(1.0))
    }
}
