package com.example.feature.admin

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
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
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Clear
import androidx.compose.material.icons.filled.NotificationsActive
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Send
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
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
import com.example.core.wordofday.WordOfTheDaySlot
import com.example.data.repository.BackendApiException
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import kotlinx.coroutines.withContext
import okhttp3.HttpUrl.Companion.toHttpUrlOrNull
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.Request
import okhttp3.RequestBody
import okhttp3.RequestBody.Companion.toRequestBody
import org.json.JSONArray
import org.json.JSONObject
import java.io.IOException

private val WOTD_CEFR_OPTIONS = listOf("ALL", "A1", "A2", "B1", "B2", "C1", "C2")
private val TIME_HHMM_REGEX = Regex("^([01]\\d|2[0-3]):([0-5]\\d)$")

data class AdminWotdWordItem(
    val id: String,
    val word: String,
    val meaning: String,
    val level: String = "A1",
    val partOfSpeech: String = "",
    val categoryName: String = "",
    val exampleEn: String = ""
)

data class AdminWotdConfig(
    val enabled: Boolean = true,
    val selectedWordId: String? = null,
    val selectedCefrLevel: String = "ALL",
    val morningTime: String = "08:00",
    val lunchTime: String = "13:00",
    val eveningTime: String = "19:00",
    val timezone: String = "Asia/Dhaka",
    val lastSentSlot: String = "",
    val lastSentWord: String = "",
    val lastSentCount: Int = 0
)

data class AdminWotdPayload(
    val config: AdminWotdConfig,
    val pinnedWord: AdminWotdWordItem?,
    val activeWord: AdminWotdWordItem?,
    val activeSource: String,
    val words: List<AdminWotdWordItem>
)

data class AdminWotdSendResult(
    val skipped: Boolean,
    val reason: String,
    val slot: String,
    val word: String,
    val inAppCount: Int,
    val pushSentCount: Int
)

object AdminWordOfTheDayApi {
    private val JSON_TYPE = "application/json; charset=utf-8".toMediaType()

    private suspend fun idToken(forceRefresh: Boolean = false): String {
        val user = Firebase.auth.currentUser
            ?: throw BackendApiException("Not signed in", "UNAUTHORIZED", 401)
        return user.getIdToken(forceRefresh).await().token
            ?: throw BackendApiException("No auth token", "UNAUTHORIZED", 401)
    }

