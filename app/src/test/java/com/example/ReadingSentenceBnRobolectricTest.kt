package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasScrollToNodeAction
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import com.example.domain.model.ReadingDashboardData
import com.example.domain.model.ReadingDashboardStats
import com.example.domain.model.ReadingPassageDetail
import com.example.domain.model.ReadingPassageSummary
import com.example.domain.model.ReadingSentence
import com.example.domain.model.ReadingWeeklyDay
import com.example.feature.reading.ReadingDashboardFilterState
import com.example.feature.reading.ui.ListenAndReadContent
import com.example.feature.reading.ui.ReadingDashboardBody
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

    @Test
    fun readingDashboardBody_omitsTodaysAndWeeklyActivityCards() {
        val sampleData = ReadingDashboardData(
            stats = ReadingDashboardStats(
                dailyGoalMinutes = 15,
                todayMinutes = 10,
                completedPassagesCount = 2,
                totalPublishedPassages = 10,
                streakDays = 3,
                longestStreak = 5,
                totalReadingMinutes = 45
            ),
            continueReading = ReadingPassageSummary(
                id = "p_1",
                title = "My Best Friend",
                level = "A1",
                progressPercent = 40
            ),
            weekRangeLabel = "Nov 22 - Nov 28",
            weeklyActivity = listOf(
                ReadingWeeklyDay("2026-11-28", "28", "Sat", isToday = true, minutes = 10, completedCount = 1, isActive = true)
            )
        )

        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    ReadingDashboardBody(
                        data = sampleData,
                        filterState = ReadingDashboardFilterState(
                            isLoadingPassages = false,
                            passages = listOf(sampleData.continueReading!!)
                        ),
                        onSelectSection = {},
                        onSelectLevel = {},
                        onSelectCategory = {},
                        onSearchChange = {},
                        onClearFilters = {},
                        onLoadMore = {},
                        onOpenPassage = {}
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithText("Today's Reading Goal").assertDoesNotExist()
        composeRule.onNodeWithText("Weekly Activity").assertDoesNotExist()
        composeRule.onNodeWithTag("continue_reading_card").assertIsDisplayed()
    }

    @Test
    fun listenAndReadContent_nextPassageButton_respectsReadOnlyGuard() {
        var markedCount = 0
        var nextClicks = 0
        var readOnly by mutableStateOf(true)
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    ListenAndReadContent(
                        passage = samplePassage(),
                        activeSentenceIndex = 0,
                        readSentenceIds = emptySet(),
                        expandedBengaliSentenceIds = emptySet(),
                        showBengali = true,
                        isCompleted = false,
                        isReadOnlyMode = readOnly,
                        nextPassageTitle = "A Walk in the Park",
                        onPlaySentence = {},
                        onToggleSentenceBengali = {},
                        onWordTap = {},
                        onMarkCompleted = { markedCount++ },
                        onNextPassage = { nextClicks++ }
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("mark_passage_completed_button").assertDoesNotExist()
        composeRule.onNodeWithTag("reading_listen_readonly_notice").assertDoesNotExist()
        composeRule.onNode(hasScrollToNodeAction())
            .performScrollToNode(hasTestTag("next_passage_button"))
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("next_passage_button").assertIsDisplayed()
        composeRule.onNodeWithText("A Walk in the Park").assertIsDisplayed()

        // In read-only mode, Next Passage navigates without marking completed
        composeRule.onNodeWithTag("next_passage_button").performClick()
        composeRule.waitForIdle()
        org.junit.Assert.assertEquals(1, nextClicks)
        org.junit.Assert.assertEquals(0, markedCount)

        // In normal mode, Next Passage marks completed and navigates
        readOnly = false
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("next_passage_button").performClick()
        composeRule.waitForIdle()
        org.junit.Assert.assertEquals(2, nextClicks)
        org.junit.Assert.assertEquals(1, markedCount)
    }
}
