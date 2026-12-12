package com.example.feature.chat

import android.content.Context
import android.net.Uri
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.core.chat.ActiveChatRoomTracker
import com.example.core.chat.ChatMessageNotifier
import com.example.data.repository.ChatRepository
import com.example.domain.model.ChatMemberSummary
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.ChatRoomSummary
import com.example.domain.model.ChatStudentSummary
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import java.io.File

data class ChatLobbyUiState(
    val loading: Boolean = false,
    val aiConfigured: Boolean? = null,
    val groupRooms: List<ChatRoomSummary> = emptyList(),
    val directRooms: List<ChatRoomSummary> = emptyList(),
    val starterChips: List<String> = listOf(
        "I feel like...",
        "I want to...",
        "I'd like to...",
        "I'm planning to..."
    ),
    val students: List<ChatStudentSummary> = emptyList(),
    val studentSearch: String = "",
    val loadingStudents: Boolean = false,
    val creatingRoom: Boolean = false,
    val error: String? = null
)

data class ChatThreadUiState(
    val room: ChatRoomSummary? = null,
    val members: List<ChatMemberSummary> = emptyList(),
    val messages: List<ChatMessageItem> = emptyList(),
    val loading: Boolean = false,
    val sending: Boolean = false,
    val aiConfigured: Boolean = false,
    val autoCorrectEnabled: Boolean = true,
    val replyingTo: ChatMessageItem? = null,
    val correctingIds: Set<String> = emptySet(),
    val extractingHandwriting: Boolean = false,
    val extractedHandwritingText: String? = null,
    val highlightedMessageId: String? = null,
    val ocrError: String? = null,
    val aiNotice: String? = null,
    val aiNoticeIsError: Boolean = false,
    val error: String? = null
)

class ChatViewModel : ViewModel() {
    private val repo = ChatRepository()

    private val _lobby = MutableStateFlow(ChatLobbyUiState())
    val lobby: StateFlow<ChatLobbyUiState> = _lobby.asStateFlow()

    private val _thread = MutableStateFlow(ChatThreadUiState())
    val thread: StateFlow<ChatThreadUiState> = _thread.asStateFlow()

    private var pollingJob: Job? = null

