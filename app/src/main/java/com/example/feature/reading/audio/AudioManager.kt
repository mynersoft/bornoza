package com.example.feature.reading.audio

import android.content.Intent
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.speech.RecognitionListener
import android.speech.RecognizerIntent
import android.speech.SpeechRecognizer
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import android.speech.tts.Voice
import com.example.domain.model.ReadingAccent
import com.example.domain.model.ReadingSentence
import com.example.domain.model.TextMatchComparisonResult
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import java.util.Locale
import java.util.UUID

class AudioManager(
    private val registry: ProviderRegistry
) {
    private val mainHandler = Handler(Looper.getMainLooper())
    private val _state = MutableStateFlow(
        AudioManagerState(sttSupported = registry.isSpeechRecognitionAvailable())
    )
    val state: StateFlow<AudioManagerState> = _state.asStateFlow()

    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsInitializing = false
    private var pendingSpeakAction: (() -> Unit)? = null

    private var speechRecognizer: SpeechRecognizer? = null
    private var sentences: List<ReadingSentence> = emptyList()
    private var onSentenceActiveCallback: ((Int, ReadingSentence) -> Unit)? = null
    private var isFullPassageMode = false
    private var currentUtteranceId: String? = null
    private var pausedAtSentenceIndex: Int? = null

    init {
        ensureTtsInitialized()
    }

    private fun ensureTtsInitialized() {
        if (ttsReady || ttsInitializing) return
        ttsInitializing = true
        runCatching {
            tts = TextToSpeech(registry.appContext) { status ->
                mainHandler.post {
                    ttsInitializing = false
                    if (status == TextToSpeech.SUCCESS) {
                        ttsReady = true
                        attachTtsListener()
                        syncVoicesForAccent(_state.value.accent, _state.value.selectedVoiceId)
                        pendingSpeakAction?.invoke()
                        pendingSpeakAction = null
                    } else {
                        ttsReady = false
                        _state.update {
                            it.copy(
                                status = AudioStatus.ERROR,
                                errorMessage = "Text-to-Speech engine unavailable on this device."
                            )
                        }
                    }
                }
            }
        }.onFailure {
            ttsInitializing = false
            ttsReady = false
        }
    }

    private fun attachTtsListener() {
        tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
            override fun onStart(utteranceId: String?) {
                if (utteranceId != currentUtteranceId) return
                mainHandler.post {
                    _state.update { it.copy(status = AudioStatus.PLAYING, errorMessage = null) }
                }
            }

            override fun onDone(utteranceId: String?) {
                if (utteranceId != currentUtteranceId) return
                mainHandler.post {
                    if (isFullPassageMode) {
                        val nextIdx = _state.value.activeSentenceIndex + 1
                        if (nextIdx in sentences.indices) {
                            speakSentenceInternal(nextIdx, continuePassage = true)
                        } else {
                            isFullPassageMode = false
                            _state.update { it.copy(status = AudioStatus.COMPLETED) }
                        }
                    } else {
                        _state.update { it.copy(status = AudioStatus.COMPLETED) }
                    }
                }
            }

            @Deprecated("Deprecated in API 21")
            override fun onError(utteranceId: String?) {
                if (utteranceId != currentUtteranceId) return
                mainHandler.post {
                    isFullPassageMode = false
                    _state.update {
                        it.copy(
                            status = AudioStatus.ERROR,
                            errorMessage = "Audio playback failed."
                        )
                    }
                }
            }
        })
    }

    fun applySettings(accent: String, voiceId: String, speed: Float) {
        val normalizedAccent = ReadingAccent.fromCode(accent).code
        val clampedSpeed = speed.coerceIn(0.5f, 2.0f)
        _state.update {
            it.copy(
                accent = normalizedAccent,
                selectedVoiceId = voiceId,
                speed = clampedSpeed
            )
        }
        if (ttsReady) {
            syncVoicesForAccent(normalizedAccent, voiceId)
            tts?.setSpeechRate(clampedSpeed)
        }
    }

    fun setSentences(
        sentences: List<ReadingSentence>,
        initialIndex: Int = 0,
        onSentenceActive: (Int, ReadingSentence) -> Unit
    ) {
        this.sentences = sentences
        this.onSentenceActiveCallback = onSentenceActive
        val boundedIdx = initialIndex.coerceIn(0, (sentences.size - 1).coerceAtLeast(0))
        isFullPassageMode = false
        pausedAtSentenceIndex = null
        _state.update {
            it.copy(
                activeSentenceIndex = boundedIdx,
                status = if (sentences.isEmpty()) AudioStatus.READY else AudioStatus.READY,
                errorMessage = null
            )
        }
    }

    fun playSentence(index: Int) {
        if (index !in sentences.indices) return
        isFullPassageMode = false
        pausedAtSentenceIndex = null
        speakSentenceInternal(index, continuePassage = false)
    }

    fun playFullPassage(startIndex: Int = 0) {
        if (sentences.isEmpty()) return
        val idx = startIndex.coerceIn(0, sentences.lastIndex)
        isFullPassageMode = true
        pausedAtSentenceIndex = null
        speakSentenceInternal(idx, continuePassage = true)
    }

    fun pause() {
        if (_state.value.status != AudioStatus.PLAYING && _state.value.status != AudioStatus.LOADING) return
        pausedAtSentenceIndex = _state.value.activeSentenceIndex
        currentUtteranceId = null
        runCatching { tts?.stop() }
        _state.update { it.copy(status = AudioStatus.PAUSED) }
    }

    fun resume() {
        if (_state.value.status != AudioStatus.PAUSED) return
        val resumeIdx = (pausedAtSentenceIndex ?: _state.value.activeSentenceIndex)
            .coerceIn(0, (sentences.size - 1).coerceAtLeast(0))
        pausedAtSentenceIndex = null
        if (sentences.isEmpty()) return
        speakSentenceInternal(resumeIdx, continuePassage = isFullPassageMode)
    }

    fun stop() {
        isFullPassageMode = false
        pausedAtSentenceIndex = null
        currentUtteranceId = null
        runCatching { tts?.stop() }
        _state.update { it.copy(status = AudioStatus.READY) }
    }

    fun replay() {
        if (sentences.isEmpty()) return
        val idx = _state.value.activeSentenceIndex.coerceIn(0, sentences.lastIndex)
        pausedAtSentenceIndex = null
        speakSentenceInternal(idx, continuePassage = isFullPassageMode)
    }

    fun previousSentence() {
        if (sentences.isEmpty()) return
        val prev = (_state.value.activeSentenceIndex - 1).coerceAtLeast(0)
        val wasPlaying = _state.value.status == AudioStatus.PLAYING || isFullPassageMode
        if (wasPlaying) {
            speakSentenceInternal(prev, continuePassage = isFullPassageMode)
        } else {
            _state.update { it.copy(activeSentenceIndex = prev) }
        }
    }

    fun nextSentence() {
        if (sentences.isEmpty()) return
        val next = (_state.value.activeSentenceIndex + 1).coerceAtMost(sentences.lastIndex)
        val wasPlaying = _state.value.status == AudioStatus.PLAYING || isFullPassageMode
        if (wasPlaying) {
            speakSentenceInternal(next, continuePassage = isFullPassageMode)
        } else {
            _state.update { it.copy(activeSentenceIndex = next) }
        }
    }

    fun setSpeed(speed: Float) {
        val clamped = speed.coerceIn(0.5f, 2.0f)
        _state.update { it.copy(speed = clamped) }
        tts?.setSpeechRate(clamped)
        if (_state.value.status == AudioStatus.PLAYING) {
            val idx = _state.value.activeSentenceIndex
            if (idx in sentences.indices) {
                speakSentenceInternal(idx, continuePassage = isFullPassageMode)
            }
        }
    }

    fun setAccent(accent: String) {
        val resolved = ReadingAccent.fromCode(accent).code
        _state.update { it.copy(accent = resolved, selectedVoiceId = "") }
        if (ttsReady) {
            syncVoicesForAccent(resolved, "")
        }
    }

    fun selectVoice(voiceId: String) {
        _state.update { it.copy(selectedVoiceId = voiceId) }
        if (ttsReady) {
            syncVoicesForAccent(_state.value.accent, voiceId)
        }
    }

    fun previewVoice(voiceId: String) {
        selectVoice(voiceId)
        val sample = "Good morning. Keep practicing English with confidence."
        speakTextInternal(sample, markSentence = false)
    }

    fun speakWord(word: String) {
        val clean = word.trim()
        if (clean.isBlank()) return
        isFullPassageMode = false
        speakTextInternal(clean, markSentence = false)
    }

    private fun speakSentenceInternal(index: Int, continuePassage: Boolean) {
        val sentence = sentences.getOrNull(index) ?: return
        isFullPassageMode = continuePassage
        _state.update {
            it.copy(
                activeSentenceIndex = index,
                status = AudioStatus.LOADING,
                errorMessage = null
            )
        }
        onSentenceActiveCallback?.invoke(index, sentence)
        speakTextInternal(sentence.en, markSentence = true)
    }

    private fun speakTextInternal(text: String, markSentence: Boolean) {
        if (text.isBlank()) return
        if (!ttsReady) {
            pendingSpeakAction = { speakTextInternal(text, markSentence) }
            ensureTtsInitialized()
            return
        }
        val engine = tts ?: return
        applyVoiceAndRate(engine)
        val uttId = UUID.randomUUID().toString()
        currentUtteranceId = uttId
        val result = engine.speak(text, TextToSpeech.QUEUE_FLUSH, null, uttId)
        if (result == TextToSpeech.ERROR) {
            _state.update {
                it.copy(
                    status = AudioStatus.ERROR,
                    errorMessage = "Unable to play audio on this device."
                )
            }
        } else if (!markSentence && _state.value.status == AudioStatus.LOADING) {
            _state.update { it.copy(status = AudioStatus.READY) }
        }
    }

    private fun applyVoiceAndRate(engine: TextToSpeech) {
        engine.setSpeechRate(_state.value.speed)
        val selectedId = _state.value.selectedVoiceId
        val voices = runCatching { engine.voices?.toList().orEmpty() }.getOrDefault(emptyList())
        if (selectedId.isNotBlank()) {
            val match = voices.firstOrNull { it.name == selectedId }
            if (match != null) {
                engine.voice = match
                return
            }
        }
        val targetLocale = localeForAccent(_state.value.accent)
        val res = engine.setLanguage(targetLocale)
        if (res == TextToSpeech.LANG_MISSING_DATA || res == TextToSpeech.LANG_NOT_SUPPORTED) {
            engine.setLanguage(Locale.US)
        }
    }

    private fun syncVoicesForAccent(accentCode: String, selectedVoiceId: String) {
        val engine = tts ?: return
        val allVoices = runCatching { engine.voices?.toList().orEmpty() }.getOrDefault(emptyList())
        val englishVoices = allVoices.filter { v ->
            v.locale.language.equals("en", ignoreCase = true)
        }
        val accent = ReadingAccent.fromCode(accentCode)
        val preferredCountry = when (accent) {
            ReadingAccent.BANGLADESHI -> listOf("BD", "IN", "GB")
            ReadingAccent.BRITISH -> listOf("GB", "AU")
            ReadingAccent.US -> listOf("US", "CA")
        }

        val sorted = englishVoices.sortedWith(
            compareBy<Voice>(
                { voice ->
                    val idx = preferredCountry.indexOfFirst { country ->
                        voice.locale.country.equals(country, ignoreCase = true)
                    }
                    if (idx >= 0) idx else preferredCountry.size
                },
                { it.isNetworkConnectionRequired },
                { it.name }
            )
        )

        val options = sorted.map { v ->
            TtsVoiceOption(
                id = v.name,
                name = v.name.replace('_', ' ').replaceFirstChar { ch -> ch.uppercase() },
                localeTag = v.locale.toLanguageTag(),
                isNetworkRequired = v.isNetworkConnectionRequired
            )
        }

        val hasExactAccent = when (accent) {
            ReadingAccent.BANGLADESHI -> englishVoices.any {
                it.locale.country.equals("BD", ignoreCase = true) ||
                    it.locale.country.equals("IN", ignoreCase = true)
            }
            ReadingAccent.BRITISH -> englishVoices.any { it.locale.country.equals("GB", ignoreCase = true) }
            ReadingAccent.US -> englishVoices.any { it.locale.country.equals("US", ignoreCase = true) }
        }

        val note = when {
            englishVoices.isEmpty() -> "Using device default English speech voice."
            !hasExactAccent -> "${accent.label} voice is not installed on this device; falling back to available English voice."
            else -> null
        }

        val validSelected = if (selectedVoiceId.isNotBlank() && options.any { it.id == selectedVoiceId }) {
            selectedVoiceId
        } else ""

        _state.update {
            it.copy(
                availableVoices = options,
                selectedVoiceId = validSelected,
                accentStatusNote = note
            )
        }
        applyVoiceAndRate(engine)
    }

    private fun localeForAccent(accentCode: String): Locale = when (ReadingAccent.fromCode(accentCode)) {
        ReadingAccent.BANGLADESHI -> Locale.forLanguageTag("en-BD")
        ReadingAccent.BRITISH -> Locale.UK
        ReadingAccent.US -> Locale.US
    }

    // ---------- READ ALOUD SPEECH RECOGNITION ----------

    fun startReadAloudListening(
        onPartial: (String) -> Unit,
        onFinal: (String) -> Unit,
        onError: (String) -> Unit
    ) {
        if (!registry.isSpeechRecognitionAvailable()) {
            _state.update { it.copy(sttSupported = false, isListening = false) }
            onError("Speech recognition is not supported on this device.")
            return
        }

        stop() // pause/stop TTS before opening microphone
        mainHandler.post {
            runCatching {
                speechRecognizer?.destroy()
                val recognizer = SpeechRecognizer.createSpeechRecognizer(registry.appContext)
                speechRecognizer = recognizer

                recognizer.setRecognitionListener(object : RecognitionListener {
                    override fun onReadyForSpeech(params: Bundle?) {
                        _state.update { it.copy(isListening = true, errorMessage = null) }
                    }

                    override fun onBeginningOfSpeech() {}
                    override fun onRmsChanged(rmsdB: Float) {}
                    override fun onBufferReceived(buffer: ByteArray?) {}
                    override fun onEndOfSpeech() {}

                    override fun onError(error: Int) {
                        _state.update { it.copy(isListening = false) }
                        val msg = when (error) {
                            SpeechRecognizer.ERROR_AUDIO -> "Microphone audio recording error."
                            SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS -> "Microphone permission is required."
                            SpeechRecognizer.ERROR_NETWORK,
                            SpeechRecognizer.ERROR_NETWORK_TIMEOUT -> "Network timeout while recognizing speech."
                            SpeechRecognizer.ERROR_NO_MATCH -> "Could not understand speech. Try speaking closer to the mic."
                            SpeechRecognizer.ERROR_SPEECH_TIMEOUT -> "No speech detected. Tap Speak Sentence and try again."
                            else -> "Speech recognition stopped (code $error)."
                        }
                        onError(msg)
                    }

                    override fun onResults(results: Bundle?) {
                        _state.update { it.copy(isListening = false) }
                        val spoken = results
                            ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            ?.firstOrNull()
                            .orEmpty()
                            .trim()
                        if (spoken.isNotBlank()) {
                            onFinal(spoken)
                        } else {
                            onError("No speech recognized. Please try again.")
                        }
                    }

                    override fun onPartialResults(partialResults: Bundle?) {
                        val partial = partialResults
                            ?.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION)
                            ?.firstOrNull()
                            .orEmpty()
                            .trim()
                        if (partial.isNotBlank()) {
                            onPartial(partial)
                        }
                    }

                    override fun onEvent(eventType: Int, params: Bundle?) {}
                })

                val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                    putExtra(
                        RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                        RecognizerIntent.LANGUAGE_MODEL_FREE_FORM
                    )
                    putExtra(RecognizerIntent.EXTRA_LANGUAGE, localeForAccent(_state.value.accent).toLanguageTag())
                    putExtra(RecognizerIntent.EXTRA_PARTIAL_RESULTS, true)
                }
                _state.update { it.copy(isListening = true) }
                recognizer.startListening(intent)
            }.onFailure { err ->
                _state.update { it.copy(isListening = false) }
                onError(err.message ?: "Unable to start speech recognition.")
            }
        }
    }

    fun stopReadAloudListening() {
        mainHandler.post {
            runCatching { speechRecognizer?.stopListening() }
            _state.update { it.copy(isListening = false) }
        }
    }

    fun cancelReadAloudListening() {
        mainHandler.post {
            runCatching { speechRecognizer?.cancel() }
            _state.update { it.copy(isListening = false) }
        }
    }

    fun assessTextMatch(expected: String, spoken: String): TextMatchComparisonResult =
        TextMatchComparator.compare(expected, spoken)

    fun release() {
        mainHandler.removeCallbacksAndMessages(null)
        pendingSpeakAction = null
        currentUtteranceId = null
        runCatching {
            tts?.stop()
            tts?.shutdown()
        }
        tts = null
        ttsReady = false
        mainHandler.post {
            runCatching { speechRecognizer?.destroy() }
            speechRecognizer = null
        }
    }
}
