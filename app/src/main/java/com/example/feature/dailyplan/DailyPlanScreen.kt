package com.example.feature.dailyplan

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.MenuBook
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Quiz
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Speed
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material.icons.filled.Timer
import androidx.compose.material.icons.filled.Translate
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.ads.BannerAdMode
import com.example.core.ads.ReusableBannerAd
import com.example.core.network.NetworkMonitor
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.PlacementStateDto
import com.example.core.network.api.PlacementSubmitResponseDto
import com.example.core.ui.BannerTone
import com.example.core.ui.StatusBanner
import com.example.ui.theme.LocalIsDarkTheme

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun DailyPlanRoute(
    onOpenSpeakingTab: () -> Unit,
    onOpenProfile: () -> Unit,
    onBack: () -> Unit,
    vm: DailyPlanViewModel = viewModel()
) {
    val state by vm.uiState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val isOnline by remember(context) {
        NetworkMonitor.observeIsOnline(context)
    }.collectAsStateWithLifecycle(initialValue = NetworkMonitor.isDeviceOnline(context))

    LaunchedEffect(Unit) {
        vm.refresh(silent = state.plan != null)
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text("20-Min Daily Plan", fontWeight = FontWeight.Bold)
                        Text(
                            text = "Balanced 4-Strand English Routine",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                navigationIcon = {
                    IconButton(
                        onClick = {
                            vm.stopPlayback()
                            onBack()
                        },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("daily_plan_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = { vm.refresh(silent = false) },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("daily_plan_refresh_button")
                    ) {
                        if (state.isRefreshing) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh daily plan")
                        }
                    }
                }
            )
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .imePadding(),
            contentAlignment = Alignment.TopCenter
        ) {
            when {
                state.isLoading && state.plan == null -> {
                    Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator()
                    }
                }

                !state.error.isNullOrBlank() && state.plan == null -> {
                    Column(
                        modifier = Modifier.padding(24.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Text(state.error ?: "Unable to load plan.", color = MaterialTheme.colorScheme.error)
                        Button(onClick = { vm.refresh(silent = false) }) {
                            Text("Retry")
                        }
                    }
                }

                state.plan != null -> {
                    val plan = state.plan!!
                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 640.dp)
                            .fillMaxSize(),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(14.dp)
                    ) {
                        item(key = "hero") {
                            DailyPlanHeroCard(
                                plan = plan,
                                onOpenPlacement = vm::openPlacementDialog,
                                onOpenProfile = onOpenProfile
                            )
                        }

                        if (!state.bannerMessage.isNullOrBlank()) {
                            item(key = "banner") {
                                StatusBanner(
                                    message = state.bannerMessage,
                                    tone = if (state.bannerIsError) BannerTone.ERROR else BannerTone.SUCCESS
                                )
                            }
                        }

                        item(key = "strand_tabs") {
                            val completed = plan.todayProgress.completedStrands.toSet()
                            FlowRow(
                                horizontalArrangement = Arrangement.spacedBy(8.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                listOf(
                                    "strand1" to "1. Recall (5m)",
                                    "strand2" to "2. Input (5m)",
                                    "strand3" to "3. Fluency (5m)",
                                    "strand4" to "4. Output (5m)"
                                ).forEach { (id, label) ->
                                    val isDone = id in completed
                                    FilterChip(
                                        selected = state.activeStrand == id,
                                        onClick = { vm.selectStrand(id) },
                                        leadingIcon = if (isDone) {
                                            {
                                                Icon(
                                                    Icons.Filled.CheckCircle,
                                                    contentDescription = "Completed",
                                                    tint = Color(0xFF10B981),
                                                    modifier = Modifier.size(16.dp)
                                                )
                                            }
                                        } else null,
                                        label = { Text(label, fontWeight = FontWeight.SemiBold) },
                                        modifier = Modifier.testTag("daily_plan_tab_$id")
                                    )
                                }
                            }
                        }

                        item(key = "strand_content_${state.activeStrand}") {
                            when (state.activeStrand) {
                                "strand1" -> Strand1Content(plan = plan, state = state, vm = vm)
                                "strand2" -> Strand2Content(plan = plan, state = state, vm = vm)
                                "strand3" -> Strand3Content(plan = plan, state = state, vm = vm)
                                else -> Strand4Content(
                                    plan = plan,
                                    isSaving = state.savingStrandId == "strand4",
                                    isDone = "strand4" in plan.todayProgress.completedStrands,
                                    onOpenSpeakingTab = onOpenSpeakingTab,
                                    onComplete = { vm.completeStrand("strand4") }
                                )
                            }
                        }

                        item(key = "daily_plan_ad_banner") {
                            ReusableBannerAd(
                                isOnline = isOnline,
                                mode = BannerAdMode.AnchoredAdaptive,
                                sponsoredLabel = "Sponsored",
                                cardTestTag = "daily_plan_ad_card"
                            )
                        }

                        item { Spacer(Modifier.height(16.dp)) }
                    }
                }
            }
        }
    }

    if (state.showPlacementDialog) {
        PlacementCheckDialog(
            placement = state.placement,
            selectedAnswers = state.placementAnswers,
            isSubmitting = state.isSubmittingPlacement,
            result = state.placementResult,
            error = state.placementError,
            onSelectAnswer = vm::selectPlacementAnswer,
            onSubmit = vm::submitPlacement,
            onDismiss = vm::closePlacementDialog
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun DailyPlanHeroCard(
    plan: DailyPlanDto,
    onOpenPlacement: () -> Unit,
    onOpenProfile: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val progress = (plan.todayProgress.percentComplete / 100f).coerceIn(0f, 1f)

    Surface(
        shape = RoundedCornerShape(22.dp),
        color = Color.Transparent,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .background(
                    Brush.linearGradient(
                        if (isDark) listOf(Color(0xFF064E3B), Color(0xFF1E3A8A))
                        else listOf(Color(0xFF047857), Color(0xFF0284C7))
                    )
                )
                .padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Today's 4-Strand Progress",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White
                    )
                    Text(
                        text = "${plan.todayProgress.completedCount} of ${plan.todayProgress.totalStrands} strands · ${plan.todayProgress.totalRoutinesCompleted} routines completed",
                        style = MaterialTheme.typography.labelMedium,
                        color = Color.White.copy(alpha = 0.88f)
                    )
                }
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color.White.copy(alpha = 0.2f)
                ) {
                    Text(
                        text = "${plan.todayProgress.percentComplete}%",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.ExtraBold,
                        color = Color.White,
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                    )
                }
            }

            LinearProgressIndicator(
                progress = { progress },
                color = Color(0xFFA7F3D0),
                trackColor = Color.White.copy(alpha = 0.25f),
                modifier = Modifier
                    .fillMaxWidth()
                    .height(8.dp)
                    .clip(RoundedCornerShape(4.dp))
            )

            FlowRow(
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                CefrPill("Vocab ${plan.cefrLevels.vocabulary}")
                CefrPill("Patterns ${plan.cefrLevels.patterns}")
                CefrPill("Reading ${plan.cefrLevels.reading}")
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Button(
                    onClick = onOpenPlacement,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = Color.White,
                        contentColor = Color(0xFF065F46)
                    ),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .weight(1f)
                        .minimumInteractiveComponentSize()
                        .testTag("daily_plan_placement_button")
                ) {
                    Icon(Icons.Filled.Quiz, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (plan.placement.completed) {
                            "Retake Check (${plan.placement.cefrLevel})"
                        } else {
                            "3-Min Level Check"
                        },
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        fontWeight = FontWeight.Bold
                    )
                }

                OutlinedButton(
                    onClick = onOpenProfile,
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.6f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Text("Edit Goal")
                }
            }
        }
    }
}

