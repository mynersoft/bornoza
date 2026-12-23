package com.example.feature.call

import android.content.Context
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.call.ActiveCallTracker
import com.example.core.call.CallInviteNotifier
import com.example.core.call.CallPushEvent
import com.example.core.call.CallPushEventBus
import com.example.data.repository.BackendApiException
import com.example.data.repository.CallRepository
import com.example.data.repository.ChatRepository
import com.example.data.repository.StudentDashboardRepository
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.util.TimeZone
import com.example.domain.model.CallMode
import com.example.domain.model.CallProviderConfig
import com.example.domain.model.CallProviderType
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.CallTransportSession
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.ChatStudentSummary
import com.example.domain.model.RandomCallAvailabilitySnapshot
import com.example.domain.model.TalkRoomDefaults
import com.example.feature.call.engine.CallConnectionPhase
import com.example.feature.call.engine.CallEngine
import com.example.feature.call.engine.CallEngineFactory
import com.example.feature.call.engine.CallEngineState
import com.example.feature.call.engine.CallSignalingBridge
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.collectLatest
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch

data class CallLobbyUiState(
    val loading: Boolean = false,
    val config: CallProviderConfig = CallProviderConfig(),
    val publicRooms: List<CallRoomSummary> = emptyList(),
    val privateRooms: List<CallRoomSummary> = emptyList(),
    val directCalls: List<CallRoomSummary> = emptyList(),
    val incomingInvites: List<CallRoomSummary> = emptyList(),
    val students: List<ChatStudentSummary> = emptyList(),
    val studentSearch: String = "",
    val loadingStudents: Boolean = false,
    val busy: Boolean = false,
    val error: String? = null
)

data class ActiveCallUiState(
    val room: CallRoomSummary? = null,
    val transport: CallTransportSession? = null,
    val engineState: CallEngineState = CallEngineState(),
    val elapsedSeconds: Int = 0,
    val joining: Boolean = false,
    val isMinimized: Boolean = false,
    val isRandomSession: Boolean = false,
    val isSearchingNextRandom: Boolean = false,
    val randomAttemptCount: Int = 0,
    val randomStatusText: String? = null,
    val endedNotice: String? = null,
    val error: String? = null
)

data class TalkRoomUiState(
    val room: CallRoomSummary? = null,
    val messages: List<ChatMessageItem> = emptyList(),
    val loadingMessages: Boolean = false,
    val sendingMessage: Boolean = false,
    val updatingMembers: Boolean = false,
    val replyingTo: ChatMessageItem? = null,
    val pendingChatRoomId: String? = null,
    val error: String? = null
)

