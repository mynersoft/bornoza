package com.example.feature.dailyplan

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.core.Spring
import androidx.compose.animation.core.animateFloatAsState
import androidx.compose.animation.core.spring
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.AutoAwesome
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.LocalFireDepartment
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Psychology
import androidx.compose.material.icons.filled.Quiz
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material.icons.filled.VisibilityOff
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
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
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.ads.BannerAdMode
import com.example.core.ads.ReusableBannerAd
import com.example.core.network.NetworkMonitor
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.PlacementStateDto
import com.example.core.network.api.PlacementSubmitResponseDto
import com.example.core.network.api.PlanPatternDto
import com.example.core.network.api.PlanRecallWordDto
import com.example.core.ui.BannerTone
import com.example.core.ui.StatusBanner
import com.example.domain.model.VocabVerbForms
import com.example.feature.vocabulary.VocabVerbFormsLine
import com.example.ui.theme.LocalIsDarkTheme

@Composable
fun DailyPlanRoute(
    onOpenSpeakingTab: () -> Unit = {},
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

    DailyPlanScreenContent(
        state = state,
        isOnline = isOnline,
        onBack = {
            vm.stopPlayback()
            onBack()
        },
        onRefresh = { vm.refresh(silent = false) },
        onOpenProfile = onOpenProfile,
        onOpenPlacement = vm::openPlacementDialog,
        onClosePlacement = vm::closePlacementDialog,
        onSelectPlacementAnswer = vm::selectPlacementAnswer,
        onSubmitPlacement = vm::submitPlacement,
        onToggleGoalTimer = vm::toggleGoalTimer,
        onResetGoalTimer = vm::resetGoalTimer,
        onSelectTrack = vm::selectStrand,
        onSelectVocabIndex = vm::selectVocabIndex,
        onUpdateRecallInput = vm::updateRecallInput,
        onToggleWordRevealed = vm::toggleWordRevealed,
        onRevealWord = vm::revealWord,
        onMarkWordRevisedAndNext = vm::markWordRevisedAndNext,
        onSelectPatternIndex = vm::selectPatternIndex,
        onMarkPatternPracticedAndNext = vm::markPatternPracticedAndNext,
        onSpeak = { text -> vm.speakText(text) },
        onCompleteTrack = { strandId -> vm.completeStrand(strandId, minutesAdded = 5) }
    )
}

