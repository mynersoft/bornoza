package com.example.feature.call

import android.app.Activity
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.speech.RecognizerIntent
import android.widget.Toast
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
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
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.lazy.rememberLazyListState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.ArrowBack
import androidx.compose.material.icons.automirrored.filled.Send
import androidx.compose.material.icons.filled.Call
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.ContentCopy
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Groups
import androidx.compose.material.icons.filled.Lock
import androidx.compose.material.icons.filled.Mic
import androidx.compose.material.icons.filled.MoreVert
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.PersonRemove
import androidx.compose.material.icons.filled.Videocam
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.runtime.mutableStateMapOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.LocalFocusManager
import androidx.compose.ui.platform.LocalSoftwareKeyboardController
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.core.ui.SharedWordLookupSheetHost
import com.example.core.ui.rememberSharedWordLookupController
import com.example.data.repository.ChatRepository
import com.example.domain.model.CallMode
import com.example.domain.model.CallRoomMemberSummary
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.ChatStudentSummary
import com.example.feature.chat.ChatDateDivider
import com.example.feature.chat.ChatMessageBubbleRow
import com.example.feature.chat.formatDateDivider
import com.example.ui.theme.LocalIsDarkTheme
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun TalkRoomScreen(
    state: TalkRoomUiState,
    allStudents: List<ChatStudentSummary>,
    loadingStudents: Boolean,
    busy: Boolean,
    onBack: () -> Unit,
    onSearchStudents: (String) -> Unit,
    onAddStudents: (List<String>, () -> Unit) -> Unit,
    onRemoveMember: (String) -> Unit,
    onStartAudioCall: () -> Unit,
    onStartVideoCall: () -> Unit,
    onSendMessage: (String) -> Unit,
    onReply: (ChatMessageItem?) -> Unit,
    onEndRoom: () -> Unit,
    onClearError: () -> Unit
) {
    val room = state.room ?: return
    val context = LocalContext.current
    val isDark = LocalIsDarkTheme.current
    val bg = if (isDark) Color(0xFF0B141A) else Color(0xFFF6F8F7)
    val topBarBg = if (isDark) Color(0xFF111B21) else Color.White
    val primaryText = if (isDark) Color.White else Color(0xFF0F172A)
    val mutedText = if (isDark) Color(0xFF8696A0) else Color(0xFF64748B)
    val waGreen = Color(0xFF25D366)
    val waEmerald = Color(0xFF00A884)

    var showOverflowMenu by remember { mutableStateOf(false) }
    var showAddStudentsDialog by rememberSaveable { mutableStateOf(false) }
    var showMembersDialog by rememberSaveable { mutableStateOf(false) }
    var showEndConfirmDialog by rememberSaveable { mutableStateOf(false) }

    BackHandler(onBack = onBack)

    val currentMemberIds = remember(room.memberIds, room.members, room.participants, room.hostUserId) {
        buildSet {
            addAll(room.memberIds)
            room.members.forEach { if (it.userId.isNotBlank()) add(it.userId) }
            room.participants.forEach { if (it.userId.isNotBlank()) add(it.userId) }
            if (room.hostUserId.isNotBlank()) add(room.hostUserId)
        }
    }

    Scaffold(
        contentWindowInsets = WindowInsets.safeDrawing,
        containerColor = bg,
        topBar = {
            Column(modifier = Modifier.background(topBarBg)) {
                TopAppBar(
                    colors = TopAppBarDefaults.topAppBarColors(containerColor = topBarBg),
                    navigationIcon = {
                        IconButton(
                            onClick = onBack,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("talk_room_back_button")
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Filled.ArrowBack,
                                contentDescription = "Back to Bornoza Talk",
                                tint = primaryText
                            )
                        }
                    },
                    title = {
                        Column(
                            modifier = Modifier.clickable { showMembersDialog = true }
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(5.dp)
                            ) {
                                if (room.mode == CallMode.GROUP_PRIVATE) {
                                    Icon(
                                        imageVector = Icons.Filled.Lock,
                                        contentDescription = "Private room",
                                        tint = waGreen,
                                        modifier = Modifier.size(14.dp)
                                    )
                                }
                                Text(
                                    text = room.title,
                                    style = MaterialTheme.typography.titleMedium,
                                    fontWeight = FontWeight.ExtraBold,
                                    color = primaryText,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            Text(
                                text = "${room.effectiveMemberCount}/${room.maxParticipants} students" +
                                    if (room.topic.isNotBlank()) " · ${room.topic}" else "",
                                style = MaterialTheme.typography.labelSmall,
                                color = mutedText,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    },
                    actions = {
                        IconButton(
                            onClick = { showAddStudentsDialog = true },
                            enabled = room.effectiveMemberCount < room.maxParticipants,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("talk_room_add_students_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.PersonAdd,
                                contentDescription = "Add students to room",
                                tint = waGreen
                            )
                        }
                        IconButton(
                            onClick = onStartAudioCall,
                            enabled = !busy,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("talk_room_audio_call_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Call,
                                contentDescription = "Start voice call",
                                tint = primaryText
                            )
                        }
                        IconButton(
                            onClick = onStartVideoCall,
                            enabled = !busy,
                            modifier = Modifier
                                .minimumInteractiveComponentSize()
                                .testTag("talk_room_video_call_button")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Videocam,
                                contentDescription = "Start video call",
                                tint = waGreen
                            )
                        }
                        Box {
                            IconButton(
                                onClick = { showOverflowMenu = true },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("talk_room_more_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.MoreVert,
                                    contentDescription = "Room options",
                                    tint = primaryText
                                )
                            }
                            DropdownMenu(
                                expanded = showOverflowMenu,
                                onDismissRequest = { showOverflowMenu = false }
                            ) {
                                DropdownMenuItem(
                                    text = { Text("Room Members (${room.effectiveMemberCount})") },
                                    leadingIcon = { Icon(Icons.Filled.Groups, contentDescription = null) },
                                    onClick = {
                                        showOverflowMenu = false
                                        showMembersDialog = true
                                    }
                                )
                                DropdownMenuItem(
                                    text = { Text("Add Students") },
                                    leadingIcon = { Icon(Icons.Filled.PersonAdd, contentDescription = null) },
                                    enabled = room.effectiveMemberCount < room.maxParticipants,
                                    onClick = {
                                        showOverflowMenu = false
                                        showAddStudentsDialog = true
                                    }
                                )
                                if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
                                    DropdownMenuItem(
                                        text = { Text("Copy Room Code (${room.roomCode})") },
                                        leadingIcon = { Icon(Icons.Filled.ContentCopy, contentDescription = null) },
                                        onClick = {
                                            showOverflowMenu = false
                                            copyInviteCode(context, room.roomCode)
                                        }
                                    )
                                }
                                if (room.isHost) {
                                    DropdownMenuItem(
                                        text = { Text("End Room for All", color = Color(0xFFDC2626)) },
                                        leadingIcon = {
                                            Icon(
                                                Icons.Filled.DeleteOutline,
                                                contentDescription = null,
                                                tint = Color(0xFFDC2626)
                                            )
                                        },
                                        onClick = {
                                            showOverflowMenu = false
                                            showEndConfirmDialog = true
                                        }
                                    )
                                }
                            }
                        }
                    }
                )

                // Member pill bar + Private room invite code
                TalkRoomMemberStrip(
                    room = room,
                    isDark = isDark,
                    waGreen = waGreen,
                    onOpenMembers = { showMembersDialog = true },
                    onAddStudents = { showAddStudentsDialog = true },
                    onCopyCode = { copyInviteCode(context, it) }
                )

                if (room.callActive || room.participantCount > 0) {
                    Surface(
                        color = if (isDark) Color(0xFF103529) else Color(0xFFDCFCE7),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(horizontal = 14.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Videocam,
                                contentDescription = null,
                                tint = if (isDark) waGreen else Color(0xFF0E6B3B),
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "${room.participantCount} student(s) in live call",
                                style = MaterialTheme.typography.labelLarge,
                                fontWeight = FontWeight.Bold,
                                color = if (isDark) Color.White else Color(0xFF065F46),
                                modifier = Modifier.weight(1f)
                            )
                            Button(
                                onClick = onStartVideoCall,
                                enabled = !busy,
                                colors = ButtonDefaults.buttonColors(
                                    containerColor = waGreen,
                                    contentColor = Color(0xFF0B141A)
                                ),
                                shape = CircleShape,
                                contentPadding = PaddingValues(horizontal = 14.dp, vertical = 6.dp),
                                modifier = Modifier
                                    .height(36.dp)
                                    .testTag("talk_room_join_live_call_button")
                            ) {
                                Text("Join Call", style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.ExtraBold)
                            }
                        }
                    }
                }
                HorizontalDivider(color = if (isDark) Color(0xFF1F2C34) else Color(0xFFE2E8F0))
            }
        }
    ) { padding ->
        Box(
            modifier = Modifier
                .padding(padding)
                .fillMaxSize(),
            contentAlignment = Alignment.TopCenter
        ) {
            TalkRoomChatBody(
                state = state,
                room = room,
                isDark = isDark,
                waGreen = waGreen,
                waEmerald = waEmerald,
                onSendMessage = onSendMessage,
                onReply = onReply,
                onClearError = onClearError,
                onStartAudioCall = onStartAudioCall,
                onStartVideoCall = onStartVideoCall,
                modifier = Modifier
                    .widthIn(max = 720.dp)
                    .fillMaxSize()
            )
        }
    }

    if (showAddStudentsDialog) {
        AddStudentsToRoomDialog(
            roomTitle = room.title,
            maxCapacity = room.maxParticipants,
            currentMemberIds = currentMemberIds,
            students = allStudents,
            loadingStudents = loadingStudents,
            updatingMembers = state.updatingMembers,
            onSearchStudents = onSearchStudents,
            onDismiss = { showAddStudentsDialog = false },
            onAddSelected = { ids ->
                onAddStudents(ids) {
                    showAddStudentsDialog = false
                }
            }
        )
    }

    if (showMembersDialog) {
        TalkRoomMembersDialog(
            room = room,
            updating = state.updatingMembers,
            onAddStudents = {
                showMembersDialog = false
                showAddStudentsDialog = true
            },
            onRemoveMember = onRemoveMember,
            onDismiss = { showMembersDialog = false }
        )
    }

    if (showEndConfirmDialog) {
        AlertDialog(
            onDismissRequest = { showEndConfirmDialog = false },
            title = { Text("End Room for Everyone?") },
            text = { Text("This closes \"${room.title}\" for all ${room.effectiveMemberCount} members.") },
            confirmButton = {
                Button(
                    onClick = {
                        showEndConfirmDialog = false
                        onEndRoom()
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = Color(0xFFDC2626))
                ) {
                    Text("End Room")
                }
            },
            dismissButton = {
                TextButton(onClick = { showEndConfirmDialog = false }) { Text("Cancel") }
            }
        )
    }
}

