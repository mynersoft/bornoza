package com.example.feature.writing

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.network.api.WritingMatchDto
import com.example.data.repository.CommunityRepository
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class WritingAssistantUiState(
    val text: String = "",
    val language: String = "en-US",
    val matches: List<WritingMatchDto> = emptyList(),
    val hasChecked: Boolean = false,
    val isChecking: Boolean = false,
    val error: String? = null,
    val infoMessage: String? = null,
    val checkedAt: String? = null
)

class WritingAssistantViewModel(application: Application) : AndroidViewModel(application) {
    private val repository = CommunityRepository(application)

    private val _uiState = MutableStateFlow(WritingAssistantUiState())
    val uiState: StateFlow<WritingAssistantUiState> = _uiState.asStateFlow()

    fun updateText(newText: String) {
        val capped = newText.take(MAX_WRITING_CHARS)
        _uiState.update {
            it.copy(
                text = capped,
                matches = if (capped != it.text) emptyList() else it.matches,
                hasChecked = if (capped != it.text) false else it.hasChecked,
                error = null,
                infoMessage = null
            )
        }
    }

    fun selectLanguage(lang: String) {
        val safe = if (lang == "en-GB") "en-GB" else "en-US"
        _uiState.update {
            it.copy(language = safe, matches = emptyList(), hasChecked = false, error = null)
        }
    }

    fun clearText() {
        _uiState.update {
            WritingAssistantUiState(language = it.language)
        }
    }

    fun checkWriting() {
        val current = _uiState.value.text.trim()
        if (current.isEmpty()) {
            _uiState.update { it.copy(error = "Please write or paste some English text first.") }
            return
        }
        viewModelScope.launch {
            _uiState.update { it.copy(isChecking = true, error = null, infoMessage = null) }
            repository.checkWriting(
                text = _uiState.value.text,
                language = _uiState.value.language,
                maxChars = MAX_WRITING_CHARS
            ).onSuccess { res ->
                _uiState.update {
                    it.copy(
                        isChecking = false,
                        matches = res.matches,
                        hasChecked = true,
                        checkedAt = res.checkedAt,
                        error = null
                    )
                }
            }.onFailure { err ->
                _uiState.update {
                    it.copy(
                        isChecking = false,
                        error = err.message ?: "Unable to check writing right now."
                    )
                }
            }
        }
    }

    fun applySingleReplacement(match: WritingMatchDto, replacement: String) {
        val nextText = WritingMatchUtils.applySingleCorrection(_uiState.value.text, match, replacement)
        _uiState.update {
            it.copy(
                text = nextText,
                matches = emptyList(),
                hasChecked = false,
                infoMessage = "Applied \"$replacement\" — tap Check Again to verify remaining text."
            )
        }
    }

    fun applyAllCorrections() {
        val currentMatches = _uiState.value.matches
        if (currentMatches.isEmpty()) return
        val nextText = WritingMatchUtils.applyAllCorrections(_uiState.value.text, currentMatches)
        _uiState.update {
            it.copy(
                text = nextText,
                matches = emptyList(),
                hasChecked = false,
                infoMessage = "Applied automatic suggestions — tap Check Again to confirm zero issues."
            )
        }
    }

    companion object {
        const val MAX_WRITING_CHARS = 20_000
    }
}
