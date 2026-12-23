package com.englishai.feature.speaking

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.ArrowForward
import androidx.compose.material.icons.automirrored.filled.MenuBook
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.ErrorOutline
import androidx.compose.material.icons.filled.Layers
import androidx.compose.material.icons.filled.Lightbulb
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import com.example.core.ads.BannerAdMode
import com.example.core.ads.ReusableBannerAd
import com.example.core.ui.CelebrationOverlay
import com.example.core.ui.OfflineSyncBanner
import com.example.data.repository.PatternDetail
import com.example.data.repository.PatternExample
import com.example.data.repository.PatternSummary
import com.example.data.sync.OfflineSyncUiState
import com.example.feature.pattern.PatternDetailUiState
import com.example.feature.pattern.PatternListUiState
import com.example.feature.pattern.PatternViewModel
import com.example.feature.speaking.SpeechHelper
import com.example.ui.theme.LocalIsDarkTheme

@Composable
private fun patternBrandBg(): Color = Color(0xFF0E6B3B)

@Composable
private fun patternAccent(): Color =
    if (LocalIsDarkTheme.current) Color(0xFF34D399) else Color(0xFF0E6B3B)

@Composable
private fun patternAppBg(): Color = MaterialTheme.colorScheme.background

@Composable
private fun patternCardBg(): Color = MaterialTheme.colorScheme.surface

@Composable
private fun patternDarkText(): Color = MaterialTheme.colorScheme.onSurface

@Composable
private fun patternGrayText(): Color = MaterialTheme.colorScheme.onSurfaceVariant

private enum class LearningPage {
    LIST, EXPLANATION
}

@Composable
fun SentenceLearningScreen(
    onBack: (() -> Unit)? = null,
    bottomBar: @Composable () -> Unit = {},
    onFullscreenModeChanged: (Boolean) -> Unit = {},
    onRequireSubscription: () -> Unit = {},
    viewModel: PatternViewModel = viewModel()
) {
    val listState by viewModel.listState.collectAsStateWithLifecycle()
    val detailState by viewModel.detailState.collectAsStateWithLifecycle()
    val celebration by viewModel.celebrationEvent.collectAsStateWithLifecycle()
    val syncState by viewModel.syncState.collectAsStateWithLifecycle()
    val context = LocalContext.current
    var page by remember { mutableStateOf(LearningPage.LIST) }

    LaunchedEffect(detailState.accessBlockReason) {
        if (detailState.accessBlockReason == "SUBSCRIPTION_REQUIRED") {
            viewModel.clearSelectedPattern()
            page = LearningPage.LIST
            onRequireSubscription()
        }
    }

    LaunchedEffect(page) {
        onFullscreenModeChanged(page != LearningPage.LIST)
    }

    DisposableEffect(Unit) {
        onDispose { onFullscreenModeChanged(false) }
    }

    Box(modifier = Modifier.fillMaxSize()) {
        when (page) {
            LearningPage.LIST -> {
                PatternListScreen(
                    state = listState,
                    syncState = syncState,
                    onBack = onBack,
                    bottomBar = bottomBar,
                    onRefresh = { viewModel.triggerManualSync() },
                    onSelectCategory = { viewModel.selectCategory(it) },
                    onSelectLevel = { viewModel.selectLevel(it) },
                    onPatternClick = { patternId ->
                        val target = listState.patterns.firstOrNull { it.id == patternId }
                        if (target?.locked == true) {
                            onRequireSubscription()
                        } else {
                            viewModel.selectPattern(patternId)
                            page = LearningPage.EXPLANATION
                        }
                    }
                )
            }

            LearningPage.EXPLANATION -> {
                BackHandler {
                    viewModel.clearSelectedPattern()
                    page = LearningPage.LIST
                }
                PatternExplanationScreen(
                    state = detailState,
                    onBack = {
                        viewModel.clearSelectedPattern()
                        page = LearningPage.LIST
                    },
                    onRetry = {
                        detailState.selectedPatternId?.let { viewModel.selectPattern(it) }
                    },
                    onNextPattern = { viewModel.selectNextPattern(context) },
                    onPreviousPattern = { viewModel.selectPreviousPattern() },
                    onFinishLastPattern = {
                        viewModel.markCurrentPatternCompleted(context)
                        viewModel.clearSelectedPattern()
                        page = LearningPage.LIST
                    }
                )
            }
        }

        CelebrationOverlay(
            event = celebration,
            onDismiss = { viewModel.dismissCelebration() }
        )
    }
}