@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
fun DailyPlanScreenContent(
    state: DailyPlanUiState,
    isOnline: Boolean,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenPlacement: () -> Unit,
    onClosePlacement: () -> Unit,
    onSelectPlacementAnswer: (String, String) -> Unit,
    onSubmitPlacement: () -> Unit,
    onToggleGoalTimer: () -> Unit,
    onResetGoalTimer: () -> Unit,
    onSelectTrack: (String) -> Unit,
    onSelectVocabIndex: (Int) -> Unit,
    onUpdateRecallInput: (String, String) -> Unit,
    onToggleWordRevealed: (String) -> Unit,
    onRevealWord: (String) -> Unit,
    onMarkWordRevisedAndNext: (String, Int) -> Unit,
    onSelectPatternIndex: (Int) -> Unit,
    onMarkPatternPracticedAndNext: (String, Int) -> Unit,
    onSpeak: (String) -> Unit,
    onCompleteTrack: (String) -> Unit,
    showAdBanner: Boolean = true
) {
    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        topBar = {
            TopAppBar(
                title = {
                    Column {
                        Text(
                            text = "10 min Goal",
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "CEFR Pattern & Vocabulary Revision",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                },
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("daily_plan_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("daily_plan_refresh_button")
                    ) {
                        if (state.isRefreshing) {
                            CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp)
                        } else {
                            Icon(Icons.Filled.Refresh, contentDescription = "Refresh 10 min Goal")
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
                        Text(state.error, color = MaterialTheme.colorScheme.error)
                        Button(onClick = onRefresh) {
                            Text("Retry")
                        }
                    }
                }

                state.plan != null -> {
                    val plan = state.plan
                    val vocabWords = plan.strand1.words
                    val revisionPatterns = remember(plan) {
                        plan.revisionPatterns.ifEmpty { listOfNotNull(plan.strand1.pattern) }
                    }

                    LazyColumn(
                        modifier = Modifier
                            .widthIn(max = 640.dp)
                            .fillMaxSize()
                            .testTag("daily_plan_lazy_list"),
                        contentPadding = PaddingValues(16.dp),
                        verticalArrangement = Arrangement.spacedBy(16.dp)
                    ) {
                        item(key = "hero") {
                            TenMinGoalCockpitHero(
                                plan = plan,
                                remainingSeconds = state.goalRemainingSeconds,
                                isTimerRunning = state.isGoalTimerRunning,
                                onToggleTimer = onToggleGoalTimer,
                                onResetTimer = onResetGoalTimer,
                                onOpenPlacement = onOpenPlacement,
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

                        item(key = "track_switcher") {
                            RevisionTrackSwitcher(
                                activeTrack = state.activeStrand,
                                completedStrands = plan.todayProgress.completedStrands.toSet(),
                                vocabCefr = plan.cefrLevels.vocabulary,
                                patternsCefr = plan.cefrLevels.patterns,
                                vocabRevisedCount = vocabWords.count { it.id in state.revisedWordIds },
                                vocabTotal = vocabWords.size,
                                patternsPracticedCount = revisionPatterns.count { it.id in state.practicedPatternIds },
                                patternsTotal = revisionPatterns.size,
                                onSelectTrack = onSelectTrack
                            )
                        }

                        item(key = "track_content_${state.activeStrand}") {
                            if (state.activeStrand == "strand1") {
                                VocabularyRevisionDeckSection(
                                    plan = plan,
                                    words = vocabWords,
                                    state = state,
                                    onSelectIndex = onSelectVocabIndex,
                                    onUpdateRecall = onUpdateRecallInput,
                                    onToggleReveal = onToggleWordRevealed,
                                    onRevealWord = onRevealWord,
                                    onMarkGotIt = { wordId ->
                                        onMarkWordRevisedAndNext(wordId, vocabWords.size)
                                    },
                                    onSpeak = onSpeak,
                                    onCompletePart = { onCompleteTrack("strand1") }
                                )
                            } else {
                                PatternRevisionBlueprintSection(
                                    plan = plan,
                                    patterns = revisionPatterns,
                                    state = state,
                                    onSelectIndex = onSelectPatternIndex,
                                    onMarkPracticed = { patternId ->
                                        onMarkPatternPracticedAndNext(patternId, revisionPatterns.size)
                                    },
                                    onSpeak = onSpeak,
                                    onCompletePart = { onCompleteTrack("strand2") }
                                )
                            }
                        }

                        if (showAdBanner) {
                            item(key = "daily_plan_ad_banner") {
                                ReusableBannerAd(
                                    isOnline = isOnline,
                                    mode = BannerAdMode.AnchoredAdaptive,
                                    sponsoredLabel = "Sponsored",
                                    cardTestTag = "daily_plan_ad_card"
                                )
                            }
                        }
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
            onSelectAnswer = onSelectPlacementAnswer,
            onSubmit = onSubmitPlacement,
            onDismiss = onClosePlacement
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun TenMinGoalCockpitHero(
    plan: DailyPlanDto,
    remainingSeconds: Int,
    isTimerRunning: Boolean,
    onToggleTimer: () -> Unit,
    onResetTimer: () -> Unit,
    onOpenPlacement: () -> Unit,
    onOpenProfile: () -> Unit
) {
    val completedSet = plan.todayProgress.completedStrands.toSet()
    val vocabDone = "strand1" in completedSet
    val patternDone = "strand2" in completedSet
    val goalDoneCount = (if (vocabDone) 1 else 0) + (if (patternDone) 1 else 0)

    val timerFraction = if (goalDoneCount == 2) {
        1f
    } else {
        ((GOAL_DURATION_SECONDS - remainingSeconds).toFloat() / GOAL_DURATION_SECONDS.toFloat()).coerceIn(0.04f, 1f)
    }
    val animatedSweep by animateFloatAsState(
        targetValue = timerFraction * 360f,
        animationSpec = spring(stiffness = Spring.StiffnessMediumLow),
        label = "goalRingSweep"
    )

    val mm = (remainingSeconds.coerceAtLeast(0)) / 60
    val ss = (remainingSeconds.coerceAtLeast(0)) % 60
    val timerText = "%02d:%02d".format(mm, ss)

    Surface(
        shape = RoundedCornerShape(28.dp),
        color = Color.Transparent,
        shadowElevation = 6.dp,
        modifier = Modifier
            .fillMaxWidth()
            .testTag("ten_min_goal_hero_card")
    ) {
        Box(
            modifier = Modifier
                .background(
                    Brush.linearGradient(
                        listOf(
                            Color(0xFF06281E),
                            Color(0xFF0B4F3A),
                            Color(0xFF172554)
                        )
                    )
                )
        ) {
            // Subtle ambient geometry layer
            Canvas(modifier = Modifier.matchParentSize()) {
                drawCircle(
                    color = Color(0xFF34D399).copy(alpha = 0.10f),
                    radius = size.minDimension * 0.48f,
                    center = Offset(size.width * 0.92f, size.height * 0.14f)
                )
                drawCircle(
                    color = Color(0xFF38BDF8).copy(alpha = 0.08f),
                    radius = size.minDimension * 0.36f,
                    center = Offset(size.width * 0.12f, size.height * 0.92f)
                )
            }

            Column(
                modifier = Modifier.padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(16.dp)
            ) {
                // Top badges + Streak
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = CircleShape,
                        color = Color.White
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.AutoAwesome,
                                contentDescription = null,
                                tint = Color(0xFF059669),
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "10 min Goal",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color(0xFF064E3B)
                            )
                        }
                    }

                    Surface(
                        shape = CircleShape,
                        color = Color.White.copy(alpha = 0.14f)
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.LocalFireDepartment,
                                contentDescription = null,
                                tint = Color(0xFFFCD34D),
                                modifier = Modifier.size(14.dp)
                            )
                            Text(
                                text = "${plan.todayProgress.totalRoutinesCompleted} goals",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = Color.White
                            )
                        }
                    }
                }

                // Ring Cockpit + Headline Row
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    // Custom Canvas 10-Min Circular Timer Ring
                    Box(
                        modifier = Modifier.size(94.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Canvas(modifier = Modifier.fillMaxSize()) {
                            val strokeWidth = 8.dp.toPx()
                            val inset = strokeWidth / 2f
                            val arcSize = Size(size.width - strokeWidth, size.height - strokeWidth)
                            drawArc(
                                color = Color.White.copy(alpha = 0.16f),
                                startAngle = 0f,
                                sweepAngle = 360f,
                                useCenter = false,
                                topLeft = Offset(inset, inset),
                                size = arcSize,
                                style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                            )
                            drawArc(
                                brush = Brush.sweepGradient(
                                    listOf(
                                        Color(0xFF6EE7B7),
                                        Color(0xFF38BDF8),
                                        Color(0xFF6EE7B7)
                                    )
                                ),
                                startAngle = -90f,
                                sweepAngle = animatedSweep,
                                useCenter = false,
                                topLeft = Offset(inset, inset),
                                size = arcSize,
                                style = Stroke(width = strokeWidth, cap = StrokeCap.Round)
                            )
                        }
                        Column(horizontalAlignment = Alignment.CenterHorizontally) {
                            Text(
                                text = timerText,
                                style = MaterialTheme.typography.titleMedium.copy(fontFamily = FontFamily.Monospace),
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                            Text(
                                text = "$goalDoneCount/2 done",
                                style = MaterialTheme.typography.labelSmall,
                                color = Color(0xFFA7F3D0),
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }

                    Column(
                        modifier = Modifier.weight(1f),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = if (goalDoneCount == 2) "Goal Complete Today!" else "Pattern & Vocab Revision",
                            style = MaterialTheme.typography.titleLarge,
                            fontWeight = FontWeight.ExtraBold,
                            color = Color.White
                        )
                        Text(
                            text = "5m CEFR Vocabulary + 5m Spoken Pattern Blueprints",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color.White.copy(alpha = 0.85f)
                        )
                        Row(
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color.White,
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .clickable(onClick = onToggleTimer)
                                    .testTag("goal_timer_toggle_button")
                            ) {
                                Row(
                                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                                ) {
                                    Icon(
                                        imageVector = if (isTimerRunning) Icons.Filled.Pause else Icons.Filled.PlayArrow,
                                        contentDescription = if (isTimerRunning) "Pause timer" else "Start timer",
                                        tint = Color(0xFF064E3B),
                                        modifier = Modifier.size(16.dp)
                                    )
                                    Text(
                                        text = if (isTimerRunning) "Pause" else if (remainingSeconds < GOAL_DURATION_SECONDS) "Resume" else "Start 10m",
                                        style = MaterialTheme.typography.labelMedium,
                                        fontWeight = FontWeight.ExtraBold,
                                        color = Color(0xFF064E3B)
                                    )
                                }
                            }
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = Color.White.copy(alpha = 0.16f),
                                modifier = Modifier
                                    .clip(RoundedCornerShape(12.dp))
                                    .clickable(onClick = onResetTimer)
                                    .testTag("goal_timer_reset_button")
                            ) {
                                Box(
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Replay,
                                        contentDescription = "Reset 10 minute timer",
                                        tint = Color.White,
                                        modifier = Modifier.size(16.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                // CEFR Badges + Quick Actions
                FlowRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    HeroChipPill(label = "Vocab: ${plan.cefrLevels.vocabulary}")
                    HeroChipPill(label = "Patterns: ${plan.cefrLevels.patterns}")
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = Color.White.copy(alpha = 0.22f),
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onOpenProfile)
                            .testTag("daily_plan_edit_cefr_button")
                    ) {
                        Text(
                            text = "Edit CEFR",
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            color = Color.White,
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                        )
                    }
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = Color(0xFFF59E0B).copy(alpha = 0.25f),
                        border = BorderStroke(1.dp, Color(0xFFFCD34D).copy(alpha = 0.5f)),
                        modifier = Modifier
                            .clip(RoundedCornerShape(10.dp))
                            .clickable(onClick = onOpenPlacement)
                            .testTag("daily_plan_level_check_button")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                Icons.Filled.Quiz,
                                contentDescription = null,
                                tint = Color(0xFFFDE68A),
                                modifier = Modifier.size(13.dp)
                            )
                            Text(
                                text = if (plan.placement.completed) "Retake Check" else "3-Min Level Check",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                                color = Color.White
                            )
                        }
                    }
                }

                // Dual Segment Progress
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    GoalSegmentPill(
                        label = "1. Vocab (5m)",
                        done = vocabDone,
                        modifier = Modifier.weight(1f)
                    )
                    GoalSegmentPill(
                        label = "2. Patterns (5m)",
                        done = patternDone,
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }
    }
}

@Composable
private fun HeroChipPill(label: String) {
    Surface(
        shape = RoundedCornerShape(10.dp),
        color = Color.White.copy(alpha = 0.14f)
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.labelSmall,
            fontWeight = FontWeight.Bold,
            color = Color(0xFFECFDF5),
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
        )
    }
}

@Composable
private fun GoalSegmentPill(
    label: String,
    done: Boolean,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(14.dp),
        color = Color.Black.copy(alpha = 0.22f),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
            verticalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = label,
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Bold,
                    color = Color.White
                )
                if (done) {
                    Icon(
                        imageVector = Icons.Filled.CheckCircle,
                        contentDescription = "Done",
                        tint = Color(0xFF6EE7B7),
                        modifier = Modifier.size(14.dp)
                    )
                }
            }
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(4.dp)
                    .clip(CircleShape)
                    .background(Color.White.copy(alpha = 0.18f))
            ) {
                if (done) {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .background(Brush.horizontalGradient(listOf(Color(0xFF6EE7B7), Color(0xFF38BDF8))))
                    )
                }
            }
        }
    }
}

