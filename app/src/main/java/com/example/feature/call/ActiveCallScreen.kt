package com.example.feature.call

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.compose.animation.core.FastOutSlowInEasing
import androidx.compose.animation.core.RepeatMode
import androidx.compose.animation.core.animateFloat
import androidx.compose.animation.core.infiniteRepeatable
import androidx.compose.animation.core.rememberInfiniteTransition
import androidx.compose.animation.core.tween
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.gestures.detectDragGestures
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.offset
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.Chat
import androidx.compose.material.icons.automirrored.filled.VolumeOff
import androidx.compose.material.icons.automirrored.filled.VolumeUp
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
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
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
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.scale
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.input.pointer.pointerInput
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.IntOffset
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallRoomSummary
import com.example.feature.call.engine.CallConnectionPhase
import com.example.feature.call.engine.CallEngine
import kotlin.math.roundToInt

private val WaStageBg = Color(0xFF0B141A)
private val WaSurfaceBg = Color(0xFF111B21)
private val WaDockBg = Color(0xFF1F2C34)
private val WaEmerald = Color(0xFF00A884)
private val WaBrightGreen = Color(0xFF25D366)
private val WaHangupRed = Color(0xFFEA0038)

@Composable
fun ActiveCallScreen(
    state: ActiveCallUiState,
    engine: CallEngine?,
    onToggleMic: () -> Unit,
    onToggleVideo: () -> Unit,
    onSwitchCamera: () -> Unit,
    onToggleSpeaker: () -> Unit,
    onSkipNextRandom: () -> Unit = {},
    onOpenRoomChat: (() -> Unit)? = null,
    onMinimizeCall: () -> Unit = {},
    onLeaveCall: (endRoomForAll: Boolean) -> Unit
) {
    val context = LocalContext.current

    BackHandler {
        onMinimizeCall()
    }

    val room = state.room
    if (room == null) {
        if (!state.isSearchingNextRandom) return
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(
                    Brush.radialGradient(
                        colors = listOf(Color(0xFF102A24), WaStageBg)
                    )
                )
        ) {
            Row(
                modifier = Modifier
                    .align(Alignment.TopCenter)
                    .fillMaxWidth()
                    .background(
                        Brush.verticalGradient(
                            colors = listOf(Color.Black.copy(alpha = 0.72f), Color.Transparent)
                        )
                    )
                    .statusBarsPadding()
                    .padding(horizontal = 12.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically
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
                Column(
                    modifier = Modifier.weight(1f),
                    horizontalAlignment = Alignment.CenterHorizontally
                ) {
                    Text(
                        text = "Random Video Match",
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold
                    )
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Lock,
                            contentDescription = null,
                            tint = WaBrightGreen,
                            modifier = Modifier.size(12.dp)
                        )
                        Text(
                            text = "Online & Free Students Only",
                            color = Color.White.copy(alpha = 0.74f),
                            style = MaterialTheme.typography.labelSmall
                        )
                    }
                }
                Spacer(modifier = Modifier.size(48.dp))
            }

            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(horizontal = 24.dp, vertical = 96.dp),
                contentAlignment = Alignment.Center
            ) {
                WhatsAppSearchingStage(
                    attemptCount = state.randomAttemptCount,
                    statusText = state.randomStatusText,
                    onCancel = { onLeaveCall(false) }
                )
            }

            Surface(
                color = WaDockBg.copy(alpha = 0.94f),
                shape = RoundedCornerShape(32.dp),
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.1f)),
                modifier = Modifier
                    .align(Alignment.BottomCenter)
                    .navigationBarsPadding()
                    .padding(bottom = 18.dp)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 18.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.spacedBy(16.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        shape = CircleShape,
                        color = WaHangupRed,
                        modifier = Modifier
                            .size(54.dp)
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .clickable { onLeaveCall(false) }
                            .testTag("random_search_cancel_button")
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            Icon(
                                imageVector = Icons.Filled.CallEnd,
                                contentDescription = "End search",
                                tint = Color.White,
                                modifier = Modifier.size(24.dp)
                            )
                        }
                    }
                }
            }
        }
        return
    }

    val selfId = room.selfUserId
    val remoteParticipants = room.participants.filter { it.userId != selfId }
    val engState = state.engineState
    val isRandomCall = state.isRandomSession || room.effectiveRandom
    val isGroupMode = !room.mode.isOneOnOne
    val singlePeer = if (remoteParticipants.size == 1) remoteParticipants.first() else null
    val hasLocalVideo = engState.localVideoEnabled && engState.hasCameraCapture && engine != null

    var isSwapped by rememberSaveable(room.id) { mutableStateOf(false) }
    val effectiveSwapped = singlePeer != null && isSwapped && hasLocalVideo

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(WaStageBg)
    ) {
        // 1. Edge-to-Edge Video / Waiting Radar Stage
        BoxWithConstraints(
            modifier = Modifier.fillMaxSize()
        ) {
            val density = LocalDensity.current
            val pipWidthDp = 114.dp
            val pipHeightDp = 164.dp
            val marginPx = with(density) { 14.dp.toPx() }
            val topSafePx = with(density) { 96.dp.toPx() }
            val bottomSafePx = with(density) { 126.dp.toPx() }
            val pipW = with(density) { pipWidthDp.toPx() }
            val pipH = with(density) { pipHeightDp.toPx() }
            val maxPipX = (constraints.maxWidth.toFloat() - pipW - marginPx).coerceAtLeast(marginPx)
            val maxPipY = (constraints.maxHeight.toFloat() - pipH - bottomSafePx).coerceAtLeast(topSafePx)

            var pipOffsetX by remember(room.id) { mutableFloatStateOf(maxPipX) }
            var pipOffsetY by remember(room.id) { mutableFloatStateOf(maxPipY) }

            LaunchedEffect(maxPipX, maxPipY) {
                pipOffsetX = pipOffsetX.coerceIn(marginPx, maxPipX)
                pipOffsetY = pipOffsetY.coerceIn(topSafePx, maxPipY)
            }

            when {
                remoteParticipants.isEmpty() -> {
                    Box(modifier = Modifier.fillMaxSize()) {
                        if (hasLocalVideo && engine != null) {
                            engine.LocalVideoSurface(
                                modifier = Modifier.fillMaxSize(),
                                isMediaOverlay = false
                            )
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(WaStageBg.copy(alpha = 0.72f))
                            )
                        } else {
                            Box(
                                modifier = Modifier
                                    .fillMaxSize()
                                    .background(
                                        Brush.radialGradient(
                                            colors = listOf(Color(0xFF102A24), WaStageBg)
                                        )
                                    )
                            )
                        }

                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .statusBarsPadding()
                                .navigationBarsPadding()
                                .padding(horizontal = 24.dp, vertical = 96.dp),
                            contentAlignment = Alignment.Center
                        ) {
                            WhatsAppWaitingStage(
                                room = room,
                                isRandomCall = isRandomCall,
                                randomStatusText = state.randomStatusText,
                                onSkipNextRandom = onSkipNextRandom,
                                onCopyCode = { code -> copyRoomCode(context, code) }
                            )
                        }
                    }
                }

                singlePeer != null -> {
                    if (effectiveSwapped && engine != null) {
                        engine.LocalVideoSurface(
                            modifier = Modifier.fillMaxSize(),
                            isMediaOverlay = false
                        )
                    } else {
                        RemoteParticipantTile(
                            participant = singlePeer,
                            hasVideoStream = engState.remoteVideoAvailable.contains(singlePeer.userId) &&
                                singlePeer.videoEnabled,
                            streamVersion = engState.remoteStreamsVersion,
                            engine = engine,
                            fullBleed = true,
                            isMediaOverlay = false,
                            modifier = Modifier.fillMaxSize()
                        )
                    }
                }

                else -> {
                    BoxWithConstraints(
                        modifier = Modifier
                            .fillMaxSize()
                            .statusBarsPadding()
                            .navigationBarsPadding()
                            .padding(top = 74.dp, bottom = 98.dp, start = 10.dp, end = 10.dp)
                    ) {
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
                                    hasVideoStream = engState.remoteVideoAvailable.contains(peer.userId) &&
                                        peer.videoEnabled,
                                    streamVersion = engState.remoteStreamsVersion,
                                    engine = engine,
                                    fullBleed = false,
                                    isMediaOverlay = false,
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .height(if (columns == 3) 200.dp else 235.dp)
                                )
                            }
                        }
                    }
                }
            }

            // Draggable & Tap-to-Swap WhatsApp Self/Peer PiP Tile
            val showPip = (hasLocalVideo && remoteParticipants.isNotEmpty() && !effectiveSwapped) ||
                (effectiveSwapped && singlePeer != null)
            if (showPip && engine != null) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = WaSurfaceBg,
                    border = BorderStroke(1.5.dp, Color.White.copy(alpha = 0.28f)),
                    shadowElevation = 10.dp,
                    modifier = Modifier
                        .offset { IntOffset(pipOffsetX.roundToInt(), pipOffsetY.roundToInt()) }
                        .size(width = pipWidthDp, height = pipHeightDp)
                        .clip(RoundedCornerShape(18.dp))
                        .pointerInput(maxPipX, maxPipY) {
                            detectDragGestures { change, dragAmount ->
                                change.consume()
                                pipOffsetX = (pipOffsetX + dragAmount.x).coerceIn(marginPx, maxPipX)
                                pipOffsetY = (pipOffsetY + dragAmount.y).coerceIn(topSafePx, maxPipY)
                            }
                        }
                        .clickable {
                            if (singlePeer != null && hasLocalVideo) {
                                isSwapped = !isSwapped
                            } else {
                                onSwitchCamera()
                            }
                        }
                        .testTag("active_call_local_pip")
                ) {
                    Box(modifier = Modifier.fillMaxSize()) {
                        if (effectiveSwapped && singlePeer != null) {
                            RemoteParticipantTile(
                                participant = singlePeer,
                                hasVideoStream = engState.remoteVideoAvailable.contains(singlePeer.userId) &&
                                    singlePeer.videoEnabled,
                                streamVersion = engState.remoteStreamsVersion,
                                engine = engine,
                                fullBleed = true,
                                isMediaOverlay = true,
                                modifier = Modifier.fillMaxSize()
                            )
                        } else {
                            engine.LocalVideoSurface(
                                modifier = Modifier.fillMaxSize(),
                                isMediaOverlay = true
                            )
                            Surface(
                                color = Color.Black.copy(alpha = 0.58f),
                                shape = RoundedCornerShape(8.dp),
                                modifier = Modifier
                                    .align(Alignment.BottomStart)
                                    .padding(6.dp)
                            ) {
                                Text(
                                    text = "You",
                                    color = Color.White,
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.SemiBold,
                                    modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }
                }
            }
        }

        // 2. Top Translucent WhatsApp Gradient Header
        ActiveCallTopHeader(
            room = room,
            displayTitle = singlePeer?.name?.takeIf { it.isNotBlank() } ?: room.title,
            isRandomCall = isRandomCall,
            elapsedSeconds = state.elapsedSeconds,
            phase = engState.phase,
            canSwitchCamera = engState.hasCameraCapture && engState.localVideoEnabled,
            onMinimizeCall = onMinimizeCall,
            onSwitchCamera = onSwitchCamera,
            onCopyCode = { code -> copyRoomCode(context, code) },
            modifier = Modifier
                .align(Alignment.TopCenter)
                .fillMaxWidth()
        )

        // 3. Bottom Floating WhatsApp Pill Controls Dock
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
            onOpenRoomChat = if (isGroupMode && !isRandomCall) onOpenRoomChat else null,
            onEndCall = { onLeaveCall(false) },
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(horizontal = 14.dp, vertical = 14.dp)
        )
    }
}

