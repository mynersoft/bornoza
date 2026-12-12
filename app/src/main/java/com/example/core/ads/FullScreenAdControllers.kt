package com.example.core.ads

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.os.SystemClock
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.remember
import androidx.compose.ui.platform.LocalContext
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.google.android.gms.ads.AdError
import com.google.android.gms.ads.FullScreenContentCallback
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.appopen.AppOpenAd
import com.google.android.gms.ads.interstitial.InterstitialAd
import com.google.android.gms.ads.interstitial.InterstitialAdLoadCallback
import com.google.android.gms.ads.rewarded.RewardItem
import com.google.android.gms.ads.rewarded.RewardedAd
import com.google.android.gms.ads.rewarded.RewardedAdLoadCallback
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAd
import com.google.android.gms.ads.rewardedinterstitial.RewardedInterstitialAdLoadCallback
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow

tailrec fun Context.findActivity(): Activity? = when (this) {
    is Activity -> this
    is ContextWrapper -> baseContext.findActivity()
    else -> null
}

/**
 * Reusable Interstitial Ad controller with preloading, automatic reload after dismissal,
 * frequency/cooldown gating, and safe fallback when offline or unavailable.
 */
class InterstitialAdController(
    customAdUnitId: String? = null,
    private val minCooldownMs: Long = DEFAULT_COOLDOWN_MS,
    private val nowMsProvider: () -> Long = SystemClock::elapsedRealtime
) {
    val adUnitId: String = AdMobManager.resolveAdUnitId(AdUnitFormat.INTERSTITIAL, customAdUnitId)

    private var interstitialAd: InterstitialAd? = null
    private var lastShownAtMs: Long? = null

    private val _isLoaded = MutableStateFlow(false)
    val isLoaded: StateFlow<Boolean> = _isLoaded.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _isShowing = MutableStateFlow(false)
    val isShowing: StateFlow<Boolean> = _isShowing.asStateFlow()

    fun isCooldownElapsed(nowMs: Long = nowMsProvider()): Boolean {
        val last = lastShownAtMs ?: return true
        return (nowMs - last) >= minCooldownMs
    }

    fun canShowNow(isOnline: Boolean = true, nowMs: Long = nowMsProvider()): Boolean =
        AdMobManager.isAdsEnabled() &&
            isOnline &&
            interstitialAd != null &&
            !_isShowing.value &&
            isCooldownElapsed(nowMs)

    internal fun recordShownForTest(atMs: Long = nowMsProvider()) {
        lastShownAtMs = atMs
    }

    fun preload(context: Context, isOnline: Boolean = true) {
        if (!AdMobManager.isAdsEnabled() || !isOnline || interstitialAd != null || _isLoading.value) return
        val appContext = context.applicationContext ?: context
        AdMobManager.ensureInitialized(appContext)
        _isLoading.value = true
        runCatching {
            InterstitialAd.load(
                appContext,
                adUnitId,
                AdMobManager.buildAdRequest(),
                object : InterstitialAdLoadCallback() {
                    override fun onAdLoaded(ad: InterstitialAd) {
                        interstitialAd = ad
                        _isLoading.value = false
                        _isLoaded.value = true
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        interstitialAd = null
                        _isLoading.value = false
                        _isLoaded.value = false
                    }
                }
            )
        }.onFailure {
            interstitialAd = null
            _isLoading.value = false
            _isLoaded.value = false
        }
    }

    fun showIfReady(
        activity: Activity?,
        isOnline: Boolean = true,
        respectCooldown: Boolean = true,
        preloadNext: Boolean = true,
        onFinished: () -> Unit
    ): Boolean {
        val ad = interstitialAd
        val nowMs = nowMsProvider()
        val allowed = !respectCooldown || isCooldownElapsed(nowMs)
        if (!AdMobManager.isAdsEnabled() || !isOnline || activity == null || ad == null || _isShowing.value || !allowed) {
            if (AdMobManager.isAdsEnabled() && isOnline && activity != null && ad == null && preloadNext) {
                preload(activity, isOnline = true)
            }
            onFinished()
            return false
        }

        _isShowing.value = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdShowedFullScreenContent() {
                lastShownAtMs = nowMsProvider()
            }

            override fun onAdDismissedFullScreenContent() {
                interstitialAd = null
                _isLoaded.value = false
                _isShowing.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onFinished()
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                interstitialAd = null
                _isLoaded.value = false
                _isShowing.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onFinished()
            }
        }

        val shown = runCatching {
            ad.show(activity)
            true
        }.getOrElse {
            interstitialAd = null
            _isLoaded.value = false
            _isShowing.value = false
            onFinished()
            false
        }
        return shown
    }

    companion object {
        const val DEFAULT_COOLDOWN_MS = 90_000L
    }
}

/**
 * Reusable Rewarded Ad controller wrapping `RewardedAd.load`, `FullScreenContentCallback`,
 * and `OnUserEarnedRewardListener`.
 */
