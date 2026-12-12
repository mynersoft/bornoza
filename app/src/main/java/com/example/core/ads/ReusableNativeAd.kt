package com.example.core.ads

import android.content.Context
import android.graphics.Color as AndroidColor
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.Button
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.RatingBar
import android.widget.TextView
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Surface
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.ui.theme.LocalIsDarkTheme
import com.google.android.gms.ads.AdListener
import com.google.android.gms.ads.AdLoader
import com.google.android.gms.ads.LoadAdError
import com.google.android.gms.ads.nativead.AdChoicesView
import com.google.android.gms.ads.nativead.MediaView
import com.google.android.gms.ads.nativead.NativeAd
import com.google.android.gms.ads.nativead.NativeAdOptions
import com.google.android.gms.ads.nativead.NativeAdView

/**
 * Reusable Google AdMob Native Advanced card composable.
 * Follows Google's official Android Native Ad guide:
 * - Loads asynchronously with `AdLoader.Builder`
 * - Binds headline, body, icon, media, advertiser, star rating, CTA, and AdChoices into `NativeAdView`
 * - Includes required `"Ad"` attribution badge
 * - Destroys `NativeAd` on dispose or replacement to prevent memory leaks.
 */
@Composable
fun ReusableNativeAdCard(
    isOnline: Boolean,
    modifier: Modifier = Modifier,
    adUnitId: String? = null,
    showMedia: Boolean = true,
    cardTestTag: String = "reusable_admob_native_card"
) {
    val adsEnabled by AdMobManager.adsEnabled.collectAsStateWithLifecycle()
    if (!isOnline || !adsEnabled) return

    val context = LocalContext.current
    val isDark = LocalIsDarkTheme.current
    val resolvedAdUnitId = remember(adUnitId) {
        AdMobManager.resolveAdUnitId(format = AdUnitFormat.NATIVE, customAdUnitId = adUnitId)
    }

    var loadedNativeAd by remember(resolvedAdUnitId) { mutableStateOf<NativeAd?>(null) }
    var loadFailed by remember(resolvedAdUnitId) { mutableStateOf(false) }

    LaunchedEffect(context) {
        AdMobManager.ensureInitialized(context)
    }

    DisposableEffect(context, resolvedAdUnitId) {
        var isDisposed = false
        runCatching {
            val loader = AdLoader.Builder(context, resolvedAdUnitId)
                .forNativeAd { nativeAd ->
                    if (isDisposed) {
                        nativeAd.destroy()
                    } else {
                        loadedNativeAd?.destroy()
                        loadedNativeAd = nativeAd
                        loadFailed = false
                    }
                }
                .withAdListener(object : AdListener() {
                    override fun onAdFailedToLoad(error: LoadAdError) {
                        if (!isDisposed) {
                            loadFailed = true
                        }
                    }
                })
                .withNativeAdOptions(
                    NativeAdOptions.Builder()
                        .setAdChoicesPlacement(NativeAdOptions.ADCHOICES_TOP_RIGHT)
                        .build()
                )
                .build()
            loader.loadAd(AdMobManager.buildAdRequest())
        }.onFailure {
            loadFailed = true
        }

        onDispose {
            isDisposed = true
            runCatching { loadedNativeAd?.destroy() }
            loadedNativeAd = null
        }
    }

    val currentAd = loadedNativeAd
    AnimatedVisibility(
        visible = currentAd != null && !loadFailed,
        enter = expandVertically() + fadeIn(),
        exit = shrinkVertically() + fadeOut()
    ) {
        if (currentAd != null) {
            val cardBg = if (isDark) Color(0xFF131C31) else Color.White
            val borderColor = if (isDark) Color(0xFF23304A) else Color(0xFFE5E7EB)

            Surface(
                shape = RoundedCornerShape(16.dp),
                color = cardBg,
                border = BorderStroke(1.dp, borderColor),
                modifier = modifier
                    .fillMaxWidth()
                    .semantics { contentDescription = "Sponsored native advertisement" }
                    .testTag(cardTestTag)
            ) {
                AndroidView(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(12.dp),
                    factory = { ctx -> createNativeAdViewHolder(ctx, isDark, showMedia) },
                    update = { adView ->
                        bindNativeAdView(
                            adView = adView,
                            nativeAd = currentAd,
                            isDark = isDark,
                            showMedia = showMedia
                        )
                    }
                )
            }
        }
    }
}

