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
    val errorMessage: String? = null
)

data class PatternDetailUiState(
    val selectedPatternId: String? = null,
    val isLoading: Boolean = false,
    val pattern: PatternDetail? = null,
    val errorMessage: String? = null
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

    fun loadPatterns(forceRefresh: Boolean = false) {
        viewModelScope.launch {
            _listState.update { it.copy(isLoading = it.patterns.isEmpty(), errorMessage = null) }
            repository.fetchPatterns(forceRefresh = forceRefresh)
                .onSuccess { items ->
                    _listState.update { current ->
                        val keepSelected = current.selectedCategory.equals("All", ignoreCase = true) ||
                            items.any { it.categoryName.trim().equals(current.selectedCategory, ignoreCase = true) }
                        current.copy(
                            isLoading = false,
                            patterns = items,
                            selectedCategory = if (keepSelected) current.selectedCategory else "All",
                            errorMessage = null
                        )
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

    fun selectCategory(category: String) {
        _listState.update {
            it.copy(selectedCategory = category.trim().ifBlank { "All" })
        }
    }

    fun selectPattern(patternId: String) {
        viewModelScope.launch {
            _detailState.update {
                PatternDetailUiState(
                    selectedPatternId = patternId,
                    isLoading = true,
                    pattern = null,
                    errorMessage = null
                )
            }
            repository.fetchPatternDetail(patternId)
                .onSuccess { detail ->
                    _detailState.update {
                        it.copy(
                            isLoading = false,
                            pattern = detail,
                            errorMessage = null
                        )
                    }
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

    fun clearSelectedPattern() {
        _detailState.value = PatternDetailUiState()
    }
}