@Composable
private fun RevisionTrackSwitcher(
    activeTrack: String,
    completedStrands: Set<String>,
    vocabCefr: String,
    patternsCefr: String,
    vocabRevisedCount: Int,
    vocabTotal: Int,
    patternsPracticedCount: Int,
    patternsTotal: Int,
    onSelectTrack: (String) -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        TrackTabCard(
            title = "1. Vocabulary",
            subtitle = "$vocabCefr · $vocabRevisedCount/$vocabTotal",
            isSelected = activeTrack == "strand1",
            isDone = "strand1" in completedStrands,
            accent = if (isDark) Color(0xFF34D399) else Color(0xFF0E6B3B),
            icon = Icons.AutoMirrored.Filled.MenuBook,
            testTag = "daily_plan_tab_strand1",
            onClick = { onSelectTrack("strand1") },
            modifier = Modifier.weight(1f)
        )
        TrackTabCard(
            title = "2. Patterns",
            subtitle = "$patternsCefr · $patternsPracticedCount/$patternsTotal",
            isSelected = activeTrack == "strand2",
            isDone = "strand2" in completedStrands,
            accent = if (isDark) Color(0xFF818CF8) else Color(0xFF4338CA),
            icon = Icons.Filled.Psychology,
            testTag = "daily_plan_tab_strand2",
            onClick = { onSelectTrack("strand2") },
            modifier = Modifier.weight(1f)
        )
    }
}

