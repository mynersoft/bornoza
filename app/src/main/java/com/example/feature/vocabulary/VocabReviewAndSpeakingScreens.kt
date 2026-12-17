package com.example.feature.vocabulary

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.remember
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.core.audio.VocabAudioPlayer
import com.example.core.common.UiState
import com.example.domain.model.ReviewTabData

private data class ReviewTabOption(val key: String, val label: String)

private val reviewTabOptions = listOf(
    ReviewTabOption("due", "Due Today"),
    ReviewTabOption("difficult", "Difficult"),
    ReviewTabOption("learning", "Learning"),
    ReviewTabOption("mastered", "Mastered")
)

@Composable
fun VocabReviewScreen(
    selectedTab: String,
    reviewState: UiState<ReviewTabData>,
    feedback: VocabActionFeedback,
    onBack: () -> Unit,
    onSelectTab: (String) -> Unit,
    onSubmitReview: (vocabularyId: String, quality: Int) -> Unit
) {
    val pal = vocabPalette()
    val context = LocalContext.current
    val player = remember { VocabAudioPlayer(context) }
    DisposableEffect(Unit) { onDispose { player.release() } }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = pal.background,
        topBar = {
            VocabTopBar(
                title = "Smart Review",
                subtitle = "Spaced Repetition (SM-2)",
                onBack = onBack
            )
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
                .padding(horizontal = 16.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Column(modifier = Modifier.widthIn(max = 600.dp)) {
                val counts = (reviewState as? UiState.Success)?.data?.counts
                LazyRow(
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    contentPadding = PaddingValues(vertical = 8.dp)
                ) {
                    items(reviewTabOptions, key = { it.key }) { opt ->
                        val count = when (opt.key) {
                            "due" -> counts?.due
                            "difficult" -> counts?.difficult
                            "learning" -> counts?.learning
                            "mastered" -> counts?.mastered
                            else -> null
                        }
                        FilterChip(
                            selected = selectedTab == opt.key,
                            onClick = { onSelectTab(opt.key) },
                            label = { Text(if (count != null) "${opt.label} ($count)" else opt.label) },
                            modifier = Modifier.testTag("vocab_review_tab_${opt.key}")
                        )
                    }
                }

                if (!feedback.message.isNullOrBlank()) {
                    VocabFeedbackBanner(
                        message = feedback.message,
                        isError = feedback.isError,
                        modifier = Modifier.padding(bottom = 8.dp)
                    )
                }

                when (reviewState) {
                    is UiState.Loading -> VocabLoadingSkeleton()
                    is UiState.Error -> VocabErrorState(
                        message = reviewState.message,
                        onRetry = { onSelectTab(selectedTab) }
                    )
                    is UiState.Success -> {
                        val itemsList = reviewState.data.items
                        if (itemsList.isEmpty()) {
                            VocabEmptyState(
                                title = "All caught up!",
                                subtitle = when (selectedTab) {
                                    "due" -> "No vocabulary words are due for review right now."
                                    "difficult" -> "No difficult words flagged yet."
                                    "mastered" -> "Keep reviewing words to reach Mastered status (5+ reps & 30d interval)."
                                    else -> "No words in this bucket yet."
                                },
                                icon = Icons.Filled.Replay
                            )
                        } else {
                            LazyColumn(
                                verticalArrangement = Arrangement.spacedBy(12.dp),
                                contentPadding = PaddingValues(bottom = 20.dp)
                            ) {
                                items(itemsList, key = { it.id }) { word ->
                                    Surface(
                                        shape = RoundedCornerShape(18.dp),
                                        color = pal.card,
                                        border = BorderStroke(1.dp, pal.border),
                                        modifier = Modifier.fillMaxWidth()
                                    ) {
                                        Column(
                                            modifier = Modifier.padding(16.dp),
                                            verticalArrangement = Arrangement.spacedBy(10.dp)
                                        ) {
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.SpaceBetween,
                                                verticalAlignment = Alignment.CenterVertically
                                            ) {
                                                Column(modifier = Modifier.weight(1f)) {
                                                    Text(
                                                        text = word.word,
                                                        style = MaterialTheme.typography.titleLarge,
                                                        fontWeight = FontWeight.Bold,
                                                        color = pal.textPrimary
                                                    )
                                                    VocabVerbFormsLine(verbForms = word.verbForms, compact = true)
                                                    Text(
                                                        text = "${word.meaning} · Interval ${word.progress.intervalDays}d · Rep ${word.progress.repetition}",
                                                        style = MaterialTheme.typography.bodySmall,
                                                        color = pal.textSecondary
                                                    )
                                                }
                                                IconButton(
                                                    onClick = { player.play(word.word) },
                                                    modifier = Modifier.minimumInteractiveComponentSize()
                                                ) {
                                                    Icon(
                                                        imageVector = Icons.AutoMirrored.Filled.VolumeUp,
                                                        contentDescription = "Listen",
                                                        tint = pal.primary
                                                    )
                                                }
                                            }
                                            Row(
                                                modifier = Modifier.fillMaxWidth(),
                                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                                            ) {
                                                ReviewRateButton("Again", 1, false, !feedback.busy, Modifier.weight(1f)) {
                                                    onSubmitReview(word.id, 1)
                                                }
                                                ReviewRateButton("Hard", 3, false, !feedback.busy, Modifier.weight(1f)) {
                                                    onSubmitReview(word.id, 3)
                                                }
                                                ReviewRateButton("Good", 4, true, !feedback.busy, Modifier.weight(1f)) {
                                                    onSubmitReview(word.id, 4)
                                                }
                                                ReviewRateButton("Easy", 5, true, !feedback.busy, Modifier.weight(1f)) {
                                                    onSubmitReview(word.id, 5)
                                                }
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReviewRateButton(
    label: String,
    quality: Int,
    positive: Boolean,
    enabled: Boolean,
    modifier: Modifier,
    onClick: () -> Unit
) {
    val pal = vocabPalette()
    OutlinedButton(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(12.dp),
        contentPadding = PaddingValues(horizontal = 4.dp, vertical = 8.dp),
        colors = ButtonDefaults.outlinedButtonColors(
            contentColor = if (positive) pal.primary else pal.gold
        ),
        border = BorderStroke(1.dp, if (positive) pal.primary.copy(alpha = 0.45f) else pal.gold.copy(alpha = 0.45f)),
        modifier = modifier
            .minimumInteractiveComponentSize()
            .testTag("vocab_review_q_$quality")
    ) {
        Text(label, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.Bold)
    }
}
