package com.example

import com.example.domain.model.ReadingCefrLevel
import com.example.domain.model.ReadingQuestionType
import com.example.domain.model.ReadingSentence
import com.example.domain.model.WordMatchStatus
import com.example.feature.reading.ReadingSentenceSplitter
import com.example.feature.reading.audio.AudioProviderConfig
import com.example.feature.reading.audio.AudioStatus
import com.example.feature.reading.audio.TextMatchComparator
import com.example.feature.reading.audio.TextMatchingAssessmentProvider
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ReadingLogicTest {

    @Test
    fun `text match comparator returns 100 percent for case and punctuation variations`() {
        val result = TextMatchComparator.compare(
            expectedText = "Good morning, Sarah! How are you today?",
            spokenText = "good morning sarah how are you today"
        )
        assertEquals(7, result.matchedCount)
        assertEquals(100, result.matchPercent)
        assertTrue(result.missingWords.isEmpty())
        assertTrue(result.extraWords.isEmpty())
        assertTrue(result.mismatchedPairs.isEmpty())
    }

    @Test
    fun `text match comparator detects missing, extra, and mismatched words`() {
        val result = TextMatchComparator.compare(
            expectedText = "I walk to the park every morning",
            spokenText = "I run to park every single morning"
        )
        // Expected: I(M) walk->run(MISMATCH) to(M) the(MISSING) park(M) every(M) +(single EXTRA) morning(M)
        assertEquals(5, result.matchedCount)
        assertEquals(listOf("the"), result.missingWords)
        assertEquals(listOf("single"), result.extraWords)
        assertEquals(listOf("walk" to "run"), result.mismatchedPairs)
        assertTrue(result.expectedTokens.any { it.status == WordMatchStatus.MISMATCHED })
        assertTrue(result.spokenTokens.any { it.status == WordMatchStatus.EXTRA })
    }

    @Test
    fun `text match comparator handles empty spoken input safely`() {
        val result = TextMatchComparator.compare("Hello world.", "")
        assertEquals(0, result.matchedCount)
        assertEquals(0, result.matchPercent)
        assertEquals(2, result.missingWords.size)
    }

    @Test
    fun `pronunciation assessment provider uses Text Matching label never pronunciation score`() {
        val provider = TextMatchingAssessmentProvider()
        assertEquals("Text Matching", provider.label)
    }

    @Test
    fun `sentence splitter preserves abbreviations and times while assigning stable IDs`() {
        val sentences = ReadingSentenceSplitter.splitEnglishText(
            "Dr. Rahman wakes up at 7.30 a.m.! He drinks tea. Does he read newspapers?"
        )
        assertEquals(3, sentences.size)
        assertEquals("s_1", sentences[0].sentenceId)
        assertEquals("Dr. Rahman wakes up at 7.30 a.m.!", sentences[0].en)
        assertEquals("s_2", sentences[1].sentenceId)
        assertEquals("He drinks tea.", sentences[1].en)
        assertEquals("s_3", sentences[2].sentenceId)
        assertEquals("Does he read newspapers?", sentences[2].en)
    }

    @Test
    fun `provider config defaults to free local providers`() {
        val cfg = AudioProviderConfig()
        assertEquals(AudioProviderConfig.PROVIDER_ANDROID_TTS, cfg.ttsProviderId)
        assertEquals(AudioProviderConfig.PROVIDER_ANDROID_STT, cfg.sttProviderId)
        assertEquals(AudioProviderConfig.PROVIDER_ANDROID_MEDIA_PLAYER, cfg.playerProviderId)
        assertEquals(AudioProviderConfig.PROVIDER_LOCAL_TEXT_MATCHING, cfg.assessmentProviderId)
    }

    @Test
    fun `reading enums cover all CEFR levels, question types, and audio statuses`() {
        assertEquals(listOf("ALL", "A1", "A2", "B1", "B2", "C1", "C2"), ReadingCefrLevel.entries.map { it.code })
        assertEquals(ReadingQuestionType.TRUE_FALSE, ReadingQuestionType.fromWire("true_false"))
        assertEquals(ReadingQuestionType.SHORT_ANSWER, ReadingQuestionType.fromWire("short_answer"))
        assertEquals(ReadingQuestionType.MCQ, ReadingQuestionType.fromWire("unknown"))
        assertEquals(
            listOf("Ready", "Loading", "Playing", "Paused", "Completed", "Error", "Unsupported"),
            AudioStatus.entries.map { it.label }
        )
    }

    @Test
    fun `reading accent enum maps bangladeshi british and us codes cleanly`() {
        assertEquals(com.example.domain.model.ReadingAccent.BANGLADESHI, com.example.domain.model.ReadingAccent.fromCode("en-BD"))
        assertEquals(com.example.domain.model.ReadingAccent.BANGLADESHI, com.example.domain.model.ReadingAccent.fromCode("bangladeshi"))
        assertEquals(com.example.domain.model.ReadingAccent.BRITISH, com.example.domain.model.ReadingAccent.fromCode("en-GB"))
        assertEquals(com.example.domain.model.ReadingAccent.BRITISH, com.example.domain.model.ReadingAccent.fromCode("british"))
        assertEquals(com.example.domain.model.ReadingAccent.US, com.example.domain.model.ReadingAccent.fromCode("en-US"))
        assertEquals(com.example.domain.model.ReadingAccent.US, com.example.domain.model.ReadingAccent.fromCode(null))
    }

    @Test
    fun `android reading viewmodels expose single-arg Application constructor for ViewModelProvider`() {
        val settingsCtor = com.example.feature.reading.ReadingSettingsViewModel::class.java
            .getConstructor(android.app.Application::class.java)
        val readerCtor = com.example.feature.reading.PassageReaderViewModel::class.java
            .getConstructor(android.app.Application::class.java)
        val dashboardCtor = com.example.feature.reading.ReadingDashboardViewModel::class.java
            .getConstructor()
        assertTrue(settingsCtor != null && readerCtor != null && dashboardCtor != null)
    }

    @Test
    fun `bengali splitter and alignment pair multi-line passage translation onto sentences missing bn`() {
        val sentences = listOf(
            ReadingSentence("s_1", 0, "My best friend is Sumon.", ""),
            ReadingSentence("s_2", 1, "He is ten years old.", ""),
            ReadingSentence("s_3", 2, "He helps me with my lessons.", "সে আমাকে পড়াশোনায় সাহায্য করে।")
        )
        val aligned = ReadingSentenceSplitter.alignSentenceTranslations(
            sentences = sentences,
            bengaliTranslation = "আমার সবচেয়ে ভালো বন্ধু সুমন।\nতার বয়স দশ বছর।\nঅন্য বাক্য।"
        )
        assertEquals("আমার সবচেয়ে ভালো বন্ধু সুমন।", aligned[0].bn)
        assertEquals("তার বয়স দশ বছর।", aligned[1].bn)
        // Preserve already-present sentence.bn
        assertEquals("সে আমাকে পড়াশোনায় সাহায্য করে।", aligned[2].bn)
    }

    @Test
    fun `reading dashboard filter detects temporary level, category, or search filters`() {
        val defaultState = com.example.feature.reading.ReadingDashboardFilterState(
            selectedLevel = "A2",
            profileLevel = "A2"
        )
        assertEquals(false, defaultState.isTemporaryFilterActive)
        assertEquals(true, defaultState.copy(selectedLevel = "B1").isTemporaryFilterActive)
        assertEquals(true, defaultState.copy(selectedCategoryId = "cat_1").isTemporaryFilterActive)
        assertEquals(true, defaultState.copy(searchQuery = "park").isTemporaryFilterActive)
    }

    @Test
    fun `reading practice modes include only Listen and Read and Read Aloud`() {
        assertEquals(
            listOf(
                com.example.domain.model.ReadingPracticeMode.LISTEN_AND_READ,
                com.example.domain.model.ReadingPracticeMode.READ_ALOUD
            ),
            com.example.domain.model.ReadingPracticeMode.entries
        )
    }
}
