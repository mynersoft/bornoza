package com.example.feature.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CloudDone
import androidx.compose.material.icons.filled.CloudUpload
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.BuildConfig
import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import com.example.data.repository.BackendApiException
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

data class AdminBackupCollectionItem(
    val name: String,
    val documentCount: Int
)

data class AdminBackupJobItem(
    val id: String,
    val fileName: String,
    val backupType: String,
    val format: String,
    val status: String,
    val documentCount: Int,
    val fileSizeBytes: Long,
    val createdAt: String
)

data class AdminBackupDashboardPayload(
    val preferredFormat: String,
    val databaseName: String,
    val collections: List<AdminBackupCollectionItem>,
    val jobs: List<AdminBackupJobItem>
)

object AdminBackupApi {
    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    private suspend fun idToken(forceRefresh: Boolean = false): String {
        val user = Firebase.auth.currentUser
            ?: throw BackendApiException("Not signed in", "UNAUTHORIZED", 401)
        return user.getIdToken(forceRefresh).await().token
            ?: throw BackendApiException("No auth token", "UNAUTHORIZED", 401)
    }

    private suspend fun call(path: String, method: String, body: RequestBody? = null): JSONObject {
        val baseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
        if (baseUrl.isBlank()) {
            throw BackendApiException("Backend URL is not configured yet.", "CONFIG_MISSING", 500)
        }
        var token = idToken(false)
        var refreshed = false

        return withContext(Dispatchers.IO) {
            while (true) {
                val request = Request.Builder()
                    .url("$baseUrl/api/v1/admin/backups$path")
                    .header("Authorization", "Bearer $token")
                    .header("Accept", "application/json")
                    .method(method.uppercase(), body)
                    .build()
                try {
                    NetworkClient.admin.newCall(request).execute().use { res ->
                        val text = res.body?.string().orEmpty()
                        if (res.code == 401 && !refreshed) {
                            refreshed = true
                            val next = runCatching { idToken(true) }.getOrNull()
                            if (!next.isNullOrBlank()) {
                                token = next
                                return@use
                            }
                        }
                        val root = runCatching { JSONObject(text) }.getOrNull()
                        if (!res.isSuccessful) {
                            val errMsg = root?.optJSONObject("error")?.optString("message")
                                ?.takeIf { it.isNotBlank() }
                                ?: "Request failed (${res.code})"
                            throw BackendApiException(errMsg, null, res.code).sanitizeForBackendFailure()
                        }
                        return@withContext root?.optJSONObject("data") ?: root ?: JSONObject()
                    }
                } catch (e: CancellationException) {
                    throw e
                } catch (e: IOException) {
                    if (e is BackendApiException) throw e
                    throw e.sanitizeForBackendFailure()
                }
            }
            @Suppress("UNREACHABLE_CODE")
            JSONObject()
        }
    }

    suspend fun fetchDashboard(): AdminBackupDashboardPayload {
        val data = call("", "GET")
        val caps = data.optJSONObject("capabilities") ?: JSONObject()
        val colArr = data.optJSONArray("collections") ?: JSONArray()
        val jobsArr = data.optJSONArray("jobs") ?: JSONArray()
        val collections = buildList {
            for (i in 0 until colArr.length()) {
                val o = colArr.optJSONObject(i) ?: continue
                add(
                    AdminBackupCollectionItem(
                        name = o.optString("name"),
                        documentCount = o.optInt("documentCount", o.optInt("count", 0))
                    )
                )
            }
        }
        val jobs = buildList {
            for (i in 0 until jobsArr.length()) {
                val o = jobsArr.optJSONObject(i) ?: continue
                add(
                    AdminBackupJobItem(
                        id = o.optString("id"),
                        fileName = o.optString("fileName"),
                        backupType = o.optString("backupType", "full"),
                        format = o.optString("format", ""),
                        status = o.optString("status", "unknown"),
                        documentCount = o.optInt("documentCount", 0),
                        fileSizeBytes = o.optLong("fileSizeBytes", 0L),
                        createdAt = o.optString("createdAt")
                    )
                )
            }
        }
        return AdminBackupDashboardPayload(
            preferredFormat = caps.optString("preferredFormat", "zip_extended_json_v2"),
            databaseName = caps.optString("databaseName"),
            collections = collections,
            jobs = jobs
        )
    }

    suspend fun createFullBackup(): AdminBackupJobItem {
        val body = JSONObject()
            .put("mode", "full")
            .put("format", "auto")
            .put("storeOnServer", true)
            .toString()
            .toRequestBody(JSON_TYPE)
        val data = call("", "POST", body)
        val o = data.optJSONObject("job") ?: JSONObject()
        return AdminBackupJobItem(
            id = o.optString("id"),
            fileName = o.optString("fileName"),
            backupType = o.optString("backupType", "full"),
            format = o.optString("format", ""),
            status = o.optString("status", "completed"),
            documentCount = o.optInt("documentCount", 0),
            fileSizeBytes = o.optLong("fileSizeBytes", 0L),
            createdAt = o.optString("createdAt")
        )
    }

    suspend fun deleteBackup(id: String) {
        call("/$id", "DELETE")
    }
}

