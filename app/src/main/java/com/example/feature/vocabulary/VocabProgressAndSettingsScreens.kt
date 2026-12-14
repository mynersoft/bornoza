package com.example.feature.vocabulary

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Bookmark
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.CornerRadius
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import com.example.core.common.UiState
import com.example.domain.model.VocabCategorySummary
import com.example.domain.model.VocabProgressAnalytics
import com.example.domain.model.VocabSettings
import com.example.domain.model.VocabWord
import com.example.domain.model.WeeklyActivityPoint

@Composable
fun VocabProgressAnalyticsScreen(
    progressState: UiState<VocabProgressAnalytics>,
    onBack: () -> Unit,
    onRetry: () -> Unit
) {
    val pal = vocabPalette()
    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = pal.background,
        topBar = {
            VocabTopBar(
                title = "Progress & Analytics",
                subtitle = "Real activity from your learning log",
                onBack = onBack
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when (progressState) {
                is UiState.Loading -> VocabLoadingSkeleton(modifier = Modifier.widthIn(max = 600.dp))
                is UiState.Error -> VocabErrorState(
                    message = progressState.message,
                    onRetry = onRetry,
                    modifier = Modifier.widthIn(max = 600.dp)
                )
                is UiState.Success -> {
                    val data = progressState.data
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 600.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(10.dp)
                            ) {
                                AnalyticsStatCard("Streak", "${data.streak} days", Modifier.weight(1f))
                                AnalyticsStatCard("Quiz Accuracy", "${data.quizAccuracyPercent}%", Modifier.weight(1f))
                                AnalyticsStatCard("Quizzes", "${data.totalQuizzes}", Modifier.weight(1f))
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = pal.card,
                                border = BorderStroke(1.dp, pal.border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "Last 7 Days Activity",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = pal.textPrimary
                                    )
                                    Text(
                                        text = "Green = New words · Gold = Reviewed words",
                                        style = MaterialTheme.typography.labelSmall,
                                        color = pal.textSecondary
                                    )
                                    WeeklyActivityCanvasChart(points = data.weeklyActivity)
                                }
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = pal.card,
                                border = BorderStroke(1.dp, pal.border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Text(
                                        text = "Mastery Distribution",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = pal.textPrimary
                                    )
                                    WordStatusDistributionCanvas(
                                        learning = data.learningCount,
                                        review = data.reviewCount,
                                        mastered = data.masteredCount
                                    )
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Text("Learning: ${data.learningCount}", style = MaterialTheme.typography.bodySmall, color = pal.gold)
                                        Text("In Review: ${data.reviewCount}", style = MaterialTheme.typography.bodySmall, color = pal.textPrimary)
                                        Text("Mastered: ${data.masteredCount}", style = MaterialTheme.typography.bodySmall, color = pal.primary, fontWeight = FontWeight.Bold)
                                    }
                                }
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(20.dp),
                                color = pal.card,
                                border = BorderStroke(1.dp, pal.border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(18.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Text(
                                        text = "Speaking Practice Summary (${data.totalSpeakingSessions} sessions)",
                                        style = MaterialTheme.typography.titleMedium,
                                        fontWeight = FontWeight.Bold,
                                        color = pal.textPrimary
                                    )
                                    Text(
                                        text = "Average Grammar: ${data.avgGrammarScore}% · Vocabulary: ${data.avgVocabularyScore}% · Fluency: ${data.avgFluencyScore}%",
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = pal.textSecondary
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun AnalyticsStatCard(label: String, value: String, modifier: Modifier) {
    val pal = vocabPalette()
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = pal.card,
        border = BorderStroke(1.dp, pal.border),
        modifier = modifier
    ) {
        Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(value, style = MaterialTheme.typography.titleLarge, fontWeight = FontWeight.Bold, color = pal.primary)
            Text(label, style = MaterialTheme.typography.bodySmall, color = pal.textSecondary)
        }
    }
}

@Composable
private fun WeeklyActivityCanvasChart(points: List<WeeklyActivityPoint>) {
    val pal = vocabPalette()
    val maxVal = (points.maxOfOrNull { it.newWords + it.reviewedWords } ?: 5).coerceAtLeast(5)
    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Canvas(
            modifier = Modifier
                .fillMaxWidth()
                .height(150.dp)
        ) {
            if (points.isEmpty()) return@Canvas
            val groupWidth = size.width / points.size
            val barWidth = (groupWidth * 0.28f).coerceAtLeast(8f)
            val gap = 4f
            points.forEachIndexed { idx, p ->
                val centerX = idx * groupWidth + groupWidth / 2f
                val newH = (p.newWords.toFloat() / maxVal) * (size.height - 16f)
                val revH = (p.reviewedWords.toFloat() / maxVal) * (size.height - 16f)

                drawRoundRect(
                    color = pal.primary,
                    topLeft = Offset(centerX - barWidth - gap / 2f, size.height - newH),
                    size = Size(barWidth, newH.coerceAtLeast(4f)),
                    cornerRadius = CornerRadius(6f, 6f)
                )
                drawRoundRect(
                    color = pal.gold,
                    topLeft = Offset(centerX + gap / 2f, size.height - revH),
                    size = Size(barWidth, revH.coerceAtLeast(4f)),
                    cornerRadius = CornerRadius(6f, 6f)
                )
            }
        }
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceAround
        ) {
            points.forEach { p ->
                Text(
                    text = p.date.takeLast(5),
                    style = MaterialTheme.typography.labelSmall,
                    color = pal.textSecondary
                )
            }
        }
    }
}

@Composable
private fun WordStatusDistributionCanvas(learning: Int, review: Int, mastered: Int) {
    val pal = vocabPalette()
    val total = (learning + review + mastered).coerceAtLeast(1).toFloat()
    Canvas(
        modifier = Modifier
            .fillMaxWidth()
            .height(20.dp)
    ) {
        var cursor = 0f
        val segments = listOf(
            learning / total to pal.gold,
            review / total to pal.textSecondary.copy(alpha = 0.45f),
            mastered / total to pal.primary
        )
        segments.forEach { (ratio, color) ->
            val segW = ratio * size.width
            if (segW > 0f) {
                drawRoundRect(
                    color = color,
                    topLeft = Offset(cursor, 0f),
                    size = Size(segW, size.height),
                    cornerRadius = CornerRadius(8f, 8f)
                )
                cursor += segW
            }
        }
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun VocabSettingsScreen(
    settingsState: UiState<VocabSettings>,
    categoriesState: UiState<List<VocabCategorySummary>>,
    feedback: VocabActionFeedback,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onSave: (VocabSettings) -> Unit
) {
    val pal = vocabPalette()
    val loaded = (settingsState as? UiState.Success)?.data
    var dailyGoalInput by remember(loaded) {
        mutableStateOf((loaded?.dailyGoal ?: 5).coerceAtLeast(5).toString())
    }
    val parsedDailyGoal = dailyGoalInput.toIntOrNull()
    val isDailyGoalValid = parsedDailyGoal != null && parsedDailyGoal in 5..500
    var preferredLevel by remember(loaded) { mutableStateOf(loaded?.preferredLevel ?: "A1") }
    var selectedCats by remember(loaded) { mutableStateOf(loaded?.preferredCategoryIds?.toSet() ?: emptySet()) }
    var autoPronounce by remember(loaded) { mutableStateOf(loaded?.autoPronounce ?: true) }
    var reminderEnabled by remember(loaded) { mutableStateOf(loaded?.reminderEnabled ?: false) }
    var reminderTime by remember(loaded) { mutableStateOf(loaded?.reminderTime ?: "20:00") }
    var timezone by remember(loaded) { mutableStateOf(loaded?.timezone ?: "Asia/Dhaka") }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = pal.background,
        topBar = {
            VocabTopBar(
                title = "Vocabulary Settings",
                subtitle = "Customize daily pace & pronunciation",
                onBack = onBack
            )
        },
        bottomBar = {
            if (settingsState is UiState.Success) {
                Surface(
                    color = pal.background,
                    border = BorderStroke(1.dp, pal.border)
                ) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .navigationBarsPadding()
                            .imePadding()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            modifier = Modifier.widthIn(max = 600.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (!feedback.message.isNullOrBlank()) {
                                VocabFeedbackBanner(message = feedback.message, isError = feedback.isError)
                            }
                            Button(
                                onClick = {
                                    onSave(
                                        VocabSettings(
                                            dailyGoal = (parsedDailyGoal ?: 5).coerceIn(5, 500),
                                            preferredLevel = preferredLevel,
                                            preferredCategoryIds = selectedCats.toList(),
                                            autoPronounce = autoPronounce,
                                            reminderEnabled = reminderEnabled,
                                            reminderTime = reminderTime.trim().ifBlank { "20:00" },
                                            timezone = timezone.trim().ifBlank { "Asia/Dhaka" }
                                        )
                                    )
                                },
                                enabled = !feedback.busy && isDailyGoalValid,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = pal.primary,
                                    contentColor = pal.onPrimary
                                ),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(52.dp)
                                    .minimumInteractiveComponentSize()
                                    .testTag("vocab_settings_save_button")
                            ) {
                                Text(
                                    text = if (feedback.busy) "Saving..." else "Save Settings",
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when (settingsState) {
                is UiState.Loading -> VocabLoadingSkeleton(modifier = Modifier.widthIn(max = 600.dp))
                is UiState.Error -> VocabErrorState(
                    message = settingsState.message,
                    onRetry = onRetry,
                    modifier = Modifier.widthIn(max = 600.dp)
                )
                is UiState.Success -> {
                    val categories = (categoriesState as? UiState.Success)?.data.orEmpty()
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 600.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item {
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = pal.card,
                                border = BorderStroke(1.dp, pal.border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                                    Text("Daily New Words Goal (5 or more)", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = pal.textPrimary)
                                    OutlinedTextField(
                                        value = dailyGoalInput,
                                        onValueChange = { raw ->
                                            dailyGoalInput = raw.filter { it.isDigit() }.take(3)
                                        },
                                        label = { Text("Words per day") },
                                        placeholder = { Text("Enter 5 or more") },
                                        isError = !isDailyGoalValid,
                                        supportingText = {
                                            Text(
                                                if (!isDailyGoalValid) "Enter between 5 and 500 words per day."
                                                else "Daily goal: $parsedDailyGoal words / day"
                                            )
                                        },
                                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                                        singleLine = true,
                                        shape = RoundedCornerShape(12.dp),
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .testTag("vocab_daily_goal_input")
                                    )
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        listOf(5, 10, 15, 20, 30).forEach { goal ->
                                            FilterChip(
                                                selected = parsedDailyGoal == goal,
                                                onClick = { dailyGoalInput = goal.toString() },
                                                label = { Text("$goal / day") }
                                            )
                                        }
                                    }
                                    Text("Preferred CEFR Level", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = pal.textPrimary)
                                    FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                        listOf("ALL", "A1", "A2", "B1", "B2", "C1", "C2").forEach { lvl ->
                                            FilterChip(
                                                selected = preferredLevel == lvl,
                                                onClick = { preferredLevel = lvl },
                                                label = { Text(lvl) }
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        if (categories.isNotEmpty()) {
                            item {
                                Surface(
                                    shape = RoundedCornerShape(18.dp),
                                    color = pal.card,
                                    border = BorderStroke(1.dp, pal.border),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                                        Text("Preferred Categories", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold, color = pal.textPrimary)
                                        FlowRow(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            categories.forEach { cat ->
                                                val isSel = selectedCats.contains(cat.id)
                                                FilterChip(
                                                    selected = isSel,
                                                    onClick = {
                                                        selectedCats = if (isSel) selectedCats - cat.id else selectedCats + cat.id
                                                    },
                                                    label = { Text(cat.name) }
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }

                        item {
                            Surface(
                                shape = RoundedCornerShape(18.dp),
                                color = pal.card,
                                border = BorderStroke(1.dp, pal.border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("Auto Pronunciation", style = MaterialTheme.typography.bodyLarge, color = pal.textPrimary)
                                        Switch(checked = autoPronounce, onCheckedChange = { autoPronounce = it })
                                    }
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Text("Daily Reminder", style = MaterialTheme.typography.bodyLarge, color = pal.textPrimary)
                                        Switch(checked = reminderEnabled, onCheckedChange = { reminderEnabled = it })
                                    }
                                    if (reminderEnabled) {
                                        OutlinedTextField(
                                            value = reminderTime,
                                            onValueChange = { reminderTime = it },
                                            label = { Text("Reminder Time (HH:mm)") },
                                            singleLine = true,
                                            modifier = Modifier.fillMaxWidth()
                                        )
                                    }
                                    OutlinedTextField(
                                        value = timezone,
                                        onValueChange = { timezone = it },
                                        label = { Text("Timezone (e.g. Asia/Dhaka)") },
                                        singleLine = true,
                                        modifier = Modifier.fillMaxWidth()
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
fun VocabFavoritesScreen(
    favoritesState: UiState<List<VocabWord>>,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onOpenDeck: (List<VocabWord>, Int) -> Unit,
    onToggleBookmark: (String) -> Unit,
    feedback: VocabActionFeedback = VocabActionFeedback(),
    onRemoveBookmark: ((String) -> Unit)? = null
) {
    val pal = vocabPalette()
    LaunchedEffect(Unit) { onRetry() }

    val savedCountSubtitle = when (favoritesState) {
        is UiState.Success -> "${favoritesState.data.size} saved in database"
        else -> "Saved in database for quick revision"
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = pal.background,
        topBar = {
            VocabTopBar(
                title = "Bookmarked Words",
                subtitle = savedCountSubtitle,
                onBack = onBack
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding),
            contentAlignment = Alignment.TopCenter
        ) {
            when (favoritesState) {
                is UiState.Loading -> VocabLoadingSkeleton(modifier = Modifier.widthIn(max = 600.dp))
                is UiState.Error -> VocabErrorState(
                    message = favoritesState.message,
                    onRetry = onRetry,
                    modifier = Modifier.widthIn(max = 600.dp)
                )
                is UiState.Success -> {
                    val words = favoritesState.data
                    if (words.isEmpty()) {
                        Column(
                            modifier = Modifier
                                .widthIn(max = 600.dp)
                                .fillMaxSize()
                                .padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            if (!feedback.message.isNullOrBlank()) {
                                VocabFeedbackBanner(message = feedback.message, isError = feedback.isError)
                            }
                            VocabEmptyState(
                                title = "No bookmarked words yet",
                                subtitle = "Tap Add to Bookmark on any word card to save it in your database.",
                                icon = Icons.Filled.Bookmark,
                                modifier = Modifier.fillMaxWidth()
                            )
                        }
                    } else {
                        LazyColumn(
                            modifier = Modifier
                                .widthIn(max = 600.dp)
                                .fillMaxSize(),
                            contentPadding = PaddingValues(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            if (!feedback.message.isNullOrBlank()) {
                                item {
                                    VocabFeedbackBanner(message = feedback.message, isError = feedback.isError)
                                }
                            }
                            items(words.size, key = { idx -> words[idx].id }) { index ->
                                val w = words[index]
                                Surface(
                                    shape = RoundedCornerShape(16.dp),
                                    color = pal.card,
                                    border = BorderStroke(1.dp, pal.border),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .minimumInteractiveComponentSize()
                                        .clip(RoundedCornerShape(16.dp))
                                        .clickable { onOpenDeck(words, index) }
                                        .testTag("vocab_bookmark_item_${w.id}")
                                ) {
                                    Row(
                                        modifier = Modifier.padding(14.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(4.dp)
                                        ) {
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                Text(
                                                    text = w.word,
                                                    style = MaterialTheme.typography.titleMedium,
                                                    fontWeight = FontWeight.Bold,
                                                    color = pal.textPrimary
                                                )
                                                Surface(
                                                    shape = RoundedCornerShape(6.dp),
                                                    color = pal.primaryContainer
                                                ) {
                                                    Text(
                                                        text = w.level,
                                                        style = MaterialTheme.typography.labelSmall,
                                                        color = pal.primary,
                                                        fontWeight = FontWeight.Bold,
                                                        modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                    )
                                                }
                                                if (w.partOfSpeech.isNotBlank()) {
                                                    Surface(
                                                        shape = RoundedCornerShape(6.dp),
                                                        color = pal.goldContainer
                                                    ) {
                                                        Text(
                                                            text = w.partOfSpeech,
                                                            style = MaterialTheme.typography.labelSmall,
                                                            color = pal.gold,
                                                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                                        )
                                                    }
                                                }
                                            }
                                            if (w.pronunciation.isNotBlank()) {
                                                Text(
                                                    text = w.pronunciation,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = pal.textSecondary
                                                )
                                            }
                                            VocabVerbFormsLine(verbForms = w.verbForms, compact = true)
                                            Text(
                                                text = w.meaning,
                                                style = MaterialTheme.typography.bodyMedium,
                                                color = pal.textSecondary
                                            )
                                        }
                                        OutlinedButton(
                                            onClick = {
                                                if (onRemoveBookmark != null) {
                                                    onRemoveBookmark(w.id)
                                                } else {
                                                    onToggleBookmark(w.id)
                                                    onRetry()
                                                }
                                            },
                                            enabled = !feedback.busy,
                                            colors = ButtonDefaults.outlinedButtonColors(contentColor = pal.danger),
                                            border = BorderStroke(1.dp, pal.danger.copy(alpha = 0.45f)),
                                            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp),
                                            shape = RoundedCornerShape(10.dp),
                                            modifier = Modifier
                                                .minimumInteractiveComponentSize()
                                                .testTag("vocab_remove_bookmark_${w.id}")
                                        ) {
                                            Icon(
                                                imageVector = Icons.Filled.DeleteOutline,
                                                contentDescription = "Remove word from database",
                                                modifier = Modifier.size(16.dp)
                                            )
                                            Spacer(Modifier.width(4.dp))
                                            Text(
                                                text = "Remove",
                                                style = MaterialTheme.typography.labelMedium,
                                                fontWeight = FontWeight.SemiBold
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}
