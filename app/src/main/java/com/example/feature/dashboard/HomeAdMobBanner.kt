package com.example.feature.dashboard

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
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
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
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.BuildConfig
import com.example.ui.theme.LocalIsDarkTheme
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdRequest
import com.google.android.gms.ads.AdSize
import com.google.android.gms.ads.AdView
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.MobileAds
import java.util.concurrent.atomic.AtomicBoolean

object HomeAdMobManager {
    private const val TEST_ADAPTIVE_BANNER_UNIT_ID = "ca-app-pub-3940256099942544/9214589741"
    private val initialized = AtomicBoolean(false)

    fun resolveHomeBannerAdUnitId(): String {
        val configured = BuildConfig.ADMOB_HOME_BANNER_AD_UNIT_ID.trim()
        return configured.ifBlank { TEST_ADAPTIVE_BANNER_UNIT_ID }
    }

    fun isTestAdUnitId(adUnitId: String = resolveHomeBannerAdUnitId()): Boolean =
        adUnitId.startsWith("ca-app-pub-3940256099942544/")

    fun ensureInitialized(context: Context): Boolean {
        if (initialized.get()) return true
        return runCatching {
            MobileAds.initialize(context.applicationContext) {}
            initialized.set(true)
            true
        }.getOrDefault(false)
    }
}

/**
 * Google AdMob Adaptive Banner exclusively for the Home Screen.
 */
@Composable
fun HomeAdMobBanner(
    isOnline: Boolean,
    modifier: Modifier = Modifier
) {
    if (!isOnline) return

    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    val isDark = LocalIsDarkTheme.current
    val adUnitId = remember { HomeAdMobManager.resolveHomeBannerAdUnitId() }
    var adFailed by remember { mutableStateOf(false) }
    var adViewRef by remember { mutableStateOf<AdView?>(null) }

    LaunchedEffect(context) {
        HomeAdMobManager.ensureInitialized(context)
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
                .testTag("home_admob_banner_card")
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 10.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Text(
                    text = "Sponsored",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.Medium,
                    color = mutedColor,
                    modifier = Modifier.align(Alignment.Start)
                )

                BoxWithConstraints(
                    modifier = Modifier
                        .fillMaxWidth()
                        .heightIn(min = 50.dp),
                    contentAlignment = Alignment.Center
                ) {
                    val adWidthDp = maxWidth.value.toInt().coerceIn(280, 560)
                    AndroidView(
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("home_admob_adview"),
                        factory = { ctx ->
                            runCatching {
                                AdView(ctx).apply {
                                    setAdSize(
                                        AdSize.getCurrentOrientationAnchoredAdaptiveBannerAdSize(
                                            ctx,
                                            adWidthDp
                                        )
                                    )
                                    this.adUnitId = adUnitId
                                    adListener = object : AdListener() {
                                        override fun onAdLoaded() {
                                            adFailed = false
                                        }

                                        override fun onAdFailedToLoad(error: LoadAdError) {
                                            adFailed = true
                                        }
                                    }
                                    loadAd(AdRequest.Builder().build())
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
                                av.adUnitId = adUnitId
                            }
                        }
                    )
                }
            }
        }
    }
}
