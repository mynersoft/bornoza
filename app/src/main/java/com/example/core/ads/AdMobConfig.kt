package com.example.core.ads

import android.content.Context
import com.example.BuildConfig
import com.example.core.network.NetworkClient
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.MobileAds
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Supported Google AdMob ad formats with official Google demo/test ad unit IDs
 * from https://developers.google.com/admob/android/test-ads.
 */
enum class AdUnitFormat(val officialTestUnitId: String) {
    BANNER_ANCHORED("ca-app-pub-3940256099942544/9214589741"),
    BANNER_INLINE("ca-app-pub-3940256099942544/9214589741"),
    BANNER_FIXED("ca-app-pub-3940256099942544/6300978111"),
    INTERSTITIAL("ca-app-pub-3940256099942544/1033173712"),
    REWARDED("ca-app-pub-3940256099942544/5224354917"),
    REWARDED_INTERSTITIAL("ca-app-pub-3940256099942544/5354046379"),
    NATIVE("ca-app-pub-3940256099942544/2247696110"),
    APP_OPEN("ca-app-pub-3940256099942544/9257395921")
}

/**
 * Centralized Google Mobile Ads SDK initialization, ad unit resolution,
 * remote admin kill-switch synchronization, and request builder.
 */
object AdMobManager {
    const val OFFICIAL_TEST_PUBLISHER_PREFIX = "ca-app-pub-3940256099942544/"
    private const val PREFS_NAME = "bornoza_ad_prefs"
    private const val KEY_ADS_ENABLED = "ads_enabled"

    private val initScope = CoroutineScope(SupervisorJob() + Dispatchers.IO)
    private val initializeAttempted = AtomicBoolean(false)
    private val _isInitialized = MutableStateFlow(false)
    val isInitialized: StateFlow<Boolean> = _isInitialized.asStateFlow()

    private val _adsEnabled = MutableStateFlow(true)
    val adsEnabled: StateFlow<Boolean> = _adsEnabled.asStateFlow()

    fun isAdsEnabled(): Boolean = _adsEnabled.value

    fun hydrateCachedAdsEnabled(context: Context): Boolean {
        val appContext = context.applicationContext ?: context
        val cached = runCatching {
            appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .getBoolean(KEY_ADS_ENABLED, true)
        }.getOrDefault(true)
        _adsEnabled.value = cached
        return cached
    }

    fun setAdsEnabled(context: Context, enabled: Boolean) {
        _adsEnabled.value = enabled
        val appContext = context.applicationContext ?: context
        runCatching {
            appContext.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
                .edit()
                .putBoolean(KEY_ADS_ENABLED, enabled)
                .apply()
        }
    }

    internal fun setAdsEnabledForTest(enabled: Boolean) {
        _adsEnabled.value = enabled
    }

    suspend fun refreshRemoteAdConfig(context: Context): Boolean {
        val appContext = context.applicationContext ?: context
        return runCatching {
            val raw = NetworkClient.executePublicGetText("/api/v1/site-settings")
            val root = JSONObject(raw)
            val data = root.optJSONObject("data") ?: root
            val features = data.optJSONObject("features")
            val enabled = features?.optBoolean("adsEnabled", true) ?: true
            setAdsEnabled(appContext, enabled)
            enabled
        }.getOrElse {
            _adsEnabled.value
        }
    }

    fun ensureInitialized(
        context: Context,
        onComplete: (() -> Unit)? = null
    ): Boolean {
        if (!_adsEnabled.value) return false
        if (_isInitialized.value) {
            onComplete?.invoke()
            return true
        }
        val appContext = context.applicationContext ?: context
        return runCatching {
            if (initializeAttempted.compareAndSet(false, true)) {
                initScope.launch {
                    runCatching {
                        MobileAds.initialize(appContext) {
                            _isInitialized.value = true
                            onComplete?.invoke()
                        }
                    }.onFailure {
                        initializeAttempted.set(false)
                    }
                }
            } else {
                onComplete?.invoke()
            }
            true
        }.getOrElse {
            initializeAttempted.set(false)
            false
        }
    }

    fun resolveAdUnitId(
        format: AdUnitFormat,
        customAdUnitId: String? = null
    ): String {
        val custom = customAdUnitId?.trim().orEmpty()
        if (custom.isNotBlank() && isValidAdUnitId(custom)) return custom

        val configured = when (format) {
            AdUnitFormat.BANNER_ANCHORED -> BuildConfig.ADMOB_HOME_BANNER_AD_UNIT_ID
            AdUnitFormat.BANNER_INLINE -> BuildConfig.ADMOB_INLINE_BANNER_AD_UNIT_ID
            AdUnitFormat.BANNER_FIXED -> BuildConfig.ADMOB_FIXED_BANNER_AD_UNIT_ID
            AdUnitFormat.INTERSTITIAL -> BuildConfig.ADMOB_INTERSTITIAL_AD_UNIT_ID
            AdUnitFormat.REWARDED -> BuildConfig.ADMOB_REWARDED_AD_UNIT_ID
            AdUnitFormat.REWARDED_INTERSTITIAL -> BuildConfig.ADMOB_REWARDED_INTERSTITIAL_AD_UNIT_ID
            AdUnitFormat.NATIVE -> BuildConfig.ADMOB_NATIVE_AD_UNIT_ID
            AdUnitFormat.APP_OPEN -> BuildConfig.ADMOB_APP_OPEN_AD_UNIT_ID
        }.trim()

        return configured.takeIf { it.isNotBlank() && isValidAdUnitId(it) }
            ?: format.officialTestUnitId
    }

    fun isUsingTestAds(): Boolean =
        isTestAdUnitId(resolveAdUnitId(AdUnitFormat.BANNER_ANCHORED))

    fun isTestAdUnitId(adUnitId: String): Boolean =
        adUnitId.trim().startsWith(OFFICIAL_TEST_PUBLISHER_PREFIX)

    fun isValidAdUnitId(adUnitId: String): Boolean =
        Regex("""^ca-app-pub-\d{10,20}/\d{6,15}$""").matches(adUnitId.trim())

    fun buildAdRequest(): AdRequest = AdRequest.Builder().build()
}
