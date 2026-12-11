package com.example.feature.dailyplan

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.PlacementAnswerInputDto
import com.example.core.network.api.PlacementStateDto
import com.example.core.network.api.PlacementSubmitResponseDto
import com.example.core.network.api.PlanSentenceDto
import com.example.core.ui.SimpleTtsPlayer
import com.example.data.repository.DailyPlanRepository
import kotlin.math.max
import kotlin.math.roundToInt
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class DictationEvaluation(
    val expectedWords: Int,
    val matchedWords: Int,
    val accuracyPercent: Int,
    val passed: Boolean
)

data class DailyPlanUiState(
    val plan: DailyPlanDto? = null,
    val placement: PlacementStateDto? = null,
    val isLoading: Boolean = false,
    val isRefreshing: Boolean = false,
    val savingStrandId: String? = null,
    val error: String? = null,
    val bannerMessage: String? = null,
    val bannerIsError: Boolean = false,
    val activeStrand: String = "strand1",
    // Strand 1 state
    val recallInputs: Map<String, String> = emptyMap(),
    val revealedWordIds: Set<String> = emptySet(),
    val revealedMistakeIds: Set<String> = emptySet(),
    val reviewingMistakeId: String? = null,
    // Strand 2 audio & dictation state
    val toggledBanglaSentenceIds: Set<String> = emptySet(),
    val isPlayingAudio: Boolean = false,
    val activeAudioSentenceIndex: Int = -1,
    val dictationInput: String = "",
    val dictationEvaluation: DictationEvaluation? = null,
    // Strand 3 shadowing & 4/3/2 sprint timer
    val shadowRate: Float = 1.0f,
    val sprintRoundSeconds: Int = 60,
    val sprintRemainingSeconds: Int = 60,
    val sprintElapsedSeconds: Int = 0,
    val isSprintRunning: Boolean = false,
    val retellText: String = "",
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
    private var sprintJob: Job? = null
    private var audioPlayToken: Int = 0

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
                current.copy(
                    plan = planResult.getOrNull() ?: current.plan,
                    placement = placementResult.getOrNull() ?: current.placement,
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

    // ---- Strand 1: Recall & Mistakes ----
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

    fun toggleMistakeRevealed(mistakeId: String) {
        _uiState.update { state ->
            val next = if (mistakeId in state.revealedMistakeIds) {
                state.revealedMistakeIds - mistakeId
            } else {
                state.revealedMistakeIds + mistakeId
            }
            state.copy(revealedMistakeIds = next)
        }
    }

    fun speakText(text: String, rate: Float = 1.0f) {
        stopPlayback()
        ttsPlayer.speak(text, rate = rate)
    }

    fun reviewSpeakingMistake(mistakeId: String, wasCorrect: Boolean) {
        if (_uiState.value.reviewingMistakeId != null) return
        viewModelScope.launch {
            _uiState.update { it.copy(reviewingMistakeId = mistakeId, bannerMessage = null) }
            repository.reviewSpeakingMistake(mistakeId, wasCorrect)
                .onSuccess { res ->
                    _uiState.update { state ->
                        val updatedPlan = state.plan?.let { p ->
                            val remaining = if (res.resolved) {
                                p.strand1.dueMistakes.filterNot { it.id == mistakeId }
                            } else {
                                p.strand1.dueMistakes.filterNot { it.id == mistakeId }
                            }
                            p.copy(
                                strand1 = p.strand1.copy(
                                    dueMistakes = remaining,
                                    dueMistakeCount = remaining.size
                                )
                            )
                        }
                        state.copy(
                            plan = updatedPlan,
                            reviewingMistakeId = null,
                            bannerMessage = if (wasCorrect) {
                                "Nice! Scheduled again in ${res.intervalDays} day(s)."
                            } else {
                                "Marked for quick review tomorrow."
                            },
                            bannerIsError = false
                        )
                    }
                }
                .onFailure { err ->
                    _uiState.update {
                        it.copy(
                            reviewingMistakeId = null,
                            bannerMessage = err.message,
                            bannerIsError = true
                        )
                    }
                }
        }
    }

    // ---- Strand 2 & 3: Audio Chain Playback ----
    fun playSentences(sentences: List<PlanSentenceDto>, startIndex: Int = 0, rate: Float = 1.0f) {
        if (sentences.isEmpty()) return
        audioPlayToken += 1
        val myToken = audioPlayToken
        speakNextSentence(sentences, startIndex.coerceIn(0, sentences.lastIndex), rate, myToken)
    }

    private fun speakNextSentence(
        sentences: List<PlanSentenceDto>,
        index: Int,
        rate: Float,
        token: Int
    ) {
        if (token != audioPlayToken || index !in sentences.indices) {
            if (token == audioPlayToken) {
                _uiState.update { it.copy(isPlayingAudio = false, activeAudioSentenceIndex = -1) }
            }
            return
        }
        _uiState.update { it.copy(isPlayingAudio = true, activeAudioSentenceIndex = index) }
        ttsPlayer.speak(sentences[index].en, rate = rate) {
            viewModelScope.launch {
                speakNextSentence(sentences, index + 1, rate, token)
            }
        }
    }

    fun stopPlayback() {
        audioPlayToken += 1
        ttsPlayer.stop()
        _uiState.update { it.copy(isPlayingAudio = false, activeAudioSentenceIndex = -1) }
    }

    fun toggleSentenceBangla(sentenceId: String) {
        _uiState.update { state ->
            val next = if (sentenceId in state.toggledBanglaSentenceIds) {
                state.toggledBanglaSentenceIds - sentenceId
            } else {
                state.toggledBanglaSentenceIds + sentenceId
            }
            state.copy(toggledBanglaSentenceIds = next)
        }
    }

    fun updateDictationInput(value: String) {
        _uiState.update { it.copy(dictationInput = value, dictationEvaluation = null) }
    }

    fun checkDictation() {
        val target = _uiState.value.plan?.strand2?.passage?.dictationTarget.orEmpty()
        if (target.isBlank()) return
        val evaluation = evaluateDictationAttempt(target, _uiState.value.dictationInput)
        _uiState.update { it.copy(dictationEvaluation = evaluation) }
    }

    // ---- Strand 3: Shadow Rate + 4/3/2 Sprint ----
    fun selectShadowRate(rate: Float) {
        _uiState.update { it.copy(shadowRate = rate) }
    }

    fun selectSprintRound(seconds: Int) {
        stopSprintTimer()
        _uiState.update {
            it.copy(
                sprintRoundSeconds = seconds,
                sprintRemainingSeconds = seconds,
                sprintElapsedSeconds = 0,
                isSprintRunning = false
            )
        }
    }

    fun toggleSprintTimer() {
        if (_uiState.value.isSprintRunning) {
            stopSprintTimer()
        } else {
            startSprintTimer()
        }
    }

    private fun startSprintTimer() {
        sprintJob?.cancel()
        if (_uiState.value.sprintRemainingSeconds <= 0) {
            val round = _uiState.value.sprintRoundSeconds
            _uiState.update { it.copy(sprintRemainingSeconds = round, sprintElapsedSeconds = 0) }
        }
        _uiState.update { it.copy(isSprintRunning = true) }
        sprintJob = viewModelScope.launch {
            while (isActive && _uiState.value.sprintRemainingSeconds > 0) {
                delay(1000L)
                _uiState.update { state ->
                    val nextRemaining = (state.sprintRemainingSeconds - 1).coerceAtLeast(0)
                    state.copy(
                        sprintRemainingSeconds = nextRemaining,
                        sprintElapsedSeconds = state.sprintElapsedSeconds + 1,
                        isSprintRunning = nextRemaining > 0
                    )
                }
            }
        }
    }

    private fun stopSprintTimer() {
        sprintJob?.cancel()
        sprintJob = null
        _uiState.update { it.copy(isSprintRunning = false) }
    }

    fun updateRetellText(text: String) {
        _uiState.update { it.copy(retellText = text) }
    }

    fun computeFluencyMetrics(): Pair<Int, String> {
        val state = _uiState.value
        val words = state.retellText.trim().split(Regex("\\s+")).count { it.isNotBlank() }
        val elapsed = max(5, if (state.sprintElapsedSeconds > 0) state.sprintElapsedSeconds else 30)
        val wpm = if (words == 0) 0 else ((words.toDouble() / elapsed) * 60.0).roundToInt()
        val band = when {
            wpm >= 115 -> "Natural Flow"
            wpm >= 75 -> "Steady Pace"
            else -> "Warming Up"
        }
        return wpm to band
    }

    // ---- Complete Strand ----
    fun completeStrand(strandId: String, minutesAdded: Int = 5) {
        if (_uiState.value.savingStrandId != null) return
        val dictationCount = if (strandId == "strand2" && _uiState.value.dictationEvaluation?.passed == true) 1 else 0
        val wpm = if (strandId == "strand3") computeFluencyMetrics().first else 0

        viewModelScope.launch {
            _uiState.update { it.copy(savingStrandId = strandId, bannerMessage = null) }
            repository.completeStrand(
                strandId = strandId,
                minutesAdded = minutesAdded,
                dictationCount = dictationCount,
                wpm = wpm
            ).onSuccess { res ->
                _uiState.update { state ->
                    val nextPlan = state.plan?.let { p ->
                        val prevRoutines = p.todayProgress.totalRoutinesCompleted
                        p.copy(
                            todayProgress = p.todayProgress.copy(
                                completedStrands = res.completedStrands,
                                completedCount = res.completedCount,
                                percentComplete = res.percentComplete,
                                totalRoutinesCompleted = if (res.routineJustCompleted) prevRoutines + 1 else prevRoutines,
                                lastWpm = if (wpm > 0) wpm else p.todayProgress.lastWpm
                            )
                        )
                    }
                    state.copy(
                        plan = nextPlan,
                        savingStrandId = null,
                        bannerMessage = if (res.routineJustCompleted) {
                            "All 4 strands completed today! Daily routine streak updated."
                        } else {
                            "Strand saved (${res.completedCount}/4 done today)."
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

    private fun evaluateDictationAttempt(expectedText: String, userText: String): DictationEvaluation {
        val expectedTokens = normalizeTokens(expectedText)
        val userTokens = normalizeTokens(userText)
        if (expectedTokens.isEmpty()) {
            return DictationEvaluation(0, 0, 100, true)
        }
        val userCounts = HashMap<String, Int>()
        for (tok in userTokens) {
            userCounts[tok] = (userCounts[tok] ?: 0) + 1
        }
        var matched = 0
        for (exp in expectedTokens) {
            val remaining = userCounts[exp] ?: 0
            if (remaining > 0) {
                matched += 1
                userCounts[exp] = remaining - 1
            }
        }
        val accuracy = ((matched.toDouble() / expectedTokens.size) * 100.0).roundToInt().coerceIn(0, 100)
        return DictationEvaluation(
            expectedWords = expectedTokens.size,
            matchedWords = matched,
            accuracyPercent = accuracy,
            passed = accuracy >= 75
        )
    }

    private fun normalizeTokens(text: String): List<String> =
        text.lowercase()
            .replace("’", "'")
            .split(Regex("\\s+"))
            .map { it.replace(Regex("[^a-z0-9']"), "").trim('\'') }
            .filter { it.isNotBlank() }

    override fun onCleared() {
        super.onCleared()
        sprintJob?.cancel()
        ttsPlayer.shutdown()
    }
}
