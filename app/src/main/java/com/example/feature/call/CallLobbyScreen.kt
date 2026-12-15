package com.example.feature.call

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import android.widget.Toast
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.BasicTextField
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DoneAll
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Key
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.Public
import androidx.compose.material.icons.filled.Refresh
import androidx.compose.material.icons.filled.Search
import androidx.compose.material.icons.filled.Shuffle
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FloatingActionButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.ModalBottomSheet
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.TopAppBar
import androidx.compose.material3.TopAppBarDefaults
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.material3.rememberModalBottomSheetState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.SolidColor
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.compose.LocalLifecycleOwner
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import androidx.lifecycle.repeatOnLifecycle
import com.example.core.ui.PermissionPromptDialog
import com.example.core.ui.isPermissionPermanentlyDenied
import com.example.core.ui.markPermissionRequested
import com.example.core.ui.openAppPermissionSettings
import com.example.data.repository.CallRepository
import com.example.domain.model.CallMode
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.ChatStudentSummary
import com.example.ui.theme.LocalIsDarkTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.isActive

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun VideoCallRoute(
    callViewModel: CallViewModel,
    openCreateRoomInitially: Boolean = false,
    onConsumeCreateRoomInitially: () -> Unit = {},
    onOpenRandomVideoCall: () -> Unit = {},
    onBack: () -> Unit
) {
    val context = LocalContext.current
    val lobbyState by callViewModel.lobby.collectAsStateWithLifecycle()
    val activeState by callViewModel.activeCall.collectAsStateWithLifecycle()
    val talkRoomState by callViewModel.talkRoom.collectAsStateWithLifecycle()
    val activeEngine by callViewModel.activeEngine.collectAsStateWithLifecycle()

    var showInCallChatSheet by rememberSaveable { mutableStateOf(false) }
    var showCallPermDialog by remember { mutableStateOf(false) }
    var pendingCallWithPerms by remember { mutableStateOf<((videoEnabled: Boolean) -> Unit)?>(null) }

    val routePermissionsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val micGranted = result[Manifest.permission.RECORD_AUDIO] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val camGranted = result[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val action = pendingCallWithPerms
        pendingCallWithPerms = null
        if (micGranted && action != null) {
            action(camGranted)
        } else if (!micGranted) {
            showCallPermDialog = true
        }
    }

    val runRouteWithCallPermissions: ((videoEnabled: Boolean) -> Unit) -> Unit = { action ->
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (hasMic && hasCam) {
            action(true)
        } else {
            val micPermanent = !hasMic && isPermissionPermanentlyDenied(context, Manifest.permission.RECORD_AUDIO)
            if (micPermanent) {
                showCallPermDialog = true
            } else {
                pendingCallWithPerms = action
                markPermissionRequested(context, Manifest.permission.RECORD_AUDIO)
                markPermissionRequested(context, Manifest.permission.CAMERA)
                routePermissionsLauncher.launch(
                    arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
                )
            }
        }
    }

    val lifecycleOwner = LocalLifecycleOwner.current

    LaunchedEffect(Unit) {
        callViewModel.loadLobby()
        callViewModel.searchStudents("")
    }

    LaunchedEffect(
        activeState.room?.id,
        activeState.isSearchingNextRandom,
        talkRoomState.room?.id,
        lobbyState.studentSearch,
        lifecycleOwner
    ) {
        if (activeState.room == null && !activeState.isSearchingNextRandom && talkRoomState.room == null) {
            lifecycleOwner.lifecycle.repeatOnLifecycle(Lifecycle.State.STARTED) {
                while (isActive) {
                    delay(12_000L)
                    callViewModel.loadLobby(silent = true)
                    callViewModel.searchStudents(lobbyState.studentSearch, silent = true)
                }
            }
        }
    }

    if ((activeState.room != null || activeState.isSearchingNextRandom) && !activeState.isMinimized) {
        val activeRoom = activeState.room
        ActiveCallScreen(
            state = activeState,
            engine = activeEngine,
            onToggleMic = { callViewModel.toggleMic() },
            onToggleVideo = { callViewModel.toggleVideo() },
            onSwitchCamera = { callViewModel.switchCamera() },
            onToggleSpeaker = { callViewModel.toggleSpeakerphone() },
            onSkipNextRandom = { callViewModel.skipToNextRandomPartner() },
            onOpenRoomChat = if (activeRoom != null && !activeRoom.mode.isOneOnOne) {
                {
                    if (talkRoomState.room?.id != activeRoom.id) {
                        callViewModel.openTalkRoom(activeRoom)
                    }
                    showInCallChatSheet = true
                }
            } else null,
            onMinimizeCall = {
                showInCallChatSheet = false
                callViewModel.minimizeCall()
                onBack()
            },
            onLeaveCall = { endForAll ->
                showInCallChatSheet = false
                callViewModel.leaveActiveCall(endRoomForAll = endForAll)
            }
        )

        if (showInCallChatSheet && activeRoom != null && !activeRoom.mode.isOneOnOne) {
            val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)
            val isDark = LocalIsDarkTheme.current
            ModalBottomSheet(
                onDismissRequest = { showInCallChatSheet = false },
                sheetState = sheetState,
                containerColor = if (isDark) Color(0xFF0B141A) else Color(0xFFF6F8F7)
            ) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(520.dp)
                ) {
                    Text(
                        text = "${activeRoom.title} · Room Chat",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        modifier = Modifier.padding(horizontal = 16.dp, vertical = 6.dp)
                    )
                    HorizontalDivider()
                    TalkRoomChatBody(
                        state = talkRoomState,
                        room = talkRoomState.room ?: activeRoom,
                        isDark = isDark,
                        waGreen = Color(0xFF25D366),
                        waEmerald = Color(0xFF00A884),
                        onSendMessage = { callViewModel.sendTalkRoomMessage(it) },
                        onReply = { callViewModel.setTalkRoomReplyTarget(it) },
                        onRequestAiCorrection = { callViewModel.requestTalkRoomAiCorrection(it) },
                        onToggleAutoCorrect = { callViewModel.toggleTalkRoomAutoCorrect() },
                        onClearError = { callViewModel.clearTalkRoomError() },
                        modifier = Modifier
                            .weight(1f)
                            .fillMaxWidth()
                    )
                }
            }
        }
    } else if (talkRoomState.room != null) {
        TalkRoomScreen(
            state = talkRoomState,
            allStudents = lobbyState.students,
            loadingStudents = lobbyState.loadingStudents,
            busy = lobbyState.busy,
            onBack = { callViewModel.closeTalkRoom() },
            onSearchStudents = { callViewModel.searchStudents(it) },
            onAddStudents = { ids, done -> callViewModel.addStudentsToSelectedRoom(ids, done) },
            onRemoveMember = { callViewModel.removeMemberFromSelectedRoom(it) },
            onStartAudioCall = {
                runRouteWithCallPermissions { _ ->
                    callViewModel.startOrJoinSelectedRoomCall(
                        context = context,
                        videoEnabled = false,
                        audioMuted = false
                    )
                }
            },
            onStartVideoCall = {
                runRouteWithCallPermissions { camGranted ->
                    callViewModel.startOrJoinSelectedRoomCall(
                        context = context,
                        videoEnabled = camGranted,
                        audioMuted = false
                    )
                }
            },
            onSendMessage = { callViewModel.sendTalkRoomMessage(it) },
            onReply = { callViewModel.setTalkRoomReplyTarget(it) },
            onRequestAiCorrection = { callViewModel.requestTalkRoomAiCorrection(it) },
            onToggleAutoCorrect = { callViewModel.toggleTalkRoomAutoCorrect() },
            onEndRoom = { callViewModel.endSelectedTalkRoom() },
            onClearError = { callViewModel.clearTalkRoomError() }
        )
    } else {
        val minimizedTitle = if (activeState.isMinimized) {
            activeState.room?.title ?: if (activeState.isSearchingNextRandom) "Finding Speaking Partner" else null
        } else null
        CallLobbyScreen(
            state = lobbyState,
            minimizedCallTitle = minimizedTitle,
            openCreateRoomInitially = openCreateRoomInitially,
            onConsumeCreateRoomInitially = onConsumeCreateRoomInitially,
            onRestoreMinimizedCall = { callViewModel.restoreCall() },
            endedNotice = activeState.endedNotice,
            onDismissNotice = { callViewModel.clearEndedNotice() },
            onBack = onBack,
            onRefresh = {
                callViewModel.loadLobby()
                callViewModel.searchStudents(lobbyState.studentSearch)
            },
            onSearchStudents = { callViewModel.searchStudents(it) },
            onStartDirectCall = { studentId, videoEnabled ->
                callViewModel.startDirectCall(
                    context = context,
                    targetUserId = studentId,
                    videoEnabled = videoEnabled
                )
            },
            onUnavailableDirectCall = { student ->
                callViewModel.reportDirectCallUnavailable(student)
            },
            onStartRandomCall = { videoEnabled ->
                callViewModel.startRandomCall(
                    context = context,
                    videoEnabled = videoEnabled,
                    keepWaiting = true
                )
            },
            onOpenRandomVideoCall = onOpenRandomVideoCall,
            onCreateTalkRoom = { mode, title, topic, level, maxParticipants, selectedStudentIds, done ->
                callViewModel.createTalkRoom(
                    mode = mode,
                    title = title,
                    topic = topic,
                    learningLevel = level,
                    maxParticipants = maxParticipants,
                    selectedStudentIds = selectedStudentIds,
                    startCallNow = false,
                    onCreated = done
                )
            },
            onOpenTalkRoom = { room -> callViewModel.openTalkRoom(room) },
            onJoinRoom = { roomId, videoEnabled ->
                callViewModel.joinRoom(
                    context = context,
                    roomId = roomId,
                    videoEnabled = videoEnabled
                )
            },
            onJoinByCode = { code, videoEnabled, done ->
                callViewModel.joinPrivateByCode(
                    context = context,
                    roomCode = code,
                    videoEnabled = videoEnabled,
                    onSuccessCloseDialog = done
                )
            },
            onClearError = { callViewModel.clearLobbyError() }
        )
    }

    if (showCallPermDialog) {
        PermissionPromptDialog(
            title = "Microphone & Camera Required",
            message = "Calls in Bornoza Talk need microphone (and camera) permission. Please allow them in App Settings to join or start a call.",
            icon = Icons.Filled.Videocam,
            onAllow = {
                showCallPermDialog = false
                openAppPermissionSettings(context)
            },
            onCancel = { showCallPermDialog = false }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CallLobbyScreen(
    state: CallLobbyUiState,
    minimizedCallTitle: String?,
    openCreateRoomInitially: Boolean,
    onConsumeCreateRoomInitially: () -> Unit,
    onRestoreMinimizedCall: () -> Unit,
    endedNotice: String?,
    onDismissNotice: () -> Unit,
    onBack: () -> Unit,
    onRefresh: () -> Unit,
    onSearchStudents: (String) -> Unit,
    onStartDirectCall: (studentId: String, videoEnabled: Boolean) -> Unit,
    onUnavailableDirectCall: (ChatStudentSummary) -> Unit,
    onStartRandomCall: (videoEnabled: Boolean) -> Unit,
    onOpenRandomVideoCall: () -> Unit,
    onCreateTalkRoom: (CallMode, String, String, String, Int, List<String>, () -> Unit) -> Unit,
    onOpenTalkRoom: (CallRoomSummary) -> Unit,
    onJoinRoom: (roomId: String, videoEnabled: Boolean) -> Unit,
    onJoinByCode: (code: String, videoEnabled: Boolean, () -> Unit) -> Unit,
    onClearError: () -> Unit
) {
    val context = LocalContext.current
    var selectedChip by rememberSaveable { mutableIntStateOf(0) }
    var showOverflowMenu by remember { mutableStateOf(false) }
    var showCreateDialog by rememberSaveable { mutableStateOf(false) }
    var createDefaultPrivate by rememberSaveable { mutableStateOf(false) }
    var showJoinCodeDialog by rememberSaveable { mutableStateOf(false) }
    var showPermissionDialog by remember { mutableStateOf(false) }
    var pendingCallAction by remember { mutableStateOf<((videoEnabled: Boolean) -> Unit)?>(null) }

    LaunchedEffect(openCreateRoomInitially) {
        if (openCreateRoomInitially) {
            createDefaultPrivate = false
            showCreateDialog = true
            onConsumeCreateRoomInitially()
        }
    }

    val callPermissionsLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { result ->
        val micGranted = result[Manifest.permission.RECORD_AUDIO] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val camGranted = result[Manifest.permission.CAMERA] == true ||
            ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        val action = pendingCallAction
        pendingCallAction = null
        if (micGranted && action != null) {
            action(camGranted)
        } else if (!micGranted) {
            showPermissionDialog = true
        }
    }

    val runWithCallPermissions: ((videoEnabled: Boolean) -> Unit) -> Unit = { action ->
        val hasMic = ContextCompat.checkSelfPermission(context, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED
        val hasCam = ContextCompat.checkSelfPermission(context, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED
        if (hasMic && hasCam) {
            action(true)
        } else {
            val micPermanent = !hasMic && isPermissionPermanentlyDenied(context, Manifest.permission.RECORD_AUDIO)
            if (micPermanent) {
                showPermissionDialog = true
            } else {
                pendingCallAction = action
                markPermissionRequested(context, Manifest.permission.RECORD_AUDIO)
                markPermissionRequested(context, Manifest.permission.CAMERA)
                callPermissionsLauncher.launch(
                    arrayOf(Manifest.permission.RECORD_AUDIO, Manifest.permission.CAMERA)
                )
            }
        }
    }

    val isDark = LocalIsDarkTheme.current
    val bg = if (isDark) Color(0xFF0B141A) else Color.White
    val searchPillBg = if (isDark) Color(0xFF202C33) else Color(0xFFF1F5F9)
    val chipActiveBg = if (isDark) Color(0xFF103529) else Color(0xFFD1FAE5)
    val chipActiveFg = if (isDark) Color(0xFF25D366) else Color(0xFF0E6B3B)
    val chipInactiveBg = if (isDark) Color(0xFF202C33) else Color(0xFFF1F5F9)
    val chipInactiveFg = if (isDark) Color(0xFF8696A0) else Color(0xFF475569)
    val primaryText = if (isDark) Color.White else Color(0xFF0F172A)
    val mutedText = if (isDark) Color(0xFF8696A0) else Color(0xFF64748B)
    val dividerColor = if (isDark) Color(0xFF1F2C34) else Color(0xFFF1F5F9)
    val waGreen = Color(0xFF25D366)
    val waEmerald = Color(0xFF00A884)

    val allGroupRooms = remember(state.publicRooms, state.privateRooms, state.studentSearch) {
        val q = state.studentSearch.trim().lowercase()
        val combined = state.publicRooms + state.privateRooms
        if (q.isEmpty()) combined
        else combined.filter {
            it.title.lowercase().contains(q) ||
                it.hostName.lowercase().contains(q) ||
                it.topic.lowercase().contains(q)
        }
    }

    val freeOnlineStudents = remember(state.students) {
        state.students.filter { it.isOnline && !it.inCall }
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = bg,
        topBar = {
            TopAppBar(
                colors = TopAppBarDefaults.topAppBarColors(containerColor = bg),
                navigationIcon = {
                    IconButton(
                        onClick = onBack,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("call_lobby_back_button")
                    ) {
                        Icon(
                            Icons.AutoMirrored.Filled.ArrowBack,
                            contentDescription = "Back",
                            tint = primaryText
                        )
                    }
                },
                title = {
                    Text(
                        text = "Bornoza Talk",
                        style = MaterialTheme.typography.titleLarge,
                        fontWeight = FontWeight.ExtraBold,
                        color = primaryText
                    )
                },
                actions = {
                    IconButton(
                        onClick = onRefresh,
                        modifier = Modifier
                            .minimumInteractiveComponentSize()
                            .testTag("call_lobby_refresh_button")
                    ) {
                        Icon(
                            Icons.Filled.Refresh,
                            contentDescription = "Refresh calls",
                            tint = mutedText
                        )
                    }
                    Box {
                        IconButton(
                            onClick = { showOverflowMenu = true },
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("call_lobby_more_button")
                        ) {
                            Icon(
                                Icons.Filled.MoreVert,
                                contentDescription = "More options",
                                tint = primaryText
                            )
                        }
                        DropdownMenu(
                            expanded = showOverflowMenu,
                            onDismissRequest = { showOverflowMenu = false }
                        ) {
                            DropdownMenuItem(
                                text = { Text("Join with Room Code") },
                                leadingIcon = { Icon(Icons.Filled.Key, contentDescription = null) },
                                onClick = {
                                    showOverflowMenu = false
                                    showJoinCodeDialog = true
                                }
                            )
                            DropdownMenuItem(
                                text = { Text("Create Room (10–20 Students)") },
                                leadingIcon = { Icon(Icons.Filled.Add, contentDescription = null) },
                                onClick = {
                                    showOverflowMenu = false
                                    createDefaultPrivate = false
                                    showCreateDialog = true
                                }
                            )
                        }
                    }
                }
            )
        },
        floatingActionButton = {
            FloatingActionButton(
                onClick = {
                    createDefaultPrivate = false
                    showCreateDialog = true
                },
                containerColor = waGreen,
                contentColor = Color(0xFF0B141A),
                shape = RoundedCornerShape(16.dp),
                modifier = Modifier
                    .minimumInteractiveComponentSize()
                    .testTag("call_create_group_button")
            ) {
                Icon(
                    imageVector = Icons.Filled.Add,
                    contentDescription = "Create Room"
                )
            }
        }
    ) { padding ->
        Column(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize(),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            // WhatsApp-style rounded Search pill ("Search students...")
            Surface(
                shape = CircleShape,
                color = searchPillBg,
                modifier = Modifier
                    .widthIn(max = 600.dp)
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 6.dp)
                    .height(48.dp)
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxSize()
                        .padding(horizontal = 16.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Search,
                        contentDescription = null,
                        tint = mutedText,
                        modifier = Modifier.size(20.dp)
                    )
                    Box(modifier = Modifier.weight(1f), contentAlignment = Alignment.CenterStart) {
                        if (state.studentSearch.isEmpty()) {
                            Text(
                                text = "Search students...",
                                color = mutedText,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                        BasicTextField(
                            value = state.studentSearch,
                            onValueChange = onSearchStudents,
                            singleLine = true,
                            textStyle = TextStyle(
                                color = primaryText,
                                fontSize = 15.sp
                            ),
                            cursorBrush = SolidColor(waGreen),
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("call_student_search_input")
                        )
                    }
                    if (state.studentSearch.isNotEmpty()) {
                        IconButton(
                            onClick = { onSearchStudents("") },
                            modifier = Modifier.size(32.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Close,
                                contentDescription = "Clear search",
                                tint = mutedText,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                    }
                }
            }

            // Filter Chips: All -> Random Call -> Groups -> + (no Unread, no Favorites)
            Row(
                modifier = Modifier
                    .widthIn(max = 600.dp)
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 16.dp, vertical = 8.dp),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                WhatsAppFilterChip(
                    label = "All",
                    selected = selectedChip == 0,
                    activeBg = chipActiveBg,
                    activeFg = chipActiveFg,
                    inactiveBg = chipInactiveBg,
                    inactiveFg = chipInactiveFg,
                    onClick = { selectedChip = 0 },
                    modifier = Modifier.testTag("call_tab_all")
                )
                WhatsAppFilterChip(
                    label = "Random Call",
                    selected = selectedChip == 1,
                    activeBg = chipActiveBg,
                    activeFg = chipActiveFg,
                    inactiveBg = chipInactiveBg,
                    inactiveFg = chipInactiveFg,
                    icon = Icons.Filled.Shuffle,
                    onClick = { selectedChip = 1 },
                    modifier = Modifier.testTag("call_tab_random")
                )
                WhatsAppFilterChip(
                    label = "Rooms ${allGroupRooms.size}",
                    selected = selectedChip == 2,
                    activeBg = chipActiveBg,
                    activeFg = chipActiveFg,
                    inactiveBg = chipInactiveBg,
                    inactiveFg = chipInactiveFg,
                    onClick = { selectedChip = 2 },
                    modifier = Modifier.testTag("call_tab_groups")
                )
                Surface(
                    shape = CircleShape,
                    color = chipActiveBg,
                    modifier = Modifier
                        .height(34.dp)
                        .clip(CircleShape)
                        .clickable {
                            createDefaultPrivate = false
                            showCreateDialog = true
                        }
                        .testTag("call_chip_add_group")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Add,
                            contentDescription = "Create Room",
                            tint = chipActiveFg,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Create Room",
                            style = MaterialTheme.typography.labelMedium,
                            fontWeight = FontWeight.Bold,
                            color = chipActiveFg
                        )
                    }
                }
            }

            if (!minimizedCallTitle.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(14.dp),
                    color = Color(0xFF111B21),
                    border = BorderStroke(1.dp, waEmerald.copy(alpha = 0.65f)),
                    modifier = Modifier
                        .widthIn(max = 600.dp)
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                        .minimumInteractiveComponentSize()
                        .clickable(onClick = onRestoreMinimizedCall)
                        .testTag("lobby_restore_minimized_call_banner")
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 14.dp, vertical = 10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Videocam,
                            contentDescription = "Active call in progress",
                            tint = waGreen
                        )
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "Call in progress: $minimizedCallTitle",
                                color = Color.White,
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = "Tap to return to full call screen",
                                color = waGreen,
                                style = MaterialTheme.typography.labelSmall
                            )
                        }
                    }
                }
            }

            if (!endedNotice.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = if (isDark) Color(0xFF17252B) else Color(0xFFE0F2FE),
                    modifier = Modifier
                        .widthIn(max = 600.dp)
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = endedNotice,
                            style = MaterialTheme.typography.bodySmall,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onDismissNotice) { Text("OK") }
                    }
                }
            }

            if (!state.error.isNullOrBlank()) {
                Surface(
                    shape = RoundedCornerShape(12.dp),
                    color = MaterialTheme.colorScheme.errorContainer,
                    modifier = Modifier
                        .widthIn(max = 600.dp)
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 4.dp)
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = state.error,
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onErrorContainer,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onClearError) { Text("Dismiss") }
                    }
                }
            }

            if (state.loading && state.students.isEmpty() && allGroupRooms.isEmpty()) {
                Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(color = waGreen)
                }
            } else {
                LazyColumn(
                    modifier = Modifier
                        .widthIn(max = 600.dp)
                        .fillMaxSize(),
                    contentPadding = PaddingValues(bottom = 96.dp)
                ) {
                    if (selectedChip == 1) {
                        item {
                            RandomCallQuickCard(
                                isDark = isDark,
                                waGreen = waGreen,
                                waEmerald = waEmerald,
                                primaryText = primaryText,
                                mutedText = mutedText,
                                busy = state.busy,
                                onStartRandom = {
                                    runWithCallPermissions { vid -> onStartRandomCall(vid) }
                                },
                                onOpenRandomScreen = onOpenRandomVideoCall
                            )
                            HorizontalDivider(color = dividerColor)
                        }
                    }

                    if (selectedChip == 0 || selectedChip == 1) {
                        val visibleStudents = if (selectedChip == 1) freeOnlineStudents else state.students
                        if (state.loadingStudents && visibleStudents.isEmpty()) {
                            item {
                                Box(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(32.dp),
                                    contentAlignment = Alignment.Center
                                ) {
                                    CircularProgressIndicator(color = waGreen)
                                }
                            }
                        } else if (visibleStudents.isEmpty()) {
                            item {
                                EmptyListMessage(
                                    text = if (selectedChip == 1) {
                                        "No free online students right now. Tap Start Match above to enter the waiting queue."
                                    } else {
                                        "No students matched your search."
                                    },
                                    mutedText = mutedText
                                )
                            }
                        } else {
                            items(visibleStudents, key = { "student_${it.id}" }) { student ->
                                WhatsAppStudentRow(
                                    student = student,
                                    primaryText = primaryText,
                                    mutedText = mutedText,
                                    waGreen = waGreen,
                                    busy = state.busy,
                                    onCall = {
                                        if (CallRepository.canInitiateDirectCall(student)) {
                                            runWithCallPermissions { vid -> onStartDirectCall(student.id, vid) }
                                        } else {
                                            onUnavailableDirectCall(student)
                                        }
                                    }
                                )
                                HorizontalDivider(color = dividerColor, modifier = Modifier.padding(start = 76.dp))
                            }
                        }
                    }

                    if (selectedChip == 0 || selectedChip == 2) {
                        if (allGroupRooms.isEmpty()) {
                            if (selectedChip == 2) {
                                item {
                                    Column(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .padding(32.dp),
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(12.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Filled.Groups,
                                            contentDescription = null,
                                            tint = waGreen,
                                            modifier = Modifier.size(38.dp)
                                        )
                                        Text(
                                            text = "No Bornoza Talk rooms right now",
                                            color = primaryText,
                                            fontWeight = FontWeight.SemiBold
                                        )
                                        Text(
                                            text = "Create a room for 10–20 students to chat and make voice or video calls.",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = mutedText
                                        )
                                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                                            Button(
                                                onClick = {
                                                    createDefaultPrivate = false
                                                    showCreateDialog = true
                                                },
                                                colors = ButtonDefaults.buttonColors(
                                                    containerColor = waGreen,
                                                    contentColor = Color(0xFF0B141A)
                                                ),
                                                shape = CircleShape,
                                                modifier = Modifier.minimumInteractiveComponentSize()
                                            ) {
                                                Text("Create Room", fontWeight = FontWeight.Bold)
                                            }
                                            OutlinedButton(
                                                onClick = { showJoinCodeDialog = true },
                                                shape = CircleShape,
                                                modifier = Modifier
                                                    .minimumInteractiveComponentSize()
                                                    .testTag("call_join_by_code_button")
                                            ) {
                                                Text("Join by Code")
                                            }
                                        }
                                    }
                                }
                            }
                        } else {
                            items(allGroupRooms, key = { "room_${it.id}" }) { room ->
                                WhatsAppGroupRoomRow(
                                    room = room,
                                    primaryText = primaryText,
                                    mutedText = mutedText,
                                    waGreen = waGreen,
                                    waEmerald = waEmerald,
                                    busy = state.busy,
                                    onOpenRoom = { onOpenTalkRoom(room) },
                                    onQuickCall = {
                                        runWithCallPermissions { vid -> onJoinRoom(room.id, vid) }
                                    },
                                    onCopyCode = { copyCode(context, it) }
                                )
                                HorizontalDivider(color = dividerColor, modifier = Modifier.padding(start = 76.dp))
                            }
                        }
                    }
                }
            }
        }
    }

    if (showCreateDialog) {
        CreateTalkRoomDialog(
            initialPrivate = createDefaultPrivate,
            students = state.students,
            loadingStudents = state.loadingStudents,
            busy = state.busy,
            onSearchStudents = onSearchStudents,
            onDismiss = { showCreateDialog = false },
            onOpenJoinByCode = {
                showCreateDialog = false
                showJoinCodeDialog = true
            },
            onCreate = { mode, title, topic, level, maxParticipants, selectedStudentIds ->
                onCreateTalkRoom(
                    mode,
                    title,
                    topic,
                    level,
                    maxParticipants,
                    selectedStudentIds
                ) {
                    showCreateDialog = false
                }
            }
        )
    }

    if (showJoinCodeDialog) {
        JoinByCodeDialog(
            busy = state.busy,
            onDismiss = { showJoinCodeDialog = false },
            onJoin = { code ->
                runWithCallPermissions { videoEnabled ->
                    onJoinByCode(code, videoEnabled) {
                        showJoinCodeDialog = false
                    }
                }
            }
        )
    }

    if (showPermissionDialog) {
        PermissionPromptDialog(
            title = "Microphone & Camera Required",
            message = "Video calls need microphone (and camera) permission. Please allow them in App Settings to join or start a call.",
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
private fun WhatsAppFilterChip(
    label: String,
    selected: Boolean,
    activeBg: Color,
    activeFg: Color,
    inactiveBg: Color,
    inactiveFg: Color,
    icon: androidx.compose.ui.graphics.vector.ImageVector? = null,
    onClick: () -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        shape = CircleShape,
        color = if (selected) activeBg else inactiveBg,
        modifier = modifier
            .height(34.dp)
            .clip(CircleShape)
            .clickable(onClick = onClick)
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(5.dp)
        ) {
            if (icon != null) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = if (selected) activeFg else inactiveFg,
                    modifier = Modifier.size(14.dp)
                )
            }
            Text(
                text = label,
                style = MaterialTheme.typography.labelMedium,
                fontWeight = FontWeight.Bold,
                color = if (selected) activeFg else inactiveFg
            )
        }
    }
}

