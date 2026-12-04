package com.example.feature.call

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.CallEnd
import androidx.compose.material.icons.filled.Cameraswitch
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.KeyboardArrowDown
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.PhoneInTalk
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.SkipNext
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableFloatStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import kotlin.math.roundToInt
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallRoomSummary
import com.example.feature.call.engine.CallConnectionPhase
import com.example.feature.call.engine.CallEngine
import com.example.ui.theme.LocalIsDarkTheme

@Composable
fun ActiveCallScreen(
    state: ActiveCallUiState,
    engine: CallEngine?,
    onToggleMic: () -> Unit,
    onToggleVideo: () -> Unit,
    onSwitchCamera: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onSkipNextRandom: () -> Unit = {},
    onMinimizeCall: () -> Unit = {},
    onLeaveCall: (endRoomForAll: Boolean) -> Unit
) {
    val context = LocalContext.current
    val isDark = LocalIsDarkTheme.current
    val stageBg = if (isDark) Color(0xFF070C14) else Color(0xFF101826)
    val tileBg = if (isDark) Color(0xFF111C2D) else Color(0xFF1A2436)
    val emerald = Color(0xFF10B981)

    BackHandler {
        onMinimizeCall()
    }

    val room = state.room
    if (room == null) {
        if (!state.isSearchingNextRandom) return
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(stageBg)
                .statusBarsPadding()
                .navigationBarsPadding()
                .padding(20.dp)
        ) {
            IconButton(
                onClick = onMinimizeCall,
                modifier = Modifier
                    .align(Alignment.TopStart)
                    .minimumInteractiveComponentSize()
                    .testTag("call_minimize_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.KeyboardArrowDown,
                    contentDescription = "Minimize call",
                    tint = Color.White
                )
            }
            Box(
                modifier = Modifier.fillMaxSize(),
                contentAlignment = Alignment.Center
            ) {
                RandomSearchingStageCard(
                    attemptCount = state.randomAttemptCount,
                    statusText = state.randomStatusText,
                    tileBg = tileBg,
                    emerald = emerald,
                    onCancel = { onLeaveCall(false) }
                )
            }
        }
        return
    }

    val selfId = room.selfUserId
    val remoteParticipants = room.participants.filter { it.userId != selfId }
    val engState = state.engineState
    val isRandomCall = state.isRandomSession || room.effectiveRandom
    val isGroupMode = !room.mode.isOneOnOne

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(stageBg)
    ) {
        // Video Stage
        Box(
            modifier = Modifier
                .fillMaxSize()
                .padding(top = 86.dp, bottom = 104.dp, start = 12.dp, end = 12.dp),
            contentAlignment = Alignment.Center
        ) {
            when {
                remoteParticipants.isEmpty() -> {
                    WaitingStageCard(
                        room = room,
                        isRandomCall = isRandomCall,
                        randomStatusText = state.randomStatusText,
                        phase = engState.phase,
                        tileBg = tileBg,
                        emerald = emerald,
                        onSkipNextRandom = onSkipNextRandom,
                        onCopyCode = { code -> copyRoomCode(context, code) }
                    )
                }

                remoteParticipants.size == 1 -> {
                    val peer = remoteParticipants.first()
                    RemoteParticipantTile(
                        participant = peer,
                        hasVideoStream = engState.remoteVideoAvailable.contains(peer.userId) && peer.videoEnabled,
                        streamVersion = engState.remoteStreamsVersion,
                        engine = engine,
                        tileBg = tileBg,
                        modifier = Modifier.fillMaxSize()
                    )
                }

                else -> {
                    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
                        val columns = if (maxWidth >= 640.dp || remoteParticipants.size >= 5) 3 else 2
                        LazyVerticalGrid(
                            columns = GridCells.Fixed(columns),
                            modifier = Modifier.fillMaxSize(),
                            contentPadding = PaddingValues(4.dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            items(remoteParticipants, key = { it.userId }) { peer ->
                                RemoteParticipantTile(
                                    participant = peer,
                                    hasVideoStream = engState.remoteVideoAvailable.contains(peer.userId) && peer.videoEnabled,
                                    streamVersion = engState.remoteStreamsVersion,
                                    engine = engine,
                                    tileBg = tileBg,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(if (columns == 3) 200.dp else 235.dp)
                                )
                            }
                        }
                    }
                }
            }

            // Local Picture-in-Picture preview
            if (engState.localVideoEnabled && engState.hasCameraCapture && engine != null) {
                Surface(
                    shape = RoundedCornerShape(16.dp),
                    color = tileBg,
                    border = BorderStroke(1.5.dp, Color.White.copy(alpha = 0.3f)),
                    shadowElevation = 8.dp,
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .padding(8.dp)
                        .size(width = 104.dp, height = 148.dp)
                        .clip(RoundedCornerShape(16.dp))
                        .clickable { onSwitchCamera() }
                        .testTag("active_call_local_pip")
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        engine.LocalVideoSurface(modifier = Modifier.fillMaxSize())
                        Surface(
                            color = Color.Black.copy(alpha = 0.55f),
                            shape = RoundedCornerShape(8.dp),
                            modifier = Modifier
                                .align(Alignment.BottomStart)
                                .padding(6.dp)
                        ) {
                            Text(
                                text = "You",
                                color = Color.White,
                                style = MaterialTheme.typography.labelSmall,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }
        }

        // Top Call Header
        ActiveCallTopHeader(
            room = room,
            isRandomCall = isRandomCall,
            elapsedSeconds = state.elapsedSeconds,
            phase = engState.phase,
            providerLabel = state.transport?.providerLabel ?: engState.providerLabel,
            onMinimizeCall = onMinimizeCall,
            onCopyCode = { code -> copyRoomCode(context, code) },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .statusBarsPadding()
        )

        // Bottom Controls Bar
        ActiveCallControlsBar(
            audioMuted = engState.localAudioMuted,
            videoEnabled = engState.localVideoEnabled,
            speakerOn = engState.isSpeakerphone,
            canSwitchCamera = engState.hasCameraCapture && engState.localVideoEnabled,
            isHostGroup = room.isHost && isGroupMode,
            isRandomCall = isRandomCall,
            onToggleMic = onToggleMic,
            onToggleVideo = onToggleVideo,
            onSwitchCamera = onSwitchCamera,
            onToggleSpeaker = onToggleSpeaker,
            onSkipNextRandom = onSkipNextRandom,
            onEndCall = { onLeaveCall(room.isHost && isGroupMode && room.participantCount <= 1) },
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
        )
    }
}

@Composable
private fun ActiveCallTopHeader(
    room: CallRoomSummary,
    isRandomCall: Boolean,
    elapsedSeconds: Int,
    phase: CallConnectionPhase,
    providerLabel: String,
    onMinimizeCall: () -> Unit,
    onCopyCode: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = Color.Black.copy(alpha = 0.48f),
        shape = RoundedCornerShape(bottomStart = 20.dp, bottomEnd = 20.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            IconButton(
                onClick = onMinimizeCall,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("call_minimize_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.KeyboardArrowDown,
                    contentDescription = "Minimize call",
                    tint = Color.White
                )
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = when {
                            isRandomCall || room.mode == CallMode.RANDOM -> Icons.Filled.Shuffle
                            room.mode == CallMode.DIRECT -> Icons.Filled.PhoneInTalk
                            room.mode == CallMode.GROUP_PUBLIC -> Icons.Filled.Public
                            else -> Icons.Filled.Lock
                        },
                        contentDescription = null,
                        tint = Color(0xFF34D399),
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = room.title,
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (isRandomCall) {
                        Surface(
                            shape = RoundedCornerShape(8.dp),
                            color = Color(0xFF10B981).copy(alpha = 0.24f)
                        ) {
                            Text(
                                text = "RANDOM",
                                color = Color(0xFF6EE7B7),
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    val statusLabel = when {
                        phase == CallConnectionPhase.RINGING -> "Ringing..."
                        phase == CallConnectionPhase.CONNECTING -> "Connecting..."
                        else -> formatElapsed(elapsedSeconds)
                    }
                    Text(
                        text = statusLabel,
                        color = Color(0xFF34D399),
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text("·", color = Color.White.copy(alpha = 0.55f))
                    Text(
                        text = "${room.participantCount}/${room.maxParticipants}",
                        color = Color.White.copy(alpha = 0.85f),
                        style = MaterialTheme.typography.labelSmall
                    )
                    Text("·", color = Color.White.copy(alpha = 0.55f))
                    Text(
                        text = providerLabel,
                        color = Color.White.copy(alpha = 0.7f),
                        style = MaterialTheme.typography.labelSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = Color(0xFF10B981).copy(alpha = 0.22f),
                    border = BorderStroke(1.dp, Color(0xFF34D399).copy(alpha = 0.6f)),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(RoundedCornerShape(12.dp))
                        .clickable { onCopyCode(room.roomCode) }
                        .testTag("active_call_copy_code_button")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Text(
                            text = room.roomCode,
                            color = Color(0xFF6EE7B7),
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(
                            imageVector = Icons.Filled.ContentCopy,
                            contentDescription = "Copy private room code",
                            tint = Color(0xFF6EE7B7),
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun RandomSearchingStageCard(
    attemptCount: Int,
    statusText: String?,
    tileBg: Color,
    emerald: Color,
    onCancel: () -> Unit
) {
    Surface(
        shape = RoundedCornerShape(24.dp),
        color = tileBg,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.1f)),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
            .testTag("random_call_searching_card")
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(76.dp)
                    .clip(CircleShape)
                    .background(emerald.copy(alpha = 0.18f)),
                contentAlignment = Alignment.Center
            ) {
                CircularProgressIndicator(
                    color = emerald,
                    strokeWidth = 3.dp,
                    modifier = Modifier.size(68.dp)
                )
                Icon(
                    imageVector = Icons.Filled.Shuffle,
                    contentDescription = null,
                    tint = emerald,
                    modifier = Modifier.size(32.dp)
                )
            }
            Text(
                text = if (attemptCount > 1) "Finding Next Free Student (#$attemptCount)" else "Finding Free Student...",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = statusText?.takeIf { it.isNotBlank() }
                    ?: "Matching you with an available student who is not in another call.",
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.78f)
            )
            OutlinedButton(
                onClick = onCancel,
                border = BorderStroke(1.dp, Color(0xFFFCA5A5).copy(alpha = 0.65f)),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFFCA5A5)),
                shape = RoundedCornerShape(14.dp),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("random_search_cancel_button")
            ) {
                Icon(Icons.Filled.CallEnd, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Stop Searching", fontWeight = FontWeight.SemiBold)
            }
        }
    }
}

@Composable
private fun WaitingStageCard(
    room: CallRoomSummary,
    isRandomCall: Boolean,
    randomStatusText: String?,
    phase: CallConnectionPhase,
    tileBg: Color,
    emerald: Color,
    onSkipNextRandom: () -> Unit,
    onCopyCode: (String) -> Unit
) {
    Surface(
        shape = RoundedCornerShape(24.dp),
        color = tileBg,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.1f)),
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp)
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(72.dp)
                    .clip(CircleShape)
                    .background(emerald.copy(alpha = 0.18f)),
                contentAlignment = Alignment.Center
            ) {
                if (phase == CallConnectionPhase.RINGING || phase == CallConnectionPhase.CONNECTING) {
                    CircularProgressIndicator(
                        color = emerald,
                        strokeWidth = 3.dp,
                        modifier = Modifier.size(64.dp)
                    )
                }
                Icon(
                    imageVector = when {
                        isRandomCall || room.mode == CallMode.RANDOM -> Icons.Filled.Shuffle
                        room.mode == CallMode.DIRECT -> Icons.Filled.PhoneInTalk
                        else -> Icons.Filled.Groups
                    },
                    contentDescription = null,
                    tint = emerald,
                    modifier = Modifier.size(32.dp)
                )
            }
            Text(
                text = when {
                    isRandomCall || room.mode == CallMode.RANDOM ->
                        "Calling ${room.targetName.ifBlank { "Free Student" }}..."
                    room.mode == CallMode.DIRECT -> "Calling ${room.targetName.ifBlank { room.title }}..."
                    room.mode == CallMode.GROUP_PRIVATE -> "Private Room Ready"
                    else -> "Waiting for Learners to Join"
                },
                style = MaterialTheme.typography.titleLarge,
                color = Color.White,
                fontWeight = FontWeight.Bold
            )
            Text(
                text = when {
                    isRandomCall || room.mode == CallMode.RANDOM ->
                        randomStatusText?.takeIf { it.isNotBlank() }
                            ?: "Matched with a free student. If they decline or cancel, we'll automatically connect you to the next free student."
                    room.mode == CallMode.DIRECT -> "Waiting for your classmate to accept the 1-on-1 call."
                    room.mode == CallMode.GROUP_PRIVATE -> "Share the private room code below so friends can join your English video session."
                    else -> "Your public room is visible in the lobby. Anyone practicing English can join."
                },
                style = MaterialTheme.typography.bodySmall,
                color = Color.White.copy(alpha = 0.78f)
            )

            if (isRandomCall) {
                OutlinedButton(
                    onClick = onSkipNextRandom,
                    border = BorderStroke(1.dp, emerald.copy(alpha = 0.7f)),
                    colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFF6EE7B7)),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("active_call_skip_next_button")
                ) {
                    Icon(Icons.Filled.SkipNext, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Next Student", fontWeight = FontWeight.Bold)
                }
            }

            if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
                Button(
                    onClick = { onCopyCode(room.roomCode) },
                    colors = ButtonDefaults.buttonColors(containerColor = emerald, contentColor = Color.White),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .testTag("waiting_copy_private_code_button")
                ) {
                    Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                    Spacer(Modifier.width(8.dp))
                    Text("Copy Room Code: ${room.roomCode}", fontWeight = FontWeight.Bold)
                }
            }
        }
    }
}