@Composable
fun TalkRoomChatBody(
    state: TalkRoomUiState,
    room: CallRoomSummary,
    isDark: Boolean,
    waGreen: Color,
    waEmerald: Color,
    onSendMessage: (String) -> Unit,
    onReply: (ChatMessageItem?) -> Unit,
    onClearError: () -> Unit,
    onStartAudioCall: (() -> Unit)? = null,
    onStartVideoCall: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    val context = LocalContext.current
    val focusManager = LocalFocusManager.current
    val keyboardController = LocalSoftwareKeyboardController.current
    val scope = rememberCoroutineScope()
    val chatRepo = remember { ChatRepository() }
    val wordLookup = rememberSharedWordLookupController()
    val translations = remember(room.id) { mutableStateMapOf<String, ChatTranslationEntry>() }
    var draft by rememberSaveable(room.id) { mutableStateOf("") }
    val listState = rememberLazyListState()

    val onToggleTranslate: (ChatMessageItem) -> Unit = { msg ->
        val current = translations[msg.id]
        when {
            current?.isLoading == true -> Unit
            !current?.translatedText.isNullOrBlank() -> {
                translations[msg.id] = current.copy(open = !current.open, error = null)
            }
            else -> {
                translations[msg.id] = ChatTranslationEntry(open = true, isLoading = true)
                scope.launch {
                    chatRepo.translateToBangla(msg.text)
                        .onSuccess { bn ->
                            translations[msg.id] = ChatTranslationEntry(
                                translatedText = bn,
                                open = true,
                                isLoading = false,
                                error = null
                            )
                        }
                        .onFailure { err ->
                            translations[msg.id] = ChatTranslationEntry(
                                translatedText = null,
                                open = true,
                                isLoading = false,
                                error = err.message ?: "Could not translate."
                            )
                        }
                }
            }
        }
    }

    val voiceInputLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.StartActivityForResult()
    ) { result ->
        if (result.resultCode == Activity.RESULT_OK) {
            val matches = result.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
            val spoken = matches?.firstOrNull()?.trim().orEmpty()
            if (spoken.isNotBlank()) {
                draft = listOf(draft.trim(), spoken).filter { it.isNotBlank() }.joinToString(" ").take(1000)
            }
        }
    }

    val startVoiceInput = {
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_LANGUAGE, "en-US")
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Speak your message...")
        }
        runCatching {
            voiceInputLauncher.launch(intent)
        }.onFailure {
            Toast.makeText(context, "Voice typing is not available on this device.", Toast.LENGTH_SHORT).show()
        }
    }

    LaunchedEffect(state.messages.size) {
        if (state.messages.isNotEmpty()) {
            listState.animateScrollToItem(state.messages.lastIndex)
        }
    }

    Column(
        modifier = modifier
            .imePadding()
            .navigationBarsPadding()
    ) {
        if (!state.error.isNullOrBlank()) {
            Surface(
                color = MaterialTheme.colorScheme.errorContainer,
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 6.dp),
                shape = RoundedCornerShape(12.dp)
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

        Box(modifier = Modifier.weight(1f).fillMaxWidth()) {
            when {
                state.loadingMessages && state.messages.isEmpty() -> {
                    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                        CircularProgressIndicator(color = waGreen)
                    }
                }

                state.messages.isEmpty() -> {
                    Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(24.dp),
                        verticalArrangement = Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .size(64.dp)
                                .clip(CircleShape)
                                .background(waEmerald.copy(alpha = 0.16f)),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Groups,
                                contentDescription = null,
                                tint = waGreen,
                                modifier = Modifier.size(32.dp)
                            )
                        }
                        Spacer(Modifier.height(12.dp))
                        Text(
                            text = "Welcome to ${room.title}",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold
                        )
                        Spacer(Modifier.height(4.dp))
                        Text(
                            text = "Up to ${room.maxParticipants} students can chat in English and start voice or video calls here.",
                            style = MaterialTheme.typography.bodySmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                        if (onStartAudioCall != null && onStartVideoCall != null) {
                            Spacer(Modifier.height(14.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                                OutlinedButton(
                                    onClick = onStartAudioCall,
                                    shape = CircleShape,
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Icon(Icons.Filled.Call, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Voice Call")
                                }
                                Button(
                                    onClick = onStartVideoCall,
                                    colors = ButtonDefaults.buttonColors(
                                        containerColor = waGreen,
                                        contentColor = Color(0xFF0B141A)
                                    ),
                                    shape = CircleShape,
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Icon(Icons.Filled.Videocam, contentDescription = null, modifier = Modifier.size(16.dp))
                                    Spacer(Modifier.width(6.dp))
                                    Text("Video Call", fontWeight = FontWeight.Bold)
                                }
                            }
                        }
                        Spacer(Modifier.height(16.dp))
                        val starters = listOf(
                            "Hi everyone! Ready to practice English?",
                            "Let's jump on a call when everyone is ready!"
                        )
                        Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                            starters.forEach { chip ->
                                Surface(
                                    shape = RoundedCornerShape(14.dp),
                                    color = if (isDark) Color(0xFF17221D) else Color.White,
                                    border = BorderStroke(1.dp, waGreen.copy(alpha = 0.45f)),
                                    modifier = Modifier
                                        .clip(RoundedCornerShape(14.dp))
                                        .clickable { onSendMessage(chip) }
                                ) {
                                    Text(
                                        text = chip,
                                        style = MaterialTheme.typography.bodySmall,
                                        color = if (isDark) waGreen else Color(0xFF0E6B3B),
                                        fontWeight = FontWeight.Medium,
                                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                else -> {
                    LazyColumn(
                        state = listState,
                        modifier = Modifier.fillMaxSize(),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 10.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        itemsIndexed(state.messages, key = { _, item -> item.id }) { idx, msg ->
                            val currentDay = remember(msg.createdAt) { formatDateDivider(msg.createdAt) }
                            val prevDay = if (idx > 0) formatDateDivider(state.messages[idx - 1].createdAt) else ""
                            if (currentDay.isNotBlank() && currentDay != prevDay) {
                                ChatDateDivider(label = currentDay)
                            }
                            val tr = translations[msg.id]
                            ChatMessageBubbleRow(
                                msg = msg,
                                translatedText = tr?.translatedText,
                                isTranslating = tr?.isLoading == true,
                                showTranslation = tr?.open == true,
                                translationError = tr?.error,
                                onToggleTranslate = { onToggleTranslate(msg) },
                                onWordClick = { word -> wordLookup.lookup(word) },
                                onReply = { onReply(msg) }
                            )
                        }
                    }
                }
            }
        }

        // Bottom composer
        Surface(
            color = if (isDark) Color(0xFF111B21) else Color.White,
            tonalElevation = 2.dp
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 12.dp, vertical = 8.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (state.replyingTo != null) {
                    Surface(
                        shape = RoundedCornerShape(10.dp),
                        color = if (isDark) Color(0xFF1E2B33) else Color(0xFFF1F5F9),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = "Replying to ${state.replyingTo.senderName}",
                                    style = MaterialTheme.typography.labelSmall,
                                    fontWeight = FontWeight.Bold,
                                    color = waGreen
                                )
                                Text(
                                    text = state.replyingTo.text,
                                    style = MaterialTheme.typography.bodySmall,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
                            IconButton(
                                onClick = { onReply(null) },
                                modifier = Modifier.size(32.dp)
                            ) {
                                Icon(Icons.Filled.Close, contentDescription = "Cancel reply", modifier = Modifier.size(16.dp))
                            }
                        }
                    }
                }


                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    OutlinedTextField(
                        value = draft,
                        onValueChange = { draft = it },
                        placeholder = { Text("Message ${room.effectiveMemberCount} students...") },
                        maxLines = 4,
                        shape = RoundedCornerShape(24.dp),
                        trailingIcon = {
                            IconButton(
                                onClick = { startVoiceInput() },
                                modifier = Modifier
                                    .minimumInteractiveComponentSize()
                                    .testTag("talk_room_voice_input_button")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Mic,
                                    contentDescription = "Voice to text",
                                    tint = waGreen
                                )
                            }
                        },
                        modifier = Modifier
                            .weight(1f)
                            .testTag("talk_room_message_input")
                    )

                    val canSend = draft.trim().isNotEmpty() && !state.sendingMessage
                    Surface(
                        shape = CircleShape,
                        color = if (canSend) waGreen else waGreen.copy(alpha = 0.35f),
                        modifier = Modifier
                            .size(48.dp)
                            .minimumInteractiveComponentSize()
                            .clip(CircleShape)
                            .clickable(enabled = canSend) {
                                val toSend = draft.trim()
                                draft = ""
                                focusManager.clearFocus()
                                keyboardController?.hide()
                                onSendMessage(toSend)
                            }
                            .testTag("talk_room_send_button")
                    ) {
                        Box(contentAlignment = Alignment.Center) {
                            if (state.sendingMessage) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    strokeWidth = 2.dp,
                                    color = Color(0xFF0B141A)
                                )
                            } else {
                                Icon(
                                    imageVector = Icons.AutoMirrored.Filled.Send,
                                    contentDescription = "Send message",
                                    tint = Color(0xFF0B141A),
                                    modifier = Modifier.size(20.dp)
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    SharedWordLookupSheetHost(controller = wordLookup)
}

private data class ChatTranslationEntry(
    val translatedText: String? = null,
    val open: Boolean = false,
    val isLoading: Boolean = false,
    val error: String? = null
)

@Composable
private fun TalkRoomMemberStrip(
    room: CallRoomSummary,
    isDark: Boolean,
    waGreen: Color,
    onOpenMembers: () -> Unit,
    onAddStudents: () -> Unit,
    onCopyCode: (String) -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .horizontalScroll(rememberScrollState())
            .padding(horizontal = 12.dp, vertical = 8.dp),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalAlignment = Alignment.CenterVertically
    ) {
        if (room.mode == CallMode.GROUP_PRIVATE && room.roomCode.isNotBlank()) {
            Surface(
                shape = CircleShape,
                color = waGreen.copy(alpha = 0.16f),
                border = BorderStroke(1.dp, waGreen.copy(alpha = 0.55f)),
                modifier = Modifier
                    .clip(CircleShape)
                    .clickable { onCopyCode(room.roomCode) }
                    .testTag("talk_room_copy_code_chip")
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = "Code: ${room.roomCode}",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isDark) waGreen else Color(0xFF0E6B3B)
                    )
                    Icon(
                        imageVector = Icons.Filled.ContentCopy,
                        contentDescription = "Copy code",
                        tint = if (isDark) waGreen else Color(0xFF0E6B3B),
                        modifier = Modifier.size(12.dp)
                    )
                }
            }
        }

        Surface(
            shape = CircleShape,
            color = if (isDark) Color(0xFF202C33) else Color(0xFFF1F5F9),
            modifier = Modifier
                .clip(CircleShape)
                .clickable(onClick = onOpenMembers)
                .testTag("talk_room_members_chip")
        ) {
            Row(
                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(5.dp)
            ) {
                Icon(Icons.Filled.Groups, contentDescription = null, tint = waGreen, modifier = Modifier.size(14.dp))
                Text(
                    text = "${room.effectiveMemberCount}/${room.maxParticipants} Members",
                    style = MaterialTheme.typography.labelSmall,
                    fontWeight = FontWeight.SemiBold
                )
            }
        }

        if (room.effectiveMemberCount < room.maxParticipants) {
            Surface(
                shape = CircleShape,
                color = waGreen.copy(alpha = 0.14f),
                modifier = Modifier
                    .clip(CircleShape)
                    .clickable(onClick = onAddStudents)
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Icon(
                        Icons.Filled.PersonAdd,
                        contentDescription = null,
                        tint = if (isDark) waGreen else Color(0xFF0E6B3B),
                        modifier = Modifier.size(13.dp)
                    )
                    Text(
                        text = "Add Students",
                        style = MaterialTheme.typography.labelSmall,
                        fontWeight = FontWeight.Bold,
                        color = if (isDark) waGreen else Color(0xFF0E6B3B)
                    )
                }
            }
        }

        room.members.take(10).forEach { member ->
            Surface(
                shape = CircleShape,
                color = if (isDark) Color(0xFF17221D) else Color.White,
                border = BorderStroke(1.dp, if (isDark) Color(0xFF273931) else Color(0xFFE2E8F0)),
                modifier = Modifier
                    .clip(CircleShape)
                    .clickable(onClick = onOpenMembers)
            ) {
                Text(
                    text = if (member.isHost) "${member.name} (Host)" else member.name,
                    style = MaterialTheme.typography.labelSmall,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                )
            }
        }
    }
}

@Composable
private fun TalkRoomMembersDialog(
    room: CallRoomSummary,
    updating: Boolean,
    onAddStudents: () -> Unit,
    onRemoveMember: (String) -> Unit,
    onDismiss: () -> Unit
) {
    val isDark = LocalIsDarkTheme.current
    val waGreen = Color(0xFF25D366)
    val membersList = remember(room.members, room.participants, room.hostUserId, room.hostName) {
        if (room.members.isNotEmpty()) {
            room.members
        } else {
            val base = mutableListOf<CallRoomMemberSummary>()
            if (room.hostUserId.isNotBlank()) {
                base += CallRoomMemberSummary(
                    userId = room.hostUserId,
                    name = room.hostName,
                    isHost = true,
                    isSelf = room.isHost
                )
            }
            room.participants.forEach { p ->
                if (base.none { it.userId == p.userId }) {
                    base += CallRoomMemberSummary(
                        userId = p.userId,
                        name = p.name,
                        badge = p.badge,
                        isHost = p.userId == room.hostUserId,
                        isSelf = p.isSelf
                    )
                }
            }
            base
        }
    }

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            shape = RoundedCornerShape(22.dp),
            color = if (isDark) Color(0xFF111B21) else Color.White,
            modifier = Modifier
                .fillMaxWidth(0.9f)
                .widthIn(max = 500.dp)
                .heightIn(max = 580.dp)
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = "Room Members (${room.effectiveMemberCount}/${room.maxParticipants})",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.ExtraBold
                        )
                        Text(
                            text = "10–20 student capacity",
                            style = MaterialTheme.typography.labelSmall,
                            color = MaterialTheme.colorScheme.onSurfaceVariant
                        )
                    }
                    IconButton(
                        onClick = onDismiss,
                        modifier = Modifier.minimumInteractiveComponentSize()
                    ) {
                        Icon(Icons.Filled.Close, contentDescription = "Close members list")
                    }
                }

                LazyColumn(
                    modifier = Modifier
                        .fillMaxWidth()
                        .weight(1f, fill = false)
                        .heightIn(max = 360.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    itemsIndexed(membersList, key = { _, m -> m.userId }) { _, member ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(38.dp)
                                    .clip(CircleShape)
                                    .background(Color(0xFF103529)),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = member.name.take(2).uppercase(),
                                    color = waGreen,
                                    style = MaterialTheme.typography.labelMedium,
                                    fontWeight = FontWeight.Bold
                                )
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text(
                                    text = buildString {
                                        append(member.name)
                                        if (member.isSelf) append(" (You)")
                                    },
                                    style = MaterialTheme.typography.bodyMedium,
                                    fontWeight = FontWeight.SemiBold,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Text(
                                    text = if (member.isHost) "Host · ${member.badge}" else member.badge,
                                    style = MaterialTheme.typography.labelSmall,
                                    color = if (member.isHost) waGreen else MaterialTheme.colorScheme.onSurfaceVariant
                                )
                            }
                            if (room.isHost && !member.isSelf && !member.isHost) {
                                IconButton(
                                    onClick = { onRemoveMember(member.userId) },
                                    enabled = !updating,
                                    modifier = Modifier.minimumInteractiveComponentSize()
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.PersonRemove,
                                        contentDescription = "Remove ${member.name}",
                                        tint = Color(0xFFEF4444)
                                    )
                                }
                            }
                        }
                    }
                }

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    OutlinedButton(
                        onClick = onDismiss,
                        shape = CircleShape,
                        modifier = Modifier
                            .weight(1f)
                            .height(48.dp)
                            .minimumInteractiveComponentSize()
                    ) {
                        Text("Close")
                    }
                    if (room.effectiveMemberCount < room.maxParticipants) {
                        Button(
                            onClick = onAddStudents,
                            colors = ButtonDefaults.buttonColors(
                                containerColor = waGreen,
                                contentColor = Color(0xFF0B141A)
                            ),
                            shape = CircleShape,
                            modifier = Modifier
                                .weight(1.2f)
                                .height(48.dp)
                                .minimumInteractiveComponentSize()
                        ) {
                            Icon(Icons.Filled.PersonAdd, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Add Students", fontWeight = FontWeight.Bold)
                        }
                    }
                }
            }
        }
    }
}

private fun copyInviteCode(context: Context, code: String) {
    if (code.isBlank()) return
    val cm = context.getSystemService(Context.CLIPBOARD_SERVICE) as? ClipboardManager
    cm?.setPrimaryClip(ClipData.newPlainText("Talk Room Code", code))
    Toast.makeText(context, "Copied invite code: $code", Toast.LENGTH_SHORT).show()
}
