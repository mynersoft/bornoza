package com.example.feature.reading

import android.app.Application
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.reminder.DailySessionReminderScheduler
import com.example.data.repository.ReadingRepository
import com.example.domain.model.ReadingSettings
import com.example.feature.reading.audio.AudioManager
import com.example.feature.reading.audio.AudioProviderConfig
import com.example.feature.reading.audio.ProviderRegistry
import com.example.feature.reading.audio.TtsVoiceOption
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

data class ReadingSettingsUiState(
    val loading: Boolean = true,
    val saving: Boolean = false,
    val settings: ReadingSettings = ReadingSettings(),
    val availableVoices: List<TtsVoiceOption> = emptyList(),
    val accentStatusNote: String? = null,
    val error: String? = null,
    val savedMessage: String? = null
)

class ReadingSettingsViewModel(
    application: Application,
    private val repository: ReadingRepository
) : AndroidViewModel(application) {

    constructor(application: Application) : this(application, ReadingRepository(application))

    private val audioManager = AudioManager(ProviderRegistry(application, AudioProviderConfig()))

    private val _uiState = MutableStateFlow(ReadingSettingsUiState())
    val uiState: StateFlow<ReadingSettingsUiState> = _uiState.asStateFlow()

    init {
        viewModelScope.launch {
            audioManager.state.collectLatest { audioState ->
                _uiState.update {
                    it.copy(
                        availableVoices = audioState.availableVoices,
                        accentStatusNote = audioState.accentStatusNote
                    )
                }
            }
        }
        loadSettings()
    }

    fun loadSettings() {
        viewModelScope.launch {
            _uiState.update { it.copy(loading = true, error = null) }
            repository.fetchSettings().fold(
                onSuccess = { loaded ->
                    audioManager.applySettings(
                        accent = loaded.accent,
                        voiceId = loaded.voiceName,
                        speed = loaded.defaultSpeed
                    )
                    _uiState.update {
                        it.copy(
                            loading = false,
                            settings = loaded,
                            error = null
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            loading = false,
                            error = err.message ?: "Failed to load reading settings."
                        )
                    }
                }
            )
        }
    }

    fun updateDraft(transform: (ReadingSettings) -> ReadingSettings) {
        val current = _uiState.value.settings
        val updated = transform(current)
        _uiState.update { it.copy(settings = updated, savedMessage = null, error = null) }
        if (updated.accent != current.accent ||
            updated.voiceName != current.voiceName ||
            updated.defaultSpeed != current.defaultSpeed
        ) {
            audioManager.applySettings(
                accent = updated.accent,
                voiceId = updated.voiceName,
                speed = updated.defaultSpeed
            )
        }
    }

    fun previewVoice(voiceId: String) {
        _uiState.update { it.copy(settings = it.settings.copy(voiceName = voiceId)) }
        audioManager.previewVoice(voiceId)
    }

    fun saveSettings() {
        val current = _uiState.value.settings
        viewModelScope.launch {
            _uiState.update { it.copy(saving = true, error = null, savedMessage = null) }
            repository.updateSettings(current).fold(
                onSuccess = { saved ->
                    applyReminderSchedule(saved)
                    _uiState.update {
                        it.copy(
                            saving = false,
                            settings = saved,
                            savedMessage = "Reading settings saved!"
                        )
                    }
                },
                onFailure = { err ->
                    _uiState.update {
                        it.copy(
                            saving = false,
                            error = err.message ?: "Failed to save reading settings."
                        )
                    }
                }
            )
        }
    }

    private fun applyReminderSchedule(settings: ReadingSettings) {
        val app = getApplication<Application>()
        if (settings.reminderEnabled) {
            val parts = settings.reminderTime.split(":")
            val hour = parts.getOrNull(0)?.toIntOrNull()?.coerceIn(0, 23) ?: 20
            val minute = parts.getOrNull(1)?.toIntOrNull()?.coerceIn(0, 59) ?: 0
            DailySessionReminderScheduler.scheduleDailyReminder(app, hour = hour, minute = minute)
        }
    }

    override fun onCleared() {
        audioManager.release()
        super.onCleared()
    }
}