// ------------------------------------
// SCREEN 1: PATTERN LIST
// ------------------------------------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PatternListScreen(
    state: PatternListUiState,
    syncState: OfflineSyncUiState = OfflineSyncUiState(),
    onBack: (() -> Unit)? = null,
    bottomBar: @Composable () -> Unit = {},
    onRefresh: () -> Unit,
    onSelectCategory: (String) -> Unit,
    onSelectLevel: (String) -> Unit,
    onPatternClick: (String) -> Unit
) {
    val cefrLevels = remember { listOf("ALL", "A1", "A2", "B1", "B2", "C1", "C2") }
    val categories = remember(state.patterns) {
        listOf("All") + state.patterns
            .map { it.categoryName.trim() }
            .filter { it.isNotBlank() && !it.equals("All", ignoreCase = true) }
            .distinct()
    }
    val filteredPatterns = remember(state.patterns, state.selectedCategory, state.selectedLevel) {
        state.patterns.filter { p ->
            val catOk = state.selectedCategory.equals("All", ignoreCase = true) ||
                p.categoryName.trim().equals(state.selectedCategory, ignoreCase = true)
            val lvlOk = state.selectedLevel.equals("ALL", ignoreCase = true) ||
                p.level.trim().equals(state.selectedLevel, ignoreCase = true)
            catOk && lvlOk
        }
    }
    val appBackground = patternAppBg()
    val brandBg = patternBrandBg()
    val accentGreen = patternAccent()
    val darkText = patternDarkText()
    val grayText = patternGrayText()

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = appBackground,
        bottomBar = bottomBar,
        topBar = {
            TopAppBar(
                title = {
                    Text(
                        "Spoken English",
                        fontWeight = FontWeight.Bold
                    )
                },
                navigationIcon = {
                    if (onBack != null) {
                        IconButton(
                            onClick = onBack,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("sentence_learning_back_button")
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Back"
                            )
                        }
                    }
                },
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        enabled = !state.isLoading,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("refresh_patterns_button")
                    ) {
                        Icon(
                            Icons.Default.Refresh,
                            contentDescription = "Refresh patterns"
                        )
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = appBackground
                )
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(padding)
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(brandBg)
                    .padding(16.dp)
            ) {
                Text(
                    "Spoken English Practice",
                    color = Color.White,
                    fontSize = 16.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    "প্রতিদিন অনুশীলন করুন",
                    color = Color.White.copy(alpha = 0.85f),
                    fontSize = 13.sp
                )
            }

            if (!syncState.isOnline || syncState.pendingCount > 0 || syncState.isSyncing) {
                OfflineSyncBanner(
                    syncState = syncState,
                    onSyncNow = onRefresh,
                    cachedHint = "Sentence patterns and examples are cached for offline study.",
                    modifier = Modifier.padding(horizontal = 16.dp, vertical = 10.dp)
                )
            }

            Text(
                "Sentence Patterns",
                modifier = Modifier.padding(
                    start = 20.dp,
                    top = 20.dp,
                    bottom = 4.dp
                ),
                fontSize = 23.sp,
                fontWeight = FontWeight.Bold,
                color = darkText
            )

            Text(
                "বাক্য গঠনের প্যাটার্ন (${filteredPatterns.size})",
                modifier = Modifier.padding(horizontal = 20.dp),
                color = grayText,
                fontSize = 14.sp
            )

            when {
                state.isLoading && state.patterns.isEmpty() -> {
                    Box(
                        modifier = Modifier.fillMaxSize(),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            CircularProgressIndicator(color = accentGreen)
                            Text("Loading patterns from database...", color = grayText)
                        }
                    }
                }

                state.errorMessage != null && state.patterns.isEmpty() -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                Icons.Default.ErrorOutline,
                                contentDescription = null,
                                tint = MaterialTheme.colorScheme.error,
                                modifier = Modifier.size(40.dp)
                            )
                            Text(
                                text = state.errorMessage,
                                color = darkText,
                                textAlign = TextAlign.Center
                            )
                            Button(
                                onClick = onRefresh,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = brandBg,
                                    contentColor = Color.White
                                ),
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("retry_patterns_button")
                            ) {
                                Text("Retry")
                            }
                        }
                    }
                }

                state.patterns.isEmpty() -> {
                    Box(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(12.dp)
                        ) {
                            Icon(
                                Icons.AutoMirrored.Filled.MenuBook,
                                contentDescription = null,
                                tint = grayText,
                                modifier = Modifier.size(44.dp)
                            )
                            Text(
                                text = "No patterns found in the database yet.",
                                fontSize = 16.sp,
                                fontWeight = FontWeight.SemiBold,
                                color = darkText,
                                textAlign = TextAlign.Center
                            )
                            Text(
                                text = "Ask your administrator to add patterns, then tap Refresh.",
                                color = grayText,
                                textAlign = TextAlign.Center
                            )
                            OutlinedButton(
                                onClick = onRefresh,
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("empty_refresh_patterns_button")
                            ) {
                                Text("Refresh")
                            }
                        }
                    }
                }

                else -> {
                    Column(modifier = Modifier.fillMaxSize()) {
                        if (state.isLoading) {
                            LinearProgressIndicator(
                                color = accentGreen,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(top = 8.dp)
                            )
                        }
                        if (state.errorMessage != null) {
                            Surface(
                                color = MaterialTheme.colorScheme.errorContainer,
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(horizontal = 16.dp, vertical = 8.dp)
                            ) {
                                Row(
                                    modifier = Modifier.padding(12.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Text(
                                        text = state.errorMessage,
                                        color = MaterialTheme.colorScheme.onErrorContainer,
                                        style = MaterialTheme.typography.bodySmall,
                                        modifier = Modifier.weight(1f)
                                    )
                                    OutlinedButton(onClick = onRefresh) {
                                        Text("Retry")
                                    }
                                }
                            }
                        }
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 4.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(cefrLevels, key = { it }) { lvl ->
                                val isSelected = lvl.equals(state.selectedLevel, ignoreCase = true)
                                FilterChip(
                                    selected = isSelected,
                                    onClick = { onSelectLevel(lvl) },
                                    label = { Text(if (lvl == "ALL") "All Levels" else lvl) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = accentGreen.copy(alpha = 0.20f),
                                        selectedLabelColor = accentGreen
                                    ),
                                    modifier = Modifier.testTag("pattern_level_chip_$lvl")
                                )
                            }
                        }
                        LazyRow(
                            contentPadding = PaddingValues(horizontal = 16.dp, vertical = 6.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            items(categories, key = { it }) { category ->
                                val isSelected = category.equals(state.selectedCategory, ignoreCase = true)
                                val count = if (category.equals("All", ignoreCase = true)) {
                                    state.patterns.size
                                } else {
                                    state.patterns.count {
                                        it.categoryName.trim().equals(category, ignoreCase = true)
                                    }
                                }
                                FilterChip(
                                    selected = isSelected,
                                    onClick = { onSelectCategory(category) },
                                    label = { Text("$category ($count)") },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = accentGreen.copy(alpha = 0.16f),
                                        selectedLabelColor = accentGreen
                                    ),
                                    modifier = Modifier.testTag("pattern_category_chip_$category")
                                )
                            }
                        }
                        val filterHint = when {
                            state.isReadOnlyMode ->
                                "Read-only filter active${state.profileLevel?.let { " (Profile CEFR: $it)" }.orEmpty()} · Won't mark patterns completed"
                            state.profileLevel != null ->
                                "Profile CEFR: ${state.profileLevel} · Switching level or category here is read-only"
                            else -> null
                        }
                        if (filterHint != null) {
                            Text(
                                text = filterHint,
                                color = if (state.isReadOnlyMode) accentGreen else grayText,
                                fontSize = 12.sp,
                                modifier = Modifier
                                    .padding(horizontal = 18.dp, vertical = 2.dp)
                                    .testTag("pattern_filter_mode_hint")
                            )
                        }
                        LazyColumn(
                            contentPadding = PaddingValues(
                                start = 16.dp,
                                end = 16.dp,
                                top = 6.dp,
                                bottom = 16.dp
                            ),
                            verticalArrangement = Arrangement.spacedBy(14.dp)
                        ) {
                            items(filteredPatterns, key = { it.id }) { pattern ->
                                PatternCard(
                                    pattern = pattern,
                                    onClick = { onPatternClick(pattern.id) }
                                )
                            }
                            if (filteredPatterns.isNotEmpty()) {
                                item(key = "patterns_list_ad_banner") {
                                    ReusableBannerAd(
                                        isOnline = syncState.isOnline,
                                        mode = BannerAdMode.AnchoredAdaptive,
                                        sponsoredLabel = "Sponsored",
                                        cardTestTag = "patterns_list_ad_card"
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
private fun PatternCard(
    pattern: PatternSummary,
    onClick: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val accentGreen = patternAccent()
    val cardBg = patternCardBg()
    val darkText = patternDarkText()
    val grayText = patternGrayText()

    Card(
        modifier = Modifier
            .fillMaxWidth()
            .minimumInteractiveComponentSize()
            .clickable(onClick = onClick)
            .testTag("pattern_card_${pattern.id}"),
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        colors = CardDefaults.cardColors(
            containerColor = cardBg
        ),
        elevation = CardDefaults.cardElevation(
            defaultElevation = if (isDark) 0.dp else 1.dp
        )
    ) {
        Column(
            modifier = Modifier.padding(18.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    pattern.title,
                    modifier = Modifier.weight(1f),
                    fontSize = 18.sp,
                    fontWeight = FontWeight.Bold,
                    color = darkText
                )

                Surface(
                    color = if (isDark) Color(0xFF132E3B) else Color(0xFFE0F2FE),
                    shape = RoundedCornerShape(20.dp),
                    modifier = Modifier.padding(start = 6.dp)
                ) {
                    Text(
                        pattern.level,
                        modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp),
                        color = if (isDark) Color(0xFF38BDF8) else Color(0xFF0369A1),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Bold
                    )
                }

                if (!pattern.categoryName.equals("All", ignoreCase = true)) {
                    Surface(
                        color = accentGreen.copy(alpha = 0.14f),
                        shape = RoundedCornerShape(20.dp),
                        modifier = Modifier.padding(start = 6.dp)
                    ) {
                        Text(
                            pattern.categoryName,
                            modifier = Modifier.padding(
                                horizontal = 10.dp,
                                vertical = 5.dp
                            ),
                            color = accentGreen,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                if (pattern.isPremium) {
                    Surface(
                        color = if (isDark) Color(0xFF3D2A0C) else Color(0xFFFFF2DE),
                        shape = RoundedCornerShape(20.dp),
                        modifier = Modifier.padding(start = 6.dp)
                    ) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(3.dp),
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 5.dp)
                        ) {
                            if (pattern.locked) {
                                Icon(
                                    imageVector = Icons.Filled.Lock,
                                    contentDescription = "Locked premium pattern",
                                    tint = if (isDark) Color(0xFFFBBF24) else Color(0xFFC17B20),
                                    modifier = Modifier.size(12.dp)
                                )
                            }
                            Text(
                                text = "Premium",
                                color = if (isDark) Color(0xFFFBBF24) else Color(0xFFC17B20),
                                fontSize = 12.sp,
                                fontWeight = FontWeight.Bold
                            )
                        }
                    }
                }
            }

            Spacer(Modifier.height(8.dp))

            Text(
                pattern.meaning,
                color = grayText,
                fontSize = 15.sp
            )

            Spacer(Modifier.height(14.dp))

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                Icon(
                    Icons.Default.Layers,
                    contentDescription = null,
                    tint = grayText,
                    modifier = Modifier.size(17.dp)
                )

                Text(
                    "  ${pattern.sentenceCount}টি Example",
                    color = grayText,
                    fontSize = 12.sp,
                    modifier = Modifier.weight(1f)
                )

                if (pattern.isCompleted) {
                    Icon(
                        imageVector = Icons.Default.CheckCircle,
                        contentDescription = "Done",
                        tint = accentGreen,
                        modifier = Modifier.size(17.dp)
                    )
                }
            }
        }
    }
}

// ------------------------------------
// SCREEN 2: PATTERN EXPLANATION
// ------------------------------------

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun PatternExplanationScreen(
    state: PatternDetailUiState,
    onBack: () -> Unit,
    onRetry: () -> Unit,
    onNextPattern: () -> Unit,
    onPreviousPattern: () -> Unit,
    onFinishLastPattern: () -> Unit
) {
    val context = LocalContext.current
    val audioPlayer = rememberPatternAudioPlayer(context)
    val wordLookup = com.example.core.ui.rememberSharedWordLookupController()
    val pattern = state.pattern
    val listState = rememberLazyListState()
    val isDark = LocalIsDarkTheme.current
    val appBackground = patternAppBg()
    val brandBg = patternBrandBg()
    val accentGreen = patternAccent()
    val cardBg = patternCardBg()
    val darkText = patternDarkText()
    val grayText = patternGrayText()

    LaunchedEffect(state.selectedPatternId) {
        listState.scrollToItem(0)
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = appBackground,
        topBar = {
            TopAppBar(
                title = { Text("Pattern Explanation") },
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("pattern_explanation_back_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back"
                        )
                    }
                },
                actions = {
                    if (state.isReadOnlyMode) {
                        Surface(
                            color = if (isDark) Color(0xFF3D2A0C) else Color(0xFFFEF3C7),
                            shape = RoundedCornerShape(16.dp),
                            border = BorderStroke(
                                1.dp,
                                if (isDark) Color(0xFFF59E0B).copy(alpha = 0.5f) else Color(0xFFF59E0B)
                            ),
                            modifier = Modifier
                                .padding(end = 12.dp)
                                .testTag("pattern_readonly_badge")
                        ) {
                            Text(
                                text = "Read-only",
                                color = if (isDark) Color(0xFFFCD34D) else Color(0xFF92400E),
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                            )
                        }
                    }
                },
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = appBackground
                )
            )
        }
    ) { padding ->
        when {
            state.isLoading -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentAlignment = Alignment.Center
                ) {
                    CircularProgressIndicator(color = accentGreen)
                }
            }

            state.errorMessage != null || pattern == null -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding)
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        Icon(
                            Icons.Default.ErrorOutline,
                            contentDescription = null,
                            tint = MaterialTheme.colorScheme.error,
                            modifier = Modifier.size(40.dp)
                        )
                        Text(
                            text = state.errorMessage ?: "Pattern not found.",
                            textAlign = TextAlign.Center,
                            color = darkText
                        )
                        Button(
                            onClick = onRetry,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = brandBg,
                                contentColor = Color.White
                            ),
                            modifier = Modifier.minimumInteractiveComponentSize()
                        ) {
                            Text("Retry")
                        }
                    }
                }
            }

            else -> {
                LazyColumn(
                    state = listState,
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(padding),
                    contentPadding = PaddingValues(18.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    item {
                        Card(
                            colors = CardDefaults.cardColors(containerColor = cardBg),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            shape = RoundedCornerShape(22.dp)
                        ) {
                            Column(
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .padding(22.dp),
                                horizontalAlignment = Alignment.CenterHorizontally
                            ) {
                                Icon(
                                    Icons.Default.Lightbulb,
                                    contentDescription = null,
                                    tint = accentGreen,
                                    modifier = Modifier.size(48.dp)
                                )

                                Spacer(Modifier.height(8.dp))

                                Surface(
                                    color = if (isDark) Color(0xFF132E3B) else Color(0xFFE0F2FE),
                                    shape = RoundedCornerShape(20.dp)
                                ) {
                                    Text(
                                        text = "Level ${pattern.level}",
                                        color = if (isDark) Color(0xFF38BDF8) else Color(0xFF0369A1),
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.Bold,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp)
                                    )
                                }

                                Spacer(Modifier.height(10.dp))

                                Row(
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.Center
                                ) {
                                    Text(
                                        pattern.title,
                                        fontSize = 24.sp,
                                        fontWeight = FontWeight.Bold,
                                        color = darkText,
                                        textAlign = TextAlign.Center,
                                        modifier = Modifier.weight(1f, fill = false)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    IconButton(
                                        onClick = { audioPlayer.play(pattern.title) },
                                        modifier = Modifier.minimumInteractiveComponentSize()
                                    ) {
                                        Icon(
                                            Icons.AutoMirrored.Filled.VolumeUp,
                                            contentDescription = "Listen to pattern title",
                                            tint = accentGreen
                                        )
                                    }
                                }

                                Spacer(Modifier.height(8.dp))

                                Text(
                                    pattern.meaning,
                                    fontSize = 19.sp,
                                    color = grayText,
                                    textAlign = TextAlign.Center
                                )

                                if (pattern.explanation.isNotBlank()) {
                                    Spacer(Modifier.height(16.dp))
                                    Text(
                                        pattern.explanation,
                                        fontSize = 16.sp,
                                        lineHeight = 27.sp,
                                        color = darkText,
                                        textAlign = TextAlign.Center
                                    )
                                }
                            }
                        }
                    }

                    item {
                        Text(
                            "Example Sentences (${pattern.examples.size})",
                            fontSize = 21.sp,
                            fontWeight = FontWeight.Bold,
                            color = darkText
                        )
                    }

                    if (pattern.examples.isEmpty()) {
                        item {
                            Text(
                                "No example sentences have been added for this pattern yet.",
                                color = grayText
                            )
                        }
                    } else {
                        itemsIndexed(pattern.examples, key = { idx, ex -> "${ex.id}_$idx" }) { index, example ->
                            ExampleSentenceCard(
                                index = index,
                                example = example,
                                onPlayEn = { audioPlayer.play(example.en) },
                                onWordClick = { token -> wordLookup.lookup(token) }
                            )
                        }
                    }

                    if (state.totalPatterns > 0) {
                        item {
                            PatternNavigationCard(
                                currentPosition = state.currentPosition,
                                totalPatterns = state.totalPatterns,
                                previousPattern = state.previousPattern,
                                nextPattern = state.nextPattern,
                                isReadOnlyMode = state.isReadOnlyMode,
                                onPreviousPattern = {
                                    audioPlayer.stopAll()
                                    onPreviousPattern()
                                },
                                onNextPattern = {
                                    audioPlayer.stopAll()
                                    onNextPattern()
                                },
                                onBackToList = {
                                    audioPlayer.stopAll()
                                    onFinishLastPattern()
                                }
                            )
                        }
                    }

                    item {
                        Text(
                            "মনে রাখুন: এই Pattern দিয়ে নিজের জীবনের বাক্য তৈরি করে অনুশীলন করুন।",
                            color = accentGreen,
                            fontSize = 14.sp,
                            lineHeight = 23.sp
                        )
                    }
                }
            }
        }
    }
    com.example.core.ui.SharedWordLookupSheetHost(controller = wordLookup)
}