@Composable
private fun WhatsAppStudentRow(
    student: ChatStudentSummary,
    primaryText: Color,
    mutedText: Color,
    waGreen: Color,
    busy: Boolean,
    onCall: () -> Unit
) {
    val canDirectCall = CallRepository.canInitiateDirectCall(student)
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = !busy, onClick = onCall)
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .testTag("call_student_card_${student.id}"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(modifier = Modifier.size(48.dp)) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(if (canDirectCall) Color(0xFF103529) else Color(0xFF1F2C34)),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = student.name.take(2).uppercase(),
                    color = if (canDirectCall) waGreen else mutedText,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.titleSmall
                )
            }
            if (student.isOnline) {
                Box(
                    modifier = Modifier
                        .align(Alignment.BottomEnd)
                        .size(13.dp)
                        .clip(CircleShape)
                        .background(if (student.inCall) Color(0xFFF59E0B) else waGreen)
                        .border(2.dp, Color(0xFF0B141A), CircleShape)
                )
            }
        }

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = student.name,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = if (canDirectCall) primaryText else primaryText.copy(alpha = 0.72f),
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Text(
                    text = when {
                        student.inCall -> "In Call"
                        student.isOnline -> "Online"
                        else -> "Offline"
                    },
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold,
                    color = when {
                        student.inCall -> Color(0xFFF59E0B)
                        student.isOnline -> waGreen
                        else -> mutedText
                    }
                )
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(4.dp)
            ) {
                Icon(
                    imageVector = Icons.Filled.DoneAll,
                    contentDescription = null,
                    tint = if (canDirectCall) Color(0xFF53BDEB) else mutedText,
                    modifier = Modifier.size(14.dp)
                )
                Text(
                    text = "${student.badge} · ${
                        when {
                            student.inCall -> "In another call"
                            student.isOnline -> "Free for video call"
                            else -> "Offline · Unavailable for call"
                        }
                    }",
                    style = MaterialTheme.typography.bodySmall,
                    color = mutedText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }
        }

        IconButton(
            onClick = onCall,
            enabled = !busy,
            modifier = Modifier
                .minimumInteractiveComponentSize()
                .testTag("call_student_button_${student.id}")
        ) {
            Icon(
                imageVector = Icons.Filled.Videocam,
                contentDescription = if (canDirectCall) {
                    "Video call ${student.name}"
                } else {
                    "${student.name} unavailable for video call"
                },
                tint = if (canDirectCall) waGreen else mutedText.copy(alpha = 0.42f)
            )
        }
    }
}

