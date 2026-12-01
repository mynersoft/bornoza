package com.example.feature.reading.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material.icons.filled.BookmarkAdd
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.example.feature.reading.WordPopupState

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun WordPopupSheet(
    state: WordPopupState,
    onListenWord: () -> Unit,
    onSaveToVocabulary: () -> Unit,
    onDismiss: () -> Unit
) {
    if (!state.isVisible) return

    val pal = readingPalette()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
    val lookup = state.lookup

    ModalBottomSheet(
        onDismissRequest = onDismiss,
        sheetState = sheetState,
        containerColor = pal.card
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 20.dp)
                .padding(bottom = 28.dp)
                .testTag("word_popup_sheet"),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = lookup?.word?.ifBlank { state.word } ?: state.word,
                        style = MaterialTheme.typography.headlineSmall,
                        fontWeight = FontWeight.Bold,
                        color = pal.textPrimary
                    )
                    val meta = listOfNotNull(
                        lookup?.pronunciation?.takeIf { it.isNotBlank() },
                        lookup?.partOfSpeech?.takeIf { it.isNotBlank() }
                    ).joinToString(" · ")
                    if (meta.isNotBlank()) {
                        Text(
                            text = meta,
                            style = MaterialTheme.typography.labelMedium,
                            color = pal.primary
                        )
                    }
                }
                IconButton(
                    onClick = onDismiss,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("word_popup_close_button")
                ) {
                    Icon(Icons.Filled.Close, contentDescription = "Close", tint = pal.textSecondary)
                }
            }

            HorizontalDivider(color = pal.border)

            when {
                state.isLoading && lookup == null -> {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(vertical = 16.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        CircularProgressIndicator(color = pal.primary, modifier = Modifier.size(28.dp))
                    }
                }

                !state.error.isNullOrBlank() -> {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = pal.missingBg,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Text(
                            text = state.error,
                            style = MaterialTheme.typography.bodySmall,
                            color = pal.missing,
                            modifier = Modifier.padding(12.dp)
                        )
                    }
                }

                else -> {
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = pal.primaryContainer.copy(alpha = 0.5f),
                        border = BorderStroke(1.dp, pal.primary.copy(alpha = 0.25f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Text(
                                text = "Bengali Meaning",
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                color = pal.primary
                            )
                            Text(
                                text = lookup?.meaningBn?.takeIf { it.isNotBlank() }
                                    ?: "Dictionary entry not found yet. Save this word to build your vocabulary.",
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.Medium,
                                color = pal.textPrimary
                            )
                            if (!lookup?.example.isNullOrBlank()) {
                                Spacer(Modifier.height(2.dp))
                                Text(
                                    text = "Example: ${lookup?.example}",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = pal.textSecondary
                                )
                            }
                        }
                    }
                }
            }

            if (!state.message.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(10.dp),
                    color = pal.matchedBg,
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Text(
                        text = state.message,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        color = pal.matched,
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                    )
                }
            }

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                OutlinedButton(
                    onClick = onListenWord,
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("word_popup_listen_button")
                ) {
                    Icon(Icons.AutoMirrored.Filled.VolumeUp, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Listen", maxLines = 1)
                }

                Button(
                    onClick = onSaveToVocabulary,
                    enabled = !state.isSaving && !state.savedDone,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = if (state.savedDone) pal.matched else pal.primary,
                        contentColor = pal.onPrimary
                    ),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .weight(1.3f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("word_popup_save_button")
                ) {
                    when {
                        state.isSaving -> {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                strokeWidth = 2.dp,
                                color = pal.onPrimary
                            )
                            Spacer(Modifier.width(6.dp))
                            Text("Saving...", maxLines = 1)
                        }
                        state.savedDone -> {
                            Icon(Icons.Filled.CheckCircle, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Saved", maxLines = 1)
                        }
                        else -> {
                            Icon(Icons.Filled.BookmarkAdd, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Save Word", maxLines = 1)
                        }
                    }
                }
            }
        }
    }
}
