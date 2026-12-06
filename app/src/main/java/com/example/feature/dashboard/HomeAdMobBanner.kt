package com.example.feature.dashboard

import android.content.Context
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import com.example.core.ads.AdMobManager
import com.example.core.ads.AdUnitFormat
import com.example.core.ads.BannerAdMode
import com.example.core.ads.ReusableBannerAd

object HomeAdMobManager {
    fun resolveHomeBannerAdUnitId(): String =
        AdMobManager.resolveAdUnitId(AdUnitFormat.BANNER_ANCHORED)

    fun isTestAdUnitId(adUnitId: String = resolveHomeBannerAdUnitId()): Boolean =
        AdMobManager.isTestAdUnitId(adUnitId)

    fun ensureInitialized(context: Context): Boolean =
        AdMobManager.ensureInitialized(context)
}

/**
 * Backwards-compatible anchored adaptive AdMob banner delegating to [ReusableBannerAd].
 */
@Composable
fun HomeAdMobBanner(
    isOnline: Boolean,
    modifier: Modifier = Modifier
) {
    ReusableBannerAd(
        isOnline = isOnline,
        mode = BannerAdMode.AnchoredAdaptive,
        cardTestTag = "home_admob_banner_card",
        adViewTestTag = "home_admob_adview",
        modifier = modifier
    )
}