@Composable
private fun ExampleSentenceCard(
    index: Int,
    example: PatternExample,
    onPlayEn: () -> Unit,
    onWordClick: (String) -> Unit
) {
    val accentGreen = patternAccent()
    val cardBg = patternCardBg()
    val darkText = patternDarkText()
    val grayText = patternGrayText()

    Card(
        colors = CardDefaults.cardColors(containerColor = cardBg),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        shape = RoundedCornerShape(16.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.padding(16.dp)) {
            Text(
                "Example ${index + 1}",
                color = accentGreen,
                fontSize = 12.sp,
                fontWeight = FontWeight.Bold
            )

            Spacer(Modifier.height(8.dp))

            Row(
                verticalAlignment = Alignment.CenterVertically,
                modifier = Modifier.fillMaxWidth()
            ) {
                com.example.feature.reading.ui.ClickableWordSentenceText(
                    text = example.en,
                    highlightedVocabWords = emptySet(),
                    style = MaterialTheme.typography.titleMedium.copy(
                        fontSize = 18.sp,
                        fontWeight = FontWeight.Bold,
                        color = darkText
                    ),
                    modifier = Modifier.weight(1f),
                    onWordTap = onWordClick
                )
                IconButton(
                    onClick = onPlayEn,
                    modifier = Modifier.minimumInteractiveComponentSize()
                ) {
                    Icon(
                        Icons.AutoMirrored.Filled.VolumeUp,
                        contentDescription = "Listen to English sentence",
                        tint = accentGreen
                    )
                }
            }

            Spacer(Modifier.height(4.dp))

            Text(
                example.bn,
                fontSize = 15.sp,
                color = grayText
            )
        }
    }
}

