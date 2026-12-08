package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performScrollToNode
import com.example.core.common.UiState
import com.example.data.local.OfflineEntityMappers.toDomain
import com.example.data.local.VocabularyEntity
import com.example.data.repository.ReadingRepository
import com.example.data.repository.VocabularyRepository
import com.example.domain.model.DailyWordsData
import com.example.domain.model.VocabExample
import com.example.domain.model.VocabWord
import com.example.feature.vocabulary.LocalVocabDarkTheme
import com.example.feature.vocabulary.VocabActionFeedback
import com.example.feature.vocabulary.WordDetailDeckScreen
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class LearnWordExamplesTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun parseVocabExamples_handlesStandardPartialStringAndTopLevelFallback() {
        val standard = JSONObject().put(
            "examples",
            JSONArray()
                .put(JSONObject().put("en", "Roses bloom in spring.").put("bn", "বসন্তে গোলাপ ফোটে।"))
                .put(JSONObject().put("en", "Only English example.").put("bn", ""))
                .put("Plain string example.")
        )
        val parsed = VocabularyRepository.parseVocabExamples(standard)
        assertEquals(3, parsed.size)
        assertEquals(VocabExample("Roses bloom in spring.", "বসন্তে গোলাপ ফোটে।"), parsed[0])
        assertEquals(VocabExample("Only English example.", ""), parsed[1])
        assertEquals(VocabExample("Plain string example.", ""), parsed[2])

        val topLevelFallback = JSONObject()
            .put("examples", JSONArray())
            .put("example", "Top-level fallback sentence.")
        val fallbackParsed = VocabularyRepository.parseVocabExamples(topLevelFallback)
        assertEquals(listOf(VocabExample("Top-level fallback sentence.", "")), fallbackParsed)
    }

    @Test
    fun readingSavedOfflineWord_retainsExampleThroughRoomEntityRoundTrip() {
        val examplesJson = ReadingRepository.buildReadingSavedExamplesJson(
            example = "Roses bloom in spring.",
            meaningBn = "ফোটা",
            existingExamplesJson = null
        )
        val entity = VocabularyEntity(
            userId = "u1",
            id = "offline_word_bloom",
            word = "bloom",
            slug = "bloom",
            meaning = "ফোটা",
            categoryName = "Reading Practice",
            examplesJson = examplesJson
        )
        val domain = entity.toDomain()
        assertEquals(1, domain.examples.size)
        assertEquals("Roses bloom in spring.", domain.examples[0].en)
        assertEquals("ফোটা", domain.examples[0].bn)
    }

    @Test
    fun learnWordScreen_displaysExamplesIncludingEnglishOnlyExamples() {
        val bloomWord = VocabWord(
            id = "w_bloom",
            word = "bloom",
            meaning = "ফোটা",
            pronunciation = "/bluːm/",
            partOfSpeech = "verb",
            level = "A1",
            categoryName = "Reading Practice",
            examples = listOf(
                VocabExample(en = "Roses bloom in spring.", bn = "ফোটা"),
                VocabExample(en = "Trees bloom early here.", bn = "")
            )
        )
        var shownWordId = ""

        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(
                    LocalIsDarkTheme provides false,
                    LocalVocabDarkTheme provides false
                ) {
                    WordDetailDeckScreen(
                        dailyState = UiState.Success(DailyWordsData(words = listOf(bloomWord))),
                        deck = listOf(bloomWord),
                        currentIndex = 0,
                        autoPronounce = false,
                        feedback = VocabActionFeedback(),
                        onBack = {},
                        onRetry = {},
                        onMove = {},
                        onToggleBookmark = {},
                        onKnowWord = { _, _ -> },
                        onWordShown = { shownWordId = it },
                        isOnlineOverride = false
                    )
                }
            }
        }
        composeRule.waitForIdle()

        assertEquals("w_bloom", shownWordId)
        composeRule.onNodeWithTag("vocab_detail_list").performScrollToNode(hasTestTag("vocab_examples_card"))
        composeRule.onNodeWithTag("vocab_examples_card").assertIsDisplayed()
        composeRule.onNodeWithText("Roses bloom in spring.").assertIsDisplayed()
        composeRule.onNodeWithText("Trees bloom early here.").assertIsDisplayed()
    }
}
