package com.example

import com.example.core.network.sanitizeForBackendFailure
import com.example.core.network.toUserFriendlyBackendMessage
import com.example.data.repository.BackendApiException
import com.example.feature.chat.ChatThreadUiState
import com.example.feature.speaking.SpeakingUiState
import com.example.feature.vocabulary.SpeakingPracticeUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.net.SocketTimeoutException

class AiFeedbackAndErrorTest {

    @Test
    fun `toUserFriendlyBackendMessage formats AI error codes cleanly without exposing internals`() {
        val notConfigured = BackendApiException(
            message = "Missing AI_API_KEY env var",
            code = "AI_NOT_CONFIGURED",
            httpStatus = 503
        ).toUserFriendlyBackendMessage()
        assertFalse(notConfigured.contains("AI_API_KEY"))
        assertTrue(notConfigured.contains("not configured", ignoreCase = true))

        val disabled = BackendApiException(
            message = "AI features are temporarily paused by the admin.",
            code = "AI_DISABLED",
            httpStatus = 503
        ).toUserFriendlyBackendMessage()
        assertEquals("AI features are temporarily paused by the admin.", disabled)

        val featureDisabled = BackendApiException(
            message = "Vocabulary AI tutor is currently paused.",
            code = "AI_FEATURE_DISABLED",
            httpStatus = 503
        ).toUserFriendlyBackendMessage()
        assertEquals("Vocabulary AI tutor is currently paused.", featureDisabled)

        val timeout = BackendApiException(
            message = "Gemini upstream timed out after 15000ms",
            code = "AI_TIMEOUT",
            httpStatus = 504
        ).toUserFriendlyBackendMessage()
        assertTrue(timeout.contains("took too long", ignoreCase = true))
        assertFalse(timeout.contains("15000ms"))

        val dailyLimit = BackendApiException(
            message = "Daily AI request limit reached (500/500). Please try again tomorrow.",
            code = "AI_DAILY_LIMIT_REACHED",
            httpStatus = 429
        ).toUserFriendlyBackendMessage()
        assertEquals("Daily AI request limit reached (500/500). Please try again tomorrow.", dailyLimit)

        val unavailableTechnical = BackendApiException(
            message = "<html>Vercel 502 Bad Gateway</html>",
            code = "AI_UNAVAILABLE",
            httpStatus = 502
        ).toUserFriendlyBackendMessage()
        assertFalse(unavailableTechnical.contains("<html"))
        assertFalse(unavailableTechnical.contains("Vercel"))
    }

    @Test
    fun `sanitizeForBackendFailure preserves BackendApiException code and httpStatus`() {
        val original = BackendApiException(
            message = "https://bornoza.vercel.app failed with 503",
            code = "AI_NOT_CONFIGURED",
            httpStatus = 503
        )
        val sanitized = original.sanitizeForBackendFailure()
        assertTrue(sanitized is BackendApiException)
        val apiErr = sanitized as BackendApiException
        assertEquals("AI_NOT_CONFIGURED", apiErr.code)
        assertEquals(503, apiErr.httpStatus)
        assertFalse(apiErr.message.orEmpty().contains("vercel"))

        val timeoutSanitized = SocketTimeoutException("connect timed out").sanitizeForBackendFailure()
        assertTrue(timeoutSanitized.message.orEmpty().contains("taking too long", ignoreCase = true))
    }

    @Test
    fun `AI UI state models expose clean feedback and retry defaults`() {
        val speakingState = SpeakingUiState()
        assertNull(speakingState.error)
        assertNull(speakingState.failedMessage)
        assertNull(speakingState.notice)

        val vocabSpeakingState = SpeakingPracticeUiState()
        assertNull(vocabSpeakingState.error)
        assertNull(vocabSpeakingState.successMessage)
        assertNull(vocabSpeakingState.lastSavedSessionId)

        val chatThreadState = ChatThreadUiState()
        assertNull(chatThreadState.aiNotice)
        assertFalse(chatThreadState.aiNoticeIsError)
        assertFalse(chatThreadState.aiConfigured)
    }
}