@Composable
private fun CefrPill(text: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = Color.White.copy(alpha = 0.2f)
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = Color.White,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 4.dp)
        )
    }
}

@Composable
private fun Strand1Content(
    plan: DailyPlanDto,
    state: DailyPlanUiState,
    vm: DailyPlanViewModel
) {
    val s1 = plan.strand1
    val isDone = "strand1" in plan.todayProgress.completedStrands

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StrandHeaderCard(
            icon = Icons.Filled.Psychology,
            title = s1.title,
            subtitle = s1.subtitle.ifBlank { "Active word recall, daily sentence pattern & speaking mistake drill." }
        )

        Text(
            text = "Active Word Recall (${s1.words.size} words)",
            style = MaterialTheme.typography.titleSmall,
            fontWeight = FontWeight.Bold
        )

        s1.words.forEach { w ->
            val revealed = w.id in state.revealedWordIds
            val typed = state.recallInputs[w.id].orEmpty()
            val isCorrectMatch = typed.trim().equals(w.word.trim(), ignoreCase = true)

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = w.meaning,
                                style = MaterialTheme.typography.titleSmall,
                                fontWeight = FontWeight.Bold
                            )
                            Text(
                                text = "${w.partOfSpeech} · ${w.level}${if (w.isDueReview) " · Due Review" else ""}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.primary
                            )
                        }
                        IconButton(
                            onClick = { vm.speakText(w.word) },
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = "Listen")
                        }
                    }

                    OutlinedTextField(
                        value = typed,
                        onValueChange = { vm.updateRecallInput(w.id, it) },
                        label = { Text("Type English word from memory") },
                        singleLine = true,
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TextButton(onClick = { vm.toggleWordRevealed(w.id) }) {
                            Icon(
                                if (revealed) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(4.dp))
                            Text(if (revealed) "Hide Answer" else "Reveal Word")
                        }
                        if (isCorrectMatch) {
                            Text(
                                text = "Exact Match!",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF10B981)
                            )
                        }
                    }

                    if (revealed) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.45f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(modifier = Modifier.padding(10.dp)) {
                                Text(
                                    text = "${w.word} ${if (w.pronunciation.isNotBlank()) "(${w.pronunciation})" else ""}",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold
                                )
                                if (w.exampleEn.isNotBlank()) {
                                    Text(w.exampleEn, style = MaterialTheme.typography.bodySmall)
                                }
                                if (w.exampleBn.isNotBlank()) {
                                    Text(
                                        w.exampleBn,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = MaterialTheme.colorScheme.onSurfaceVariant
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        s1.pattern?.let { pattern ->
            Text(
                text = "Focus Pattern (${pattern.level})",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(pattern.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                    Text(pattern.meaning, style = MaterialTheme.typography.bodyMedium, color = MaterialTheme.colorScheme.primary)
                    if (pattern.explanation.isNotBlank()) {
                        Text(pattern.explanation, style = MaterialTheme.typography.bodySmall)
                    }
                    pattern.examples.take(3).forEach { ex ->
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.5f),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { vm.speakText(ex.en) }
                        ) {
                            Row(
                                modifier = Modifier.padding(10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(16.dp))
                                Column(modifier = Modifier.weight(1f)) {
                                    Text(ex.en, style = MaterialTheme.typography.bodySmall, fontWeight = FontWeight.SemiBold)
                                    if (ex.bn.isNotBlank()) {
                                        Text(ex.bn, style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }

        if (s1.dueMistakes.isNotEmpty()) {
            Text(
                text = "Speaking Mistake Spaced Review (${s1.dueMistakes.size} due)",
                style = MaterialTheme.typography.titleSmall,
                fontWeight = FontWeight.Bold
            )
            s1.dueMistakes.forEach { mistake ->
                val revealed = mistake.id in state.revealedMistakeIds
                val busy = state.reviewingMistakeId == mistake.id
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        Text(
                            text = "You previously said: \"${mistake.original}\"",
                            style = MaterialTheme.typography.bodyMedium,
                            color = MaterialTheme.colorScheme.error,
                            fontWeight = FontWeight.SemiBold
                        )
                        TextButton(onClick = { vm.toggleMistakeRevealed(mistake.id) }) {
                            Text(if (revealed) "Hide Correction" else "Reveal Better Sentence")
                        }
                        if (revealed) {
                            Text(
                                text = "Natural English: \"${mistake.corrected}\"",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.Bold,
                                color = Color(0xFF10B981)
                            )
                            if (mistake.explanationBn.isNotBlank()) {
                                Text(
                                    text = mistake.explanationBn,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                OutlinedButton(
                                    onClick = { vm.reviewSpeakingMistake(mistake.id, wasCorrect = false) },
                                    enabled = !busy,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Review Again")
                                }
                                Button(
                                    onClick = { vm.reviewSpeakingMistake(mistake.id, wasCorrect = true) },
                                    enabled = !busy,
                                    modifier = Modifier.weight(1f)
                                ) {
                                    Text("Got It!")
                                }
                            }
                        }
                    }
                }
            }
        }

        StrandCompleteButton(
            isDone = isDone,
            isSaving = state.savingStrandId == "strand1",
            label = "Complete Strand 1 (+5 min)",
            testTag = "daily_plan_complete_strand1",
            onClick = { vm.completeStrand("strand1") }
        )
    }
}

@Composable
private fun Strand2Content(
    plan: DailyPlanDto,
    state: DailyPlanUiState,
    vm: DailyPlanViewModel
) {
    val s2 = plan.strand2
    val passage = s2.passage
    val isDone = "strand2" in plan.todayProgress.completedStrands

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StrandHeaderCard(
            icon = Icons.Filled.MenuBook,
            title = s2.title,
            subtitle = s2.subtitle.ifBlank { "Listen-along reading passage with sentence Bangla toggle & dictation check." }
        )

        if (passage != null) {
            Surface(
                shape = RoundedCornerShape(16.dp),
                color = MaterialTheme.colorScheme.surface,
                border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(passage.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                            Text("Level ${passage.level} · ~${passage.estimatedMinutes} min", style = MaterialTheme.typography.labelSmall, color = MaterialTheme.colorScheme.primary)
                        }
                        FilledAudioButton(
                            isPlaying = state.isPlayingAudio,
                            onPlay = { vm.playSentences(passage.sentences) },
                            onStop = vm::stopPlayback
                        )
                    }

                    passage.sentences.forEachIndexed { index, sentence ->
                        val active = state.isPlayingAudio && state.activeAudioSentenceIndex == index
                        val showBn = sentence.sentenceId in state.toggledBanglaSentenceIds
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (active) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                            else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.4f),
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .clickable { vm.playSentences(passage.sentences, startIndex = index) }
                        ) {
                            Column(
                                modifier = Modifier.padding(10.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = sentence.en,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = if (active) FontWeight.Bold else FontWeight.Normal
                                )
                                if (sentence.bn.isNotBlank()) {
                                    TextButton(
                                        onClick = { vm.toggleSentenceBangla(sentence.sentenceId) },
                                        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 2.dp)
                                    ) {
                                        Icon(Icons.Filled.Translate, contentDescription = null, modifier = Modifier.size(14.dp))
                                        Spacer(Modifier.width(4.dp))
                                        Text(if (showBn) "Hide Bangla" else "Show Bangla", style = MaterialTheme.typography.labelSmall)
                                    }
                                    if (showBn) {
                                        Text(
                                            text = sentence.bn,
                                            style = MaterialTheme.typography.bodySmall,
                                            color = MaterialTheme.colorScheme.onSurfaceVariant
                                        )
                                    }
                                }
                            }
                        }
                    }
                }
            }

            if (passage.dictationTarget.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = MaterialTheme.colorScheme.surface,
                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(14.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text("Dictation Micro-Check", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                            OutlinedButton(onClick = { vm.speakText(passage.dictationTarget, rate = 0.9f) }) {
                                Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(4.dp))
                                Text("Listen Clip")
                            }
                        }
                        OutlinedTextField(
                            value = state.dictationInput,
                            onValueChange = vm::updateDictationInput,
                            label = { Text("Type what you heard") },
                            minLines = 2,
                            maxLines = 4,
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = vm::checkDictation,
                            enabled = state.dictationInput.isNotBlank(),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Check Dictation")
                        }
                        state.dictationEvaluation?.let { eval ->
                            StatusBanner(
                                message = "Accuracy: ${eval.accuracyPercent}% (${eval.matchedWords}/${eval.expectedWords} words). " +
                                    if (eval.passed) "Great ear — passed!" else "Listen once more and aim for 75%+.",
                                tone = if (eval.passed) BannerTone.SUCCESS else BannerTone.WARNING
                            )
                        }
                    }
                }
            }
        }

        StrandCompleteButton(
            isDone = isDone,
            isSaving = state.savingStrandId == "strand2",
            label = "Complete Strand 2 (+5 min)",
            testTag = "daily_plan_complete_strand2",
            onClick = { vm.completeStrand("strand2") }
        )
    }
}

