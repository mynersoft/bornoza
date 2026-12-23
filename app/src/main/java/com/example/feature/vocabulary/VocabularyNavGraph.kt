package com.example.feature.vocabulary

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.viewmodel.compose.viewModel
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.example.core.common.UiState
import com.example.core.ui.CelebrationOverlay
import com.example.core.ui.SharedWordLookupSheetHost
import com.example.core.ui.SystemBarsAppearance
import com.example.core.ui.rememberSharedWordLookupController
import com.example.data.repository.VocabularyRepository
import com.example.domain.model.VocabWord
import com.example.feature.admin.AdminApi
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import kotlinx.coroutines.launch

private object VocabRoutes {
    const val DASHBOARD = "vocab_dashboard"
    const val CATEGORIES = "vocab_categories"
    const val BROWSER = "vocab_browser"
    const val WORD_DETAIL = "vocab_word_detail"
    const val FLASHCARDS = "vocab_flashcards"
    const val QUIZ = "vocab_quiz"
    const val SENTENCE_BUILDING = "vocab_sentence_building"
    const val REVIEW = "vocab_review"
    const val PROGRESS = "vocab_progress"
    const val SETTINGS = "vocab_settings"
    const val FAVORITES = "vocab_favorites"
}

@Composable
fun VocabularyRoute(
    onBack: () -> Unit,
    bottomBar: @Composable () -> Unit = {},
    vm: VocabularyViewModel = viewModel()
) {
    val nav = rememberNavController()

    val dashboardState by vm.dashboardState.collectAsStateWithLifecycle()
    val categoriesState by vm.categoriesState.collectAsStateWithLifecycle()
    val wordsState by vm.wordsState.collectAsStateWithLifecycle()
    val dailyState by vm.dailyState.collectAsStateWithLifecycle()
    val deck by vm.wordDeck.collectAsStateWithLifecycle()
    val deckIndex by vm.currentDeckIndex.collectAsStateWithLifecycle()
    val reviewState by vm.reviewState.collectAsStateWithLifecycle()
    val selectedReviewTab by vm.selectedReviewTab.collectAsStateWithLifecycle()
    val quizState by vm.quizState.collectAsStateWithLifecycle()
    val sentenceState by vm.sentenceState.collectAsStateWithLifecycle()
    val progressState by vm.progressState.collectAsStateWithLifecycle()
    val settingsState by vm.settingsState.collectAsStateWithLifecycle()
    val favoritesState by vm.favoritesState.collectAsStateWithLifecycle()
    val feedback by vm.feedback.collectAsStateWithLifecycle()
    val celebration by vm.celebrationEvent.collectAsStateWithLifecycle()
    val syncState by vm.syncState.collectAsStateWithLifecycle()
    val effectiveVocabLevel by vm.effectiveVocabLevel.collectAsStateWithLifecycle()
    val tempCategoryId by vm.tempCategoryId.collectAsStateWithLifecycle()
    val deckSource by vm.deckSource.collectAsStateWithLifecycle()
    val isReadOnlyDeck by vm.isReadOnlyDeck.collectAsStateWithLifecycle()
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val wordLookup = rememberSharedWordLookupController()
    val vocabRepo = remember(context) { VocabularyRepository(context.applicationContext) }
    var isAdmin by remember { mutableStateOf(false) }
    var editingWord by remember { mutableStateOf<VocabWord?>(null) }
    var savingEdit by remember { mutableStateOf(false) }
    var editError by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(Unit) {
        vm.ensureCategoriesLoaded()
        isAdmin = runCatching { AdminApi.isAdmin() }.getOrDefault(false)
    }

    val autoPronounce = (settingsState as? UiState.Success)?.data?.autoPronounce ?: true
    val resolvedCategories = (categoriesState as? UiState.Success)?.data?.takeIf { it.isNotEmpty() }
        ?: (dashboardState as? UiState.Success)?.data?.categories.orEmpty()
    val profileVocabLevel = (settingsState as? UiState.Success)?.data?.preferredLevel?.takeIf { it.isNotBlank() }
        ?: (dashboardState as? UiState.Success)?.data?.preferredLevel?.takeIf { it.isNotBlank() }
        ?: "A1"
    val isDark = LocalIsDarkTheme.current

    CompositionLocalProvider(LocalVocabDarkTheme provides isDark) {
        Box(modifier = Modifier.fillMaxSize()) {
            NavHost(
                navController = nav,
                startDestination = VocabRoutes.DASHBOARD
            ) {
        composable(VocabRoutes.DASHBOARD) {
            VocabularyDashboardScreen(
                dashboardState = dashboardState,
                feedback = feedback,
                syncState = syncState,
                profileLevel = profileVocabLevel,
                activeLevel = effectiveVocabLevel,
                categories = resolvedCategories,
                onSelectTempLevel = { lvl -> vm.selectTempCefrLevel(lvl) },
                bottomBar = bottomBar,
                onBack = onBack,
                onRetry = { vm.loadDashboard() },
                onSyncNow = { vm.triggerManualSync() },
                onContinueLearning = {
                    vm.clearFeedback()
                    vm.ensureCategoriesLoaded()
                    vm.loadDailyWords(openDeck = true)
                    nav.navigate(VocabRoutes.WORD_DETAIL)
                },
                onStartReview = {
                    vm.clearFeedback()
                    vm.loadReviewTab("due")
                    nav.navigate(VocabRoutes.REVIEW)
                },
                onOpenFlashcards = {
                    vm.clearFeedback()
                    vm.ensureCategoriesLoaded()
                    vm.loadDailyWords(openDeck = true)
                    nav.navigate(VocabRoutes.FLASHCARDS)
                },
                onOpenQuiz = {
                    vm.clearFeedback()
                    nav.navigate(VocabRoutes.QUIZ)
                },
                onOpenSentenceBuilding = {
                    vm.clearFeedback()
                    vm.loadSentencePracticeWords()
                    nav.navigate(VocabRoutes.SENTENCE_BUILDING)
                },
                onOpenCategories = {
                    vm.loadCategories()
                    nav.navigate(VocabRoutes.CATEGORIES)
                },
                onOpenCategoryWords = { categoryId ->
                    nav.navigate("${VocabRoutes.BROWSER}?categoryId=$categoryId")
                },
                onOpenProgress = {
                    vm.loadProgressAnalytics()
                    nav.navigate(VocabRoutes.PROGRESS)
                },
                onOpenSettings = {
                    vm.clearFeedback()
                    vm.loadCategories()
                    vm.loadSettings()
                    nav.navigate(VocabRoutes.SETTINGS)
                },
                onOpenFavorites = {
                    vm.clearFeedback()
                    nav.navigate(VocabRoutes.FAVORITES)
                },
                onOpenSearch = {
                    vm.clearFeedback()
                    nav.navigate("${VocabRoutes.BROWSER}?categoryId=")
                }
            )
        }

        composable(VocabRoutes.CATEGORIES) {
            CategoriesScreen(
                categoriesState = categoriesState,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadCategories() },
                onSelectCategory = { catId ->
                    nav.navigate("${VocabRoutes.BROWSER}?categoryId=$catId")
                }
            )
        }

        composable(
            route = "${VocabRoutes.BROWSER}?categoryId={categoryId}",
            arguments = listOf(
                navArgument("categoryId") {
                    type = NavType.StringType
                    defaultValue = ""
                }
            )
        ) { entry ->
            val catId = entry.arguments?.getString("categoryId").orEmpty()
            WordBrowserScreen(
                title = "Browse Vocabulary",
                wordsState = wordsState,
                initialCategoryId = catId,
                onBack = { nav.popBackStack() },
                onLoadWords = { page, level, categoryId, search ->
                    vm.loadWords(page = page, level = level, categoryId = categoryId, search = search)
                },
                onOpenDeck = { words, idx ->
                    vm.clearFeedback()
                    vm.setDeckWords(words, idx, VocabDeckSource.CUSTOM_BROWSER)
                    nav.navigate(VocabRoutes.WORD_DETAIL)
                }
            )
        }

        composable(VocabRoutes.WORD_DETAIL) {
            WordDetailDeckScreen(
                dailyState = dailyState,
                deck = deck,
                currentIndex = deckIndex,
                autoPronounce = autoPronounce,
                feedback = feedback,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadDailyWords(openDeck = true) },
                onMove = { delta -> vm.moveDeck(delta) },
                onToggleBookmark = { id -> vm.toggleBookmark(id) },
                onKnowWord = { id, knows -> vm.markWordLearned(id, knows) },
                onWordShown = { id -> vm.refreshDeckWord(id) },
                readOnlyMode = isReadOnlyDeck,
                isAdmin = isAdmin,
                onEditWord = { w ->
                    editError = null
                    editingWord = w
                },
                onWordClick = { token -> wordLookup.lookup(token) }
            )
        }

        composable(VocabRoutes.FLASHCARDS) {
            FlashcardsScreen(
                dailyState = dailyState,
                deck = deck,
                currentIndex = deckIndex,
                feedback = feedback,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadDailyWords(openDeck = true) },
                onMove = { delta -> vm.moveDeck(delta) },
                onKnowWord = { id, knows -> vm.markWordLearned(id, knows) },
                onToggleBookmark = { id -> vm.toggleBookmark(id) },
                onWordShown = { id -> vm.refreshDeckWord(id) },
                activeLevel = effectiveVocabLevel,
                categories = resolvedCategories,
                activeCategoryId = tempCategoryId,
                onSelectTempLevel = { lvl -> vm.selectTempCefrLevel(lvl, reloadDeck = true) },
                onSelectCategory = { catId -> vm.selectTempCategory(catId, reloadDeck = true) }
            )
        }

        composable(VocabRoutes.QUIZ) {
            VocabQuizScreen(
                quizState = quizState,
                onBack = { nav.popBackStack() },
                onStartQuiz = { type, count ->
                    vm.startQuiz(
                        quizType = type,
                        count = count,
                        level = effectiveVocabLevel,
                        categoryId = tempCategoryId
                    )
                },
                onSelectAnswer = { vid, opt -> vm.selectQuizAnswer(vid, opt) },
                onPairMatching = { vid, meaning -> vm.pairMatchingWord(vid, meaning) },
                onMoveQuestion = { delta -> vm.moveQuizQuestion(delta) },
                onSubmitQuiz = { vm.submitCurrentQuiz() }
            )
        }

        composable(VocabRoutes.SENTENCE_BUILDING) {
            VocabSentenceBuildingScreen(
                state = sentenceState,
                onBack = { nav.popBackStack() },
                onRetryLoad = { vm.loadSentencePracticeWords() },
                onMoveWord = { delta -> vm.moveSentenceWord(delta) },
                onCheckSentence = { vid, sentence -> vm.checkSentence(vid, sentence) }
            )
        }

        composable(VocabRoutes.REVIEW) {
            VocabReviewScreen(
                selectedTab = selectedReviewTab,
                reviewState = reviewState,
                feedback = feedback,
                onBack = { nav.popBackStack() },
                onSelectTab = { tab -> vm.loadReviewTab(tab) },
                onSubmitReview = { vid, q -> vm.submitWordReview(vid, q) }
            )
        }

        composable(VocabRoutes.PROGRESS) {
            VocabProgressAnalyticsScreen(
                progressState = progressState,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadProgressAnalytics() }
            )
        }

        composable(VocabRoutes.SETTINGS) {
            VocabSettingsScreen(
                settingsState = settingsState,
                categoriesState = categoriesState,
                feedback = feedback,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadSettings() },
                onSave = { settings -> vm.saveSettings(settings) }
            )
        }

        composable(VocabRoutes.FAVORITES) {
            VocabFavoritesScreen(
                favoritesState = favoritesState,
                onBack = { nav.popBackStack() },
                onRetry = { vm.loadFavorites() },
                onOpenDeck = { words, idx ->
                    vm.clearFeedback()
                    vm.setDeckWords(words, idx, VocabDeckSource.CUSTOM_BROWSER)
                    nav.navigate(VocabRoutes.WORD_DETAIL)
                },
                onToggleBookmark = { id -> vm.toggleBookmark(id) },
                feedback = feedback,
                onRemoveBookmark = { id -> vm.removeBookmark(id) }
            )
        }
                }
                CelebrationOverlay(
                    event = celebration,
                    onDismiss = { vm.dismissCelebration() }
                )
            }
        }

    editingWord?.let { target ->
        AdminWordFormDialog(
            initial = target,
            categories = resolvedCategories,
            saving = savingEdit,
            errorMessage = editError,
            onDismiss = {
                if (!savingEdit) {
                    editingWord = null
                    editError = null
                }
            },
            onSave = { updated ->
                savingEdit = true
                editError = null
                scope.launch {
                    vocabRepo.adminSaveWord(updated.copy(id = target.id))
                        .onSuccess {
                            savingEdit = false
                            editingWord = null
                            vm.refreshDeckWord(target.id)
                        }
                        .onFailure { err ->
                            savingEdit = false
                            editError = err.message ?: "Failed to update word."
                        }
                }
            }
        )
    }

    SharedWordLookupSheetHost(controller = wordLookup)
}
