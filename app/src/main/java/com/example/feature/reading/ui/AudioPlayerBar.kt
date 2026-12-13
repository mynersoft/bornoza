package com.example.feature.reading.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Pause
import androidx.compose.material.icons.filled.PlayArrow
import androidx.compose.material.icons.filled.Replay
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.SkipPrevious
import androidx.compose.material.icons.filled.Stop
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.unit.dp
import com.example.feature.reading.audio.AudioManagerState
import com.example.feature.reading.audio.AudioStatus

@Composable
fun AudioPlayerBar(
    audioState: AudioManagerState,
    sentenceCount: Int,
    onPlayPassage: () -> Unit,
    onPause: () -> Unit,
    onResume: () -> Unit,
    onStop: () -> Unit,
    onReplay: () -> Unit,
    onPrevious: () -> Unit,
    onNext: () -> Unit,
    modifier: Modifier = Modifier
) {
    val pal = readingPalette()

    Surface(
        shape = RoundedCornerShape(18.dp),
        color = pal.card,
        border = BorderStroke(1.dp, pal.border),
        shadowElevation = 2.dp,
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                AudioStatusChip(status = audioState.status)
                Text(
                    text = if (sentenceCount > 0) {
                        "Sentence ${audioState.activeSentenceIndex + 1} / $sentenceCount"
                    } else "No sentences",
                    style = MaterialTheme.typography.labelMedium,
                    color = pal.textSecondary
                )
            }

            if (!audioState.errorMessage.isNullOrBlank()) {
                Text(
                    text = audioState.errorMessage,
                    style = MaterialTheme.typography.bodySmall,
                    color = pal.missing
                )
            }

            // Primary playback transport controls
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                IconButton(
                    onClick = onPrevious,
                    enabled = sentenceCount > 0 && audioState.activeSentenceIndex > 0,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("audio_prev_button")
                ) {
                    Icon(Icons.Filled.SkipPrevious, contentDescription = "Previous sentence")
                }

                when (audioState.status) {
                    AudioStatus.PLAYING, AudioStatus.LOADING -> {
                        Button(
                            onClick = onPause,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = pal.amber,
                                contentColor = pal.onPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("audio_pause_button")
                        ) {
                            Icon(Icons.Filled.Pause, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Pause")
                        }
                    }

                    AudioStatus.PAUSED -> {
                        Button(
                            onClick = onResume,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = pal.primary,
                                contentColor = pal.onPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("audio_resume_button")
                        ) {
                            Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Resume")
                        }
                    }

                    else -> {
                        Button(
                            onClick = onPlayPassage,
                            enabled = sentenceCount > 0,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = pal.primary,
                                contentColor = pal.onPrimary
                            ),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("audio_play_all_button")
                        ) {
                            Icon(Icons.Filled.PlayArrow, contentDescription = null, modifier = Modifier.size(18.dp))
                            Spacer(Modifier.width(4.dp))
                            Text("Play All")
                        }
                    }
                }

                IconButton(
                    onClick = onNext,
                    enabled = sentenceCount > 0 && audioState.activeSentenceIndex < sentenceCount - 1,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("audio_next_button")
                ) {
                    Icon(Icons.Filled.SkipNext, contentDescription = "Next sentence")
                }

                IconButton(
                    onClick = onReplay,
                    enabled = sentenceCount > 0,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("audio_replay_button")
                ) {
                    Icon(Icons.Filled.Replay, contentDescription = "Replay")
                }

                IconButton(
                    onClick = onStop,
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("audio_stop_button")
                ) {
                    Icon(Icons.Filled.Stop, contentDescription = "Stop")
                }
            }
        }
    }
}