@Composable
private fun PatternNavigationCard(
    currentPosition: Int,
    totalPatterns: Int,
    previousPattern: PatternSummary?,
    nextPattern: PatternSummary?,
    isReadOnlyMode: Boolean = false,
    onPreviousPattern: () -> Unit,
    onNextPattern: () -> Unit,
    onBackToList: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val accentGreen = patternAccent()
    val brandBg = patternBrandBg()
    val cardBg = patternCardBg()
    val darkText = patternDarkText()
    val grayText = patternGrayText()

    Card(
        colors = CardDefaults.cardColors(containerColor = cardBg),
        border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
        shape = RoundedCornerShape(18.dp),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                Text(
                    text = when {
                        nextPattern != null && currentPosition > 0 ->
                            "UP NEXT · PATTERN ${currentPosition + 1} OF $totalPatterns"
                        currentPosition > 0 ->
                            "PATTERN $currentPosition OF $totalPatterns"
                        else -> "PATTERN NAVIGATION"
                    },
                    color = accentGreen,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Bold
                )
                Text(
                    text = nextPattern?.title ?: "You reached the last pattern in this list.",
                    color = darkText,
                    fontSize = 15.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (nextPattern != null && nextPattern.meaning.isNotBlank()) {
                    Text(
                        text = nextPattern.meaning,
                        color = grayText,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                if (isReadOnlyMode) {
                    Text(
                        text = "Reading by selected filter · Next Pattern won't mark as completed",
                        color = if (isDark) Color(0xFFFCD34D) else Color(0xFF92400E),
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier
                            .padding(top = 4.dp)
                            .testTag("pattern_nav_readonly_note")
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (previousPattern != null) {
                    OutlinedButton(
                        onClick = onPreviousPattern,
                        shape = RoundedCornerShape(14.dp),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp),
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .minimumInteractiveComponentSize()
                            .testTag("previous_pattern_button")
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "Previous",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }

                if (nextPattern != null) {
                    Button(
                        onClick = onNextPattern,
                        shape = RoundedCornerShape(14.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = brandBg,
                            contentColor = Color.White
                        ),
                        modifier = Modifier
                            .weight(1.25f)
                            .height(48.dp)
                            .minimumInteractiveComponentSize()
                            .testTag("next_pattern_button")
                    ) {
                        Text(
                            text = "Next Pattern",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.Bold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                        Spacer(Modifier.width(6.dp))
                        Icon(
                            imageVector = Icons.AutoMirrored.Filled.ArrowForward,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                } else {
                    OutlinedButton(
                        onClick = onBackToList,
                        shape = RoundedCornerShape(14.dp),
                        contentPadding = PaddingValues(horizontal = 14.dp, vertical = 8.dp),
                        modifier = Modifier
                            .weight(1.25f)
                            .height(48.dp)
                            .minimumInteractiveComponentSize()
                            .testTag("all_patterns_button")
                    ) {
                        Icon(
                            imageVector = Icons.Default.Layers,
                            contentDescription = null,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "All Patterns",
                            fontSize = 14.sp,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            softWrap = false,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                }
            }
        }
    }
}

private class PatternAudioController(val speech: SpeechHelper) {
    fun play(englishText: String?) {
        stopAudioOnly()
        if (!englishText.isNullOrBlank()) {
            speech.speak(englishText, null)
        }
    }

    fun stopAudioOnly() {
        speech.stopSpeaking()
    }

    fun stopAll() {
        stopAudioOnly()
        speech.cancelListening()
    }

    fun release() {
        stopAll()
        speech.release()
    }
}

@Composable
private fun rememberPatternAudioPlayer(context: android.content.Context): PatternAudioController {
    val controller = remember(context) { PatternAudioController(SpeechHelper(context)) }
    DisposableEffect(controller) {
        onDispose { controller.release() }
    }
    return controller
}
