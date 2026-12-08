package com.example.feature.reading.audio

data class AudioManagerState(
    val status: AudioStatus = AudioStatus.READY,
    val activeSentenceIndex: Int = 0,
    val speed: Float = 1.0f,
    val accent: String = "en-US",
    val selectedVoiceId: String = "",
    val availableVoices: List<TtsVoiceOption> = emptyList(),
    val accentStatusNote: String? = null,
    val sttSupported: Boolean = false,
    val isListening: Boolean = false,
    val errorMessage: String? = null
)