@Composable
private fun RemoteParticipantTile(
    participant: CallParticipantSummary,
    hasVideoStream: Boolean,
    streamVersion: Int,
    engine: CallEngine?,
    tileBg: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(20.dp),
        color = tileBg,
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.12f)),
        modifier = modifier.clip(RoundedCornerShape(20.dp))
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (hasVideoStream && engine != null && streamVersion >= 0) {
                engine.RemoteVideoSurface(
                    userId = participant.userId,
                    modifier = Modifier.fillMaxSize()
                )
            } else {
                Column(
                    modifier = Modifier.align(Alignment.Center),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(64.dp)
                            .clip(CircleShape)
                            .background(Color(0xFF10B981).copy(alpha = 0.22f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = participant.name.take(2).uppercase(),
                            color = Color(0xFF6EE7B7),
                            fontSize = 22.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    Text(
                        text = if (participant.videoEnabled) "Connecting video..." else "Camera off",
                        color = Color.White.copy(alpha = 0.65f),
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }

            Surface(
                color = Color.Black.copy(alpha = 0.56f),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier
                    .align(Alignment.BottomStart)
                    .padding(10.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Text(
                        text = participant.name,
                        color = Color.White,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    if (participant.audioMuted) {
                        Icon(
                            imageVector = Icons.Filled.MicOff,
                            contentDescription = "${participant.name} muted",
                            tint = Color(0xFFFCA5A5),
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun ActiveCallControlsBar(
    audioMuted: Boolean,
    videoEnabled: Boolean,
    speakerOn: Boolean,
    canSwitchCamera: Boolean,
    isHostGroup: Boolean,
    isRandomCall: Boolean,
    onToggleMic: () -> Unit,
    onToggleVideo: () -> Unit,
    onSwitchCamera: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onSkipNextRandom: () -> Unit,
    onEndCall: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = Color(0xFF111827).copy(alpha = 0.92f),
        shape = RoundedCornerShape(topStart = 24.dp, topEnd = 24.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 14.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            CallControlRoundButton(
                icon = if (audioMuted) Icons.Filled.MicOff else Icons.Filled.Mic,
                label = if (audioMuted) "Unmute" else "Mute",
                active = !audioMuted,
                testTag = "call_toggle_mic_button",
                onClick = onToggleMic
            )
            CallControlRoundButton(
                icon = if (videoEnabled) Icons.Filled.Videocam else Icons.Filled.VideocamOff,
                label = if (videoEnabled) "Video On" else "Video Off",
                active = videoEnabled,
                testTag = "call_toggle_video_button",
                onClick = onToggleVideo
            )
            CallControlRoundButton(
                icon = Icons.Filled.Cameraswitch,
                label = "Flip",
                active = canSwitchCamera,
                enabled = canSwitchCamera,
                testTag = "call_switch_camera_button",
                onClick = onSwitchCamera
            )
            CallControlRoundButton(
                icon = if (speakerOn) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
                label = if (speakerOn) "Speaker" else "Earpiece",
                active = speakerOn,
                testTag = "call_toggle_speaker_button",
                onClick = onToggleSpeaker
            )
            if (isRandomCall) {
                CallControlRoundButton(
                    icon = Icons.Filled.SkipNext,
                    label = "Next",
                    active = true,
                    testTag = "call_next_random_button",
                    onClick = onSkipNextRandom
                )
            }

            Surface(
                shape = CircleShape,
                color = Color(0xFFDC2626),
                modifier = Modifier
                    .size(56.dp)
                    .minimumInteractiveComponentSize()
                    .clip(CircleShape)
                    .clickable(onClick = onEndCall)
                    .testTag("call_end_button")
            ) {
                Box(contentAlignment = Alignment.Center) {
                    Icon(
                        imageVector = Icons.Filled.CallEnd,
                        contentDescription = if (isHostGroup) "Leave or end call" else "End call",
                        tint = Color.White,
                        modifier = Modifier.size(26.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun CallControlRoundButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    enabled: Boolean = true,
    testTag: String,
    onClick: () -> Unit
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(4.dp)
    ) {
        Surface(
            shape = CircleShape,
            color = if (active) Color.White.copy(alpha = 0.16f) else Color(0xFF334155),
            modifier = Modifier
                .size(48.dp)
                .minimumInteractiveComponentSize()
                .clip(CircleShape)
        ) {
            IconButton(
                onClick = onClick,
                enabled = enabled,
                modifier = Modifier.testTag(testTag)
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = label,
                    tint = if (enabled) Color.White else Color.White.copy(alpha = 0.4f)
                )
            }
        }
        Text(
            text = label,
            color = Color.White.copy(alpha = 0.78f),
            style = MaterialTheme.typography.labelSmall,
            fontSize = 10.sp
        )
    }
}

@Composable
fun MinimizedCallFloatingWindow(
    state: ActiveCallUiState,
    engine: CallEngine?,
    onRestoreCall: () -> Unit,
    onToggleMic: () -> Unit,
    onEndCall: () -> Unit,
    modifier: Modifier = Modifier
) {
    val room = state.room
    if (room == null && !state.isSearchingNextRandom) return

    val density = LocalDensity.current
    val windowWidthDp = 156.dp
    val windowHeightDp = 216.dp

    BoxWithConstraints(
        modifier = modifier
            .fillMaxSize()
            .statusBarsPadding()
            .navigationBarsPadding()
    ) {
        val marginPx = with(density) { 12.dp.toPx() }
        val cardWidthPx = with(density) { windowWidthDp.toPx() }
        val cardHeightPx = with(density) { windowHeightDp.toPx() }
        val bottomSafetyPx = with(density) { 78.dp.toPx() }
        val maxOffsetX = (constraints.maxWidth.toFloat() - cardWidthPx - marginPx).coerceAtLeast(marginPx)
        val maxOffsetY = (constraints.maxHeight.toFloat() - cardHeightPx - bottomSafetyPx).coerceAtLeast(marginPx)

        var offsetX by remember { mutableFloatStateOf(maxOffsetX) }
        var offsetY by remember { mutableFloatStateOf(maxOffsetY) }

        LaunchedEffect(maxOffsetX, maxOffsetY) {
            offsetX = offsetX.coerceIn(marginPx, maxOffsetX)
            offsetY = offsetY.coerceIn(marginPx, maxOffsetY)
        }

        val remoteParticipants = room?.participants?.filter { it.userId != room.selfUserId }.orEmpty()
        val primaryPeer = remoteParticipants.firstOrNull()
        val engState = state.engineState
        val hasRemoteVideo = primaryPeer != null &&
            engState.remoteVideoAvailable.contains(primaryPeer.userId) &&
            primaryPeer.videoEnabled &&
            engine != null

        val displayTitle = primaryPeer?.name
            ?: room?.targetName?.takeIf { it.isNotBlank() }
            ?: room?.title
            ?: "Finding Partner"

        val statusLabel = when {
            state.isSearchingNextRandom -> "Searching"
            engState.phase == CallConnectionPhase.RINGING -> "Ringing"
            engState.phase == CallConnectionPhase.CONNECTED || remoteParticipants.isNotEmpty() ->
                formatElapsed(state.elapsedSeconds)
            else -> "Connecting"
        }

        Surface(
            shape = RoundedCornerShape(18.dp),
            color = Color(0xFF0B1220),
            border = BorderStroke(1.5.dp, Color(0xFF10B981).copy(alpha = 0.65f)),
            shadowElevation = 12.dp,
            modifier = Modifier
                .offset { IntOffset(offsetX.roundToInt(), offsetY.roundToInt()) }
                .size(width = windowWidthDp, height = windowHeightDp)
                .pointerInput(maxOffsetX, maxOffsetY) {
                    detectDragGestures { change, dragAmount ->
                        change.consume()
                        offsetX = (offsetX + dragAmount.x).coerceIn(marginPx, maxOffsetX)
                        offsetY = (offsetY + dragAmount.y).coerceIn(marginPx, maxOffsetY)
                    }
                }
                .clickable(onClick = onRestoreCall)
                .testTag("minimized_call_window")
        ) {
            Column(modifier = Modifier.fillMaxSize()) {
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxWidth()
                        .background(Color(0xFF111C2D)),
                    contentAlignment = Alignment.Center
                ) {
                    if (hasRemoteVideo && primaryPeer != null && engine != null) {
                        engine.RemoteVideoSurface(
                            userId = primaryPeer.userId,
                            modifier = Modifier.fillMaxSize(),
                            isFloatingOverlay = true
                        )
                    } else {
                        Column(
                            horizontalAlignment = Alignment.CenterHorizontally,
                            verticalArrangement = Arrangement.spacedBy(6.dp),
                            modifier = Modifier.padding(8.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(48.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF10B981).copy(alpha = 0.22f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = displayTitle.take(2).uppercase(),
                                    color = Color(0xFF6EE7B7),
                                    fontWeight = FontWeight.Bold,
                                    fontSize = 16.sp
                                )
                            }
                            Text(
                                text = displayTitle,
                                color = Color.White,
                                style = MaterialTheme.typography.labelMedium,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }

                    Surface(
                        color = Color.Black.copy(alpha = 0.65f),
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(6.dp)
                    ) {
                        Text(
                            text = statusLabel,
                            color = Color(0xFF34D399),
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                        )
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(Color(0xFF111827))
                        .padding(horizontal = 6.dp, vertical = 4.dp),
                    horizontalArrangement = Arrangement.SpaceEvenly,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    IconButton(
                        onClick = onToggleMic,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("minimized_call_mute_button")
                    ) {
                        Icon(
                            imageVector = if (engState.localAudioMuted) Icons.Filled.MicOff else Icons.Filled.Mic,
                            contentDescription = if (engState.localAudioMuted) "Unmute microphone" else "Mute microphone",
                            tint = if (engState.localAudioMuted) Color(0xFFFCA5A5) else Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    IconButton(
                        onClick = onEndCall,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .background(Color(0xFFDC2626))
                            .testTag("minimized_call_end_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.CallEnd,
                            contentDescription = "End call",
                            tint = Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}

private fun formatElapsed(totalSeconds: Int): String {
    val mins = totalSeconds / 60
    val secs = totalSeconds % 60
    return "%02d:%02d".format(mins, secs)
}

private fun copyRoomCode(context: Context, code: String) {
    if (code.isBlank()) return
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    cm?.setPrimaryClip(ClipData.newPlainText("Private Video Room Code", code))
    Toast.makeText(context, "Copied room code: $code", Toast.LENGTH_SHORT).show()
}
