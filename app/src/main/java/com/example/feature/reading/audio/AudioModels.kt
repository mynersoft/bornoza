package com.example.feature.reading.audio

import com.example.domain.model.TextMatchComparisonResult

enum class AudioStatus(val label: String) {
    READY("Ready"),
    LOADING("Loading"),
    PLAYING("Playing"),
    PAUSED("Paused"),
    COMPLETED("Completed"),
    ERROR("Error"),
    UNSUPPORTED("Unsupported")
}

data class TtsVoiceOption(
    val id: String,
    val name: String,
    val localeTag: String,
    val isNetworkRequired: Boolean = false
)

data class AudioProviderConfig(
    val ttsProviderId: String = PROVIDER_ANDROID_TTS,
    val sttProviderId: String = PROVIDER_ANDROID_STT,
    val playerProviderId: String = PROVIDER_ANDROID_MEDIA_PLAYER,
    val assessmentProviderId: String = PROVIDER_LOCAL_TEXT_MATCHING
) {
    companion object {
        const val PROVIDER_ANDROID_TTS = "android_tts"
        const val PROVIDER_ANDROID_STT = "android_stt"
        const val PROVIDER_ANDROID_MEDIA_PLAYER = "android_mediaplayer"
        const val PROVIDER_LOCAL_TEXT_MATCHING = "local_text_matching"
    }
}

interface PronunciationAssessmentProvider {
    val label: String
    fun assessTextMatch(expectedText: String, spokenText: String): TextMatchComparisonResult
}

class TextMatchingAssessmentProvider : PronunciationAssessmentProvider {
    override val label: String = "Text Matching"

    override fun assessTextMatch(
        expectedText: String,
        spokenText: String
    ): TextMatchComparisonResult = TextMatchComparator.compare(expectedText, spokenText)
}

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