@Composable
private fun Strand3Content(
    plan: DailyPlanDto,
    state: DailyPlanUiState,
    vm: DailyPlanViewModel
) {
    val s3 = plan.strand3
    val isDone = "strand3" in plan.todayProgress.completedStrands
    val (wpm, band) = vm.computeFluencyMetrics()

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StrandHeaderCard(
            icon = Icons.Filled.Speed,
            title = s3.title,
            subtitle = s3.subtitle.ifBlank { "Speed shadowing + 4/3/2 speaking sprint to build automatic fluency." }
        )

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(s3.passageTitle, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold, modifier = Modifier.weight(1f))
                    FilledAudioButton(
                        isPlaying = state.isPlayingAudio,
                        onPlay = { vm.playSentences(s3.sentences, rate = state.shadowRate) },
                        onStop = vm::stopPlayback
                    )
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(0.85f to "0.85x", 1.0f to "1.0x", 1.15f to "1.15x").forEach { (rate, label) ->
                        FilterChip(
                            selected = state.shadowRate == rate,
                            onClick = { vm.selectShadowRate(rate) },
                            label = { Text(label) }
                        )
                    }
                }

                s3.sentences.forEachIndexed { idx, sent ->
                    val active = state.isPlayingAudio && state.activeAudioSentenceIndex == idx
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (active) MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.55f)
                        else MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.35f),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .clickable { vm.playSentences(s3.sentences, startIndex = idx, rate = state.shadowRate) }
                    ) {
                        Text(
                            text = sent.en,
                            style = MaterialTheme.typography.bodyMedium,
                            fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                            modifier = Modifier.padding(10.dp)
                        )
                    }
                }
            }
        }

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        Icon(Icons.Filled.Timer, contentDescription = null, tint = MaterialTheme.colorScheme.primary)
                        Text("4/3/2 Retell Sprint", style = MaterialTheme.typography.titleSmall, fontWeight = FontWeight.Bold)
                    }
                    Text(
                        text = "${state.sprintRemainingSeconds}s",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = MaterialTheme.colorScheme.primary
                    )
                }

                if (s3.retellPrompt.isNotBlank()) {
                    Text(s3.retellPrompt, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
                }

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    listOf(60 to "60s Round", 45 to "45s Faster", 30 to "30s Sprint").forEach { (secs, label) ->
                        FilterChip(
                            selected = state.sprintRoundSeconds == secs,
                            onClick = { vm.selectSprintRound(secs) },
                            label = { Text(label) }
                        )
                    }
                }

                Button(
                    onClick = vm::toggleSprintTimer,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .minimumInteractiveComponentSize()
                ) {
                    Icon(if (state.isSprintRunning) Icons.Filled.Pause else Icons.Filled.PlayArrow, contentDescription = null)
                    Spacer(Modifier.width(6.dp))
                    Text(if (state.isSprintRunning) "Pause Sprint Timer" else "Start Sprint Timer")
                }

                OutlinedTextField(
                    value = state.retellText,
                    onValueChange = vm::updateRetellText,
                    label = { Text("Quickly retell the story in your own words") },
                    minLines = 3,
                    maxLines = 6,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.fillMaxWidth()
                )

                Text(
                    text = "Fluency Pace: $wpm WPM · $band",
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.Bold,
                    color = MaterialTheme.colorScheme.primary
                )
            }
        }

        StrandCompleteButton(
            isDone = isDone,
            isSaving = state.savingStrandId == "strand3",
            label = "Complete Strand 3 (+5 min)",
            testTag = "daily_plan_complete_strand3",
            onClick = { vm.completeStrand("strand3") }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun Strand4Content(
    plan: DailyPlanDto,
    isSaving: Boolean,
    isDone: Boolean,
    onOpenSpeakingTab: () -> Unit,
    onComplete: () -> Unit
) {
    val s4 = plan.strand4
    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        StrandHeaderCard(
            icon = Icons.Filled.Mic,
            title = s4.title,
            subtitle = s4.subtitle.ifBlank { "Apply today's words and pattern in a real AI Speaking conversation." }
        )

        Surface(
            shape = RoundedCornerShape(16.dp),
            color = MaterialTheme.colorScheme.surface,
            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text("Topic: ${s4.topic}", style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                if (s4.speakingPrompt.isNotBlank()) {
                    Text(s4.speakingPrompt, style = MaterialTheme.typography.bodyMedium)
                }
                if (s4.targetWords.isNotEmpty()) {
                    Text("Target Words:", style = MaterialTheme.typography.labelLarge, fontWeight = FontWeight.Bold)
                    FlowRow(horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        s4.targetWords.forEach { word ->
                            Surface(
                                shape = RoundedCornerShape(10.dp),
                                color = MaterialTheme.colorScheme.primaryContainer
                            ) {
                                Text(
                                    text = word,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold,
                                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                )
                            }
                        }
                    }
                }
                if (s4.targetPattern.isNotBlank()) {
                    Text(
                        text = "Target Pattern: ${s4.targetPattern}",
                        style = MaterialTheme.typography.bodySmall,
                        color = MaterialTheme.colorScheme.primary,
                        fontWeight = FontWeight.SemiBold
                    )
                }

                Button(
                    onClick = onOpenSpeakingTab,
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("daily_plan_open_ai_speaking")
                ) {
                    Icon(Icons.Filled.Mic, contentDescription = null)
                    Spacer(Modifier.width(8.dp))
                    Text("Open AI Speaking Partner", fontWeight = FontWeight.Bold)
                }
            }
        }

        StrandCompleteButton(
            isDone = isDone,
            isSaving = isSaving,
            label = "Complete Strand 4 (+5 min)",
            testTag = "daily_plan_complete_strand4",
            onClick = onComplete
        )
    }
}