@Composable
private fun WhatsAppGroupRoomRow(
    room: CallRoomSummary,
    primaryText: Color,
    mutedText: Color,
    waGreen: Color,
    waEmerald: Color,
    busy: Boolean,
    onOpenRoom: () -> Unit,
    onQuickCall: () -> Unit,
    onCopyCode: (String) -> Unit
) {
    val isPrivate = room.mode == CallMode.GROUP_PRIVATE
    val liveCall = room.callActive || room.participantCount > 0
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(enabled = !busy, onClick = onOpenRoom)
            .padding(horizontal = 16.dp, vertical = 12.dp)
            .testTag("call_room_card_${room.id}"),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        Box(
            modifier = Modifier
                .size(48.dp)
                .clip(CircleShape)
                .background(Color(0xFF103529)),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                imageVector = if (isPrivate) Icons.Filled.Lock else Icons.Filled.Groups,
                contentDescription = null,
                tint = waGreen,
                modifier = Modifier.size(22.dp)
            )
        }

        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Text(
                    text = room.title,
                    style = MaterialTheme.typography.titleSmall,
                    fontWeight = FontWeight.Bold,
                    color = primaryText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f)
                )
                Spacer(Modifier.width(8.dp))
                Box(
                    modifier = Modifier
                        .clip(CircleShape)
                        .background(if (liveCall) waGreen else waEmerald.copy(alpha = 0.16f))
                        .padding(horizontal = 8.dp, vertical = 2.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = if (liveCall) {
                            "${room.participantCount} live · ${room.effectiveMemberCount}/${room.maxParticipants}"
                        } else {
                            "${room.effectiveMemberCount}/${room.maxParticipants}"
                        },
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.ExtraBold,
                        color = if (liveCall) Color(0xFF0B141A) else waGreen
                    )
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = "Chat & Call · Host: ${room.hostName}${if (room.topic.isNotBlank()) " · ${room.topic}" else ""}",
                    style = MaterialTheme.typography.bodySmall,
                    color = mutedText,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f, fill = false)
                )
                if (isPrivate && room.roomCode.isNotBlank()) {
                    Row(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(waEmerald.copy(alpha = 0.16f))
                            .clickable { onCopyCode(room.roomCode) }
                            .padding(horizontal = 6.dp, vertical = 2.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Text(
                            text = room.roomCode,
                            style = MaterialTheme.typography.labelSmall,
                            color = waGreen,
                            fontWeight = FontWeight.Bold
                        )
                        Icon(
                            imageVector = Icons.Filled.ContentCopy,
                            contentDescription = "Copy invite code",
                            tint = waGreen,
                            modifier = Modifier.size(11.dp)
                        )
                    }
                }
            }
        }

        IconButton(
            onClick = onQuickCall,
            enabled = !busy && room.participantCount < room.maxParticipants,
            modifier = Modifier
                .minimumInteractiveComponentSize()
                .testTag("call_room_quick_call_${room.id}")
        ) {
            Icon(
                imageVector = Icons.Filled.Videocam,
                contentDescription = "Call ${room.title}",
                tint = waGreen
            )
        }
    }
}

