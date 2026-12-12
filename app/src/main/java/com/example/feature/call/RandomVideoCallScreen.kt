package com.example.feature.call

import android.Manifest
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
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
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MicOff
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Shield
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material.icons.filled.VideocamOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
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
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.example.core.ui.PermissionPromptDialog
import com.example.core.ui.isPermissionPermanentlyDenied
import com.example.core.ui.markPermissionRequested
import com.example.core.ui.openAppPermissionSettings
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun RandomVideoCallRoute(
    callViewModel: CallViewModel,
    onOpenAllVideoRooms: () -> Unit,
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val lobbyState by callViewModel.lobby.collectAsStateWithLifecycle()
    val activeState by callViewModel.activeCall.collectAsStateWithLifecycle()
    val activeEngine by callViewModel.activeEngine.collectAsStateWithLifecycle()
    val availability by callViewModel.randomAvailability.collectAsStateWithLifecycle()

    val lifecycleOwner = LocalLifecycleOwner.current

    LaunchedEffect(activeState.room?.id, activeState.isSearchingNextRandom, lifecycleOwner) {
        if (activeState.room == null && !activeState.isSearchingNextRandom) {
            lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (isActive) {
                    callViewModel.refreshRandomAvailability(searching = false)
                    delay(10_000L)
                }
            }
        }
    }

    if ((activeState.room != null || activeState.isSearchingNextRandom) && !activeState.isMinimized) {
        ActiveCallScreen(
            state = activeState,
            engine = activeEngine,
            onToggleMic = { callViewModel.toggleMic() },
            onToggleVideo = { callViewModel.toggleVideo() },
            onSwitchCamera = { callViewModel.switchCamera() },
            onToggleSpeaker = { callViewModel.toggleSpeakerphone() },
            onSkipNextRandom = { callViewModel.skipToNextRandomPartner() },
            onMinimizeCall = {
                callViewModel.minimizeCall()
                onBack()
            },
            onLeaveCall = { endForAll -> callViewModel.leaveActiveCall(endRoomForAll = endForAll) }
        )
        return
    }

    var preferVideo by rememberSaveable { mutableStateOf(true) }
    var preMute by rememberSaveable { mutableStateOf(false) }
    var showPermissionDialog by remember { mutableStateOf(false) }
    var pendingMatchAction by remember { mutableStateOf<((videoAllowed: Boolean) -> Unit)?>(null) }

    val permissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val micGranted = result[Manifest.permission.RECORD_AUDIO] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val camGranted = result[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val action = pendingMatchAction
        pendingMatchAction = null
        if (micGranted && action != null) {
            action(preferVideo && camGranted)
        } else if (!micGranted) {
            showPermissionDialog = true
        }
    }

    val startMatchWithPermissions: () -> Unit = {
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (hasMic && (!preferVideo || hasCam)) {
            callViewModel.startRandomCall(
                context = context,
                audioMuted = preMute,
                videoEnabled = preferVideo,
                keepWaiting = true
            )
        } else {
            val micPermanent = !hasMic && isPermissionPermanentlyDenied(context, Manifest.permission.RECORD_AUDIO)
            if (micPermanent) {
                showPermissionDialog = true
            } else {
                pendingMatchAction = { effectiveVideo ->
                    callViewModel.startRandomCall(
                        context = context,
                        audioMuted = preMute,
                        videoEnabled = effectiveVideo,
                        keepWaiting = true
                    )
                }
                markPermissionRequested(context, Manifest.permission.RECORD_AUDIO)
                markPermissionRequested(context, Manifest.permission.CAMERA)
                permissionLauncher.launch(
                    arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
                )
            }
        }
    }

    val waBg = Color(0xFF0B141A)
    val waCardBg = Color(0xFF111B21)
    val waDockBg = Color(0xFF1F2C34)
    val waEmerald = Color(0xFF00A884)
    val waBrightGreen = Color(0xFF25D366)

    val pulse = rememberInfiniteTransition(label = "random_lobby_radar")
    val radarScale by pulse.animateFloat(
        initialValue = 0.94f,
        targetValue = 1.28f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "radar_scale"
    )
    val radarAlpha by pulse.animateFloat(
        initialValue = 0.5f,
        targetValue = 0f,
        animationSpec = infiniteRepeatable(
            animation = tween(1500, easing = FastOutSlowInEasing),
            repeatMode = RepeatMode.Restart
        ),
        label = "radar_alpha"
    )

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = waBg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(
                    containerColor = waCardBg,
                    titleContentColor = Color.White,
                    navigationIconContentColor = Color.White,
                    actionIconContentColor = Color.White
                ),
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("random_video_back_button")
                    ) {
                        Icon(Icons.AutoMirrored.Filled.ArrowBack, contentDescription = "Back")
                    }
                },
                title = {
                    Column {
                        Text(
                            text = "Random Video Call",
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
                                tint = waBrightGreen,
                                modifier = Modifier.size(12.dp)
                            )
                            Text(
                                text = "${availability.onlineFreeCount} online free right now",
                                style = MaterialTheme.typography.labelSmall,
                                color = waBrightGreen
                            )
                        }
                    }
                },
                actions = {
                    IconButton(
                        onClick = { callViewModel.refreshRandomAvailability(searching = false) },
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("random_video_refresh_button")
                    ) {
                        Icon(Icons.Filled.Refresh, contentDescription = "Refresh online count")
                    }
                }
            )
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 16.dp, vertical = 14.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            if (activeState.isMinimized) {
                Surface(
                    shape = RoundedCornerShape(18.dp),
                    color = waDockBg,
                    border = BorderStroke(1.dp, waEmerald.copy(alpha = 0.65f)),
                    modifier = Modifier
                        .widthIn(max = 560.dp)
                        .fillMaxWidth()
                        .minimumInteractiveComponentSize()
                        .clickable { callViewModel.restoreCall() }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(Icons.Filled.Videocam, contentDescription = null, tint = waBrightGreen)
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Call in progress: ${activeState.room?.title ?: "Random Match"}",
                                color = Color.White,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "Tap to expand WhatsApp call view",
                                color = waBrightGreen,
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    }
                }
            }

            if (!activeState.endedNotice.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = waDockBg,
                    border = BorderStroke(1.dp, Color.White.copy(alpha = 0.14f)),
                    modifier = Modifier
                        .widthIn(max = 560.dp)
                        .fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = activeState.endedNotice ?: "",
                            color = Color.White.copy(alpha = 0.88f),
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = { callViewModel.clearEndedNotice() }) {
                            Text("OK", color = waBrightGreen)
                        }
                    }
                }
            }

            // Hero Radar Match Card
            Surface(
                shape = RoundedCornerShape(28.dp),
                color = waCardBg,
                border = BorderStroke(1.dp, waEmerald.copy(alpha = 0.4f)),
                shadowElevation = 10.dp,
                modifier = Modifier
                    .widthIn(max = 560.dp)
                    .fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier
                        .background(
                            Brush.verticalGradient(
                                colors = listOf(Color(0xFF0E2620), waCardBg)
                            )
                        )
                        .padding(22.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Box(
                        modifier = Modifier.size(116.dp),
                        contentAlignment = Alignment.Center
                    ) {
                        Box(
                            modifier = Modifier
                                .size(110.dp)
                                .scale(radarScale)
                                .alpha(radarAlpha)
                                .clip(CircleShape)
                                .background(waEmerald.copy(alpha = 0.45f))
                        )
                        Box(
                            modifier = Modifier
                                .size(84.dp)
                                .clip(CircleShape)
                                .background(waDockBg)
                                .border(2.dp, waEmerald, CircleShape),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Shuffle,
                                contentDescription = null,
                                tint = waBrightGreen,
                                modifier = Modifier.size(36.dp)
                            )
                        }
                    }

                    Text(
                        text = "Connect With Online Free Students",
                        style = MaterialTheme.typography.headlineSmall,
                        color = Color.White,
                        fontWeight = FontWeight.ExtraBold,
                        textAlign = TextAlign.Center
                    )

                    Text(
                        text = "Matches 1-on-1 only with classmates who are online right now and not in any other call.",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color.White.copy(alpha = 0.76f),
                        textAlign = TextAlign.Center
                    )

                    // Live 3-stat row
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        AvailabilityStatBox(
                            label = "Online Free",
                            value = availability.onlineFreeCount,
                            accent = waBrightGreen,
                            bg = waDockBg,
                            modifier = Modifier.weight(1f)
                        )
                        AvailabilityStatBox(
                            label = "Searching",
                            value = availability.onlineWaitingCount,
                            accent = Color(0xFF38BDF8),
                            bg = waDockBg,
                            modifier = Modifier.weight(1f)
                        )
                        AvailabilityStatBox(
                            label = "In Calls",
                            value = availability.busyInCallCount,
                            accent = Color(0xFFFBBF24),
                            bg = waDockBg,
                            modifier = Modifier.weight(1f)
                        )
                    }

                    // Pre-call camera & mic preference toggles
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp, Alignment.CenterHorizontally)
                    ) {
                        Surface(
                            shape = CircleShape,
                            color = if (preferVideo) waEmerald.copy(alpha = 0.22f) else Color.White.copy(alpha = 0.14f),
                            border = BorderStroke(
                                1.dp,
                                if (preferVideo) waEmerald.copy(alpha = 0.7f) else Color.White.copy(alpha = 0.25f)
                            ),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(CircleShape)
                                .clickable { preferVideo = !preferVideo }
                                .testTag("random_precall_video_toggle")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (preferVideo) Icons.Filled.Videocam else Icons.Filled.VideocamOff,
                                    contentDescription = null,
                                    tint = if (preferVideo) waBrightGreen else Color.White,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (preferVideo) "Video On" else "Audio Only",
                                    color = Color.White,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }

                        Surface(
                            shape = CircleShape,
                            color = if (!preMute) waDockBg else Color.White.copy(alpha = 0.18f),
                            border = BorderStroke(1.dp, Color.White.copy(alpha = 0.2f)),
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .clip(CircleShape)
                                .clickable { preMute = !preMute }
                                .testTag("random_precall_mic_toggle")
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(6.dp)
                            ) {
                                Icon(
                                    imageVector = if (preMute) Icons.Filled.MicOff else Icons.Filled.Mic,
                                    contentDescription = null,
                                    tint = if (preMute) Color(0xFFFF8A9B) else Color.White,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = if (preMute) "Mic Muted" else "Mic Ready",
                                    color = Color.White,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                        }
                    }

                    Button(
                        onClick = startMatchWithPermissions,
                        enabled = !lobbyState.busy,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = waEmerald,
                            contentColor = waBg
                        ),
                        shape = CircleShape,
                        contentPadding = PaddingValues(horizontal = 24.dp, vertical = 14.dp),
                        modifier = Modifier
                            .fillMaxWidth()
                            .height(54.dp)
                            .minimumInteractiveComponentSize()
                            .testTag("random_video_start_match_button")
                    ) {
                        Icon(Icons.Filled.Shuffle, contentDescription = null, modifier = Modifier.size(20.dp))
                        Spacer(Modifier.width(8.dp))
                        Text(
                            text = if (availability.onlineFreeCount > 0) {
                                "Connect Online Student (${availability.onlineFreeCount} ready)"
                            } else {
                                "Search & Wait for Online Student"
                            },
                            fontWeight = FontWeight.ExtraBold,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }

                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Shield,
                            contentDescription = null,
                            tint = waBrightGreen,
                            modifier = Modifier.size(15.dp)
                        )
                        Text(
                            text = "Students already on another call are automatically skipped.",
                            style = MaterialTheme.typography.labelSmall,
                            color = Color.White.copy(alpha = 0.65f)
                        )
                    }
                }
            }

            OutlinedButton(
                onClick = onOpenAllVideoRooms,
                border = BorderStroke(1.dp, Color.White.copy(alpha = 0.22f)),
                colors = ButtonDefaults.outlinedButtonColors(contentColor = Color.White),
                shape = CircleShape,
                modifier = Modifier
                    .widthIn(max = 560.dp)
                    .fillMaxWidth()
                    .height(48.dp)
                    .minimumInteractiveComponentSize()
                    .testTag("random_video_open_lobby_button")
            ) {
                Icon(Icons.Filled.Groups, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Browse Public, Private & 1-on-1 Rooms", fontWeight = FontWeight.Bold)
            }
        }
    }

    if (showPermissionDialog) {
        PermissionPromptDialog(
            title = "Microphone & Camera Required",
            message = "Random video calls require microphone (and camera) permission. Please enable them in App Settings.",
            icon = Icons.Filled.Videocam,
            onAllow = {
                showPermissionDialog = false
                openAppPermissionSettings(context)
            },
            onCancel = { showPermissionDialog = false }
        )
    }
}

@Composable
private fun AvailabilityStatBox(
    label: String,
    value: Int,
    accent: Color,
    bg: Color,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = RoundedCornerShape(16.dp),
        color = bg,
        border = BorderStroke(1.dp, accent.copy(alpha = 0.3f)),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(2.dp)
        ) {
            Text(
                text = "$value",
                style = MaterialTheme.typography.titleLarge,
                color = Color.White,
                fontWeight = FontWeight.ExtraBold
            )
            Text(
                text = label,
                style = MaterialTheme.typography.labelSmall,
                color = accent,
                fontWeight = FontWeight.Bold,
                maxLines = 1,
                overflow = TextOverflow.Ellipsis
            )
        }
    }
}