@Composable
private fun StrandHeaderCard(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    title: String,
    subtitle: String
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(icon, contentDescription = null, tint = MaterialTheme.colorScheme.primary, modifier = Modifier.size(28.dp))
            Column(modifier = Modifier.weight(1f)) {
                Text(title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
                Text(subtitle, style = MaterialTheme.typography.bodySmall, color = MaterialTheme.colorScheme.onSurfaceVariant)
            }
        }
    }
}

@Composable
private fun FilledAudioButton(
    isPlaying: Boolean,
    onPlay: () -> Unit,
    onStop: () -> Unit
) {
    Button(
        onClick = if (isPlaying) onStop else onPlay,
        shape = RoundedCornerShape(12.dp),
        modifier = Modifier.minimumInteractiveComponentSize()
    ) {
        Icon(if (isPlaying) Icons.Filled.Stop else Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(16.dp))
        Spacer(Modifier.width(4.dp))
        Text(if (isPlaying) "Stop" else "Listen")
    }
}

@Composable
private fun StrandCompleteButton(
    isDone: Boolean,
    isSaving: Boolean,
    label: String,
    testTag: String,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        enabled = !isSaving && !isDone,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (isDone) Color(0xFF10B981) else MaterialTheme.colorScheme.primary
        ),
        shape = RoundedCornerShape(14.dp),
        modifier = Modifier
            .fillMaxWidth()
            .height(50.dp)
            .minimumInteractiveComponentSize()
            .testTag(testTag)
    ) {
        if (isSaving) {
            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = MaterialTheme.colorScheme.onPrimary)
            Spacer(Modifier.width(8.dp))
            Text("Saving...")
        } else {
            Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text(if (isDone) "Strand Completed Today" else label, fontWeight = FontWeight.Bold)
        }
    }
}