class RewardedAdController(
    customAdUnitId: String? = null
) {
    val adUnitId: String = AdMobManager.resolveAdUnitId(AdUnitFormat.REWARDED, customAdUnitId)

    private var rewardedAd: RewardedAd? = null

    private val _isLoaded = MutableStateFlow(false)
    val isLoaded: StateFlow<Boolean> = _isLoaded.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    private val _isShowing = MutableStateFlow(false)
    val isShowing: StateFlow<Boolean> = _isShowing.asStateFlow()

    fun preload(context: Context, isOnline: Boolean = true) {
        if (!AdMobManager.isAdsEnabled() || !isOnline || rewardedAd != null || _isLoading.value) return
        val appContext = context.applicationContext ?: context
        AdMobManager.ensureInitialized(appContext)
        _isLoading.value = true
        runCatching {
            RewardedAd.load(
                appContext,
                adUnitId,
                AdMobManager.buildAdRequest(),
                object : RewardedAdLoadCallback() {
                    override fun onAdLoaded(ad: RewardedAd) {
                        rewardedAd = ad
                        _isLoading.value = false
                        _isLoaded.value = true
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        rewardedAd = null
                        _isLoading.value = false
                        _isLoaded.value = false
                    }
                }
            )
        }.onFailure {
            rewardedAd = null
            _isLoading.value = false
            _isLoaded.value = false
        }
    }

    fun show(
        activity: Activity?,
        isOnline: Boolean = true,
        preloadNext: Boolean = true,
        onRewardEarned: (RewardItem) -> Unit,
        onClosed: () -> Unit = {},
        onUnavailable: () -> Unit = {}
    ): Boolean {
        val ad = rewardedAd
        if (!AdMobManager.isAdsEnabled() || !isOnline || activity == null || ad == null || _isShowing.value) {
            if (AdMobManager.isAdsEnabled() && isOnline && activity != null && ad == null && preloadNext) {
                preload(activity, isOnline = true)
            }
            onUnavailable()
            return false
        }

        _isShowing.value = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                rewardedAd = null
                _isLoaded.value = false
                _isShowing.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onClosed()
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                rewardedAd = null
                _isLoaded.value = false
                _isShowing.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onUnavailable()
            }
        }

        return runCatching {
            ad.show(activity) { rewardItem ->
                onRewardEarned(rewardItem)
            }
            true
        }.getOrElse {
            rewardedAd = null
            _isLoaded.value = false
            _isShowing.value = false
            onUnavailable()
            false
        }
    }
}

/**
 * Reusable Rewarded Interstitial Ad controller wrapping `RewardedInterstitialAd.load`.
 */
class RewardedInterstitialAdController(
    customAdUnitId: String? = null
) {
    val adUnitId: String =
        AdMobManager.resolveAdUnitId(AdUnitFormat.REWARDED_INTERSTITIAL, customAdUnitId)

    private var rewardedInterstitialAd: RewardedInterstitialAd? = null

    private val _isLoaded = MutableStateFlow(false)
    val isLoaded: StateFlow<Boolean> = _isLoaded.asStateFlow()

    private val _isLoading = MutableStateFlow(false)
    val isLoading: StateFlow<Boolean> = _isLoading.asStateFlow()

    fun preload(context: Context, isOnline: Boolean = true) {
        if (!AdMobManager.isAdsEnabled() || !isOnline || rewardedInterstitialAd != null || _isLoading.value) return
        val appContext = context.applicationContext ?: context
        AdMobManager.ensureInitialized(appContext)
        _isLoading.value = true
        runCatching {
            RewardedInterstitialAd.load(
                appContext,
                adUnitId,
                AdMobManager.buildAdRequest(),
                object : RewardedInterstitialAdLoadCallback() {
                    override fun onAdLoaded(ad: RewardedInterstitialAd) {
                        rewardedInterstitialAd = ad
                        _isLoading.value = false
                        _isLoaded.value = true
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        rewardedInterstitialAd = null
                        _isLoading.value = false
                        _isLoaded.value = false
                    }
                }
            )
        }.onFailure {
            rewardedInterstitialAd = null
            _isLoading.value = false
            _isLoaded.value = false
        }
    }

    fun show(
        activity: Activity?,
        isOnline: Boolean = true,
        preloadNext: Boolean = true,
        onRewardEarned: (RewardItem) -> Unit,
        onClosed: () -> Unit = {},
        onUnavailable: () -> Unit = {}
    ): Boolean {
        val ad = rewardedInterstitialAd
        if (!AdMobManager.isAdsEnabled() || !isOnline || activity == null || ad == null) {
            if (AdMobManager.isAdsEnabled() && isOnline && activity != null && ad == null && preloadNext) {
                preload(activity, isOnline = true)
            }
            onUnavailable()
            return false
        }

        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                rewardedInterstitialAd = null
                _isLoaded.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onClosed()
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                rewardedInterstitialAd = null
                _isLoaded.value = false
                if (preloadNext && AdMobManager.isAdsEnabled()) preload(activity, isOnline = true)
                onUnavailable()
            }
        }

        return runCatching {
            ad.show(activity) { rewardItem ->
                onRewardEarned(rewardItem)
            }
            true
        }.getOrElse {
            rewardedInterstitialAd = null
            _isLoaded.value = false
            onUnavailable()
            false
        }
    }
}