private fun formatBytesCompact(bytes: Long): String {
    if (bytes <= 0L) return "0 B"
    val kb = bytes / 1024.0
    if (kb < 1024.0) return String.format("%.1f KB", kb)
    return String.format("%.2f MB", kb / 1024.0)
}

@Composable
fun AdminBackupPanel(
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var runningBackup by remember { mutableStateOf(false) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var statusMessage by remember { mutableStateOf<String?>(null) }
    var payload by remember { mutableStateOf<AdminBackupDashboardPayload?>(null) }
    var pendingDelete by remember { mutableStateOf<AdminBackupJobItem?>(null) }

    fun loadDashboard() {
        scope.launch {
            loading = true
            errorMessage = null
            runCatching { AdminBackupApi.fetchDashboard() }
                .onSuccess { payload = it }
                .onFailure { errorMessage = it.message ?: "Super Admin access is required to view backups." }
            loading = false
        }
    }

    LaunchedEffect(Unit) {
        loadDashboard()
    }

    pendingDelete?.let { job ->
        AlertDialog(
            onDismissRequest = { pendingDelete = null },
            title = { Text("Delete Backup?") },
            text = { Text("Remove stored backup \"${job.fileName}\" from the server? This cannot be undone.") },
            confirmButton = {
                TextButton(
                    onClick = {
                        pendingDelete = null
                        scope.launch {
                            errorMessage = null
                            statusMessage = null
                            runCatching { AdminBackupApi.deleteBackup(job.id) }
                                .onSuccess {
                                    statusMessage = "Deleted backup ${job.fileName}."
                                    loadDashboard()
                                }
                                .onFailure { errorMessage = it.message ?: "Failed to delete backup." }
                        }
                    },
                    modifier = Modifier.testTag("admin_backup_confirm_delete")
                ) {
                    Text("Delete", color = MaterialTheme.colorScheme.error)
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingDelete = null }) { Text("Cancel") }
            }
        )
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
            .testTag("admin_backup_panel"),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Icon(Icons.Filled.Storage, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                    Column {
                        Text("Backup & Restore", style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold)
                        Text(
                            "Full MongoDB snapshots & history (Super Admin)",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                IconButton(
                    onClick = { loadDashboard() },
                    modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_backup_refresh_button")
                ) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh backups")
                }
            }
        }

        if (!errorMessage.isNullOrBlank()) {
            item {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = errorMessage.orEmpty(),
                        color = MaterialTheme.colorScheme.onErrorContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }
        }

        if (!statusMessage.isNullOrBlank()) {
            item {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.primaryContainer,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = statusMessage.orEmpty(),
                        color = MaterialTheme.colorScheme.onPrimaryContainer,
                        style = MaterialTheme.typography.bodySmall,
                        modifier = Modifier.padding(12.dp)
                    )
                }
            }
        }

        item {
            val info = payload
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Icon(Icons.Filled.CloudDone, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text("Database Overview", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    }
                    if (info != null) {
                        val totalDocs = info.collections.sumOf { it.documentCount }
                        Text(
                            text = "${info.collections.size} collections • $totalDocs total documents • Format: ${info.preferredFormat}",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    Button(
                        onClick = {
                            scope.launch {
                                runningBackup = true
                                errorMessage = null
                                statusMessage = null
                                runCatching { AdminBackupApi.createFullBackup() }
                                    .onSuccess { job ->
                                        statusMessage = "Backup created: ${job.fileName} (${job.documentCount} docs)."
                                        loadDashboard()
                                    }
                                    .onFailure { errorMessage = it.message ?: "Failed to create backup." }
                                runningBackup = false
                            }
                        },
                        enabled = !runningBackup,
                        modifier = Modifier.fillMaxWidth().testTag("admin_backup_create_button")
                    ) {
                        if (runningBackup) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Filled.CloudUpload, contentDescription = null, modifier = Modifier.size(18.dp))
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(if (runningBackup) "Creating Backup..." else "Run Full Database Backup")
                    }
                }
            }
        }

        item {
            Text(
                text = "Backup History (${payload?.jobs?.size ?: 0})",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold
            )
        }

        if (loading && payload == null) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            }
        } else {
            val jobs = payload?.jobs.orEmpty()
            if (jobs.isEmpty()) {
                item {
                    Text(
                        "No backups recorded yet.",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.onSurfaceVariant
                    )
                }
            } else {
                items(jobs, key = { it.id.ifBlank { it.fileName } }) { job ->
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.surfaceContainerLow,
                        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                                Text(
                                    text = job.fileName.ifBlank { "Backup ${job.id}" },
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = "${job.backupType.uppercase()} • ${job.status} • ${job.documentCount} docs • ${formatBytesCompact(job.fileSizeBytes)}",
                                    style = MaterialTheme.typography.labelSmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (job.id.isNotBlank()) {
                                IconButton(
                                    onClick = { pendingDelete = job },
                                    modifier = Modifier.minimumInteractiveComponentSize().testTag("admin_backup_delete_${job.id}")
                                ) {
                                    Icon(
                                        Icons.Filled.Delete,
                                        contentDescription = "Delete backup",
                                        tint = MaterialTheme.colorScheme.error
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(24.dp)) }
    }
}