@Composable
private fun PlacementCheckDialog(
    placement: PlacementStateDto?,
    selectedAnswers: Map<String, String>,
    isSubmitting: Boolean,
    result: PlacementSubmitResponseDto?,
    error: String?,
    onSelectAnswer: (String, String) -> Unit,
    onSubmit: () -> Unit,
    onDismiss: () -> Unit
) {
    AlertDialog(
        onDismissRequest = onDismiss,
        title = {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text("3-Min Level Check", fontWeight = FontWeight.Bold)
                IconButton(onClick = onDismiss) {
                    Icon(Icons.Filled.Close, contentDescription = "Close")
                }
            }
        },
        text = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                if (!error.isNullOrBlank()) {
                    StatusBanner(message = error, tone = BannerTone.ERROR)
                }

                if (result != null) {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.5f),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Your Recommended Level: ${result.cefrLevel}",
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.ExtraBold
                            )
                            Text("Score: ${result.correctCount}/${result.totalCount} (${result.scorePercent}%)")
                            if (result.summaryBn.isNotBlank()) {
                                Text(result.summaryBn, style = MaterialTheme.typography.bodySmall)
                            }
                        }
                    }
                } else if (placement == null) {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator()
                    }
                } else {
                    placement.questions.forEachIndexed { idx, q ->
                        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text(
                                text = "${idx + 1}. ${q.prompt}",
                                style = MaterialTheme.typography.bodyMedium,
                                fontWeight = FontWeight.SemiBold
                            )
                            q.options.forEach { opt ->
                                val selected = selectedAnswers[q.id] == opt.id
                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(8.dp))
                                        .clickable { onSelectAnswer(q.id, opt.id) }
                                        .padding(vertical = 4.dp)
                                ) {
                                    RadioButton(
                                        selected = selected,
                                        onClick = { onSelectAnswer(q.id, opt.id) }
                                    )
                                    Text(opt.text, style = MaterialTheme.typography.bodySmall)
                                }
                            }
                        }
                    }
                }
            }
        },
        confirmButton = {
            if (result != null) {
                Button(onClick = onDismiss) {
                    Text("Apply & Continue")
                }
            } else {
                Button(
                    onClick = onSubmit,
                    enabled = !isSubmitting && placement != null && placement.questions.isNotEmpty()
                ) {
                    Text(if (isSubmitting) "Evaluating..." else "Submit Check")
                }
            }
        },
        dismissButton = {
            if (result == null) {
                TextButton(onClick = onDismiss) {
                    Text("Cancel")
                }
            }
        }
    )
}