@Composable
private fun TrackTabCard(
    title: String,
    subtitle: String,
    isSelected: Boolean,
    isDone: Boolean,
    accent: Color,
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    testTag: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = if (isSelected) accent.copy(alpha = 0.12f) else MaterialTheme.colorScheme.surfaceContainerLow,
        border = BorderStroke(
            width = if (isSelected) 1.5.dp else 1.dp,
            color = if (isSelected) accent else MaterialTheme.colorScheme.outlineVariant
        ),
        modifier = modifier
            .clip(RoundedCornerShape(20.dp))
            .clickable(onClick = onClick)
            .minimumInteractiveComponentSize()
            .testTag(testTag)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(36.dp)
                    .clip(RoundedCornerShape(11.dp))
                    .background(accent.copy(alpha = 0.16f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(icon, contentDescription = null, tint = accent, modifier = Modifier.size(18.dp))
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelLarge,
                    fontWeight = FontWeight.ExtraBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.labelSmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
            if (isDone) {
                Icon(
                    Icons.Filled.CheckCircle,
                    contentDescription = "Completed",
                    tint = Color(0xFF10B981),
                    modifier = Modifier.size(18.dp)
                )
            }
        }
    }
}

@Composable
private fun VocabularyRevisionDeckSection(
    plan: DailyPlanDto,
    words: List<PlanRecallWordDto>,
    state: DailyPlanUiState,
    onSelectIndex: (Int) -> Unit,
    onUpdateRecall: (String, String) -> Unit,
    onToggleReveal: (String) -> Unit,
    onRevealWord: (String) -> Unit,
    onMarkGotIt: (String) -> Unit,
    onSpeak: (String) -> Unit,
    onCompletePart: () -> Unit
) {
    val isDone = "strand1" in plan.todayProgress.completedStrands
    val vocabCefr = plan.cefrLevels.vocabulary
    val activeIdx = if (words.isEmpty()) 0 else state.activeVocabIndex.coerceIn(0, words.lastIndex)
    val currentWord = words.getOrNull(activeIdx)

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "CEFR $vocabCefr Vocabulary Revision",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = "Recall from Bangla cue, check pronunciation & mark Got It.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Surface(
                shape = CircleShape,
                color = MaterialTheme.colorScheme.primaryContainer
            ) {
                Text(
                    text = "${words.count { it.id in state.revisedWordIds }}/${words.size}",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = MaterialTheme.colorScheme.onPrimaryContainer,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }

        if (words.isEmpty()) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No CEFR $vocabCefr words found yet. Visit Vocabulary to learn words.",
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            // Pill selector row
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                words.forEachIndexed { idx, w ->
                    val isCurrent = idx == activeIdx
                    val isRevised = w.id in state.revisedWordIds
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = when {
                            isCurrent -> MaterialTheme.colorScheme.primary
                            isRevised -> Color(0xFF10B981).copy(alpha = 0.16f)
                            else -> MaterialTheme.colorScheme.surfaceContainerLow
                        },
                        border = BorderStroke(
                            1.dp,
                            when {
                                isCurrent -> MaterialTheme.colorScheme.primary
                                isRevised -> Color(0xFF10B981).copy(alpha = 0.5f)
                                else -> MaterialTheme.colorScheme.outlineVariant
                            }
                        ),
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onSelectIndex(idx) }
                            .minimumInteractiveComponentSize()
                            .testTag("vocab_pill_$idx")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            if (isRevised && !isCurrent) {
                                Icon(
                                    Icons.Filled.CheckCircle,
                                    contentDescription = "Revised",
                                    tint = Color(0xFF10B981),
                                    modifier = Modifier.size(14.dp)
                                )
                            }
                            Text(
                                text = "${idx + 1}",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.ExtraBold,
                                color = if (isCurrent) MaterialTheme.colorScheme.onPrimary else MaterialTheme.colorScheme.onSurface
                            )
                        }
                    }
                }
            }

            // Spotlight Vocabulary Revision Card
            if (currentWord != null) {
                val typed = (state.recallInputs[currentWord.id] ?: "").trim()
                val isExactMatch = typed.isNotEmpty() && typed.equals(currentWord.word.trim(), ignoreCase = true)
                val isRevealed = isExactMatch || (currentWord.id in state.revealedWordIds)
                val isRevised = currentWord.id in state.revisedWordIds

                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(
                        1.5.dp,
                        if (isExactMatch || isRevised) Color(0xFF10B981) else MaterialTheme.colorScheme.outlineVariant
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("vocab_spotlight_card")
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                SmallTagChip(
                                    text = currentWord.level,
                                    bg = MaterialTheme.colorScheme.primaryContainer,
                                    fg = MaterialTheme.colorScheme.onPrimaryContainer
                                )
                                SmallTagChip(
                                    text = currentWord.partOfSpeech,
                                    bg = MaterialTheme.colorScheme.surfaceVariant,
                                    fg = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                SmallTagChip(
                                    text = when {
                                        currentWord.isDueReview -> "Due SRS"
                                        currentWord.isPreviouslyLearned -> "Revision"
                                        else -> "CEFR Focus"
                                    },
                                    bg = Color(0xFFF59E0B).copy(alpha = 0.16f),
                                    fg = Color(0xFFB45309)
                                )
                            }
                            Text(
                                text = "${activeIdx + 1} / ${words.size}",
                                style = MaterialTheme.typography.labelSmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant,
                                fontWeight = FontWeight.Bold
                            )
                        }

                        Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = "BANGLA MEANING",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = currentWord.meaning,
                                style = MaterialTheme.typography.headlineSmall,
                                fontWeight = FontWeight.ExtraBold
                            )
                        }

                        OutlinedTextField(
                            value = state.recallInputs[currentWord.id] ?: "",
                            onValueChange = { onUpdateRecall(currentWord.id, it) },
                            placeholder = { Text("Recall English word (optional)...") },
                            singleLine = true,
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("vocab_recall_input")
                        )

                        AnimatedVisibility(
                            visible = isRevealed,
                            enter = fadeIn() + expandVertically(),
                            exit = fadeOut() + shrinkVertically()
                        ) {
                            Surface(
                                shape = RoundedCornerShape(16.dp),
                                color = Color(0xFF10B981).copy(alpha = 0.10f),
                                border = BorderStroke(1.dp, Color(0xFF10B981).copy(alpha = 0.3f)),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier.padding(14.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        horizontalArrangement = Arrangement.SpaceBetween,
                                        verticalAlignment = Alignment.CenterVertically
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = currentWord.word,
                                                style = MaterialTheme.typography.titleLarge,
                                                fontWeight = FontWeight.ExtraBold,
                                                color = if (LocalIsDarkTheme.current) Color(0xFF6EE7B7) else Color(0xFF065F46)
                                            )
                                            if (currentWord.pronunciation.isNotBlank()) {
                                                Text(
                                                    text = "/${currentWord.pronunciation}/",
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                            VocabVerbFormsLine(
                                                verbForms = VocabVerbForms(
                                                    v1 = currentWord.verbForms?.v1.orEmpty(),
                                                    v2 = currentWord.verbForms?.v2.orEmpty(),
                                                    v3 = currentWord.verbForms?.v3.orEmpty()
                                                ),
                                                compact = true
                                            )
                                        }
                                        IconButton(
                                            onClick = { onSpeak(currentWord.word) },
                                            modifier = Modifier
                                                .minimumInteractiveComponentSize()
                                                .testTag("vocab_spotlight_speak_button")
                                        ) {
                                            Icon(
                                                Icons.AutoMirrored.Filled.VolumeUp,
                                                contentDescription = "Speak ${currentWord.word}",
                                                tint = MaterialTheme.colorScheme.primary
                                            )
                                        }
                                    }
                                    if (currentWord.exampleEn.isNotBlank()) {
                                        Text(
                                            text = "“${currentWord.exampleEn}”",
                                            style = MaterialTheme.typography.bodySmall,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        if (currentWord.exampleBn.isNotBlank()) {
                                            Text(
                                                text = currentWord.exampleBn,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurfaceVariant
                                            )
                                        }
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            OutlinedButton(
                                onClick = { onToggleReveal(currentWord.id) },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("vocab_reveal_button")
                            ) {
                                Icon(
                                    imageVector = if (isRevealed) Icons.Filled.VisibilityOff else Icons.Filled.Visibility,
                                    contentDescription = null,
                                    modifier = Modifier.size(16.dp)
                                )
                                Spacer(Modifier.width(6.dp))
                                Text(if (isRevealed) "Hide" else "Reveal")
                            }

                            Button(
                                onClick = { onMarkGotIt(currentWord.id) },
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .minimumInteractiveComponentSize()
                                    .testTag("vocab_got_it_button")
                            ) {
                                Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = if (activeIdx + 1 < words.size) "Got It · Next" else "Got It ✓",
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }

            // Compact Word Glance Strip
            Text(
                text = "ALL $vocabCefr REVISION WORDS",
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.ExtraBold,
                color = MaterialTheme.colorScheme.onSurfaceVariant
            )
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                words.forEachIndexed { idx, w ->
                    val isRevised = w.id in state.revisedWordIds
                    val revealed = isRevised || (w.id in state.revealedWordIds)
                    Surface(
                        shape = RoundedCornerShape(16.dp),
                        color = if (idx == activeIdx) {
                            MaterialTheme.colorScheme.primaryContainer.copy(alpha = 0.4f)
                        } else {
                            MaterialTheme.colorScheme.surfaceContainerLow
                        },
                        border = BorderStroke(
                            1.dp,
                            if (idx == activeIdx) MaterialTheme.colorScheme.primary else MaterialTheme.colorScheme.outlineVariant
                        ),
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(16.dp))
                            .clickable { onSelectIndex(idx) }
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = w.meaning,
                                    style = MaterialTheme.typography.bodySmall,
                                    color = MaterialTheme.colorScheme.onSurfaceVariant,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = if (revealed) w.word else "Tap to inspect card #${idx + 1}",
                                    style = MaterialTheme.typography.titleSmall,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            IconButton(
                                onClick = {
                                    onRevealWord(w.id)
                                    onSpeak(w.word)
                                },
                                modifier = Modifier.minimumInteractiveComponentSize()
                            ) {
                                Icon(
                                    Icons.AutoMirrored.Filled.VolumeUp,
                                    contentDescription = "Pronounce ${w.word}",
                                    tint = MaterialTheme.colorScheme.primary
                                )
                            }
                        }
                    }
                }
            }
        }

        GoalBlockCompleteButton(
            isDone = isDone,
            isSaving = state.savingStrandId == "strand1",
            label = "Complete Vocabulary Revision (5m)",
            doneLabel = "Vocabulary Revision Completed",
            testTag = "daily_plan_complete_strand1",
            onClick = onCompletePart
        )
    }
}

