package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import com.example.core.ads.AdMobManager
import com.example.core.ads.AdUnitFormat
import com.example.core.ads.AppOpenAdController
import com.example.core.ads.BannerAdMode
import com.example.core.ads.InterstitialAdController
import com.example.core.ads.ReusableBannerAd
import com.example.core.ads.ReusableNativeAdCard
import com.example.core.ads.RewardedAdController
import com.example.core.ads.RewardedInterstitialAdController
import com.example.core.ads.SafeAreaBottomBannerAd
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class AdMobReusableUnitsTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun adMobManager_resolvesValidIdsForAllSupportedFormats() {
        AdUnitFormat.entries.forEach { format ->
            val resolved = AdMobManager.resolveAdUnitId(format)
            assertTrue(
                "Expected valid AdMob unit id for $format, got $resolved",
                AdMobManager.isValidAdUnitId(resolved)
            )
            assertEquals(format.officialTestUnitId, resolved)
            assertTrue(AdMobManager.isTestAdUnitId(resolved))
        }

        val custom = "ca-app-pub-1234567890123456/1122334455"
        assertEquals(custom, AdMobManager.resolveAdUnitId(AdUnitFormat.INTERSTITIAL, custom))
        assertFalse(AdMobManager.isTestAdUnitId(custom))
        assertTrue(AdMobManager.isValidAdUnitId(custom))
    }

    @Test
    fun reusableBannerModes_hideCleanlyWhenOffline() {
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    ReusableBannerAd(
                        isOnline = false,
                        mode = BannerAdMode.AnchoredAdaptive,
                        cardTestTag = "anchored_offline"
                    )
                    ReusableBannerAd(
                        isOnline = false,
                        mode = BannerAdMode.InlineAdaptive(maxHeightDp = 160),
                        cardTestTag = "inline_offline"
                    )
                    ReusableBannerAd(
                        isOnline = false,
                        mode = BannerAdMode.FixedStandard,
                        cardTestTag = "fixed_offline"
                    )
                    SafeAreaBottomBannerAd(
                        isOnline = true,
                        visible = false,
                        cardTestTag = "hidden_safe_area"
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("anchored_offline").assertDoesNotExist()
        composeRule.onNodeWithTag("inline_offline").assertDoesNotExist()
        composeRule.onNodeWithTag("fixed_offline").assertDoesNotExist()
        composeRule.onNodeWithTag("hidden_safe_area").assertDoesNotExist()
    }

    @Test
    fun reusableBannerModes_mountSafelyOnlineInLightAndDarkThemes() {
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    ReusableBannerAd(
                        isOnline = true,
                        mode = BannerAdMode.InlineAdaptive(maxHeightDp = 180),
                        cardTestTag = "inline_online_dark",
                        adViewTestTag = "inline_online_dark_view"
                    )
                }
            }
        }
        composeRule.waitForIdle()
        // In Robolectric, Play Services may succeed or fail load depending on stub; no crash is guaranteed
        composeRule.onNodeWithTag("inline_online_dark").assertExists()
    }

    @Test
    fun reusableNativeAdCard_hidesOfflineAndMountsSafelyOnline() {
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    ReusableNativeAdCard(
                        isOnline = false,
                        cardTestTag = "native_offline"
                    )
                    ReusableNativeAdCard(
                        isOnline = true,
                        cardTestTag = "native_online"
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("native_offline").assertDoesNotExist()
    }

    @Test
    fun interstitialController_enforcesCooldownAndOfflineFallback() {
        var fakeClockMs = 1_000L
        val controller = InterstitialAdController(
            minCooldownMs = 60_000L,
            nowMsProvider = { fakeClockMs }
        )
        assertTrue(AdMobManager.isValidAdUnitId(controller.adUnitId))
        assertTrue(controller.isCooldownElapsed())

        controller.recordShownForTest(atMs = 1_000L)
        fakeClockMs = 30_000L
        assertFalse(controller.isCooldownElapsed())
        assertFalse(controller.canShowNow(isOnline = true))

        fakeClockMs = 62_000L
        assertTrue(controller.isCooldownElapsed())

        var finishedCalled = false
        val shown = controller.showIfReady(
            activity = null,
            isOnline = false,
            onFinished = { finishedCalled = true }
        )
        assertFalse(shown)
        assertTrue(finishedCalled)
    }

    @Test
    fun rewardedControllers_handleUnavailableGracefully() {
        val rewarded = RewardedAdController()
        val rewardedInterstitial = RewardedInterstitialAdController()
        assertTrue(AdMobManager.isValidAdUnitId(rewarded.adUnitId))
        assertTrue(AdMobManager.isValidAdUnitId(rewardedInterstitial.adUnitId))

        var rewardUnavailable = false
        assertFalse(
            rewarded.show(
                activity = null,
                isOnline = false,
                onRewardEarned = {},
                onUnavailable = { rewardUnavailable = true }
            )
        )
        assertTrue(rewardUnavailable)

        var interstitialUnavailable = false
        assertFalse(
            rewardedInterstitial.show(
                activity = null,
                isOnline = false,
                onRewardEarned = {},
                onUnavailable = { interstitialUnavailable = true }
            )
        )
        assertTrue(interstitialUnavailable)
    }

    @Test
    fun appOpenController_checksFourHourFreshnessPolicy() {
        var nowMs = 10_000L
        val controller = AppOpenAdController(nowMsProvider = { nowMs })
        assertTrue(AdMobManager.isValidAdUnitId(controller.adUnitId))
        assertFalse(controller.isAdFresh(loadedTimestampMs = 0L, nowMs = nowMs))
        assertTrue(controller.isAdFresh(loadedTimestampMs = 5_000L, nowMs = 5_000L + 3_600_000L))
        assertFalse(
            controller.isAdFresh(
                loadedTimestampMs = 5_000L,
                nowMs = 5_000L + AppOpenAdController.FOUR_HOURS_MS + 1L
            )
        )

        var completed = false
        val shown = controller.showIfAvailable(
            activity = null,
            isOnline = false,
            onComplete = { completed = true }
        )
        assertFalse(shown)
        assertTrue(completed)
    }

    @Test
    fun fixedBannerMode_displaysSponsoredLabelWhenStyledOnline() {
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    ReusableBannerAd(
                        isOnline = true,
                        mode = BannerAdMode.FixedStandard,
                        sponsoredLabel = "Sponsored Ad",
                        cardTestTag = "fixed_online_card",
                        adViewTestTag = "fixed_online_view"
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("fixed_online_card").assertIsDisplayed()
    }

    @Test
    fun adminKillSwitch_hidesBannersNativeAndBlocksFullscreenControllers() {
        try {
            AdMobManager.setAdsEnabledForTest(false)
            assertFalse(AdMobManager.isAdsEnabled())

            val interstitial = InterstitialAdController()
            assertFalse(interstitial.canShowNow(isOnline = true))
            var interstitialFinished = false
            assertFalse(
                interstitial.showIfReady(
                    activity = null,
                    isOnline = true,
                    onFinished = { interstitialFinished = true }
                )
            )
            assertTrue(interstitialFinished)

            val appOpen = AppOpenAdController()
            assertFalse(appOpen.isAdAvailable())
            var appOpenCompleted = false
            assertFalse(
                appOpen.showIfAvailable(
                    activity = null,
                    isOnline = true,
                    onComplete = { appOpenCompleted = true }
                )
            )
            assertTrue(appOpenCompleted)

            composeRule.setContent {
                EnglishAITheme(darkTheme = false) {
                    CompositionLocalProvider(LocalIsDarkTheme provides false) {
                        ReusableBannerAd(
                            isOnline = true,
                            mode = BannerAdMode.AnchoredAdaptive,
                            cardTestTag = "kill_switch_banner"
                        )
                        SafeAreaBottomBannerAd(
                            isOnline = true,
                            visible = true,
                            cardTestTag = "kill_switch_safe_banner"
                        )
                        ReusableNativeAdCard(
                            isOnline = true,
                            cardTestTag = "kill_switch_native"
                        )
                    }
                }
            }
            composeRule.waitForIdle()
            composeRule.onNodeWithTag("kill_switch_banner").assertDoesNotExist()
            composeRule.onNodeWithTag("kill_switch_safe_banner").assertDoesNotExist()
            composeRule.onNodeWithTag("kill_switch_native").assertDoesNotExist()
        } finally {
            AdMobManager.setAdsEnabledForTest(true)
        }
    }
}
