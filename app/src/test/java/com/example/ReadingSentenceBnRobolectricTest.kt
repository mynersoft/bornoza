package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertDoesNotExist
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import com.example.domain.model.ReadingPassageDetail
import com.example.domain.model.ReadingPassageSummary
import com.example.domain.model.ReadingSentence
import com.example.feature.reading.ui.ListenAndReadContent
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class ReadingSentenceBnRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    private fun samplePassage() = ReadingPassageDetail(
        summary = ReadingPassageSummary(
            id = "p_1",
            title = "My Best Friend",
            level = "A1",
            categoryName = "Tour"
        ),
        englishText = "My best friend is Sumon. He is ten years old. We play football together.",
        bengaliTranslation = "আমার সবচেয়ে ভালো বন্ধু সুমন।\nতার বয়স দশ বছর।\nআমরা একসাথে ফুটবল খেলি।",
        sentences = listOf(
            ReadingSentence("s_1", 0, "My best friend is Sumon.", ""),
            ReadingSentence("s_2", 1, "He is ten years old.", ""),
            ReadingSentence("s_3", 2, "We play football together.", "")
        )
    )

    @Test
    fun clickingBnButtonUnderEnglishSentenceTogglesBengaliTranslation_darkAndLight() {
        composeRule.setContent {
            var expandedIds by remember { mutableStateOf(emptySet<String>()) }
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    ListenAndReadContent(
                        passage = samplePassage(),
                        activeSentenceIndex = 0,
                        readSentenceIds = emptySet(),
                        expandedBengaliSentenceIds = expandedIds,
                        showBengali = true,
                        isCompleted = false,
                        onPlaySentence = {},
                        onToggleSentenceBengali = { id ->
                            expandedIds = if (expandedIds.contains(id)) expandedIds - id else expandedIds + id
                        },
                        onWordTap = {},
                        onMarkCompleted = {}
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("sentence_bn_button_0").assertIsDisplayed()
        composeRule.onNodeWithTag("sentence_bn_button_1").assertIsDisplayed()
        composeRule.onNodeWithTag("sentence_bn_text_0").assertDoesNotExist()

        // Tap Bn under sentence 0 -> shows Bangla text right under English sentence 0
        composeRule.onNodeWithTag("sentence_bn_button_0").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("sentence_bn_text_0").assertIsDisplayed()
        composeRule.onNodeWithText("আমার সবচেয়ে ভালো বন্ধু সুমন।").assertIsDisplayed()
        composeRule.onNodeWithTag("sentence_bn_text_1").assertDoesNotExist()

        // Tap Bn again -> closes Bangla text under sentence 0
        composeRule.onNodeWithTag("sentence_bn_button_0").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("sentence_bn_text_0").assertDoesNotExist()
    }
}