    private suspend fun call(
        method: String,
        queryParams: Map<String, String> = emptyMap(),
        body: RequestBody? = null
    ): JSONObject {
        val baseUrl = BuildConfig.BACKEND_BASE_URL.trimEnd('/')
        if (baseUrl.isBlank()) {
            throw BackendApiException("Backend URL is not configured yet.", "CONFIG_MISSING", 500)
        }
        val urlBuilder = "$baseUrl/api/v1/admin/word-of-the-day".toHttpUrlOrNull()?.newBuilder()
            ?: throw BackendApiException("Invalid backend URL.", "CONFIG_INVALID", 500)
        queryParams.forEach { (k, v) ->
            if (v.isNotBlank()) urlBuilder.addQueryParameter(k, v)
        }
        val finalUrl = urlBuilder.build()

        var token = idToken(false)
        var refreshed = false

        return withContext(Dispatchers.IO) {
            while (true) {
                val request = Request.Builder()
                    .url(finalUrl)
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

    private fun parseWord(obj: JSONObject?): AdminWotdWordItem? {
        if (obj == null) return null
        val id = obj.optString("id").ifBlank { obj.optString("_id") }.trim()
        val word = obj.optString("word").trim()
        if (word.isBlank()) return null
        return AdminWotdWordItem(
            id = id,
            word = word,
            meaning = obj.optString("meaning").trim(),
            level = obj.optString("level", "A1").trim().uppercase().ifBlank { "A1" },
            partOfSpeech = obj.optString("partOfSpeech").trim(),
            categoryName = obj.optString("categoryName").trim(),
            exampleEn = obj.optString("exampleEn").trim()
        )
    }

    private fun parseConfig(obj: JSONObject?): AdminWotdConfig {
        if (obj == null) return AdminWotdConfig()
        val rawId = if (obj.isNull("selectedWordId")) "" else obj.optString("selectedWordId").trim()
        return AdminWotdConfig(
            enabled = obj.optBoolean("enabled", true),
            selectedWordId = rawId.ifBlank { null },
            selectedCefrLevel = obj.optString("selectedCefrLevel", "ALL").trim().uppercase()
                .takeIf { it in WOTD_CEFR_OPTIONS } ?: "ALL",
            morningTime = obj.optString("morningTime", "08:00").ifBlank { "08:00" },
            lunchTime = obj.optString("lunchTime", "13:00").ifBlank { "13:00" },
            eveningTime = obj.optString("eveningTime", "19:00").ifBlank { "19:00" },
            timezone = obj.optString("timezone", "Asia/Dhaka").ifBlank { "Asia/Dhaka" },
            lastSentSlot = obj.optString("lastSentSlot").trim(),
            lastSentWord = obj.optString("lastSentWord").trim(),
            lastSentCount = obj.optInt("lastSentCount", 0)
        )
    }

    suspend fun fetch(cefr: String = "ALL", search: String = "", limit: Int = 40): AdminWotdPayload {
        val data = call(
            method = "GET",
            queryParams = mapOf(
                "cefr" to cefr,
                "search" to search.trim(),
                "limit" to limit.toString()
            )
        )
        val arr = data.optJSONArray("words") ?: JSONArray()
        val words = buildList {
            for (i in 0 until arr.length()) {
                parseWord(arr.optJSONObject(i))?.let { add(it) }
            }
        }
        return AdminWotdPayload(
            config = parseConfig(data.optJSONObject("config")),
            pinnedWord = parseWord(data.optJSONObject("pinnedWord")),
            activeWord = parseWord(data.optJSONObject("activeWord")),
            activeSource = data.optString("activeSource", "auto"),
            words = words
        )
    }

    suspend fun updateConfig(config: AdminWotdConfig): AdminWotdConfig {
        val payload = JSONObject().apply {
            put("enabled", config.enabled)
            put("selectedWordId", config.selectedWordId ?: JSONObject.NULL)
            put("selectedCefrLevel", config.selectedCefrLevel)
            put("morningTime", config.morningTime)
            put("lunchTime", config.lunchTime)
            put("eveningTime", config.eveningTime)
            put("timezone", config.timezone)
        }
        val data = call("PATCH", body = payload.toString().toRequestBody(JSON_TYPE))
        return parseConfig(data.optJSONObject("config"))
    }

    suspend fun sendNow(slot: WordOfTheDaySlot, wordIdOverride: String? = null): AdminWotdSendResult {
        val payload = JSONObject().apply {
            put("slot", slot.id)
            if (!wordIdOverride.isNullOrBlank()) put("wordId", wordIdOverride)
        }
        val data = call("POST", body = payload.toString().toRequestBody(JSON_TYPE))
        return AdminWotdSendResult(
            skipped = data.optBoolean("skipped", false),
            reason = data.optString("reason").trim(),
            slot = data.optString("slot", slot.id),
            word = data.optJSONObject("word")?.optString("word").orEmpty(),
            inAppCount = data.optInt("inAppCount", 0),
            pushSentCount = data.optInt("pushSentCount", 0)
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun AdminWordOfTheDayPanel(
    modifier: Modifier = Modifier
) {
    val scope = rememberCoroutineScope()
    var loading by remember { mutableStateOf(true) }
    var saving by remember { mutableStateOf(false) }
    var sendingSlot by remember { mutableStateOf<String?>(null) }
    var errorMessage by remember { mutableStateOf<String?>(null) }
    var statusMessage by remember { mutableStateOf<String?>(null) }

    var config by remember { mutableStateOf(AdminWotdConfig()) }
    var pinnedWord by remember { mutableStateOf<AdminWotdWordItem?>(null) }
    var activeWord by remember { mutableStateOf<AdminWotdWordItem?>(null) }
    var activeSource by remember { mutableStateOf("auto") }
    var words by remember { mutableStateOf<List<AdminWotdWordItem>>(emptyList()) }

    var browseCefr by remember { mutableStateOf("ALL") }
    var searchQuery by remember { mutableStateOf("") }

    fun loadData(cefrFilter: String = browseCefr, query: String = searchQuery) {
        scope.launch {
            loading = true
            errorMessage = null
            runCatching {
                AdminWordOfTheDayApi.fetch(cefr = cefrFilter, search = query)
            }.onSuccess { res ->
                config = res.config
                pinnedWord = res.pinnedWord
                activeWord = res.activeWord
                activeSource = res.activeSource
                words = res.words
            }.onFailure { err ->
                errorMessage = err.message ?: "Failed to load Word of the Day settings."
            }
            loading = false
        }
    }

    fun persistConfig(next: AdminWotdConfig, message: String) {
        val mTime = next.morningTime.trim()
        val lTime = next.lunchTime.trim()
        val eTime = next.eveningTime.trim()
        if (!TIME_HHMM_REGEX.matches(mTime) || !TIME_HHMM_REGEX.matches(lTime) || !TIME_HHMM_REGEX.matches(eTime)) {
            errorMessage = "Please enter valid 24-hour times (HH:mm), e.g., 08:00, 13:00, 19:00."
            return
        }
        scope.launch {
            saving = true
            errorMessage = null
            statusMessage = null
            runCatching {
                AdminWordOfTheDayApi.updateConfig(
                    next.copy(morningTime = mTime, lunchTime = lTime, eveningTime = eTime)
                )
            }.onSuccess { saved ->
                config = saved
                statusMessage = message
                loadData()
            }.onFailure { err ->
                errorMessage = err.message ?: "Failed to save settings."
            }
            saving = false
        }
    }

    fun triggerSendNow(slot: WordOfTheDaySlot) {
        scope.launch {
            sendingSlot = slot.id
            errorMessage = null
            statusMessage = null
            runCatching {
                AdminWordOfTheDayApi.sendNow(slot = slot, wordIdOverride = config.selectedWordId)
            }.onSuccess { res ->
                statusMessage = if (res.skipped) {
                    res.reason.ifBlank { "Notification skipped." }
                } else {
                    "Sent \"${res.word}\" (${slot.id}): ${res.inAppCount} in-app, ${res.pushSentCount} push."
                }
                loadData()
            }.onFailure { err ->
                errorMessage = err.message ?: "Failed to send notification."
            }
            sendingSlot = null
        }
    }

    LaunchedEffect(Unit) {
        loadData()
    }

    LazyColumn(
        modifier = modifier
            .fillMaxSize()
            .widthIn(max = 840.dp)
            .testTag("admin_wotd_panel"),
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
                    Icon(
                        imageVector = Icons.Filled.AutoAwesome,
                        contentDescription = null,
                        tint = MaterialTheme.colorScheme.primary
                    )
                    Column {
                        Text(
                            text = "Word of the Day",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = "3x daily schedule (morning, lunch, evening) & CEFR word picker",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
                IconButton(
                    onClick = { loadData() },
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("admin_wotd_refresh_button")
                ) {
                    Icon(Icons.Filled.Refresh, contentDescription = "Refresh Word of the Day")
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

        // Active word preview
        item {
            val preview = pinnedWord ?: activeWord
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainerHigh),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = if (pinnedWord != null || activeSource == "admin") {
                                "Pinned Word (Admin)"
                            } else {
                                "Active Auto-Rotated Word"
                            },
                            style = MaterialTheme.typography.labelLarge,
                            color = MaterialTheme.colorScheme.primary,
                            fontWeight = FontWeight.SemiBold
                        )
                        if (config.selectedWordId != null) {
                            TextButton(
                                onClick = {
                                    persistConfig(
                                        config.copy(selectedWordId = null),
                                        "Switched back to automatic CEFR rotation."
                                    )
                                },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("admin_wotd_clear_pin_button")
                            ) {
                                Icon(Icons.Filled.Clear, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Auto")
                            }
                        }
                    }

                    if (preview != null) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Text(
                                text = preview.word,
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Surface(
                                shape = RoundedCornerShape(8.dp),
                                color = MaterialTheme.colorScheme.secondaryContainer
                            ) {
                                Text(
                                    text = preview.level,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onSecondaryContainer,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                                )
                            }
                        }
                        if (preview.meaning.isNotBlank()) {
                            Text(preview.meaning, style = MaterialTheme.typography.bodyMedium)
                        }
                        if (preview.exampleEn.isNotBlank()) {
                            Text(
                                text = "\"${preview.exampleEn}\"",
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }
                    } else if (loading) {
                        Box(modifier = Modifier.fillMaxWidth().padding(vertical = 12.dp), contentAlignment = Alignment.Center) {
                            CircularProgressIndicator(modifier = Modifier.size(24.dp))
                        }
                    } else {
                        Text(
                            "No published vocabulary words found.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }

                    if (config.lastSentWord.isNotBlank()) {
                        Text(
                            text = "Last sent: ${config.lastSentWord} (${config.lastSentSlot}) • ${config.lastSentCount} users",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                }
            }
        }

        // Schedule card (morning / lunch / evening + CEFR pool)
        item {
            Card(
                colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surfaceContainer),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            Icon(Icons.Filled.NotificationsActive, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                            Text("Daily Notifications (3x)", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                        }
                        Switch(
                            checked = config.enabled,
                            onCheckedChange = { config = config.copy(enabled = it) },
                            modifier = Modifier.testTag("admin_wotd_enabled_switch")
                        )
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        OutlinedTextField(
                            value = config.morningTime,
                            onValueChange = { config = config.copy(morningTime = it) },
                            label = { Text("Morning") },
                            placeholder = { Text("08:00") },
                            singleLine = true,
                            modifier = Modifier.weight(1f).testTag("admin_wotd_morning_time")
                        )
                        OutlinedTextField(
                            value = config.lunchTime,
                            onValueChange = { config = config.copy(lunchTime = it) },
                            label = { Text("Lunch") },
                            placeholder = { Text("13:00") },
                            singleLine = true,
                            modifier = Modifier.weight(1f).testTag("admin_wotd_lunch_time")
                        )
                        OutlinedTextField(
                            value = config.eveningTime,
                            onValueChange = { config = config.copy(eveningTime = it) },
                            label = { Text("Evening") },
                            placeholder = { Text("19:00") },
                            singleLine = true,
                            modifier = Modifier.weight(1f).testTag("admin_wotd_evening_time")
                        )
                    }

                    Text(
                        text = "Auto-rotation CEFR Pool",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        WOTD_CEFR_OPTIONS.forEach { level ->
                            FilterChip(
                                selected = config.selectedCefrLevel == level,
                                onClick = { config = config.copy(selectedCefrLevel = level) },
                                label = { Text(level) },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("admin_wotd_pool_chip_$level")
                            )
                        }
                    }

                    Button(
                        onClick = { persistConfig(config, "Word of the Day schedule saved.") },
                        enabled = !saving,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("admin_wotd_save_button")
                    ) {
                        if (saving) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                            Spacer(Modifier.width(8.dp))
                        } else {
                            Icon(Icons.Filled.Save, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(8.dp))
                        }
                        Text("Save Schedule & Pool")
                    }

                    Text(
                        text = "Send Notification Now",
                        style = MaterialTheme.typography.labelLarge,
                        fontWeight = FontWeight.SemiBold
                    )
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        WordOfTheDaySlot.entries.forEach { slot ->
                            val isBusy = sendingSlot == slot.id
                            OutlinedButton(
                                onClick = { triggerSendNow(slot) },
                                enabled = sendingSlot == null,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("admin_wotd_send_${slot.id}")
                            ) {
                                if (isBusy) {
                                    CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp)
                                } else {
                                    Icon(Icons.Filled.Send, contentDescription = null, modifier = Modifier.size(16.dp))
                                }
                                Spacer(Modifier.width(6.dp))
                                Text(slot.id.replaceFirstChar { it.uppercase() })
                            }
                        }
                    }
                }
            }
        }

        // CEFR Word Picker Header
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Select Word by CEFR Level",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold
                )
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    WOTD_CEFR_OPTIONS.forEach { level ->
                        FilterChip(
                            selected = browseCefr == level,
                            onClick = {
                                browseCefr = level
                                loadData(cefrFilter = level, query = searchQuery)
                            },
                            label = { Text(level) },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("admin_wotd_browse_cefr_$level")
                        )
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = searchQuery,
                        onValueChange = { searchQuery = it },
                        placeholder = { Text("Search vocabulary word or meaning...") },
                        singleLine = true,
                        leadingIcon = { Icon(Icons.Filled.Search, contentDescription = null) },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("admin_wotd_search_input")
                    )
                    Button(
                        onClick = { loadData(cefrFilter = browseCefr, query = searchQuery) },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("admin_wotd_search_button")
                    ) {
                        Text("Find")
                    }
                }
            }
        }

        if (loading && words.isEmpty()) {
            item {
                Box(modifier = Modifier.fillMaxWidth().padding(24.dp), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator()
                }
            }
        } else {
            items(words, key = { it.id.ifBlank { it.word } }) { item ->
                val isSelected = config.selectedWordId == item.id && item.id.isNotBlank()
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = if (isSelected) {
                        MaterialTheme.colorScheme.primaryContainer
                    } else {
                        MaterialTheme.colorScheme.surfaceContainerLow
                    },
                    border = BorderStroke(
                        width = if (isSelected) 1.5.dp else 1.dp,
                        color = if (isSelected) {
                            MaterialTheme.colorScheme.primary
                        } else {
                            MaterialTheme.colorScheme.outlineVariant
                        }
                    ),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Text(
                                    text = item.word,
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Surface(
                                    shape = RoundedCornerShape(6.dp),
                                    color = MaterialTheme.colorScheme.secondaryContainer
                                ) {
                                    Text(
                                        text = item.level,
                                        style = MaterialTheme.typography.labelSmall,
                                        color = MaterialTheme.colorScheme.onSecondaryContainer,
                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                    )
                                }
                            }
                            if (item.meaning.isNotBlank()) {
                                Text(
                                    text = item.meaning,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                        }
                        Spacer(Modifier.width(8.dp))
                        if (isSelected) {
                            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                                Icon(
                                    Icons.Filled.CheckCircle,
                                    contentDescription = "Selected word",
                                    tint = MaterialTheme.colorScheme.primary
                                )
                                Text(
                                    "Pinned",
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = MaterialTheme.colorScheme.primary
                                )
                            }
                        } else {
                            OutlinedButton(
                                onClick = {
                                    persistConfig(
                                        config.copy(selectedWordId = item.id),
                                        "Pinned \"${item.word}\" as Word of the Day."
                                    )
                                },
                                enabled = !saving && item.id.isNotBlank(),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("admin_wotd_pick_${item.word.lowercase()}")
                            ) {
                                Text("Select")
                            }
                        }
                    }
                }
            }
        }

        item { Spacer(Modifier.height(24.dp)) }
    }
}
