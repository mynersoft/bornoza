package com.example.feature.dailyplan

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.PlacementAnswerInputDto
import com.example.core.network.api.PlacementStateDto
import com.example.core.network.api.PlacementSubmitResponseDto
import com.example.core.ui.SimpleTtsPlayer
import com.example.data.repository.DailyPlanRepository
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

const val GOAL_DURATION_SECONDS = 600

data class DailyPlanUiState(
    val plan: DailyPlanDto? = null,
    val placement: PlacementStateDto? = null,
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val savingStrandId: String? = null,
    val error: String? = null,
    val bannerMessage: String? = null,
    val bannerIsError: Boolean = false,
    val activeStrand: String = "strand1", // "strand1" = Vocabulary Revision, "strand2" = Pattern Revision
    // Live 10-min Goal session countdown
    val goalRemainingSeconds: Int = GOAL_DURATION_SECONDS,
    val isGoalTimerRunning: Boolean = false,
    // Vocabulary Revision state
    val activeVocabIndex: Int = 0,
    val recallInputs: Map<String, String> = emptyMap(),
    val revealedWordIds: Set<String> = emptySet(),
    val revisedWordIds: Set<String> = emptySet(),
    // Pattern Revision state
    val activePatternIndex: Int = 0,
    val practicedPatternIds: Set<String> = emptySet(),
    // Placement check dialog
    val showPlacementDialog: Boolean = false,
    val placementAnswers: Map<String, String> = emptyMap(),
    val isSubmittingPlacement: Boolean = false,
    val placementResult: PlacementSubmitResponseDto? = null,
    val placementError: String? = null
)

class DailyPlanViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = DailyPlanRepository(application)
    private val ttsPlayer = SimpleTtsPlayer(application)
    private var timerJob: Job? = null

    private val _uiState = MutableStateFlow(DailyPlanUiState())
    val uiState: StateFlow<DailyPlanUiState> = _uiState.asStateFlow()

    init {
        val cachedPlan = repository.getCachedDailyPlan()
        val cachedPlacement = repository.getCachedPlacement()
        if (cachedPlan != null || cachedPlacement != null) {
            _uiState.update {
                it.copy(
                    plan = cachedPlan ?: it.plan,
                    placement = cachedPlacement ?: it.placement,
                    isLoading = false
                )
            }
        }
    }

    fun refresh(silent: Boolean = false) {
        viewModelScope.launch {
            _uiState.update {
                it.copy(
                    isLoading = !silent && it.plan == null,
                    isRefreshing = silent && it.plan != null,
                    error = if (silent) it.error else null
                )
            }
            val planResult = repository.fetchDailyPlan()
            val placementResult = repository.fetchPlacement()

            _uiState.update { current ->
                val nextPlan = planResult.getOrNull() ?: current.plan
                val vocabSize = nextPlan?.strand1?.words?.size ?: 0
                val patternSize = (nextPlan?.revisionPatterns?.takeIf { it.isNotEmpty() }
                    ?: listOfNotNull(nextPlan?.strand1?.pattern)).size

                current.copy(
                    plan = nextPlan,
                    placement = placementResult.getOrNull() ?: current.placement,
                    activeVocabIndex = if (vocabSize > 0) current.activeVocabIndex.coerceIn(0, vocabSize - 1) else 0,
                    activePatternIndex = if (patternSize > 0) current.activePatternIndex.coerceIn(0, patternSize - 1) else 0,
                    isLoading = false,
                    isRefreshing = false,
                    error = if (current.plan == null && planResult.isFailure && !silent) {
                        planResult.exceptionOrNull()?.message
                    } else null
                )
            }
        }
    }

    fun selectStrand(strandId: String) {
        stopPlayback()
        _uiState.update { it.copy(activeStrand = strandId) }
    }

    fun clearBanner() {
        _uiState.update { it.copy(bannerMessage = null, bannerIsError = false) }
    }

    // ---- 10-Min Goal Session Timer ----
    fun toggleGoalTimer() {
        if (_uiState.value.isGoalTimerRunning) {
            pauseGoalTimer()
        } else {
            startGoalTimer()
        }
    }

    private fun startGoalTimer() {
        timerJob?.cancel()
        if (_uiState.value.goalRemainingSeconds <= 0) {
            _uiState.update { it.copy(goalRemainingSeconds = GOAL_DURATION_SECONDS) }
        }
        _uiState.update { it.copy(isGoalTimerRunning = true) }
        timerJob = viewModelScope.launch {
            while (isActive && _uiState.value.goalRemainingSeconds > 0) {
                delay(1000L)
                _uiState.update { state ->
                    val nextRemaining = (state.goalRemainingSeconds - 1).coerceAtLeast(0)
                    state.copy(
                        goalRemainingSeconds = nextRemaining,
                        isGoalTimerRunning = nextRemaining > 0
                    )
                }
            }
        }
    }

    private fun pauseGoalTimer() {
        timerJob?.cancel()
        timerJob = null
        _uiState.update { it.copy(isGoalTimerRunning = false) }
    }

    fun resetGoalTimer() {
        pauseGoalTimer()
        _uiState.update { it.copy(goalRemainingSeconds = GOAL_DURATION_SECONDS) }
    }

    // ---- Part 1: Vocabulary Revision Deck ----
    fun selectVocabIndex(index: Int) {
        val total = _uiState.value.plan?.strand1?.words?.size ?: 0
        if (total <= 0) return
        _uiState.update { it.copy(activeVocabIndex = index.coerceIn(0, total - 1)) }
    }

    fun updateRecallInput(wordId: String, text: String) {
        _uiState.update { it.copy(recallInputs = it.recallInputs + (wordId to text)) }
    }

    fun toggleWordRevealed(wordId: String) {
        _uiState.update { state ->
            val next = if (wordId in state.revealedWordIds) {
                state.revealedWordIds - wordId
            } else {
                state.revealedWordIds + wordId
            }
            state.copy(revealedWordIds = next)
        }
    }

    fun revealWord(wordId: String) {
        _uiState.update { state ->
            state.copy(revealedWordIds = state.revealedWordIds + wordId)
        }
    }

    fun markWordRevisedAndNext(wordId: String, totalCount: Int) {
        _uiState.update { state ->
            val nextIndex = if (totalCount > 0 && state.activeVocabIndex + 1 < totalCount) {
                state.activeVocabIndex + 1
            } else {
                state.activeVocabIndex
            }
            state.copy(
                revisedWordIds = state.revisedWordIds + wordId,
                revealedWordIds = state.revealedWordIds + wordId,
                activeVocabIndex = nextIndex
            )
        }
    }

    // ---- Part 2: Pattern Revision Deck ----
    fun selectPatternIndex(index: Int) {
        val patterns = _uiState.value.plan?.let { p ->
            p.revisionPatterns.ifEmpty { listOfNotNull(p.strand1.pattern) }
        }.orEmpty()
        if (patterns.isEmpty()) return
        _uiState.update { it.copy(activePatternIndex = index.coerceIn(0, patterns.lastIndex)) }
    }

    fun markPatternPracticedAndNext(patternId: String, totalCount: Int) {
        _uiState.update { state ->
            val nextIndex = if (totalCount > 0 && state.activePatternIndex + 1 < totalCount) {
                state.activePatternIndex + 1
            } else {
                state.activePatternIndex
            }
            state.copy(
                practicedPatternIds = state.practicedPatternIds + patternId,
                activePatternIndex = nextIndex
            )
        }
    }

    // ---- TTS Audio ----
    fun speakText(text: String, rate: Float = 1.0f) {
        if (text.isBlank()) return
        stopPlayback()
        ttsPlayer.speak(text, rate = rate)
    }

    fun stopPlayback() {
        ttsPlayer.stop()
    }

    // ---- Complete Revision Block ----
    fun completeStrand(strandId: String, minutesAdded: Int = 5) {
        if (_uiState.value.savingStrandId != null) return
        viewModelScope.launch {
            _uiState.update { it.copy(savingStrandId = strandId, bannerMessage = null) }
            repository.completeStrand(
                strandId = strandId,
                minutesAdded = minutesAdded
            ).onSuccess { res ->
                _uiState.update { state ->
                    val nextPlan = state.plan?.let { p ->
                        val prevRoutines = p.todayProgress.totalRoutinesCompleted
                        val goalDone = listOf("strand1", "strand2").count { it in res.completedStrands }
                        p.copy(
                            todayProgress = p.todayProgress.copy(
                                completedStrands = res.completedStrands,
                                completedCount = goalDone,
                                totalStrands = 2,
                                percentComplete = (goalDone * 100) / 2,
                                totalRoutinesCompleted = if (res.routineJustCompleted) prevRoutines + 1 else prevRoutines
                            )
                        )
                    }
                    state.copy(
                        plan = nextPlan,
                        savingStrandId = null,
                        activeStrand = if (strandId == "strand1") "strand2" else state.activeStrand,
                        bannerMessage = if (res.routineJustCompleted) {
                            "Amazing! Today's 10 min Goal is complete!"
                        } else if (strandId == "strand1") {
                            "Vocabulary Revision saved (5/10 min). Up next: Pattern Revision!"
                        } else {
                            "Pattern Revision saved (${res.completedCount}/2 done today)."
                        },
                        bannerIsError = false
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        savingStrandId = null,
                        bannerMessage = err.message,
                        bannerIsError = true
                    )
                }
            }
        }
    }

    // ---- Placement Level Check ----
    fun openPlacementDialog() {
        _uiState.update {
            it.copy(
                showPlacementDialog = true,
                placementResult = null,
                placementError = null
            )
        }
        if (_uiState.value.placement == null) {
            refresh(silent = true)
        }
    }

    fun closePlacementDialog() {
        _uiState.update { it.copy(showPlacementDialog = false) }
    }

    fun selectPlacementAnswer(questionId: String, optionId: String) {
        _uiState.update {
            it.copy(
                placementAnswers = it.placementAnswers + (questionId to optionId),
                placementError = null
            )
        }
    }

    fun submitPlacement() {
        val questions = _uiState.value.placement?.questions.orEmpty()
        val answersMap = _uiState.value.placementAnswers
        if (questions.isNotEmpty() && answersMap.size < questions.size) {
            _uiState.update {
                it.copy(placementError = "Please answer all ${questions.size} quick questions first.")
            }
            return
        }
        if (_uiState.value.isSubmittingPlacement) return

        viewModelScope.launch {
            _uiState.update { it.copy(isSubmittingPlacement = true, placementError = null) }
            val inputs = answersMap.entries.map { (qId, optId) ->
                PlacementAnswerInputDto(questionId = qId, selectedId = optId)
            }
            repository.submitPlacement(inputs)
                .onSuccess { res ->
                    _uiState.update {
                        it.copy(
                            isSubmittingPlacement = false,
                            placementResult = res,
                            placementError = null
                        )
                    }
                    refresh(silent = true)
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            isSubmittingPlacement = false,
                            placementError = err.message
                        )
                    }
                }
        }
    }

    override fun onCleared() {
        super.onCleared()
        timerJob?.cancel()
        ttsPlayer.shutdown()
    }
}
