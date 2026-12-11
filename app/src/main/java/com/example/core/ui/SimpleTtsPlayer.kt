package com.example.core.ui

import android.content.Context
import android.os.Bundle
import android.speech.tts.TextToSpeech
import android.speech.tts.UtteranceProgressListener
import java.util.Locale
import java.util.UUID

class SimpleTtsPlayer(context: Context) : TextToSpeech.OnInitListener {
    private val appContext = context.applicationContext
    private var tts: TextToSpeech? = null
    @Volatile
    private var ready = false
    private var pendingSpeak: Triple<String, Float, (() -> Unit)?>? = null
    private var currentUtteranceCallback: (() -> Unit)? = null

    init {
        runCatching {
            tts = TextToSpeech(appContext, this)
        }
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            runCatching {
                val langRes = tts?.setLanguage(Locale.US)
                if (langRes == TextToSpeech.LANG_MISSING_DATA || langRes == TextToSpeech.LANG_NOT_SUPPORTED) {
                    tts?.setLanguage(Locale.ENGLISH)
                }
                tts?.setOnUtteranceProgressListener(object : UtteranceProgressListener() {
                    override fun onStart(utteranceId: String?) {}
                    override fun onDone(utteranceId: String?) {
                        currentUtteranceCallback?.invoke()
                        currentUtteranceCallback = null
                    }
                    @Deprecated("Deprecated in Java")
                    override fun onError(utteranceId: String?) {
                        currentUtteranceCallback = null
                    }
                })
                ready = true
                pendingSpeak?.let { (text, rate, cb) ->
                    pendingSpeak = null
                    speak(text, rate, cb)
                }
            }
        }
    }

    fun speak(text: String, rate: Float = 1.0f, onDone: (() -> Unit)? = null) {
        val clean = text.trim()
        if (clean.isEmpty()) {
            onDone?.invoke()
            return
        }
        if (!ready) {
            pendingSpeak = Triple(clean, rate, onDone)
            return
        }
        runCatching {
            currentUtteranceCallback = onDone
            tts?.setSpeechRate(rate.coerceIn(0.6f, 1.5f))
            val id = UUID.randomUUID().toString()
            tts?.speak(clean, TextToSpeech.QUEUE_FLUSH, Bundle(), id)
        }
    }

    fun stop() {
        pendingSpeak = null
        currentUtteranceCallback = null
        runCatching { tts?.stop() }
    }

    fun shutdown() {
        stop()
        runCatching { tts?.shutdown() }
        tts = null
        ready = false
    }
}