@Composable
private fun ActiveCallTopHeader(
    room: CallRoomSummary,
    displayTitle: String,
    isRandomCall: Boolean,
    elapsedSeconds: Int,
    phase: CallConnectionPhase,
    canSwitchCamera: Boolean,
    onMinimizeCall: () -> Unit,
    onSwitchCamera: () -> Unit,
    onCopyCode: (String) -> Unit,
    modifier: Modifier = Modifier
) {
    Box(
        modifier = modifier
            .background(
                Brush.verticalGradient(
                    colors = listOf(
                        Color.Black.copy(alpha = 0.78f),
                        Color.Black.copy(alpha = 0.36f),
                        Color.Transparent
                    )
                )
            )
            .statusBarsPadding()
            .padding(horizontal = 10.dp, vertical = 10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Surface(
                shape = CircleShape,
                color = Color.Black.copy(alpha = 0.35f),
                modifier = Modifier.size(48.dp)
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
            }

            Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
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
                        tint = WaBrightGreen,
                        modifier = Modifier.size(16.dp)
                    )
                    Text(
                        text = displayTitle,
                        color = Color.White,
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f, fill = false)
                    )
                    if (isRandomCall) {
                        Surface(
                            shape = CircleShape,
                            color = WaEmerald.copy(alpha = 0.28f)
                        ) {
                            Text(
                                text = "RANDOM",
                                color = WaBrightGreen,
                                style = MaterialTheme.typography.labelSmall,
                                fontWeight = FontWeight.ExtraBold,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Lock,
                        contentDescription = null,
                        tint = WaBrightGreen,
                        modifier = Modifier.size(12.dp)
                    )
                    val statusLabel = when {
                        phase == CallConnectionPhase.RINGING -> "Ringing..."
                        phase == CallConnectionPhase.CONNECTED -> formatElapsed(elapsedSeconds)
                        phase == CallConnectionPhase.CONNECTING && elapsedSeconds > 0 ->
                            if (room.participantCount > 1) "Connecting · ${formatElapsed(elapsedSeconds)}"
                            else "Waiting · ${formatElapsed(elapsedSeconds)}"
                        room.participantCount > 1 -> "Connecting..."
                        room.mode.isOneOnOne -> "Calling..."
                        else -> "Waiting..."
                    }
                    Text(
                        text = statusLabel,
                        color = WaBrightGreen,
                        style = MaterialTheme.typography.labelMedium,
                        fontWeight = FontWeight.SemiBold
                    )
                    Text("·", color = Color.White.copy(alpha = 0.55f))
                    Text(
                        text = "${room.participantCount}/${room.maxParticipants}",
                        color = Color.White.copy(alpha = 0.85f),
                        style = MaterialTheme.typography.labelSmall
                    )
                }
            }

            if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
                Surface(
                    shape = CircleShape,
                    color = WaEmerald.copy(alpha = 0.24f),
                    border = BorderStroke(1.dp, WaBrightGreen.copy(alpha = 0.6f)),
                    modifier = Modifier
                        .minimumInteractiveComponentSize()
                        .clip(CircleShape)
                        .clickable { onCopyCode(room.roomCode) }
                        .testTag("active_call_copy_code_button")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(5.dp)
                    ) {
                        Text(
                            text = room.roomCode,
                            color = WaBrightGreen,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(
                            imageVector = Icons.Filled.ContentCopy,
                            contentDescription = "Copy private room code",
                            tint = WaBrightGreen,
                            modifier = Modifier.size(14.dp)
                        )
                    }
                }
            } else if (canSwitchCamera) {
                Surface(
                    shape = CircleShape,
                    color = Color.Black.copy(alpha = 0.35f),
                    modifier = Modifier.size(48.dp)
                ) {
                    IconButton(
                        onClick = onSwitchCamera,
                        modifier = Modifier.minimumInteractiveComponentSize()
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Cameraswitch,
                            contentDescription = "Switch camera",
                            tint = Color.White
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun WhatsAppRadarAvatar(
    icon: ImageVector,
    avatarInitials: String? = null
) {
    val transition = rememberInfiniteTransition(label = "whatsapp_radar")
    val scale by transition.animateFloat(
        initialValue = 0.92f,
        targetValue = 1.32f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "radar_scale"
    )
    val alpha by transition.animateFloat(
        initialValue = 0.55f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(1400, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "radar_alpha"
    )

    Box(
        modifier = Modifier.size(124.dp),
        contentAlignment = Alignment.Center
    ) {
        Box(
            modifier = Modifier
                .size(116.dp)
                .scale(scale)
                .alpha(alpha)
                .clip(CircleShape)
                .background(WaEmerald.copy(alpha = 0.45f))
        )
        Box(
            modifier = Modifier
                .size(92.dp)
                .clip(CircleShape)
                .background(WaDockBg)
                .border(2.dp, WaEmerald.copy(alpha = 0.85f), CircleShape),
            contentAlignment = Alignment.Center
        ) {
            if (!avatarInitials.isNullOrBlank()) {
                Text(
                    text = avatarInitials,
                    color = WaBrightGreen,
                    fontSize = 26.sp,
                    fontWeight = FontWeight.ExtraBold
                )
            } else {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = WaBrightGreen,
                    modifier = Modifier.size(38.dp)
                )
            }
        }
    }
}

@Composable
private fun WhatsAppSearchingStage(
    attemptCount: Int,
    statusText: String?,
    onCancel: () -> Unit
) {
    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier
            .widthIn(max = 360.dp)
            .testTag("random_call_searching_card")
    ) {
        WhatsAppRadarAvatar(icon = Icons.Filled.Shuffle)

        Surface(
            shape = CircleShape,
            color = WaEmerald.copy(alpha = 0.18f),
            border = BorderStroke(1.dp, WaEmerald.copy(alpha = 0.45f))
        ) {
            Text(
                text = if (attemptCount > 1) "SEARCHING ONLINE #$attemptCount" else "SEARCHING ONLINE",
                color = WaBrightGreen,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
            )
        }

        Text(
            text = if (attemptCount > 1) "Finding Next Free Student..." else "Connecting Online Student...",
            style = MaterialTheme.typography.headlineSmall,
            color = Color.White,
            fontWeight = FontWeight.ExtraBold,
            textAlign = TextAlign.Center
        )

        Text(
            text = statusText?.takeIf { it.isNotBlank() }
                ?: "Searching online students who are not in another call right now.",
            style = MaterialTheme.typography.bodySmall,
            color = Color.White.copy(alpha = 0.78f),
            textAlign = TextAlign.Center
        )

        Spacer(Modifier.height(4.dp))

        OutlinedButton(
            onClick = onCancel,
            border = BorderStroke(1.dp, WaHangupRed.copy(alpha = 0.75f)),
            colors = ButtonDefaults.outlinedButtonColors(contentColor = Color(0xFFFF8A9B)),
            shape = CircleShape,
            modifier = Modifier.minimumInteractiveComponentSize()
        ) {
            Icon(Icons.Filled.CallEnd, contentDescription = null, modifier = Modifier.size(16.dp))
            Spacer(Modifier.width(8.dp))
            Text("Stop Searching", fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun WhatsAppWaitingStage(
    room: CallRoomSummary,
    isRandomCall: Boolean,
    randomStatusText: String?,
    onSkipNextRandom: () -> Unit,
    onCopyCode: (String) -> Unit
) {
    val targetInitials = room.targetName.takeIf { it.isNotBlank() }?.take(2)?.uppercase()
    val icon = when {
        isRandomCall || room.mode == CallMode.RANDOM -> Icons.Filled.Shuffle
        room.mode == CallMode.DIRECT -> Icons.Filled.PhoneInTalk
        else -> Icons.Filled.Groups
    }

    Column(
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.widthIn(max = 360.dp)
    ) {
        WhatsAppRadarAvatar(
            icon = icon,
            avatarInitials = targetInitials
        )

        Surface(
            shape = CircleShape,
            color = WaEmerald.copy(alpha = 0.18f),
            border = BorderStroke(1.dp, WaEmerald.copy(alpha = 0.45f))
        ) {
            Text(
                text = when {
                    isRandomCall || room.mode == CallMode.RANDOM -> "ONLINE RANDOM MATCH"
                    room.mode == CallMode.DIRECT -> "RINGING STUDENT"
                    room.mode == CallMode.GROUP_PRIVATE -> "PRIVATE ROOM"
                    else -> "PUBLIC SPEAKING ROOM"
                },
                color = WaBrightGreen,
                style = MaterialTheme.typography.labelSmall,
                fontWeight = FontWeight.ExtraBold,
                modifier = Modifier.padding(horizontal = 12.dp, vertical = 5.dp)
            )
        }

        Text(
            text = when {
                isRandomCall || room.mode == CallMode.RANDOM ->
                    room.targetName.ifBlank { "Calling Free Student..." }
                room.mode == CallMode.DIRECT ->
                    room.targetName.ifBlank { room.title }
                room.mode == CallMode.GROUP_PRIVATE -> "Private Room Ready"
                else -> room.title
            },
            style = MaterialTheme.typography.headlineSmall,
            color = Color.White,
            fontWeight = FontWeight.ExtraBold,
            textAlign = TextAlign.Center
        )

        Text(
            text = when {
                isRandomCall || room.mode == CallMode.RANDOM ->
                    randomStatusText?.takeIf { it.isNotBlank() }
                        ?: "Ringing online student... If declined or unanswered, you automatically connect to the next student."
                room.mode == CallMode.DIRECT -> "Ringing... Waiting for classmate to answer."
                room.mode == CallMode.GROUP_PRIVATE -> "Share your invite code below so friends can join your call."
                else -> "Waiting for learners in the lobby to join."
            },
            style = MaterialTheme.typography.bodySmall,
            color = Color.White.copy(alpha = 0.78f),
            textAlign = TextAlign.Center
        )

        if (isRandomCall) {
            OutlinedButton(
                onClick = onSkipNextRandom,
                border = BorderStroke(1.dp, WaEmerald.copy(alpha = 0.75f)),
                colors = ButtonDefaults.outlinedButtonColors(
                    containerColor = WaDockBg.copy(alpha = 0.85f),
                    contentColor = WaBrightGreen
                ),
                shape = CircleShape,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("active_call_skip_next_button")
            ) {
                Icon(Icons.Filled.SkipNext, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(6.dp))
                Text("Next Online Student", fontWeight = FontWeight.Bold)
            }
        }

        if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
            Button(
                onClick = { onCopyCode(room.roomCode) },
                colors = ButtonDefaults.buttonColors(containerColor = WaEmerald, contentColor = WaStageBg),
                shape = CircleShape,
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("waiting_copy_private_code_button")
            ) {
                Icon(Icons.Filled.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                Spacer(Modifier.width(8.dp))
                Text("Copy Room Code: ${room.roomCode}", fontWeight = FontWeight.ExtraBold)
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
    fullBleed: Boolean = false,
    isMediaOverlay: Boolean = false,
    modifier: Modifier = Modifier
) {
    val tileShape = if (fullBleed) RoundedCornerShape(0.dp) else RoundedCornerShape(20.dp)
    Surface(
        shape = tileShape,
        color = WaStageBg,
        border = if (fullBleed) null else BorderStroke(1.dp, Color.White.copy(alpha = 0.12f)),
        modifier = modifier.clip(tileShape)
    ) {
        Box(modifier = Modifier.fillMaxSize()) {
            if (hasVideoStream && engine != null && streamVersion >= 0) {
                engine.RemoteVideoSurface(
                    userId = participant.userId,
                    modifier = Modifier.fillMaxSize(),
                    isMediaOverlay = isMediaOverlay
                )
            } else {
                Column(
                    modifier = Modifier
                        .align(Alignment.Center)
                        .padding(16.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(if (isMediaOverlay) 48.dp else 82.dp)
                            .clip(CircleShape)
                            .background(WaEmerald.copy(alpha = 0.22f))
                            .border(1.5.dp, WaEmerald.copy(alpha = 0.6f), CircleShape),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(
                            text = participant.name.take(2).uppercase(),
                            color = WaBrightGreen,
                            fontSize = if (isMediaOverlay) 16.sp else 26.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    if (!isMediaOverlay) {
                        Text(
                            text = participant.name,
                            color = Color.White,
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = if (participant.videoEnabled) "Connecting video..." else "Camera is off",
                            color = Color.White.copy(alpha = 0.68f),
                            style = MaterialTheme.typography.bodySmall
                        )
                    }
                }
            }

            if (!fullBleed || participant.audioMuted) {
                Surface(
                    color = Color.Black.copy(alpha = 0.6f),
                    shape = CircleShape,
                    modifier = Modifier
                        .align(Alignment.BottomStart)
                        .padding(
                            start = 12.dp,
                            bottom = if (fullBleed) 114.dp else 10.dp
                        )
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        if (participant.audioMuted) {
                            Icon(
                                imageVector = Icons.Filled.MicOff,
                                contentDescription = "${participant.name} muted",
                                tint = WaHangupRed,
                                modifier = Modifier.size(14.dp)
                            )
                        }
                        Text(
                            text = if (fullBleed) "${participant.name} muted" else participant.name,
                            color = Color.White,
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.SemiBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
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
    onOpenRoomChat: (() -> Unit)? = null,
    onEndCall: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = WaDockBg.copy(alpha = 0.94f),
        shape = RoundedCornerShape(32.dp),
        border = BorderStroke(1.dp, Color.White.copy(alpha = 0.10f)),
        shadowElevation = 14.dp,
        modifier = modifier.widthIn(max = 560.dp)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 10.dp, vertical = 10.dp),
            horizontalArrangement = Arrangement.SpaceEvenly,
            verticalAlignment = Alignment.CenterVertically
        ) {
            WhatsAppDockRoundButton(
                icon = Icons.Filled.Cameraswitch,
                label = "Flip",
                active = canSwitchCamera,
                toggledOffHighlight = false,
                enabled = canSwitchCamera,
                testTag = "call_switch_camera_button",
                onClick = onSwitchCamera
            )
            WhatsAppDockRoundButton(
                icon = if (videoEnabled) Icons.Filled.Videocam else Icons.Filled.VideocamOff,
                label = "Video",
                active = videoEnabled,
                toggledOffHighlight = !videoEnabled,
                testTag = "call_toggle_video_button",
                onClick = onToggleVideo
            )
            WhatsAppDockRoundButton(
                icon = if (audioMuted) Icons.Filled.MicOff else Icons.Filled.Mic,
                label = if (audioMuted) "Unmute" else "Mute",
                active = !audioMuted,
                toggledOffHighlight = audioMuted,
                testTag = "call_toggle_mic_button",
                onClick = onToggleMic
            )
            WhatsAppDockRoundButton(
                icon = if (speakerOn) Icons.AutoMirrored.Filled.VolumeUp else Icons.AutoMirrored.Filled.VolumeOff,
                label = if (speakerOn) "Speaker" else "Audio",
                active = speakerOn,
                toggledOffHighlight = false,
                testTag = "call_toggle_speaker_button",
                onClick = onToggleSpeaker
            )
            if (onOpenRoomChat != null) {
                WhatsAppDockRoundButton(
                    icon = Icons.AutoMirrored.Filled.Chat,
                    label = "Chat",
                    active = true,
                    toggledOffHighlight = false,
                    testTag = "active_call_room_chat_button",
                    onClick = onOpenRoomChat
                )
            } else if (isRandomCall) {
                WhatsAppDockRoundButton(
                    icon = Icons.Filled.SkipNext,
                    label = "Next",
                    active = true,
                    toggledOffHighlight = false,
                    testTag = "call_next_random_button",
                    onClick = onSkipNextRandom
                )
            }

            Surface(
                shape = CircleShape,
                color = WaHangupRed,
                shadowElevation = 6.dp,
                modifier = Modifier
                    .size(54.dp)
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
                        modifier = Modifier.size(25.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun WhatsAppDockRoundButton(
    icon: ImageVector,
    label: String,
    active: Boolean,
    toggledOffHighlight: Boolean,
    enabled: Boolean = true,
    testTag: String,
    onClick: () -> Unit
) {
    val bgColor = when {
        toggledOffHighlight -> Color.White
        active -> Color.White.copy(alpha = 0.15f)
        else -> Color(0xFF2A3942)
    }
    val tintColor = when {
        !enabled -> Color.White.copy(alpha = 0.35f)
        toggledOffHighlight -> WaStageBg
        else -> Color.White
    }

    Surface(
        shape = CircleShape,
        color = bgColor,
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
                tint = tintColor,
                modifier = Modifier.size(22.dp)
            )
        }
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
            ?: "Finding Student"

        val statusLabel = when {
            state.isSearchingNextRandom -> "Searching"
            engState.phase == CallConnectionPhase.RINGING -> "Ringing"
            engState.phase == CallConnectionPhase.CONNECTED || remoteParticipants.isNotEmpty() ->
                formatElapsed(state.elapsedSeconds)
            else -> "Calling"
        }

        Surface(
            shape = RoundedCornerShape(18.dp),
            color = WaStageBg,
            border = BorderStroke(1.5.dp, WaEmerald.copy(alpha = 0.65f)),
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
                        .background(WaSurfaceBg),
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
                                    .background(WaEmerald.copy(alpha = 0.22f)),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = displayTitle.take(2).uppercase(),
                                    color = WaBrightGreen,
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
                        shape = CircleShape,
                        modifier = Modifier
                            .align(Alignment.TopStart)
                            .padding(6.dp)
                    ) {
                        Text(
                            text = statusLabel,
                            color = WaBrightGreen,
                            style = MaterialTheme.typography.labelSmall,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                    }
                }

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(WaDockBg)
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
                            tint = if (engState.localAudioMuted) WaHangupRed else Color.White,
                            modifier = Modifier.size(18.dp)
                        )
                    }

                    IconButton(
                        onClick = onEndCall,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .background(WaHangupRed)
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