@Composable
private fun RandomCallQuickCard(
    isDark: Boolean,
    waGreen: Color,
    waEmerald: Color,
    primaryText: Color,
    mutedText: Color,
    busy: Boolean,
    onStartRandom: () -> Unit,
    onOpenRandomScreen: () -> Unit
) {
    Surface(
        color = if (isDark) Color(0xFF111B21) else Color(0xFFECFDF5),
        modifier = Modifier
            .fillMaxWidth()
            .testTag("call_random_hero_card")
    ) {
        Column(
            modifier = Modifier.padding(16.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(46.dp)
                        .clip(CircleShape)
                        .background(waEmerald.copy(alpha = 0.18f)),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.Filled.Shuffle,
                        contentDescription = null,
                        tint = waGreen
                    )
                }
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = "Random Video Match",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                        color = primaryText
                    )
                    Text(
                        text = "Matches you with an online student not in another call.",
                        style = MaterialTheme.typography.bodySmall,
                        color = mutedText
                    )
                }
            }
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                OutlinedButton(
                    onClick = onOpenRandomScreen,
                    shape = CircleShape,
                    modifier = Modifier
                        .weight(1f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("call_open_random_screen_button")
                ) {
                    Text("Match Hub", fontWeight = FontWeight.Bold, maxLines = 1)
                }
                Button(
                    onClick = onStartRandom,
                    enabled = !busy,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = waGreen,
                        contentColor = Color(0xFF0B141A)
                    ),
                    shape = CircleShape,
                    modifier = Modifier
                        .weight(1.35f)
                        .height(48.dp)
                        .minimumInteractiveComponentSize()
                        .testTag("call_random_start_button")
                ) {
                    Icon(Icons.Filled.Shuffle, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text("Start Match", fontWeight = FontWeight.ExtraBold, maxLines = 1)
                }
            }
        }
    }
}

