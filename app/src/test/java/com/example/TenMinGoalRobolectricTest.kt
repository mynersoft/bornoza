package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onFirst
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import com.example.core.network.api.DailyPlanCefrLevelsDto
import com.example.core.network.api.DailyPlanDto
import com.example.core.network.api.DailyPlanStrand1Dto
import com.example.core.network.api.DailyPlanTodayProgressDto
import com.example.core.network.api.PlanPatternDto
import com.example.core.network.api.PlanPatternExampleDto
import com.example.core.network.api.PlanRecallWordDto
import com.example.feature.dailyplan.DailyPlanScreenContent
import com.example.feature.dailyplan.DailyPlanUiState
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class TenMinGoalRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    private fun samplePlan(): DailyPlanDto {
        val words = listOf(
            PlanRecallWordDto(
                id = "w1",
                word = "resilient",
                meaning = "স্থিতিস্থাপক / দৃঢ়চেতা",
                pronunciation = "rɪˈzɪl.jənt",
                partOfSpeech = "adjective",
                level = "B1",
                exampleEn = "She remained resilient despite every setback.",
                exampleBn = "সব বাধার পরও তিনি দৃঢ়চেতা ছিলেন।",
                isDueReview = true
            ),
            PlanRecallWordDto(
                id = "w2",
                word = "clarify",
                meaning = "স্পষ্ট করা",
                partOfSpeech = "verb",
                level = "B1",
                isPreviouslyLearned = true
            )
        )
        val patterns = listOf(
            PlanPatternDto(
                id = "p1",
                title = "Would you mind + Verb-ing?",
                meaning = "আপনি কি ... করতে কিছু মনে করবেন?",
                level = "B1",
                explanation = "Polite request structure.",
                isCompletedRevision = true,
                examples = listOf(
                    PlanPatternExampleDto(
                        en = "Would you mind opening the window?",
                        bn = "আপনি কি জানালাটা খুলতে কিছু মনে করবেন?"
                    )
                )
            ),
            PlanPatternDto(
                id = "p2",
                title = "Not only ... but also ...",
                meaning = "শুধু ... নয় বরং ... ও",
                level = "B1",
                examples = emptyList()
            )
        )
        return DailyPlanDto(
            goalName = "10 min Goal",
            revisionGoalMinutes = 10,
            cefrLevels = DailyPlanCefrLevelsDto(vocabulary = "B1", patterns = "B1", reading = "B1"),
            todayProgress = DailyPlanTodayProgressDto(completedCount = 0, totalStrands = 2, percentComplete = 0),
            revisionPatterns = patterns,
            strand1 = DailyPlanStrand1Dto(words = words, pattern = patterns.first())
        )
    }

    @Test
    fun tenMinGoal_displaysCefrVocabAndPatternRevisionDecks() {
        val plan = samplePlan()
        composeRule.setContent {
            var state by remember { mutableStateOf(DailyPlanUiState(plan = plan)) }
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    DailyPlanScreenContent(
                        state = state,
                        isOnline = true,
                        onBack = {},
                        onRefresh = {},
                        onOpenProfile = {},
                        onOpenPlacement = {},
                        onClosePlacement = {},
                        onSelectPlacementAnswer = { _, _ -> },
                        onSubmitPlacement = {},
                        onToggleGoalTimer = {
                            state = state.copy(isGoalTimerRunning = !state.isGoalTimerRunning)
                        },
                        onResetGoalTimer = {
                            state = state.copy(goalRemainingSeconds = 600, isGoalTimerRunning = false)
                        },
                        onSelectTrack = { track -> state = state.copy(activeStrand = track) },
                        onSelectVocabIndex = { idx -> state = state.copy(activeVocabIndex = idx) },
                        onUpdateRecallInput = { id, text ->
                            state = state.copy(recallInputs = state.recallInputs + (id to text))
                        },
                        onToggleWordRevealed = { id ->
                            val next = if (id in state.revealedWordIds) state.revealedWordIds - id else state.revealedWordIds + id
                            state = state.copy(revealedWordIds = next)
                        },
                        onRevealWord = { id -> state = state.copy(revealedWordIds = state.revealedWordIds + id) },
                        onMarkWordRevisedAndNext = { id, total ->
                            val nextIdx = (state.activeVocabIndex + 1).coerceAtMost(total - 1)
                            state = state.copy(
                                revisedWordIds = state.revisedWordIds + id,
                                revealedWordIds = state.revealedWordIds + id,
                                activeVocabIndex = nextIdx
                            )
                        },
                        onSelectPatternIndex = { idx -> state = state.copy(activePatternIndex = idx) },
                        onMarkPatternPracticedAndNext = { id, total ->
                            val nextIdx = (state.activePatternIndex + 1).coerceAtMost(total - 1)
                            state = state.copy(
                                practicedPatternIds = state.practicedPatternIds + id,
                                activePatternIndex = nextIdx
                            )
                        },
                        onSpeak = {},
                        onCompleteTrack = {},
                        showAdBanner = false
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("10 min Goal", useUnmergedTree = true).onFirst().assertIsDisplayed()
        composeRule.onNodeWithTag("ten_min_goal_hero_card").assertIsDisplayed()
        composeRule.onNodeWithText("Vocab: B1", useUnmergedTree = true).assertIsDisplayed()
        composeRule.onNodeWithText("Patterns: B1", useUnmergedTree = true).assertIsDisplayed()
        composeRule.onNodeWithText("10:00", useUnmergedTree = true).assertIsDisplayed()

        // Scroll to and reveal Vocabulary spotlight word
        composeRule.onNodeWithTag("daily_plan_lazy_list")
            .performScrollToNode(hasTestTag("vocab_spotlight_card"))
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("স্থিতিস্থাপক / দৃঢ়চেতা", useUnmergedTree = true).onFirst().assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_reveal_button").performScrollTo().performClick()
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("resilient", useUnmergedTree = true).onFirst().assertIsDisplayed()

        // Switch to Pattern Revision track & verify CEFR B1 patterns appear
        composeRule.onNodeWithTag("daily_plan_lazy_list")
            .performScrollToNode(hasTestTag("daily_plan_tab_strand2"))
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("daily_plan_tab_strand2").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("daily_plan_lazy_list")
            .performScrollToNode(hasTestTag("pattern_practiced_button"))
        composeRule.waitForIdle()
        composeRule.onAllNodesWithText("Would you mind + Verb-ing?", useUnmergedTree = true).onFirst().assertIsDisplayed()
        composeRule.onAllNodesWithText("আপনি কি ... করতে কিছু মনে করবেন?", useUnmergedTree = true).onFirst().assertIsDisplayed()
    }
}