    fun loadLobby() {
        viewModelScope.launch {
            _lobby.update { it.copy(loading = true, error = null) }
            repo.fetchRooms()
                .onSuccess { snap ->
                    _lobby.update {
                        it.copy(
                            loading = false,
                            aiConfigured = snap.aiConfigured,
                            groupRooms = snap.groupRooms,
                            directRooms = snap.directRooms,
                            starterChips = snap.starterChips.ifEmpty { it.starterChips },
                            error = null
                        )
                    }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(loading = false, error = err.message ?: "Failed to load chat rooms.")
                    }
                }
        }
    }

    fun searchStudents(query: String) {
        _lobby.update { it.copy(studentSearch = query, loadingStudents = true) }
        viewModelScope.launch {
            repo.searchStudents(query)
                .onSuccess { list ->
                    _lobby.update { it.copy(loadingStudents = false, students = list) }
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(loadingStudents = false, error = err.message ?: "Could not load students.")
                    }
                }
        }
    }

    fun createGroupRoom(name: String, description: String, avatarEmoji: String, onCreated: (ChatRoomSummary) -> Unit) {
        if (name.trim().length < 2) return
        viewModelScope.launch {
            _lobby.update { it.copy(creatingRoom = true, error = null) }
            repo.createGroupRoom(name, description, avatarEmoji)
                .onSuccess { room ->
                    _lobby.update { it.copy(creatingRoom = false) }
                    loadLobby()
                    onCreated(room)
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(creatingRoom = false, error = err.message ?: "Could not create room.")
                    }
                }
        }
    }

    fun startDirectChat(peerUserId: String, onReady: (ChatRoomSummary) -> Unit) {
        viewModelScope.launch {
            _lobby.update { it.copy(creatingRoom = true, error = null) }
            repo.startDirectChat(peerUserId)
                .onSuccess { room ->
                    _lobby.update { it.copy(creatingRoom = false) }
                    loadLobby()
                    onReady(room)
                }
                .onFailure { err ->
                    _lobby.update {
                        it.copy(creatingRoom = false, error = err.message ?: "Could not open chat.")
                    }
                }
        }
    }

    fun openRoom(room: ChatRoomSummary, highlightMessageId: String? = null) {
        pollingJob?.cancel()
        ActiveChatRoomTracker.setActiveRoom(room.id)
        _thread.value = ChatThreadUiState(
            room = room,
            loading = true,
            aiConfigured = _lobby.value.aiConfigured == true,
            highlightedMessageId = highlightMessageId
        )
        viewModelScope.launch {
            repo.fetchMessages(room.id)
                .onSuccess { snap ->
                    _thread.update {
                        it.copy(
                            room = snap.room,
                            members = snap.members,
                            messages = snap.messages,
                            loading = false,
                            aiConfigured = snap.aiConfigured,
                            error = null
                        )
                    }
                    startPolling(room.id)
                }
                .onFailure { err ->
                    _thread.update {
                        it.copy(loading = false, error = err.message ?: "Could not load chat messages.")
                    }
                }
        }
    }

    fun openRoomById(
        roomId: String,
        highlightMessageId: String? = null,
        context: Context? = null
    ) {
        if (roomId.isBlank()) return
        context?.let { ChatMessageNotifier.clearRoomNotifications(it, roomId) }
        val knownRoom = (_lobby.value.directRooms + _lobby.value.groupRooms)
            .firstOrNull { it.id == roomId }
            ?: ChatRoomSummary(
                id = roomId,
                name = "Loading chat...",
                avatarEmoji = "💬",
                roomType = "group"
            )
        openRoom(knownRoom, highlightMessageId = highlightMessageId)
    }

    fun clearHighlightedMessage() {
        _thread.update { it.copy(highlightedMessageId = null) }
    }

    fun retryThread() {
        _thread.value.room?.let { openRoom(it) }
    }

    fun closeRoom() {
        pollingJob?.cancel()
        pollingJob = null
        ActiveChatRoomTracker.setActiveRoom(null)
        _thread.value = ChatThreadUiState()
        loadLobby()
    }

    private fun startPolling(roomId: String) {
        pollingJob?.cancel()
        pollingJob = viewModelScope.launch {
            var consecutiveFailures = 0
            while (isActive) {
                val delayMs = when (consecutiveFailures) {
                    0 -> 4_000L
                    1 -> 8_000L
                    else -> 15_000L
                }
                delay(delayMs)
                val lastIso = _thread.value.messages.lastOrNull()?.createdAt
                repo.fetchMessages(roomId, afterIso = lastIso)
                    .onSuccess { snap ->
                        consecutiveFailures = 0
                        _thread.update { cur ->
                            val existingById = cur.messages.associateBy { it.id }
                            val merged = (cur.messages + snap.messages)
                                .associateBy { it.id }
                                .values
                                .sortedBy { it.createdAt }
                            // Also keep updated room metadata (onlineCount, memberCount)
                            val updatedMessages = if (existingById.isEmpty()) snap.messages else merged
                            cur.copy(
                                room = snap.room,
                                members = snap.members,
                                messages = updatedMessages,
                                aiConfigured = snap.aiConfigured,
                                error = null
                            )
                        }
                    }
                    .onFailure {
                        consecutiveFailures = (consecutiveFailures + 1).coerceAtMost(3)
                    }
            }
        }
    }

    fun toggleMembership() {
        val room = _thread.value.room ?: return
        viewModelScope.launch {
            repo.toggleMembership(room.id, join = !room.isMember)
                .onSuccess { joined ->
                    _thread.update { cur ->
                        val curRoom = cur.room ?: return@update cur
                        val delta = if (joined == curRoom.isMember) 0 else if (joined) 1 else -1
                        cur.copy(
                            room = curRoom.copy(
                                isMember = joined,
                                memberCount = (curRoom.memberCount + delta).coerceAtLeast(0)
                            )
                        )
                    }
                }
                .onFailure { err ->
                    _thread.update { it.copy(error = err.message ?: "Failed to update membership.") }
                }
        }
    }

    fun toggleAutoCorrect() {
        _thread.update { it.copy(autoCorrectEnabled = !it.autoCorrectEnabled) }
    }

    fun setReplyTarget(message: ChatMessageItem?) {
        _thread.update { it.copy(replyingTo = message) }
    }

    fun clearThreadError() {
        _thread.update { it.copy(error = null) }
    }

    fun clearAiNotice() {
        _thread.update { it.copy(aiNotice = null, aiNoticeIsError = false) }
    }

    fun sendMessage(text: String, onSent: () -> Unit = {}) {
        val trimmed = text.trim()
        val room = _thread.value.room ?: return
        if (trimmed.isEmpty() || _thread.value.sending) return

        val replyId = _thread.value.replyingTo?.id
        val autoCorrect = _thread.value.autoCorrectEnabled

        viewModelScope.launch {
            _thread.update { it.copy(sending = true, error = null, aiNotice = null, aiNoticeIsError = false) }
            repo.sendMessage(
                roomId = room.id,
                text = trimmed,
                replyToMessageId = replyId,
                autoCorrect = autoCorrect
            )
                .onSuccess { savedMsg ->
                    val aiWarn = if (autoCorrect && savedMsg.aiCorrection.status == "unavailable") {
                        savedMsg.aiCorrection.explanationBn.ifBlank {
                            "Message sent, but AI grammar check was unavailable."
                        }
                    } else null
                    _thread.update { cur ->
                        val updatedList = (cur.messages + savedMsg)
                            .associateBy { it.id }
                            .values
                            .sortedBy { it.createdAt }
                        cur.copy(
                            sending = false,
                            replyingTo = null,
                            messages = updatedList,
                            room = cur.room?.copy(isMember = true),
                            aiNotice = aiWarn,
                            aiNoticeIsError = aiWarn != null
                        )
                    }
                    onSent()
                }
                .onFailure { err ->
                    _thread.update {
                        it.copy(sending = false, error = err.message ?: "Could not send message.")
                    }
                }
        }
    }

    fun requestAiCorrection(messageId: String) {
        if (_thread.value.correctingIds.contains(messageId)) return
        viewModelScope.launch {
            _thread.update {
                it.copy(
                    correctingIds = it.correctingIds + messageId,
                    error = null,
                    aiNotice = null,
                    aiNoticeIsError = false
                )
            }
            repo.correctMessage(messageId)
                .onSuccess { updatedMsg ->
                    val (noticeMsg, noticeIsError) = when (updatedMsg.aiCorrection.status) {
                        "corrected" -> "AI grammar correction added!" to false
                        "correct" -> "Natural English — no grammar mistakes found!" to false
                        "unavailable" -> (updatedMsg.aiCorrection.explanationBn.ifBlank {
                            "AI grammar check is currently unavailable."
                        }) to true
                        else -> "AI grammar check is currently paused by the admin." to true
                    }
                    _thread.update { cur ->
                        cur.copy(
                            correctingIds = cur.correctingIds - messageId,
                            messages = cur.messages.map { if (it.id == messageId) updatedMsg else it },
                            aiNotice = noticeMsg,
                            aiNoticeIsError = noticeIsError
                        )
                    }
                }
                .onFailure { err ->
                    _thread.update {
                        it.copy(
                            correctingIds = it.correctingIds - messageId,
                            aiNotice = err.message ?: "AI correction failed.",
                            aiNoticeIsError = true
                        )
                    }
                }
        }
    }

    fun extractHandwritingFromUri(
        context: Context,
        uri: Uri,
        tempFileToDelete: File? = null
    ) {
        if (_thread.value.extractingHandwriting) return
        val appContext = context.applicationContext
        viewModelScope.launch {
            _thread.update {
                it.copy(
                    extractingHandwriting = true,
                    extractedHandwritingText = null,
                    ocrError = null
                )
            }
            try {
                val encodedRes = HandwritingImageHelper.encodeUriToCompressedJpegBase64(appContext, uri)
                if (encodedRes.isFailure) {
                    _thread.update {
                        it.copy(
                            extractingHandwriting = false,
                            ocrError = encodedRes.exceptionOrNull()?.message
                                ?: "Could not read photo."
                        )
                    }
                    return@launch
                }
                repo.extractHandwritingText(encodedRes.getOrThrow())
                    .onSuccess { extracted ->
                        _thread.update {
                            it.copy(
                                extractingHandwriting = false,
                                extractedHandwritingText = extracted,
                                ocrError = null,
                                aiNotice = "Handwriting scanned! Review and insert or send below.",
                                aiNoticeIsError = false
                            )
                        }
                    }
                    .onFailure { err ->
                        _thread.update {
                            it.copy(
                                extractingHandwriting = false,
                                ocrError = err.message ?: "Could not extract handwriting text."
                            )
                        }
                    }
            } finally {
                tempFileToDelete?.let { runCatching { it.delete() } }
            }
        }
    }

    fun dismissExtractedHandwriting() {
        _thread.update { it.copy(extractedHandwritingText = null) }
    }

    fun reportOcrError(message: String) {
        _thread.update { it.copy(extractingHandwriting = false, ocrError = message) }
    }

    fun clearOcrError() {
        _thread.update { it.copy(ocrError = null) }
    }

    override fun onCleared() {
        pollingJob?.cancel()
        ActiveChatRoomTracker.setActiveRoom(null)
        super.onCleared()
    }
}