@Composable
private fun EmptyListMessage(
    text: String,
    mutedText: Color
) {
    Box(
        modifier = Modifier
            .fillMaxWidth()
            .padding(32.dp),
        contentAlignment = Alignment.Center
    ) {
        Text(
            text = text,
            style = MaterialTheme.typography.bodyMedium,
            color = mutedText
        )
    }
}

@Composable
private fun JoinByCodeDialog(
    busy: Boolean,
    onDismiss: () -> Unit,
    onJoin: (String) -> Unit
) {
    var code by remember { mutableStateOf("") }
    AlertDialog(
        onDismissRequest = onDismiss,
        title = { Text("Join Private Video Room") },
        text = {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Enter the 6-character invite code shared by your study partner.",
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurfaceVariant
                )
                OutlinedTextField(
                    value = code,
                    onValueChange = { code = it.uppercase().take(12) },
                    label = { Text("Private Room Code") },
                    placeholder = { Text("ENG4K9") },
                    singleLine = true,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("join_private_code_input")
                )
            }
        },
        confirmButton = {
            Button(
                onClick = { onJoin(code) },
                enabled = !busy && code.trim().length >= 4,
                modifier = Modifier.testTag("confirm_join_private_code_button")
            ) {
                Text(if (busy) "Joining..." else "Join Room")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss) { Text("Cancel") }
        }
    )
}

private fun copyCode(context: Context, code: String) {
    if (code.isBlank()) return
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    cm?.setPrimaryClip(ClipData.newPlainText("Private Video Room Code", code))
    Toast.makeText(context, "Copied invite code: $code", Toast.LENGTH_SHORT).show()
}