@Composable
private fun PatternRevisionBlueprintSection(
    plan: DailyPlanDto,
    patterns: List<PlanPatternDto>,
    state: DailyPlanUiState,
    onSelectIndex: (Int) -> Unit,
    onMarkPracticed: (String) -> Unit,
    onSpeak: (String) -> Unit,
    onCompletePart: () -> Unit
) {
    val isDone = "strand2" in plan.todayProgress.completedStrands
    val patternsCefr = plan.cefrLevels.patterns
    val activeIdx = if (patterns.isEmpty()) 0 else state.activePatternIndex.coerceIn(0, patterns.lastIndex)
    val currentPattern = patterns.getOrNull(activeIdx)
    val isDark = LocalIsDarkTheme.current
    val indigoAccent = if (isDark) Color(0xFF818CF8) else Color(0xFF4338CA)

    Column(verticalArrangement = Arrangement.spacedBy(14.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = "CEFR $patternsCefr Pattern Revision",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.ExtraBold
                )
                Text(
                    text = "Study sentence formulas, tap examples to listen, and say them aloud.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
            }
            Surface(
                shape = CircleShape,
                color = indigoAccent.copy(alpha = 0.16f)
            ) {
                Text(
                    text = "${patterns.count { it.id in state.practicedPatternIds }}/${patterns.size}",
                    style = MaterialTheme.typography.labelMedium,
                    fontWeight = FontWeight.ExtraBold,
                    color = indigoAccent,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                )
            }
        }

        if (patterns.isEmpty()) {
            Surface(
                shape = RoundedCornerShape(20.dp),
                color = MaterialTheme.colorScheme.surfaceContainerLow,
                modifier = Modifier.fillMaxWidth()
            ) {
                Text(
                    text = "No spoken patterns found for CEFR $patternsCefr yet.",
                    style = MaterialTheme.typography.bodySmall,
                    modifier = Modifier.padding(16.dp)
                )
            }
        } else {
            // Pattern Pill Selector
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                patterns.forEachIndexed { idx, p ->
                    val isCurrent = idx == activeIdx
                    val isPracticed = p.id in state.practicedPatternIds
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = when {
                            isCurrent -> indigoAccent
                            isPracticed -> Color(0xFF10B981).copy(alpha = 0.16f)
                            else -> MaterialTheme.colorScheme.surfaceContainerLow
                        },
                        border = BorderStroke(
                            1.dp,
                            when {
                                isCurrent -> indigoAccent
                                isPracticed -> Color(0xFF10B981).copy(alpha = 0.5f)
                                else -> MaterialTheme.colorScheme.outlineVariant
                            }
                        ),
                        modifier = Modifier
                            .clip(RoundedCornerShape(14.dp))
                            .clickable { onSelectIndex(idx) }
                            .minimumInteractiveComponentSize()
                            .testTag("pattern_pill_$idx")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            if (isPracticed && !isCurrent) {
                                Icon(
                                    Icons.Filled.CheckCircle,
                                    contentDescription = "Practiced",
                                    tint = Color(0xFF10B981),
                                    modifier = Modifier.size(14.dp)
                                )
                            }
                            Text(
                                text = "P${idx + 1}: ${p.title}",
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                color = if (isCurrent) Color.White else MaterialTheme.colorScheme.onSurface,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis,
                                modifier = Modifier.widthIn(max = 160.dp)
                            )
                        }
                    }
                }
            }

            // Spotlight Blueprint Card
            if (currentPattern != null) {
                val isPracticed = currentPattern.id in state.practicedPatternIds
                Surface(
                    shape = RoundedCornerShape(24.dp),
                    color = MaterialTheme.colorScheme.surfaceContainerLow,
                    border = BorderStroke(
                        1.5.dp,
                        if (isPracticed) Color(0xFF10B981) else indigoAccent.copy(alpha = 0.45f)
                    ),
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("pattern_spotlight_card")
                ) {
                    Column(
                        modifier = Modifier.padding(18.dp),
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(6.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                SmallTagChip(
                                    text = currentPattern.level,
                                    bg = indigoAccent.copy(alpha = 0.16f),
                                    fg = indigoAccent
                                )
                                SmallTagChip(
                                    text = "Pattern ${activeIdx + 1}/${patterns.size}",
                                    bg = MaterialTheme.colorScheme.surfaceVariant,
                                    fg = MaterialTheme.colorScheme.onSurfaceVariant
                                )
                                if (currentPattern.isCompletedRevision) {
                                    SmallTagChip(
                                        text = "Learned Revision",
                                        bg = Color(0xFF10B981).copy(alpha = 0.16f),
                                        fg = Color(0xFF047857)
                                    )
                                }
                            }
                            IconButton(
                                onClick = { onSpeak(currentPattern.title) },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("pattern_title_speak_button")
                            ) {
                                Icon(
                                    Icons.AutoMirrored.Filled.VolumeUp,
                                    contentDescription = "Speak pattern formula",
                                    tint = indigoAccent
                                )
                            }
                        }

                        // Formula Surface
                        Surface(
                            shape = RoundedCornerShape(18.dp),
                            color = indigoAccent.copy(alpha = 0.08f),
                            border = BorderStroke(1.dp, indigoAccent.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(14.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "SENTENCE FORMULA",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = indigoAccent
                                )
                                Text(
                                    text = currentPattern.title,
                                    style = MaterialTheme.typography.titleLarge,
                                    fontWeight = FontWeight.ExtraBold
                                )
                                Text(
                                    text = currentPattern.meaning,
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    color = indigoAccent
                                )
                            }
                        }

                        if (currentPattern.explanation.isNotBlank()) {
                            Text(
                                text = currentPattern.explanation,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                        }

                        if (currentPattern.examples.isNotEmpty()) {
                            Text(
                                text = "TAP AN EXAMPLE TO LISTEN",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                                color = MaterialTheme.colorScheme.onSurfaceVariant
                            )
                            currentPattern.examples.forEach { ex ->
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = MaterialTheme.colorScheme.surface,
                                    border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(14.dp))
                                        .clickable { onSpeak(ex.en) }
                                ) {
                                    Row(
                                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                                    ) {
                                        Column(modifier = Modifier.weight(1f)) {
                                            Text(
                                                text = ex.en,
                                                style = MaterialTheme.typography.bodyMedium,
                                                fontWeight = FontWeight.Bold
                                            )
                                            if (ex.bn.isNotBlank()) {
                                                Text(
                                                    text = ex.bn,
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = MaterialTheme.colorScheme.onSurfaceVariant
                                                )
                                            }
                                        }
                                        Icon(
                                            Icons.AutoMirrored.Filled.VolumeUp,
                                            contentDescription = "Speak ${ex.en}",
                                            tint = indigoAccent,
                                            modifier = Modifier.size(18.dp)
                                        )
                                    }
                                }
                            }
                        }

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            if (activeIdx > 0) {
                                OutlinedButton(
                                    onClick = { onSelectIndex(activeIdx - 1) },
                                    shape = RoundedCornerShape(14.dp),
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Text("Prev")
                                }
                            }
                            Button(
                                onClick = { onMarkPracticed(currentPattern.id) },
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = indigoAccent,
                                    contentColor = Color.White
                                ),
                                shape = RoundedCornerShape(14.dp),
                                modifier = Modifier
                                    .weight(1f)
                                    .minimumInteractiveComponentSize()
                                    .testTag("pattern_practiced_button")
                            ) {
                                Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(16.dp))
                                Spacer(Modifier.width(6.dp))
                                Text(
                                    text = if (activeIdx + 1 < patterns.size) "Practiced · Next" else "Mark Practiced ✓",
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }
                }
            }
        }

        GoalBlockCompleteButton(
            isDone = isDone,
            isSaving = state.savingStrandId == "strand2",
            label = "Complete Pattern Revision (5m)",
            doneLabel = "10 min Goal — Patterns Completed",
            testTag = "daily_plan_complete_strand2",
            onClick = onCompletePart
        )
    }
}

@Composable
private fun SmallTagChip(text: String, bg: Color, fg: Color) {
    Surface(shape = RoundedCornerShape(8.dp), color = bg) {
        Text(
            text = text,
            style = MaterialTheme.typography.labelSmall.copy(fontSize = 11.sp),
            fontWeight = FontWeight.ExtraBold,
            color = fg,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
        )
    }
}

@Composable
private fun GoalBlockCompleteButton(
    isDone: Boolean,
    isSaving: Boolean,
    label: String,
    doneLabel: String,
    testTag: String,
    onClick: () -> Unit
) {
    Button(
        onClick = onClick,
        enabled = !isSaving && !isDone,
        colors = ButtonDefaults.buttonColors(
            containerColor = if (isDone) Color(0xFF10B981) else MaterialTheme.colorScheme.primary
        ),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier
            .fillMaxWidth()
            .height(52.dp)
            .minimumInteractiveComponentSize()
            .testTag(testTag)
    ) {
        if (isSaving) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                strokeWidth = 2.dp,
                color = MaterialTheme.colorScheme.onPrimary
            )
            Spacer(Modifier.width(8.dp))
            Text("Saving...")
        } else {
            Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text(if (isDone) doneLabel else label, fontWeight = FontWeight.Bold)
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