private fun dpToPx(context: Context, dp: Int): Int =
    TypedValue.applyDimension(
        TypedValue.COMPLEX_UNIT_DIP,
        dp.toFloat(),
        context.resources.displayMetrics
    ).toInt()

private class NativeAdViewTags {
    lateinit var adBadge: TextView
    lateinit var advertiserView: TextView
    lateinit var adChoicesView: AdChoicesView
    lateinit var iconView: ImageView
    lateinit var headlineView: TextView
    lateinit var starRatingView: RatingBar
    lateinit var bodyView: TextView
    lateinit var mediaView: MediaView
    lateinit var ctaButton: Button
}

private fun createNativeAdViewHolder(
    context: Context,
    isDark: Boolean,
    showMedia: Boolean
): NativeAdView {
    val tags = NativeAdViewTags()
    val nativeAdView = NativeAdView(context)

    val root = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        layoutParams = ViewGroup.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        )
    }

    // Attribution header row: [Ad] + Advertiser + AdChoices
    val badgeRow = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            bottomMargin = dpToPx(context, 8)
        }
    }

    val badge = TextView(context).apply {
        text = "Ad"
        textSize = 11f
        setTypeface(Typeface.DEFAULT_BOLD)
        setPadding(dpToPx(context, 6), dpToPx(context, 2), dpToPx(context, 6), dpToPx(context, 2))
        background = GradientDrawable().apply {
            cornerRadius = dpToPx(context, 6).toFloat()
            setColor(AndroidColor.parseColor("#16A34A"))
        }
        setTextColor(AndroidColor.WHITE)
    }
    tags.adBadge = badge

    val advertiser = TextView(context).apply {
        textSize = 12f
        maxLines = 1
        ellipsize = TextUtils.TruncateAt.END
        layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f).apply {
            marginStart = dpToPx(context, 8)
        }
    }
    tags.advertiserView = advertiser

    val adChoices = AdChoicesView(context)
    tags.adChoicesView = adChoices

    badgeRow.addView(badge)
    badgeRow.addView(advertiser)
    badgeRow.addView(adChoices)
    root.addView(badgeRow)

    // Header: Icon + Headline + Rating
    val headerRow = LinearLayout(context).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        )
    }

    val icon = ImageView(context).apply {
        val iconSize = dpToPx(context, 44)
        layoutParams = LinearLayout.LayoutParams(iconSize, iconSize).apply {
            marginEnd = dpToPx(context, 10)
        }
        scaleType = ImageView.ScaleType.CENTER_CROP
    }
    tags.iconView = icon

    val titleCol = LinearLayout(context).apply {
        orientation = LinearLayout.VERTICAL
        layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
    }

    val headline = TextView(context).apply {
        textSize = 15f
        setTypeface(Typeface.DEFAULT_BOLD)
        maxLines = 2
        ellipsize = TextUtils.TruncateAt.END
    }
    tags.headlineView = headline

    val stars = RatingBar(context, null, android.R.attr.ratingBarStyleSmall).apply {
        numStars = 5
        stepSize = 0.5f
        setIsIndicator(true)
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.WRAP_CONTENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            topMargin = dpToPx(context, 2)
        }
    }
    tags.starRatingView = stars

    titleCol.addView(headline)
    titleCol.addView(stars)
    headerRow.addView(icon)
    headerRow.addView(titleCol)
    root.addView(headerRow)

    // Body copy
    val body = TextView(context).apply {
        textSize = 13f
        maxLines = 2
        ellipsize = TextUtils.TruncateAt.END
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            topMargin = dpToPx(context, 8)
        }
    }
    tags.bodyView = body
    root.addView(body)

    // Optional MediaView
    val media = MediaView(context).apply {
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            dpToPx(context, 150)
        ).apply {
            topMargin = dpToPx(context, 10)
        }
        visibility = if (showMedia) View.VISIBLE else View.GONE
    }
    tags.mediaView = media
    root.addView(media)

    // Call to Action Button
    val cta = Button(context).apply {
        isAllCaps = false
        textSize = 13f
        setTypeface(Typeface.DEFAULT_BOLD)
        minimumHeight = dpToPx(context, 48)
        setTextColor(AndroidColor.WHITE)
        background = GradientDrawable().apply {
            cornerRadius = dpToPx(context, 12).toFloat()
            setColor(AndroidColor.parseColor("#16A34A"))
        }
        layoutParams = LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply {
            topMargin = dpToPx(context, 10)
        }
    }
    tags.ctaButton = cta
    root.addView(cta)

    nativeAdView.addView(root)
    nativeAdView.tag = tags

    nativeAdView.adChoicesView = adChoices
    nativeAdView.iconView = icon
    nativeAdView.headlineView = headline
    nativeAdView.starRatingView = stars
    nativeAdView.advertiserView = advertiser
    nativeAdView.bodyView = body
    nativeAdView.mediaView = media
    nativeAdView.callToActionView = cta

    applyNativeThemeColors(tags, isDark)
    return nativeAdView
}