/**
 * Reusable App Open Ad controller following Google AdMob's 4-hour freshness policy.
 */
class AppOpenAdController(
    customAdUnitId: String? = null,
    private val maxAdAgeMs: Long = FOUR_HOURS_MS,
    private val nowMsProvider: () -> Long = SystemClock::elapsedRealtime
) {
    val adUnitId: String = AdMobManager.resolveAdUnitId(AdUnitFormat.APP_OPEN, customAdUnitId)

    private var appOpenAd: AppOpenAd? = null
    private var loadedAtMs: Long = 0L
    private var isLoadingAd = false
    private var isShowingAd = false

    fun isAdFresh(loadedTimestampMs: Long = loadedAtMs, nowMs: Long = nowMsProvider()): Boolean {
        if (loadedTimestampMs <= 0L) return false
        return (nowMs - loadedTimestampMs) < maxAdAgeMs
    }

    fun isAdAvailable(): Boolean = AdMobManager.isAdsEnabled() && appOpenAd != null && isAdFresh()

    fun load(context: Context, isOnline: Boolean = true) {
        if (!AdMobManager.isAdsEnabled() || !isOnline || isLoadingAd || isAdAvailable()) return
        val appContext = context.applicationContext ?: context
        AdMobManager.ensureInitialized(appContext)
        isLoadingAd = true
        runCatching {
            AppOpenAd.load(
                appContext,
                adUnitId,
                AdMobManager.buildAdRequest(),
                object : AppOpenAd.AppOpenAdLoadCallback() {
                    override fun onAdLoaded(ad: AppOpenAd) {
                        appOpenAd = ad
                        loadedAtMs = nowMsProvider()
                        isLoadingAd = false
                    }

                    override fun onAdFailedToLoad(error: LoadAdError) {
                        appOpenAd = null
                        isLoadingAd = false
                    }
                }
            )
        }.onFailure {
            appOpenAd = null
            isLoadingAd = false
        }
    }

    fun showIfAvailable(
        activity: Activity?,
        isOnline: Boolean = true,
        onComplete: () -> Unit = {}
    ): Boolean {
        if (!AdMobManager.isAdsEnabled() || !isOnline || activity == null || isShowingAd) {
            onComplete()
            return false
        }
        if (!isAdAvailable()) {
            appOpenAd = null
            load(activity, isOnline = true)
            onComplete()
            return false
        }

        val ad = appOpenAd ?: run {
            onComplete()
            return false
        }
        isShowingAd = true
        ad.fullScreenContentCallback = object : FullScreenContentCallback() {
            override fun onAdDismissedFullScreenContent() {
                appOpenAd = null
                isShowingAd = false
                if (AdMobManager.isAdsEnabled()) load(activity, isOnline = true)
                onComplete()
            }

            override fun onAdFailedToShowFullScreenContent(error: AdError) {
                appOpenAd = null
                isShowingAd = false
                if (AdMobManager.isAdsEnabled()) load(activity, isOnline = true)
                onComplete()
            }
        }
        return runCatching {
            ad.show(activity)
            true
        }.getOrElse {
            appOpenAd = null
            isShowingAd = false
            onComplete()
            false
        }
    }

    companion object {
        const val FOUR_HOURS_MS = 4L * 60L * 60L * 1000L
    }
}

@Composable
fun rememberInterstitialAdController(
    isOnline: Boolean,
    customAdUnitId: String? = null,
    minCooldownMs: Long = InterstitialAdController.DEFAULT_COOLDOWN_MS,
    preloadOnStart: Boolean = true
): InterstitialAdController {
    val context = LocalContext.current
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    val controller = remember(customAdUnitId, minCooldownMs) {
        InterstitialAdController(customAdUnitId = customAdUnitId, minCooldownMs = minCooldownMs)
    }
    LaunchedEffect(context, isOnline, adsEnabled, preloadOnStart) {
        if (preloadOnStart && isOnline && adsEnabled) {
            controller.preload(context, isOnline = true)
        }
    }
    return controller
}

@Composable
fun rememberRewardedAdController(
    isOnline: Boolean,
    customAdUnitId: String? = null,
    preloadOnStart: Boolean = true
): RewardedAdController {
    val context = LocalContext.current
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    val controller = remember(customAdUnitId) {
        RewardedAdController(customAdUnitId = customAdUnitId)
    }
    LaunchedEffect(context, isOnline, adsEnabled, preloadOnStart) {
        if (preloadOnStart && isOnline && adsEnabled) {
            controller.preload(context, isOnline = true)
        }
    }
    return controller
}

@Composable
fun rememberRewardedInterstitialAdController(
    isOnline: Boolean,
    customAdUnitId: String? = null,
    preloadOnStart: Boolean = true
): RewardedInterstitialAdController {
    val context = LocalContext.current
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    val controller = remember(customAdUnitId) {
        RewardedInterstitialAdController(customAdUnitId = customAdUnitId)
    }
    LaunchedEffect(context, isOnline, adsEnabled, preloadOnStart) {
        if (preloadOnStart && isOnline && adsEnabled) {
            controller.preload(context, isOnline = true)
        }
    }
    return controller
}
