package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.performScrollToNode
import com.example.core.common.UiState
import com.example.domain.model.DailyWordsData
import com.example.domain.model.UserProfile
import com.example.domain.model.VocabWord
import com.example.feature.dashboard.DashboardActionState
import com.example.feature.dashboard.DashboardScreen
import com.example.feature.dashboard.HomeAdMobBanner
import com.example.feature.dashboard.HomeAdMobManager
import com.example.feature.vocabulary.LocalVocabDarkTheme
import com.example.feature.vocabulary.VocabActionFeedback
import com.example.feature.vocabulary.WordDetailDeckScreen
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class HomeAdMobUnitTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun homeAdMobManager_resolvesValidBannerAdUnitId() {
        val unitId = HomeAdMobManager.resolveHomeBannerAdUnitId()
        assertTrue("Expected valid AdMob unit id format, got $unitId", unitId.startsWith("ca-app-pub-"))
        assertTrue(unitId.contains("/"))
    }

    @Test
    fun homeAdMobBanner_hidesCleanlyWhenOffline() {
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    HomeAdMobBanner(isOnline = false)
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("home_admob_banner_card").assertDoesNotExist()
    }

    @Test
    fun dashboardHomeScreen_rendersCleanlyWithHomeOnlyAdMobSlotInDarkTheme() {
        val profile = UserProfile(
            id = "u1",
            userId = "u1",
            displayName = "Mahir Hasan",
            email = "mahir@example.com",
            streakDays = 5,
            currentDay = 2,
            dailyGoalMinutes = 20
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    DashboardScreen(
                        profileState = UiState.Success(profile),
                        sessionsState = UiState.Success(emptyList()),
                        fallbackEmail = "mahir@example.com",
                        isEmailVerified = true,
                        actionState = DashboardActionState(),
                        isOnline = false,
                        onOpenProfile = {},
                        onOpenSessions = {},
                        onOpenSecurity = {},
                        onSignOut = {}
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("home_theme_toggle_button").assertIsDisplayed()
        composeRule.onNodeWithTag("home_admob_banner_card").assertDoesNotExist()
    }

    @Test
    fun learnWordScreen_hidesBottomAdMobBannerWhenOffline() {
        val sampleWord = VocabWord(
            id = "w1",
            word = "apple",
            meaning = "আপেল",
            pronunciation = "/'æpl/",
            partOfSpeech = "noun",
            level = "A1",
            categoryName = "Food"
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(
                    LocalIsDarkTheme provides true,
                    LocalVocabDarkTheme provides true
                ) {
                    WordDetailDeckScreen(
                        dailyState = UiState.Success(DailyWordsData(words = listOf(sampleWord))),
                        deck = listOf(sampleWord),
                        currentIndex = 0,
                        autoPronounce = false,
                        feedback = VocabActionFeedback(),
                        onBack = {},
                        onRetry = {},
                        onMove = {},
                        onToggleBookmark = {},
                        onKnowWord = { _, _ -> },
                        isOnlineOverride = false
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("vocab_previous_button").assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_next_button").assertIsDisplayed()
        composeRule.onNodeWithTag("home_admob_banner_card").assertDoesNotExist()
    }

    @Test
    fun learnWordScreen_mountsBottomAdMobBannerContainerSafelyWhenOnline() {
        val sampleWord = VocabWord(
            id = "w1",
            word = "apple",
            meaning = "আপেল",
            pronunciation = "/'æpl/",
            partOfSpeech = "noun",
            level = "A1",
            categoryName = "Food"
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(
                    LocalIsDarkTheme provides true,
                    LocalVocabDarkTheme provides true
                ) {
                    WordDetailDeckScreen(
                        dailyState = UiState.Success(DailyWordsData(words = listOf(sampleWord))),
                        deck = listOf(sampleWord),
                        currentIndex = 0,
                        autoPronounce = false,
                        feedback = VocabActionFeedback(),
                        onBack = {},
                        onRetry = {},
                        onMove = {},
                        onToggleBookmark = {},
                        onKnowWord = { _, _ -> },
                        isOnlineOverride = true
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("vocab_detail_list").performScrollToNode(hasTestTag("vocab_previous_button"))
        composeRule.onNodeWithTag("vocab_previous_button").assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_next_button").assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_learn_word_admob_container").assertExists()
    }
}