private fun applyNativeThemeColors(tags: NativeAdViewTags, isDark: Boolean) {
    val primaryText = if (isDark) AndroidColor.parseColor("#F1F5F9") else AndroidColor.parseColor("#0F172A")
    val secondaryText = if (isDark) AndroidColor.parseColor("#94A3B8") else AndroidColor.parseColor("#475569")
    tags.headlineView.setTextColor(primaryText)
    tags.bodyView.setTextColor(secondaryText)
    tags.advertiserView.setTextColor(secondaryText)
}

private fun bindNativeAdView(
    adView: NativeAdView,
    nativeAd: NativeAd,
    isDark: Boolean,
    showMedia: Boolean
) {
    val tags = adView.tag as? NativeAdViewTags ?: return
    applyNativeThemeColors(tags, isDark)

    tags.headlineView.text = nativeAd.headline.orEmpty()

    if (nativeAd.body.isNullOrBlank()) {
        tags.bodyView.visibility = View.GONE
    } else {
        tags.bodyView.visibility = View.VISIBLE
        tags.bodyView.text = nativeAd.body
    }

    if (nativeAd.advertiser.isNullOrBlank()) {
        tags.advertiserView.visibility = View.INVISIBLE
    } else {
        tags.advertiserView.visibility = View.VISIBLE
        tags.advertiserView.text = nativeAd.advertiser
    }

    val iconDrawable = nativeAd.icon?.drawable
    if (iconDrawable == null) {
        tags.iconView.visibility = View.GONE
    } else {
        tags.iconView.visibility = View.VISIBLE
        tags.iconView.setImageDrawable(iconDrawable)
    }

    val stars = nativeAd.starRating
    if (stars == null) {
        tags.starRatingView.visibility = View.GONE
    } else {
        tags.starRatingView.visibility = View.VISIBLE
        tags.starRatingView.rating = stars.toFloat()
    }

    if (nativeAd.callToAction.isNullOrBlank()) {
        tags.ctaButton.visibility = View.GONE
    } else {
        tags.ctaButton.visibility = View.VISIBLE
        tags.ctaButton.text = nativeAd.callToAction
    }

    if (showMedia && nativeAd.mediaContent != null) {
        tags.mediaView.visibility = View.VISIBLE
        tags.mediaView.mediaContent = nativeAd.mediaContent
    } else {
        tags.mediaView.visibility = View.GONE
    }

    adView.setNativeAd(nativeAd)
}
