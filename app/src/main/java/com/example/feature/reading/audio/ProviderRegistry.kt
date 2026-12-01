package com.example.feature.reading.audio

import android.content.Context
import android.speech.SpeechRecognizer

class ProviderRegistry(
    context: Context,
    val config: AudioProviderConfig = AudioProviderConfig()
) {
    val appContext: Context = context.applicationContext
    val assessmentProvider = TextMatchingAssessmentProvider()

    fun isSpeechRecognitionAvailable(): Boolean =
        runCatching { SpeechRecognizer.isRecognitionAvailable(appContext) }.getOrDefault(false)
}
