package com.example.core.audio

import android.content.Context
import android.os.Handler
import android.os.Looper
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale

/**
 * Plays word or sentence pronunciation using Android's built-in English TextToSpeech.
 */
class VocabAudioPlayer(context: Context) {
    private val appContext = context.applicationContext
    private val mainHandler = Handler(Looper.getMainLooper())
    private var tts: TextToSpeech? = null
    private var ttsReady = false
    private var ttsFailed = false
    private var pendingSpeak: Pair<String, (() -> Unit)?>? = null
    private var onDoneCallback: (() -> Unit)? = null

    init {
        tts = TextToSpeech(appContext) { status ->
            if (status == TextToSpeech.SUCCESS) {
                tts?.language = Locale.US
                tts?.setSpeechRate(0.9f)
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {}
                    override fun onDone(utteranceId: String?) {
                        notifyDone()
                    }
                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        notifyDone()
                    }
                    override fun onError(utteranceId: String?, errorCode: Int) {
                        notifyDone()
                    }
                })
                ttsReady = true
                pendingSpeak?.let { (text, cb) ->
                    pendingSpeak = null
                    speakWithTts(text, cb)
                }
            } else {
                ttsFailed = true
                pendingSpeak?.second?.let { cb -> mainHandler.post { cb() } }
                pendingSpeak = null
            }
        }
    }

    fun play(wordOrSentence: String, onDone: (() -> Unit)? = null) {
        stop()
        speakWithTts(wordOrSentence, onDone)
    }

    private fun speakWithTts(text: String, onDone: (() -> Unit)?) {
        if (ttsFailed || text.isBlank()) {
            mainHandler.post { onDone?.invoke() }
            return
        }
        if (!ttsReady) {
            pendingSpeak = text to onDone
            return
        }
        onDoneCallback = onDone
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, "vocab-${System.nanoTime()}")
    }

    fun stop() {
        pendingSpeak = null
        onDoneCallback = null
        runCatching { tts?.stop() }
    }

    fun release() {
        stop()
        runCatching { tts?.shutdown() }
        tts = null
    }

    private fun notifyDone() {
        val cb = onDoneCallback
        onDoneCallback = null
        if (cb != null) {
            mainHandler.post { cb() }
        }
    }
}
