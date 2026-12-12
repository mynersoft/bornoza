package com.example.feature.pattern

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.ui.CelebrationEvent
import com.example.core.ui.CelebrationRules
import com.example.core.ui.DailyGoalCelebrationTracker
import com.example.data.local.OfflineCoreProvider
import com.example.data.repository.PatternDetail
import com.example.data.repository.PatternRepository
import com.example.data.repository.PatternSummary
import com.example.data.repository.StudentDashboardRepository
import com.example.data.sync.OfflineSyncUiState
import com.google.firebase.Firebase
import com.google.firebase.auth.auth
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class PatternListUiState(
    val isLoading: Boolean = true,
    val patterns: List<PatternSummary> = emptyList(),
    val selectedCategory: String = "All",
    val selectedLevel: String = "ALL",
    val errorMessage: String? = null
)

data class PatternDetailUiState(
    val selectedPatternId: String? = null,
    val isLoading: Boolean = false,
    val pattern: PatternDetail? = null,
    val errorMessage: String? = null,
    val previousPattern: PatternSummary? = null,
    val nextPattern: PatternSummary? = null,
    val currentPosition: Int = 0,
    val totalPatterns: Int = 0
)

class PatternViewModel(
    private val repository: PatternRepository = PatternRepository(OfflineCoreProvider.getAppContext())
) : ViewModel() {

    constructor() : this(PatternRepository(OfflineCoreProvider.getAppContext()))

    private val _listState = MutableStateFlow(PatternListUiState())
    val listState: StateFlow<PatternListUiState> = _listState.asStateFlow()

    private val _detailState = MutableStateFlow(PatternDetailUiState())
    val detailState: StateFlow<PatternDetailUiState> = _detailState.asStateFlow()

    private val _celebrationEvent = MutableStateFlow<CelebrationEvent?>(null)
    val celebrationEvent: StateFlow<CelebrationEvent?> = _celebrationEvent.asStateFlow()

    private fun currentUid(): String =
        runCatching { Firebase.auth.currentUser?.uid?.takeIf { it.isNotBlank() } }.getOrNull() ?: "default"

    private val syncManager = OfflineCoreProvider.entryPointOrNull()?.offlineSyncManager()

    val syncState: StateFlow<OfflineSyncUiState> =
        (syncManager?.observeSyncUiState(currentUid()) ?: MutableStateFlow(OfflineSyncUiState()))
            .stateIn(viewModelScope, SharingStarted.WhileSubscribed(5_000L), OfflineSyncUiState())

    init {
        loadPatterns()
    }

    fun triggerManualSync() {
        syncManager?.triggerPendingSyncNow()
        syncManager?.triggerImmediateSync()
        loadPatterns(forceRefresh = true)
    }

    fun dismissCelebration() {
        _celebrationEvent.value = null
    }

    fun onPatternPracticeCompleted(context: Context, pattern: PatternDetail) {
        _listState.update { state ->
            state.copy(
                patterns = state.patterns.map { item ->
                    if (item.id == pattern.id) item.copy(isCompleted = true) else item
                }
            )
        }
        _detailState.update { state ->
            if (state.pattern?.id == pattern.id) {
                state.copy(pattern = state.pattern.copy(isCompleted = true))
            } else state
        }
        viewModelScope.launch {
            repository.markPatternCompleted(pattern.id, completed = true)
            StudentDashboardRepository(context.applicationContext).recordPatternPractice(pattern.id)
        }
        val alreadyCelebratedDailyGoal = DailyGoalCelebrationTracker.hasCelebratedPatternGoalToday(context)
        if (!alreadyCelebratedDailyGoal) {
            DailyGoalCelebrationTracker.markPatternGoalCelebratedToday(context)
        }
        _celebrationEvent.value = CelebrationRules.resolvePatternCompletionCelebration(
            patternTitle = pattern.title,
            alreadyCelebratedDailyGoalToday = alreadyCelebratedDailyGoal
        )
    }

    private data class PatternNavInfo(
        val previous: PatternSummary? = null,
        val next: PatternSummary? = null,
        val position: Int = 0,
        val total: Int = 0
    )

    private fun resolveNavigation(patternId: String): PatternNavInfo {
        val sequence = activePatternSequence(
            patterns = _listState.value.patterns,
            selectedCategory = _listState.value.selectedCategory,
            selectedLevel = _listState.value.selectedLevel
        )
        val index = sequence.indexOfFirst { it.id == patternId }
        if (index < 0) {
            return PatternNavInfo(total = sequence.size)
        }
        return PatternNavInfo(
            previous = if (index > 0) sequence[index - 1] else null,
            next = if (index < sequence.lastIndex) sequence[index + 1] else null,
            position = index + 1,
            total = sequence.size
        )
    }

    fun loadPatterns(forceRefresh: Boolean = false) {
        viewModelScope.launch {
            _listState.update { it.copy(isLoading = it.patterns.isEmpty(), errorMessage = null) }
            repository.fetchPatterns(forceRefresh = forceRefresh)
                .onSuccess { items ->
                    _listState.update {
                        it.copy(
                            isLoading = false,
                            patterns = items,
                            errorMessage = null
                        )
                    }
                    val currentId = _detailState.value.selectedPatternId
                    if (!currentId.isNullOrBlank()) {
                        val nav = resolveNavigation(currentId)
                        _detailState.update {
                            it.copy(
                                previousPattern = nav.previous,
                                nextPattern = nav.next,
                                currentPosition = nav.position,
                                totalPatterns = nav.total
                            )
                        }
                    }
                }
                .onFailure { err ->
                    _listState.update {
                        if (it.patterns.isNotEmpty()) {
                            it.copy(isLoading = false, errorMessage = null)
                        } else {
                            it.copy(
                                isLoading = false,
                                errorMessage = err.message ?: "Failed to load patterns from database."
                            )
                        }
                    }
                }
        }
    }

    private fun prefetchAdjacentPatterns(nav: PatternNavInfo) {
        listOfNotNull(nav.next?.id, nav.previous?.id).forEach { targetId ->
            if (repository.getImmediateCachedDetail(targetId) == null) {
                viewModelScope.launch {
                    repository.fetchPatternDetail(targetId)
                }
            }
        }
    }

    private fun markPatternDoneInternal(
        context: Context?,
        patternId: String,
        patternTitle: String
    ) {
        if (patternId.isBlank()) return
        val wasAlreadyCompleted = _listState.value.patterns
            .firstOrNull { it.id == patternId }?.isCompleted == true ||
            (_detailState.value.pattern?.id == patternId && _detailState.value.pattern?.isCompleted == true)

        _listState.update { state ->
            state.copy(
                patterns = state.patterns.map { item ->
                    if (item.id == patternId) item.copy(isCompleted = true) else item
                }
            )
        }
        _detailState.update { state ->
            if (state.pattern?.id == patternId) {
                state.copy(pattern = state.pattern.copy(isCompleted = true))
            } else state
        }
        viewModelScope.launch {
            repository.markPatternCompleted(patternId, completed = true)
            if (context != null) {
                StudentDashboardRepository(context.applicationContext).recordPatternPractice(patternId)
            }
        }
        if (context != null && !wasAlreadyCompleted) {
            val alreadyCelebratedDailyGoal = DailyGoalCelebrationTracker.hasCelebratedPatternGoalToday(context)
            if (!alreadyCelebratedDailyGoal) {
                DailyGoalCelebrationTracker.markPatternGoalCelebratedToday(context)
                _celebrationEvent.value = CelebrationRules.resolvePatternCompletionCelebration(
                    patternTitle = patternTitle,
                    alreadyCelebratedDailyGoalToday = false
                )
            }
        }
    }

    fun selectPattern(patternId: String) {
        val nav = resolveNavigation(patternId)
        val immediate = repository.getImmediateCachedDetail(patternId)
        if (immediate != null) {
            _detailState.value = PatternDetailUiState(
                selectedPatternId = patternId,
                isLoading = false,
                pattern = immediate,
                errorMessage = null,
                previousPattern = nav.previous,
                nextPattern = nav.next,
                currentPosition = nav.position,
                totalPatterns = nav.total
            )
            prefetchAdjacentPatterns(nav)
            return
        }

        viewModelScope.launch {
            _detailState.update {
                PatternDetailUiState(
                    selectedPatternId = patternId,
                    isLoading = true,
                    pattern = null,
                    errorMessage = null,
                    previousPattern = nav.previous,
                    nextPattern = nav.next,
                    currentPosition = nav.position,
                    totalPatterns = nav.total
                )
            }
            repository.fetchPatternDetail(patternId)
                .onSuccess { detail ->
                    val refreshedNav = resolveNavigation(patternId)
                    _detailState.update {
                        it.copy(
                            isLoading = false,
                            pattern = detail,
                            errorMessage = null,
                            previousPattern = refreshedNav.previous,
                            nextPattern = refreshedNav.next,
                            currentPosition = refreshedNav.position,
                            totalPatterns = refreshedNav.total
                        )
                    }
                    prefetchAdjacentPatterns(refreshedNav)
                }
                .onFailure { err ->
                    _detailState.update {
                        it.copy(
                            isLoading = false,
                            errorMessage = err.message ?: "Failed to load pattern details."
                        )
                    }
                }
        }
    }

    fun selectNextPattern(context: Context? = null): Boolean {
        val currentState = _detailState.value
        val next = currentState.nextPattern ?: return false
        val currentId = currentState.selectedPatternId ?: currentState.pattern?.id.orEmpty()
        val currentTitle = currentState.pattern?.title
            ?: _listState.value.patterns.firstOrNull { it.id == currentId }?.title.orEmpty()
        if (currentId.isNotBlank()) {
            markPatternDoneInternal(context, currentId, currentTitle)
        }
        selectPattern(next.id)
        return true
    }

    fun markCurrentPatternCompleted(context: Context? = null) {
        val currentState = _detailState.value
        val currentId = currentState.selectedPatternId ?: currentState.pattern?.id.orEmpty()
        val currentTitle = currentState.pattern?.title
            ?: _listState.value.patterns.firstOrNull { it.id == currentId }?.title.orEmpty()
        if (currentId.isNotBlank()) {
            markPatternDoneInternal(context, currentId, currentTitle)
        }
    }

    fun selectPreviousPattern(): Boolean {
        val previous = _detailState.value.previousPattern ?: return false
        selectPattern(previous.id)
        return true
    }

    fun selectCategory(category: String) {
        _listState.update { it.copy(selectedCategory = category.trim().ifBlank { "All" }) }
    }

    fun selectLevel(level: String) {
        val normalized = level.trim().uppercase()
        _listState.update {
            it.copy(selectedLevel = if (normalized in setOf("A1", "A2", "B1", "B2", "C1", "C2")) normalized else "ALL")
        }
    }

    fun clearSelectedPattern() {
        _detailState.value = PatternDetailUiState()
    }

    companion object {
        internal fun activePatternSequence(
            patterns: List<PatternSummary>,
            selectedCategory: String,
            selectedLevel: String = "ALL"
        ): List<PatternSummary> {
            val filtered = patterns.filter { item ->
                val catMatches = selectedCategory.equals("All", ignoreCase = true) ||
                    item.categoryName.trim().equals(selectedCategory, ignoreCase = true)
                val lvlMatches = selectedLevel.equals("ALL", ignoreCase = true) ||
                    item.level.trim().equals(selectedLevel, ignoreCase = true)
                catMatches && lvlMatches
            }
            return filtered.ifEmpty { patterns }
        }
    }
}
