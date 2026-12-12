package com.example.core.ads

import android.content.Context
import android.view.View
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.ui.theme.LocalIsDarkTheme
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError

/**
 * Supported AdMob Banner sizing modes aligned with Google's official Android documentation:
 * - [AnchoredAdaptive]: Fixed-height adaptive banner anchored to top/bottom or static slot.
 * - [InlineAdaptive]: Flexible-height adaptive banner embedded inside scrollable feeds.
 * - [FixedStandard]: Classic 320x50 standard banner (`AdSize.BANNER`).
 */
sealed class BannerAdMode(val defaultFormat: AdUnitFormat) {
    data object AnchoredAdaptive : BannerAdMode(AdUnitFormat.BANNER_ANCHORED)
    data class InlineAdaptive(val maxHeightDp: Int = 220) : BannerAdMode(AdUnitFormat.BANNER_INLINE)
    data object FixedStandard : BannerAdMode(AdUnitFormat.BANNER_FIXED)

    internal fun createAdSize(context: Context, widthDp: Int): AdSize = when (this) {
        is AnchoredAdaptive -> AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(context, widthDp)
        is InlineAdaptive -> if (maxHeightDp > 0) {
            AdSize.getInlineAdaptiveBannerAdSize(widthDp, maxHeightDp)
        } else {
            AdSize.getCurrentOrientationInlineAdaptiveBannerAdSize(context, widthDp)
        }
        is FixedStandard -> AdSize.BANNER
    }
}

/**
 * Reusable Google AdMob Banner Composable supporting Anchored Adaptive, Inline Adaptive,
 * and Fixed Standard banners with lifecycle pause/resume/destroy, offline hiding,
 * graceful load failure collapse, and Material 3 dark/light theming.
 */
@Composable
fun ReusableBannerAd(
    isOnline: Boolean,
    modifier: Modifier = Modifier,
    mode: BannerAdMode = BannerAdMode.AnchoredAdaptive,
    adUnitId: String? = null,
    showSponsoredLabel: Boolean = true,
    sponsoredLabel: String = "Sponsored",
    cardStyled: Boolean = true,
    cardTestTag: String = "reusable_admob_banner_card",
    adViewTestTag: String = "reusable_admob_adview",
    minWidthDp: Int = 280,
    maxWidthDp: Int = 560,
    minHeight: Dp = 50.dp
) {
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    if (!isOnline || !adsEnabled) return

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val isDark = LocalIsDarkTheme.current
    val resolvedAdUnitId = remember(mode, adUnitId) {
        AdMobManager.resolveAdUnitId(format = mode.defaultFormat, customAdUnitId = adUnitId)
    }

    var adFailed by remember(resolvedAdUnitId, mode) { mutableStateOf(false) }
    var adViewRef by remember(resolvedAdUnitId, mode) { mutableStateOf<AdView?>(null) }

    LaunchedEffect(context) {
        AdMobManager.ensureInitialized(context)
    }

    DisposableEffect(lifecycleOwner, adViewRef) {
        val currentAdView = adViewRef
        val observer = LifecycleEventObserver { _, event ->
            when (event) {
                Lifecycle.Event.ON_RESUME -> runCatching { currentAdView?.resume() }
                Lifecycle.Event.ON_PAUSE -> runCatching { currentAdView?.pause() }
                else -> Unit
            }
        }
        lifecycleOwner.lifecycle.addObserver(observer)
        onDispose {
            lifecycleOwner.lifecycle.removeObserver(observer)
            runCatching { currentAdView?.destroy() }
        }
    }

    AnimatedVisibility(
        visible = !adFailed,
        enter = expandVertically() + fadeIn(),
        exit = shrinkVertically() + fadeOut()
    ) {
        val bannerSlot: @Composable (Modifier) -> Unit = { slotModifier ->
            BoxWithConstraints(
                modifier = slotModifier
                    .fillMaxWidth()
                    .heightIn(min = minHeight),
                contentAlignment = Alignment.Center
            ) {
                val safeMin = minWidthDp.coerceAtLeast(240)
                val safeMax = maxWidthDp.coerceAtLeast(safeMin)
                val adWidthDp = maxWidth.value.toInt().coerceIn(safeMin, safeMax)
                AndroidView(
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag(adViewTestTag),
                    factory = { ctx ->
                        runCatching {
                            AdView(ctx).apply {
                                setAdSize(mode.createAdSize(ctx, adWidthDp))
                                this.adUnitId = resolvedAdUnitId
                                adListener = object : AdListener() {
                                    override fun onAdLoaded() {
                                        adFailed = false
                                    }

                                    override fun onAdFailedToLoad(error: LoadAdError) {
                                        adFailed = true
                                    }
                                }
                                loadAd(AdMobManager.buildAdRequest())
                            }.also { created ->
                                adViewRef = created
                            }
                        }.getOrElse {
                            adFailed = true
                            View(ctx)
                        }
                    },
                    update = { view ->
                        val av = view as? AdView ?: return@AndroidView
                        if (av.adUnitId.isNullOrBlank()) {
                            av.adUnitId = resolvedAdUnitId
                        }
                    }
                )
            }
        }

        if (cardStyled) {
            val cardBg = if (isDark) Color(0xFF131C31) else Color.White
            val borderColor = if (isDark) Color(0xFF23304A) else Color(0xFFE5E7EB)
            val mutedColor = if (isDark) Color(0xFF94A3B8) else Color(0xFF6B7280)

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = cardBg,
                border = BorderStroke(1.dp, borderColor),
                modifier = modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "Sponsored banner advertisement" }
                    .testTag(cardTestTag)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 10.dp, vertical = 8.dp),
                    verticalArrangement = Arrangement.spacedBy(6.dp),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    if (showSponsoredLabel) {
                        Text(
                            text = sponsoredLabel,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Medium,
                            color = mutedColor,
                            modifier = Modifier.align(Alignment.Start)
                        )
                    }
                    bannerSlot(Modifier)
                }
            }
        } else {
            Box(
                modifier = modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "Sponsored banner advertisement" }
                    .testTag(cardTestTag),
                contentAlignment = Alignment.Center
            ) {
                bannerSlot(Modifier)
            }
        }
    }
}

/**
 * Scaffold `bottomBar`-ready anchored adaptive banner respecting `WindowInsets.safeDrawing`
 * bottom/horizontal edges and responsive tablet max-width constraints.
 */
@Composable
fun SafeAreaBottomBannerAd(
    isOnline: Boolean,
    modifier: Modifier = Modifier,
    visible: Boolean = true,
    adUnitId: String? = null,
    mode: BannerAdMode = BannerAdMode.AnchoredAdaptive,
    containerTestTag: String = "safe_area_admob_bottom_container",
    cardTestTag: String = "reusable_admob_banner_card",
    adViewTestTag: String = "reusable_admob_adview"
) {
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    Box(
        modifier = modifier
            .fillMaxWidth()
            .windowInsetsPadding(
                WindowInsets.safeDrawing.only(
                    WindowInsetsSides.Bottom + WindowInsetsSides.Horizontal
                )
            )
            .testTag(containerTestTag),
        contentAlignment = Alignment.Center
    ) {
        if (visible && adsEnabled) {
            ReusableBannerAd(
                isOnline = isOnline,
                mode = mode,
                adUnitId = adUnitId,
                cardTestTag = cardTestTag,
                adViewTestTag = adViewTestTag,
                modifier = Modifier
                    .widthIn(max = 600.dp)
                    .padding(horizontal = 16.dp, vertical = 10.dp)
            )
        }
    }
}