class CallViewModel(
    private val callRepo: CallRepository = CallRepository(),
    private val chatRepo: ChatRepository = ChatRepository()
) : ViewModel() {

    private val _lobby = MutableStateFlow(CallLobbyUiState())
    val lobby: StateFlow<CallLobbyUiState> = _lobby.asStateFlow()

    private val _activeCall = MutableStateFlow(ActiveCallUiState())
    val activeCall: StateFlow<ActiveCallUiState> = _activeCall.asStateFlow()

    private val _talkRoom = MutableStateFlow(TalkRoomUiState())
    val talkRoom: StateFlow<TalkRoomUiState> = _talkRoom.asStateFlow()

    private val _activeEngine = MutableStateFlow<CallEngine?>(null)
    val activeEngine: StateFlow<CallEngine?> = _activeEngine.asStateFlow()

    private val _randomAvailability = MutableStateFlow(RandomCallAvailabilitySnapshot())
    val randomAvailability: StateFlow<RandomCallAvailabilitySnapshot> = _randomAvailability.asStateFlow()

    private var pollJob: Job? = null
    private var talkRoomPollJob: Job? = null
    private var timerJob: Job? = null
    private var engineStateJob: Job? = null
    private var engineByeJob: Job? = null
    private var randomSearchJob: Job? = null
    private var lastSignalCursorIso: String? = null
    private val seenSignalIds = HashSet<String>()

    private var isRandomSessionActive: Boolean = false
    private var randomAppContext: Context? = null
    private var randomAudioMuted: Boolean = false
    private var randomVideoEnabled: Boolean = true
    private val randomExcludeUserIds = linkedSetOf<String>()
    private var randomAttemptCounter: Int = 0
    private var peerEverJoinedCurrentRoom: Boolean = false
    private var roomRingStartedAtMs: Long = 0L
    private var lastReportedConnectedSec: Int = 0

    init {
        viewModelScope.launch {
            CallPushEventBus.events.collect { event ->
                when (event) {
                    is CallPushEvent.CallEnded -> handlePushCallEnded(event)
                }
            }
        }
    }

    fun loadLobby(silent: Boolean = false) {
        viewModelScope.launch {
            if (!silent) {
                _lobby.update { it.copy(loading = true, error = null) }
            }
            callRepo.fetchLobby()
                .onSuccess { snap ->
                    _lobby.update {
                        it.copy(
                            loading = false,
                            config = snap.config,
                            publicRooms = snap.publicRooms,
                            privateRooms = snap.privateRooms,
                            directCalls = snap.directCalls,
                            incomingInvites = snap.incomingInvites,
                            error = null
                        )
                    }
                    val currentTalkId = _talkRoom.value.room?.id
                    if (!currentTalkId.isNullOrBlank()) {
                        val updatedTalk = (snap.publicRooms + snap.privateRooms)
                            .firstOrNull { it.id == currentTalkId }
                        if (updatedTalk != null) {
                            _talkRoom.update { it.copy(room = updatedTalk) }
                        }
                    }
                    val pendingChatId = _talkRoom.value.pendingChatRoomId
                    if (!pendingChatId.isNullOrBlank()) {
                        val matched = (snap.publicRooms + snap.privateRooms)
                            .firstOrNull { it.chatRoomId == pendingChatId || it.id == pendingChatId }
                        if (matched != null) {
                            openTalkRoom(matched)
                        }
                    }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(
                            loading = false,
                            error = if (silent) it.error else (err.message ?: "Failed to load Talk rooms.")
                        )
                    }
                }
        }
    }

    fun refreshIncomingInvites() {
        if (_activeCall.value.room != null || _activeCall.value.isSearchingNextRandom) return
        viewModelScope.launch {
            callRepo.fetchIncomingInvites()
                .onSuccess { invites ->
                    _lobby.update { it.copy(incomingInvites = invites) }
                }
        }
    }

    fun refreshRandomAvailability(searching: Boolean = false) {
        viewModelScope.launch {
            callRepo.fetchRandomAvailability(searching = searching)
                .onSuccess { snap ->
                    _randomAvailability.value = snap
                    if (_activeCall.value.room == null && !_activeCall.value.isSearchingNextRandom && snap.incomingInvites.isNotEmpty()) {
                        _lobby.update { it.copy(incomingInvites = snap.incomingInvites) }
                    }
                }
        }
    }

    fun searchStudents(query: String, silent: Boolean = false) {
        _lobby.update {
            it.copy(
                studentSearch = query,
                loadingStudents = if (silent) it.loadingStudents else true
            )
        }
        viewModelScope.launch {
            chatRepo.searchStudents(query)
                .onSuccess { list ->
                    _lobby.update { it.copy(loadingStudents = false, students = list) }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(
                            loadingStudents = false,
                            error = if (silent) it.error else (err.message ?: "Failed to load students.")
                        )
                    }
                }
        }
    }

    fun reportDirectCallUnavailable(student: ChatStudentSummary) {
        val reason = when {
            student.inCall -> "${student.name} is currently in another call. Try again when they are free."
            !student.isOnline -> "Missed call"
            else -> "${student.name} is unavailable right now."
        }
        _lobby.update { it.copy(error = reason) }
    }

    fun startDirectCall(
        context: Context,
        targetUserId: String,
        topic: String = "1-on-1 English Video Call",
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ) {
        if (_lobby.value.busy) return
        if (_activeCall.value.room != null) {
            _lobby.update {
                it.copy(error = "You are already in a call. End your current call before starting another one.")
            }
            return
        }
        val knownStudent = _lobby.value.students.firstOrNull { it.id == targetUserId }
        if (knownStudent != null && !CallRepository.canInitiateDirectCall(knownStudent)) {
            reportDirectCallUnavailable(knownStudent)
            return
        }
        resetRandomSessionState()
        val appContext = context.applicationContext
        viewModelScope.launch {
            _lobby.update { it.copy(busy = true, error = null) }
            callRepo.createDirectCall(
                targetUserId = targetUserId,
                topic = topic,
                audioMuted = audioMuted,
                videoEnabled = videoEnabled
            )
                .onSuccess { joined ->
                    if (joined.room.status.equals("missed", ignoreCase = true)) {
                        val peerLabel = joined.room.targetName.ifBlank { "Student" }
                        _lobby.update { it.copy(busy = false, error = "Missed call — $peerLabel") }
                        loadLobby(silent = true)
                        return@onSuccess
                    }
                    _lobby.update { it.copy(busy = false) }
                    beginEngineSession(
                        appContext = appContext,
                        room = joined.room,
                        transport = joined.transport,
                        audioMuted = audioMuted,
                        videoEnabled = videoEnabled,
                        isRandomSession = false
                    )
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(busy = false, error = err.message ?: "Unable to start 1-on-1 call.")
                    }
                    searchStudents(_lobby.value.studentSearch, silent = true)
                }
        }
    }

    fun startRandomCall(
        context: Context,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true,
        keepWaiting: Boolean = true
    ) {
        if (_lobby.value.busy || _activeCall.value.isSearchingNextRandom) return
        if (_activeCall.value.room != null) {
            _lobby.update {
                it.copy(error = "You are already in a call. End your current call before starting a random match.")
            }
            return
        }
        resetRandomSessionState()
        isRandomSessionActive = true
        randomAppContext = context.applicationContext
        randomAudioMuted = audioMuted
        randomVideoEnabled = videoEnabled
        connectNextRandomPartner(
            previousRoom = null,
            statusMessage = "Searching online students not in another call...",
            keepWaiting = keepWaiting
        )
    }

    fun skipToNextRandomPartner() {
        val currentRoom = _activeCall.value.room
        if (!isRandomSessionActive && currentRoom?.effectiveRandom != true) return
        val appContext = randomAppContext ?: return
        isRandomSessionActive = true
        randomAppContext = appContext

        val peerId = currentRoom?.let { resolvePartnerUserId(it) }
        if (!peerId.isNullOrBlank()) {
            randomExcludeUserIds.add(peerId)
        }
        connectNextRandomPartner(
            previousRoom = currentRoom,
            statusMessage = "Connecting you to the next online student...",
            keepWaiting = true
        )
    }

    private fun connectNextRandomPartner(
        previousRoom: CallRoomSummary?,
        statusMessage: String,
        keepWaiting: Boolean = true
    ) {
        val appContext = randomAppContext ?: return
        val previousConnectedSec = _activeCall.value.elapsedSeconds
        randomSearchJob?.cancel()
        tearDownEngineOnly()
        randomAttemptCounter += 1
        val attemptNumber = randomAttemptCounter

        _lobby.update { it.copy(busy = true, error = null) }
        _activeCall.value = ActiveCallUiState(
            isRandomSession = true,
            isSearchingNextRandom = true,
            randomAttemptCount = attemptNumber,
            randomStatusText = statusMessage
        )

        randomSearchJob = viewModelScope.launch {
            if (previousRoom != null) {
                if (previousRoom.status == "ringing" && previousRoom.isHost) {
                    runCatching { callRepo.respondToCall(previousRoom.id, "cancel") }
                } else {
                    runCatching {
                        callRepo.leaveRoom(
                            roomId = previousRoom.id,
                            endRoom = false,
                            connectedSeconds = previousConnectedSec
                        )
                    }
                }
            }
            delay(280L)
            if (!isRandomSessionActive) return@launch

            val initialResult = callRepo.startRandomCall(
                excludeUserIds = randomExcludeUserIds.toList(),
                previousRoomId = previousRoom?.id,
                previousConnectedSeconds = previousConnectedSec,
                audioMuted = randomAudioMuted,
                videoEnabled = randomVideoEnabled,
                keepWaiting = keepWaiting
            )
            initialResult.onSuccess { joined ->
                if (!isRandomSessionActive) {
                    runCatching { callRepo.respondToCall(joined.room.id, "cancel") }
                    _lobby.update { it.copy(busy = false) }
                    return@launch
                }
                val randomRoom = joined.room.copy(isRandom = true)
                val matchedPeerId = resolvePartnerUserId(randomRoom)
                if (!matchedPeerId.isNullOrBlank()) {
                    randomExcludeUserIds.add(matchedPeerId)
                }
                _lobby.update { it.copy(busy = false) }
                beginEngineSession(
                    appContext = appContext,
                    room = randomRoom,
                    transport = joined.transport,
                    audioMuted = randomAudioMuted,
                    videoEnabled = randomVideoEnabled,
                    isRandomSession = true
                )
                return@launch
            }.onFailure { err ->
                val isNoFreePartner = (err as? BackendApiException)?.code == "NO_FREE_PARTNER"
                if (!keepWaiting || !isNoFreePartner || !isRandomSessionActive) {
                    resetRandomSessionState()
                    _lobby.update { it.copy(busy = false) }
                    _activeCall.value = ActiveCallUiState(
                        endedNotice = err.message ?: "No online free students available right now. Please try again."
                    )
                    loadLobby(silent = true)
                    return@launch
                }
            }

            // Wait in online matchmaking queue until an online free student accepts or becomes free
            _lobby.update { it.copy(busy = false) }
            _activeCall.update {
                it.copy(
                    isSearchingNextRandom = true,
                    randomStatusText = "Waiting for an online free student... We'll connect automatically as soon as someone joins!"
                )
            }
            while (isActive && isRandomSessionActive && _activeCall.value.room == null) {
                delay(3000L)
                if (!isActive || !isRandomSessionActive || _activeCall.value.room != null) break

                val snap = callRepo.fetchRandomAvailability(searching = true).getOrNull() ?: continue
                _randomAvailability.value = snap

                val ringingInvite = snap.incomingInvites.firstOrNull { it.status == "ringing" }
                if (ringingInvite != null) {
                    val accepted = callRepo.respondToCall(
                        roomId = ringingInvite.id,
                        action = "accept",
                        audioMuted = randomAudioMuted,
                        videoEnabled = randomVideoEnabled
                    ).getOrNull()
                    if (accepted != null && isRandomSessionActive) {
                        val randomRoom = accepted.room.copy(isRandom = true)
                        beginEngineSession(
                            appContext = appContext,
                            room = randomRoom,
                            transport = accepted.transport,
                            audioMuted = randomAudioMuted,
                            videoEnabled = randomVideoEnabled,
                            isRandomSession = true
                        )
                        return@launch
                    }
                }

                if (snap.onlineFreeCount > 0) {
                    val retryMatch = callRepo.startRandomCall(
                        excludeUserIds = randomExcludeUserIds.toList(),
                        previousRoomId = null,
                        audioMuted = randomAudioMuted,
                        videoEnabled = randomVideoEnabled,
                        keepWaiting = true
                    ).getOrNull()
                    if (retryMatch != null && isRandomSessionActive) {
                        val randomRoom = retryMatch.room.copy(isRandom = true)
                        val matchedPeerId = resolvePartnerUserId(randomRoom)
                        if (!matchedPeerId.isNullOrBlank()) {
                            randomExcludeUserIds.add(matchedPeerId)
                        }
                        beginEngineSession(
                            appContext = appContext,
                            room = randomRoom,
                            transport = retryMatch.transport,
                            audioMuted = randomAudioMuted,
                            videoEnabled = randomVideoEnabled,
                            isRandomSession = true
                        )
                        return@launch
                    }
                }
            }
        }
    }

    fun createTalkRoom(
        mode: CallMode,
        title: String,
        topic: String,
        learningLevel: String,
        maxParticipants: Int,
        selectedStudentIds: List<String>,
        startCallNow: Boolean = false,
        context: Context? = null,
        videoEnabled: Boolean = true,
        onCreated: () -> Unit = {}
    ) {
        if (_lobby.value.busy || title.trim().length < 2) return
        resetRandomSessionState()
        val capacity = TalkRoomDefaults.clampCapacity(maxParticipants)
        val cappedInviteIds = selectedStudentIds
            .map { it.trim() }
            .filter { it.isNotEmpty() }
            .distinct()
            .take((capacity - 1).coerceAtLeast(0))

        viewModelScope.launch {
            _lobby.update { it.copy(busy = true, error = null) }
            callRepo.createGroupRoom(
                mode = mode,
                title = title,
                topic = topic,
                learningLevel = learningLevel,
                maxParticipants = capacity,
                invitedUserIds = cappedInviteIds,
                startCall = startCallNow,
                audioMuted = false,
                videoEnabled = videoEnabled
            )
                .onSuccess { joined ->
                    _lobby.update { it.copy(busy = false) }
                    onCreated()
                    openTalkRoom(joined.room)
                    loadLobby(silent = true)
                    if (startCallNow && context != null) {
                        beginEngineSession(
                            appContext = context.applicationContext,
                            room = joined.room,
                            transport = joined.transport,
                            audioMuted = false,
                            videoEnabled = videoEnabled,
                            isRandomSession = false
                        )
                    }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(busy = false, error = err.message ?: "Unable to create Talk room.")
                    }
                }
        }
    }

    fun openTalkRoom(room: CallRoomSummary) {
        val prevId = _talkRoom.value.room?.id
        _talkRoom.update {
            TalkRoomUiState(
                room = room,
                messages = if (prevId == room.id) it.messages else emptyList(),
                loadingMessages = prevId != room.id || it.messages.isEmpty(),
                replyingTo = if (prevId == room.id) it.replyingTo else null,
                pendingChatRoomId = null
            )
        }
        startTalkRoomPolling(room.id)
    }

    fun openTalkRoomByChatId(chatRoomId: String) {
        val target = chatRoomId.trim()
        if (target.isEmpty()) return
        val existing = (_lobby.value.publicRooms + _lobby.value.privateRooms)
            .firstOrNull { it.chatRoomId == target || it.id == target }
        if (existing != null) {
            openTalkRoom(existing)
        } else {
            _talkRoom.update { it.copy(pendingChatRoomId = target) }
            loadLobby(silent = false)
        }
    }

    fun closeTalkRoom() {
        if (_activeCall.value.room == null) {
            talkRoomPollJob?.cancel()
            talkRoomPollJob = null
        }
        _talkRoom.value = TalkRoomUiState()
    }

    private fun startTalkRoomPolling(roomId: String) {
        talkRoomPollJob?.cancel()
        talkRoomPollJob = viewModelScope.launch {
            while (isActive && (_talkRoom.value.room?.id == roomId || _activeCall.value.room?.id == roomId)) {
                val chatRoomId = _talkRoom.value.room?.chatRoomId ?: _activeCall.value.room?.chatRoomId
                callRepo.fetchRoomMessages(roomId = roomId, chatRoomId = chatRoomId)
                    .onSuccess { res ->
                        _talkRoom.update { st ->
                            val updatedRoom = res.callRoom ?: st.room
                            st.copy(
                                room = updatedRoom,
                                messages = res.messages,
                                loadingMessages = false
                            )
                        }
                        res.callRoom?.let { updated -> updateRoomInLobbyList(updated) }
                    }
                    .onFailure { err ->
                        _talkRoom.update { st ->
                            st.copy(
                                loadingMessages = false,
                                error = if (st.messages.isEmpty()) (err.message ?: "Unable to load room messages.") else st.error
                            )
                        }
                    }
                delay(2500L)
            }
        }
    }

    fun addStudentsToSelectedRoom(userIds: List<String>, onDone: () -> Unit = {}) {
        val room = _talkRoom.value.room ?: return
        val cleaned = userIds.map { it.trim() }.filter { it.isNotEmpty() }.distinct()
        if (cleaned.isEmpty() || _talkRoom.value.updatingMembers) return
        viewModelScope.launch {
            _talkRoom.update { it.copy(updatingMembers = true, error = null) }
            callRepo.addRoomMembers(room.id, cleaned)
                .onSuccess { updatedRoom ->
                    _talkRoom.update { it.copy(updatingMembers = false, room = updatedRoom) }
                    updateRoomInLobbyList(updatedRoom)
                    onDone()
                }
                .onFailure { err ->
                    _talkRoom.update {
                        it.copy(updatingMembers = false, error = err.message ?: "Could not add students.")
                    }
                }
        }
    }

    fun removeMemberFromSelectedRoom(memberId: String) {
        val room = _talkRoom.value.room ?: return
        if (memberId.isBlank() || _talkRoom.value.updatingMembers) return
        viewModelScope.launch {
            _talkRoom.update { it.copy(updatingMembers = true, error = null) }
            callRepo.removeRoomMember(room.id, memberId)
                .onSuccess { updatedRoom ->
                    _talkRoom.update { it.copy(updatingMembers = false, room = updatedRoom) }
                    updateRoomInLobbyList(updatedRoom)
                }
                .onFailure { err ->
                    _talkRoom.update {
                        it.copy(updatingMembers = false, error = err.message ?: "Could not remove student.")
                    }
                }
        }
    }

    fun sendTalkRoomMessage(text: String) {
        val room = _talkRoom.value.room ?: _activeCall.value.room ?: return
        val trimmed = text.trim()
        if (trimmed.isEmpty() || _talkRoom.value.sendingMessage) return
        val replyId = _talkRoom.value.replyingTo?.id

        viewModelScope.launch {
            _talkRoom.update { it.copy(sendingMessage = true, error = null) }
            callRepo.sendRoomMessage(
                roomId = room.id,
                chatRoomId = room.chatRoomId,
                text = trimmed,
                replyToMessageId = replyId
            )
                .onSuccess { msg ->
                    _talkRoom.update { st ->
                        val nextMsgs = if (st.messages.any { it.id == msg.id }) {
                            st.messages.map { if (it.id == msg.id) msg else it }
                        } else {
                            st.messages + msg
                        }
                        st.copy(
                            sendingMessage = false,
                            messages = nextMsgs,
                            replyingTo = null
                        )
                    }
                }
                .onFailure { err ->
                    _talkRoom.update {
                        it.copy(sendingMessage = false, error = err.message ?: "Failed to send message.")
                    }
                }
        }
    }

    fun setTalkRoomReplyTarget(message: ChatMessageItem?) {
        _talkRoom.update { it.copy(replyingTo = message) }
    }

    fun clearTalkRoomError() {
        _talkRoom.update { it.copy(error = null) }
    }

    fun startOrJoinSelectedRoomCall(
        context: Context,
        videoEnabled: Boolean,
        audioMuted: Boolean = false
    ) {
        val room = _talkRoom.value.room ?: return
        joinRoom(
            context = context,
            roomId = room.id,
            roomCode = room.roomCode.takeIf { it.isNotBlank() },
            audioMuted = audioMuted,
            videoEnabled = videoEnabled
        )
    }

    fun endSelectedTalkRoom() {
        val room = _talkRoom.value.room ?: return
        viewModelScope.launch {
            _lobby.update { it.copy(busy = true) }
            callRepo.leaveRoom(room.id, endRoom = true)
                .onSuccess {
                    _lobby.update { it.copy(busy = false) }
                    closeTalkRoom()
                    loadLobby(silent = true)
                }
                .onFailure { err ->
                    _lobby.update { it.copy(busy = false) }
                    _talkRoom.update { it.copy(error = err.message ?: "Could not end room.") }
                }
        }
    }

    private fun updateRoomInLobbyList(updated: CallRoomSummary) {
        _lobby.update { st ->
            if (updated.mode == CallMode.GROUP_PRIVATE) {
                st.copy(privateRooms = st.privateRooms.map { if (it.id == updated.id) updated else it })
            } else if (updated.mode == CallMode.GROUP_PUBLIC) {
                st.copy(publicRooms = st.publicRooms.map { if (it.id == updated.id) updated else it })
            } else st
        }
    }

    fun createGroupRoom(
        context: Context,
        mode: CallMode,
        title: String,
        topic: String,
        learningLevel: String,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true,
        onCreated: () -> Unit = {}
    ) {
        createTalkRoom(
            mode = mode,
            title = title,
            topic = topic,
            learningLevel = learningLevel,
            maxParticipants = TalkRoomDefaults.MAX_CAPACITY,
            selectedStudentIds = emptyList(),
            startCallNow = true,
            context = context,
            videoEnabled = videoEnabled,
            onCreated = onCreated
        )
    }

    fun joinRoom(
        context: Context,
        roomId: String,
        roomCode: String? = null,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ) {
        if (_lobby.value.busy || roomId.isBlank()) return
        if (_activeCall.value.room != null) {
            _lobby.update {
                it.copy(error = "You are already in a call. End your current call first.")
            }
            return
        }
        resetRandomSessionState()
        val appContext = context.applicationContext
        viewModelScope.launch {
            _lobby.update { it.copy(busy = true, error = null) }
            CallInviteNotifier.clearCallNotification(appContext, roomId)
            callRepo.joinRoom(
                roomId = roomId,
                roomCode = roomCode,
                audioMuted = audioMuted,
                videoEnabled = videoEnabled
            )
                .onSuccess { joined ->
                    _lobby.update { it.copy(busy = false) }
                    beginEngineSession(
                        appContext = appContext,
                        room = joined.room,
                        transport = joined.transport,
                        audioMuted = audioMuted,
                        videoEnabled = videoEnabled,
                        isRandomSession = joined.room.effectiveRandom
                    )
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(busy = false, error = err.message ?: "Unable to join video room.")
                    }
                }
        }
    }

    fun joinPrivateByCode(
        context: Context,
        roomCode: String,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true,
        onSuccessCloseDialog: () -> Unit = {}
    ) {
        if (_lobby.value.busy || roomCode.trim().length < 4) return
        if (_activeCall.value.room != null) {
            _lobby.update {
                it.copy(error = "You are already in a call. End your current call first.")
            }
            return
        }
        resetRandomSessionState()
        val appContext = context.applicationContext
        viewModelScope.launch {
            _lobby.update { it.copy(busy = true, error = null) }
            callRepo.joinPrivateByCode(
                roomCode = roomCode,
                audioMuted = audioMuted,
                videoEnabled = videoEnabled
            )
                .onSuccess { joined ->
                    _lobby.update { it.copy(busy = false) }
                    onSuccessCloseDialog()
                    beginEngineSession(
                        appContext = appContext,
                        room = joined.room,
                        transport = joined.transport,
                        audioMuted = audioMuted,
                        videoEnabled = videoEnabled,
                        isRandomSession = false
                    )
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(busy = false, error = err.message ?: "Could not join private room.")
                    }
                }
        }
    }

    fun acceptIncomingInvite(
        context: Context,
        room: CallRoomSummary,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ) {
        if (_activeCall.value.room != null) {
            _lobby.update {
                it.copy(error = "End your current call before answering another call.")
            }
            return
        }
        resetRandomSessionState()
        val appContext = context.applicationContext
        if (room.effectiveRandom) {
            randomAppContext = appContext
            randomAudioMuted = audioMuted
            randomVideoEnabled = videoEnabled
        }
        viewModelScope.launch {
            _lobby.update {
                it.copy(
                    busy = true,
                    incomingInvites = it.incomingInvites.filterNot { inv -> inv.id == room.id }
                )
            }
            CallInviteNotifier.clearCallNotification(appContext, room.id)
            callRepo.respondToCall(
                roomId = room.id,
                action = "accept",
                audioMuted = audioMuted,
                videoEnabled = videoEnabled
            )
                .onSuccess { joined ->
                    _lobby.update { it.copy(busy = false) }
                    if (joined != null) {
                        beginEngineSession(
                            appContext = appContext,
                            room = joined.room,
                            transport = joined.transport,
                            audioMuted = audioMuted,
                            videoEnabled = videoEnabled,
                            isRandomSession = joined.room.effectiveRandom
                        )
                    } else {
                        joinRoom(appContext, room.id, audioMuted = audioMuted, videoEnabled = videoEnabled)
                    }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(busy = false, error = err.message ?: "Call is no longer available.")
                    }
                }
        }
    }

    fun declineIncomingInvite(context: Context, roomId: String) {
        val appContext = context.applicationContext
        CallInviteNotifier.clearCallNotification(appContext, roomId)
        _lobby.update {
            it.copy(incomingInvites = it.incomingInvites.filterNot { inv -> inv.id == roomId })
        }
        viewModelScope.launch {
            callRepo.respondToCall(roomId = roomId, action = "decline")
        }
    }

    private suspend fun beginEngineSession(
        appContext: Context,
        room: CallRoomSummary,
        transport: CallTransportSession,
        audioMuted: Boolean,
        videoEnabled: Boolean,
        isRandomSession: Boolean
    ) {
        tearDownEngineOnly()
        seenSignalIds.clear()
        ActiveCallTracker.setActiveCall(room.id)
        lastSignalCursorIso = null
        peerEverJoinedCurrentRoom = room.participantCount > 1
        roomRingStartedAtMs = System.currentTimeMillis()
        randomAppContext = appContext

        val engine = CallEngineFactory.create(appContext, transport.provider)
        _activeEngine.value = engine
        _activeCall.value = ActiveCallUiState(
            room = room,
            transport = transport,
            engineState = engine.state.value,
            elapsedSeconds = 0,
            joining = true,
            isMinimized = false,
            isRandomSession = isRandomSession,
            isSearchingNextRandom = false,
            randomAttemptCount = randomAttemptCounter,
            randomStatusText = if (isRandomSession && room.participantCount <= 1) {
                "Ringing ${room.targetName.ifBlank { "free student" }}..."
            } else null
        )

        engineStateJob?.cancel()
        engineStateJob = viewModelScope.launch {
            engine.state.collectLatest { engState ->
                _activeCall.update { it.copy(engineState = engState) }
                if (engState.phase == CallConnectionPhase.CONNECTED && timerJob == null) {
                    startElapsedTimer()
                }
            }
        }

        engineByeJob?.cancel()
        engineByeJob = viewModelScope.launch {
            engine.remoteByePeerIds.collect { peerId ->
                val currentRoom = _activeCall.value.room ?: return@collect
                if (currentRoom.mode.isOneOnOne) {
                    if (isRandomSessionActive && !peerEverJoinedCurrentRoom) {
                        randomExcludeUserIds.add(peerId)
                        connectNextRandomPartner(
                            previousRoom = null,
                            statusMessage = "Partner ended the call. Connecting to next free student..."
                        )
                    } else {
                        finishLocalCall(notice = "Call ended.")
                    }
                }
            }
        }

        val bridge = object : CallSignalingBridge {
            override suspend fun sendSignal(toUserId: String, type: String, payload: String) {
                callRepo.sendSignal(
                    roomId = room.id,
                    toUserId = toUserId,
                    type = type,
                    payload = payload
                )
            }
        }

        runCatching {
            engine.startSession(
                room = room,
                transport = transport,
                signaling = bridge,
                audioMuted = audioMuted,
                videoEnabled = videoEnabled
            )
        }.onFailure { err ->
            _activeCall.update {
                it.copy(joining = false, error = err.message ?: "Failed to initialize camera or audio.")
            }
        }

        _activeCall.update { it.copy(joining = false) }
        startRoomPollLoop(room.id)
    }

    private fun startElapsedTimer() {
        timerJob?.cancel()
        timerJob = viewModelScope.launch {
            while (isActive && _activeCall.value.room != null) {
                delay(1000L)
                _activeCall.update { cur ->
                    val connectedWithPeer =
                        cur.engineState.phase == CallConnectionPhase.CONNECTED &&
                            (cur.room?.participantCount ?: 0) > 1
                    if (connectedWithPeer) cur.copy(elapsedSeconds = cur.elapsedSeconds + 1) else cur
                }
            }
        }
    }

    private fun startRoomPollLoop(roomId: String) {
        pollJob?.cancel()
        pollJob = viewModelScope.launch {
            while (isActive && _activeCall.value.room?.id == roomId) {
                val engState = _activeCall.value.engineState
                val connectedSec = _activeCall.value.elapsedSeconds
                var nextPollDelayMs = if (engState.phase == CallConnectionPhase.CONNECTED) 1500L else 900L

                callRepo.pollRoom(
                    roomId = roomId,
                    afterIso = lastSignalCursorIso,
                    audioMuted = engState.localAudioMuted,
                    videoEnabled = engState.localVideoEnabled,
                    connectedSeconds = connectedSec
                ).onSuccess { poll ->
                    if (connectedSec > lastReportedConnectedSec) {
                        lastReportedConnectedSec = connectedSec
                    }
                    val updatedRoom = poll.room
                    if (updatedRoom.participantCount > 1) {
                        peerEverJoinedCurrentRoom = true
                    }
                    _activeCall.update {
                        it.copy(
                            room = updatedRoom.copy(isRandom = it.room?.isRandom == true || updatedRoom.isRandom)
                        )
                    }
                    if (_talkRoom.value.room?.id == updatedRoom.id) {
                        _talkRoom.update { it.copy(room = updatedRoom) }
                    }

                    // Auto-skip to next free student if random partner doesn't answer within timeout
                    if (isRandomSessionActive &&
                        updatedRoom.isHost &&
                        updatedRoom.status == "ringing" &&
                        !peerEverJoinedCurrentRoom &&
                        System.currentTimeMillis() - roomRingStartedAtMs >= RANDOM_RING_TIMEOUT_MS
                    ) {
                        val partnerId = resolvePartnerUserId(updatedRoom)
                        if (!partnerId.isNullOrBlank()) {
                            randomExcludeUserIds.add(partnerId)
                        }
                        val partnerName = updatedRoom.targetName.ifBlank { "Partner" }
                        connectNextRandomPartner(
                            previousRoom = updatedRoom,
                            statusMessage = "$partnerName didn't answer. Connecting to next free student..."
                        )
                        return@launch
                    }

                    if (updatedRoom.status == "ended" ||
                        updatedRoom.status == "declined" ||
                        updatedRoom.status == "missed"
                    ) {
                        val shouldAutoReconnect = isRandomSessionActive && (
                            updatedRoom.status == "declined" ||
                                updatedRoom.status == "missed" ||
                                updatedRoom.endedReason in setOf("declined", "cancelled", "no_answer") ||
                                !peerEverJoinedCurrentRoom
                            )
                        if (shouldAutoReconnect) {
                            val partnerId = resolvePartnerUserId(updatedRoom)
                            if (!partnerId.isNullOrBlank()) {
                                randomExcludeUserIds.add(partnerId)
                            }
                            val partnerName = updatedRoom.targetName
                                .ifBlank { updatedRoom.hostName }
                                .ifBlank { "Partner" }
                            val reasonText = when {
                                updatedRoom.status == "declined" || updatedRoom.endedReason == "declined" ->
                                    "$partnerName declined. Connecting to next free student..."
                                updatedRoom.status == "missed" || updatedRoom.endedReason == "no_answer" ->
                                    "$partnerName didn't answer. Connecting to next free student..."
                                else ->
                                    "$partnerName cancelled. Connecting to next free student..."
                            }
                            connectNextRandomPartner(
                                previousRoom = null,
                                statusMessage = reasonText
                            )
                            return@launch
                        }

                        val notice = when (updatedRoom.status) {
                            "declined" -> "Call was declined."
                            "missed" -> "No answer."
                            else -> "Call ended."
                        }
                        finishLocalCall(notice = notice)
                        return@launch
                    }

                    val engine = _activeEngine.value
                    if (engine != null) {
                        engine.syncParticipants(updatedRoom.participants, updatedRoom.selfUserId)
                        for (sig in poll.signals) {
                            if (sig.id.isNotBlank() && !seenSignalIds.add(sig.id)) continue
                            engine.handleSignal(sig)
                        }
                        if (poll.serverTime.isNotBlank()) {
                            lastSignalCursorIso = overlapIsoCursor(poll.serverTime)
                        } else if (poll.signals.isNotEmpty()) {
                            val lastIso = poll.signals.last().createdAt
                            if (lastIso.isNotBlank()) lastSignalCursorIso = overlapIsoCursor(lastIso)
                        }
                    }

                    nextPollDelayMs = if (
                        updatedRoom.status == "active" &&
                        engine?.state?.value?.phase == CallConnectionPhase.CONNECTED
                    ) {
                        1500L
                    } else {
                        900L
                    }
                }.onFailure { err ->
                    if (err is BackendApiException && (err.httpStatus == 404 || err.code == "CALL_ENDED")) {
                        finishLocalCall(notice = "Call ended.")
                        return@launch
                    }
                }
                delay(nextPollDelayMs)
            }
        }
    }

    fun toggleMic() {
        val engine = _activeEngine.value ?: return
        val nextMuted = !engine.state.value.localAudioMuted
        randomAudioMuted = nextMuted
        engine.setMicMuted(nextMuted)
    }

    fun toggleVideo() {
        val engine = _activeEngine.value ?: return
        val nextVideo = !engine.state.value.localVideoEnabled
        randomVideoEnabled = nextVideo
        engine.setVideoEnabled(nextVideo)
    }

    fun switchCamera() {
        _activeEngine.value?.switchCamera()
    }

    fun toggleSpeakerphone() {
        val engine = _activeEngine.value ?: return
        engine.setSpeakerphone(!engine.state.value.isSpeakerphone)
    }

    fun minimizeCall() {
        val st = _activeCall.value
        if (st.room != null || st.isSearchingNextRandom) {
            _activeCall.update { it.copy(isMinimized = true) }
        }
    }

    fun restoreCall() {
        val st = _activeCall.value
        if (st.room != null || st.isSearchingNextRandom) {
            _activeCall.update { it.copy(isMinimized = false) }
        }
    }

    private fun handlePushCallEnded(event: CallPushEvent.CallEnded) {
        _lobby.update {
            it.copy(incomingInvites = it.incomingInvites.filterNot { inv -> inv.id == event.roomId })
        }
        val activeRoom = _activeCall.value.room ?: return
        if (activeRoom.id != event.roomId) return

        if (isRandomSessionActive && !peerEverJoinedCurrentRoom) {
            val partnerId = resolvePartnerUserId(activeRoom)
            if (!partnerId.isNullOrBlank()) {
                randomExcludeUserIds.add(partnerId)
            }
            connectNextRandomPartner(
                previousRoom = null,
                statusMessage = "Partner cancelled. Connecting to next free student..."
            )
            return
        }

        val notice = when (event.reason.lowercase()) {
            "declined" -> "Call was declined."
            "no_answer" -> "No answer."
            else -> "Call ended."
        }
        finishLocalCall(notice = notice)
    }

    private fun overlapIsoCursor(iso: String): String {
        return runCatching {
            val fmt = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
                timeZone = TimeZone.getTimeZone("UTC")
            }
            val parsed = fmt.parse(iso) ?: return@runCatching iso
            fmt.format(Date(maxOf(0L, parsed.time - 350L)))
        }.getOrDefault(iso)
    }

    fun leaveActiveCall(endRoomForAll: Boolean = false) {
        val currentRoom = _activeCall.value.room
        val elapsedSec = _activeCall.value.elapsedSeconds
        _activeEngine.value?.notifyLocalEnding()
        resetRandomSessionState()
        _lobby.update { it.copy(busy = false) }
        finishLocalCall(notice = null, flushConnectedTime = false)
        if (currentRoom != null) {
            viewModelScope.launch {
                if (currentRoom.mode.isOneOnOne && currentRoom.status == "ringing") {
                    val action = if (currentRoom.isHost) "cancel" else "decline"
                    callRepo.respondToCall(roomId = currentRoom.id, action = action)
                } else {
                    callRepo.leaveRoom(
                        roomId = currentRoom.id,
                        endRoom = endRoomForAll,
                        connectedSeconds = elapsedSec
                    )
                }
                loadLobby(silent = true)
            }
        } else {
            viewModelScope.launch {
                runCatching { callRepo.fetchRandomAvailability(searching = false) }
                loadLobby(silent = true)
            }
        }
    }

    fun clearLobbyError() {
        _lobby.update { it.copy(error = null) }
    }

    fun clearEndedNotice() {
        _activeCall.update { it.copy(endedNotice = null, error = null) }
    }

    private fun resolvePartnerUserId(room: CallRoomSummary): String? {
        val selfId = room.selfUserId
        val remoteParticipant = room.participants.firstOrNull { it.userId.isNotBlank() && it.userId != selfId }?.userId
        if (!remoteParticipant.isNullOrBlank()) return remoteParticipant
        return if (room.isHost) {
            room.targetUserId?.takeIf { it.isNotBlank() && it != selfId }
        } else {
            room.hostUserId.takeIf { it.isNotBlank() && it != selfId }
        }
    }

    private fun resetRandomSessionState() {
        isRandomSessionActive = false
        randomSearchJob?.cancel()
        randomSearchJob = null
        randomExcludeUserIds.clear()
        randomAttemptCounter = 0
        peerEverJoinedCurrentRoom = false
    }

    private fun finishLocalCall(notice: String?, flushConnectedTime: Boolean = true) {
        val room = _activeCall.value.room
        val elapsedSec = _activeCall.value.elapsedSeconds
        val shouldFlush = flushConnectedTime &&
            room != null &&
            elapsedSec > lastReportedConnectedSec &&
            !(room.mode.isOneOnOne && room.status == "ringing")
        tearDownEngineOnly()
        _activeCall.value = ActiveCallUiState(endedNotice = notice, isMinimized = false)
        if (shouldFlush && room != null) {
            viewModelScope.launch {
                runCatching {
                    callRepo.leaveRoom(
                        roomId = room.id,
                        endRoom = false,
                        connectedSeconds = elapsedSec
                    )
                }
            }
        }
        loadLobby(silent = true)
    }

    private fun tearDownEngineOnly() {
        pollJob?.cancel()
        pollJob = null
        timerJob?.cancel()
        timerJob = null
        engineStateJob?.cancel()
        engineStateJob = null
        engineByeJob?.cancel()
        engineByeJob = null
        lastReportedConnectedSec = 0
        seenSignalIds.clear()
        ActiveCallTracker.setActiveCall(null)
        _activeEngine.value?.release()
        _activeEngine.value = null
    }

    override fun onCleared() {
        talkRoomPollJob?.cancel()
        talkRoomPollJob = null
        resetRandomSessionState()
        tearDownEngineOnly()
        super.onCleared()
    }

    companion object {
        private const val RANDOM_RING_TIMEOUT_MS = 22_000L

        fun selectEngineProviderLabel(provider: CallProviderType): String {
            return when (provider) {
                CallProviderType.FREE_P2P -> "Free P2P ($0)"
                CallProviderType.LIVEKIT -> "LiveKit SFU"
                CallProviderType.AGORA -> "Agora RTC"
                CallProviderType.DAILY -> "Daily SFU"
            }
        }
    }
}
