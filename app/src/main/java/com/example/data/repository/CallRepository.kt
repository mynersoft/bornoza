package com.example.data.repository

import com.example.core.network.NetworkClient
import com.example.core.network.sanitizeForBackendFailure
import com.example.domain.model.CallIceServerConfig
import com.example.domain.model.CallJoinResult
import com.example.domain.model.CallLobbySnapshot
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallProviderConfig
import com.example.domain.model.CallProviderType
import com.example.domain.model.CallRoomMemberSummary
import com.example.domain.model.CallRoomPollResult
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.CallSfuSessionConfig
import com.example.domain.model.CallSignalMessage
import com.example.domain.model.CallTransportSession
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.ChatStudentSummary
import com.example.domain.model.RandomCallAvailabilitySnapshot
import com.example.domain.model.TalkRoomDefaults
import com.example.domain.model.TalkRoomMessagesResult
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext
import okhttp3.OkHttpClient
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder

class CallRepository {

    suspend fun fetchConfig(): Result<CallProviderConfig> = safeCall {
        val data = requestJson("GET", "/api/calls/config")
        parseProviderConfig(data.optJSONObject("config") ?: data)
    }

    suspend fun fetchLobby(): Result<CallLobbySnapshot> = safeCall {
        val data = requestJson("GET", "/api/calls/rooms")
        parseLobbySnapshot(data)
    }

    suspend fun fetchIncomingInvites(): Result<List<CallRoomSummary>> = safeCall {
        val data = requestJson("GET", "/api/calls/invites")
        val arr = data.optJSONArray("invites") ?: JSONArray()
        List(arr.length()) { i -> parseRoom(arr.getJSONObject(i)) }
    }

    suspend fun createDirectCall(
        targetUserId: String,
        topic: String = "1-on-1 English Video Call",
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ): Result<CallJoinResult> = safeCall {
        val payload = JSONObject()
            .put("mode", CallMode.DIRECT.apiValue)
            .put("targetUserId", targetUserId)
            .put("topic", topic.trim())
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        val data = requestJson("POST", "/api/calls/rooms", payload)
        parseJoinResult(data)
    }

    suspend fun fetchRandomAvailability(searching: Boolean = false): Result<RandomCallAvailabilitySnapshot> = safeCall {
        val qs = if (searching) "searching=1" else "searching=0"
        val data = requestJson("GET", "/api/calls/random?$qs")
        val invitesArr = data.optJSONArray("incomingInvites") ?: JSONArray()
        RandomCallAvailabilitySnapshot(
            onlineFreeCount = data.optInt("onlineFreeCount", 0),
            onlineWaitingCount = data.optInt("onlineWaitingCount", 0),
            busyInCallCount = data.optInt("busyInCallCount", 0),
            incomingInvites = List(invitesArr.length()) { i -> parseRoom(invitesArr.getJSONObject(i)) }
        )
    }

    suspend fun startRandomCall(
        excludeUserIds: List<String> = emptyList(),
        previousRoomId: String? = null,
        topic: String = "Random 1-on-1 English Practice",
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true,
        keepWaiting: Boolean = false
    ): Result<CallJoinResult> = safeCall {
        val payload = JSONObject()
            .put("topic", topic.trim())
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
            .put("keepWaiting", keepWaiting)
            .put("excludeUserIds", JSONArray(excludeUserIds.distinct()))
        if (!previousRoomId.isNullOrBlank()) {
            payload.put("previousRoomId", previousRoomId)
        }
        try {
            val data = requestJson("POST", "/api/calls/random", payload)
            parseJoinResult(data)
        } catch (err: BackendApiException) {
            if (err.httpStatus == 404 && err.code != "NO_FREE_PARTNER") {
                startRandomCallClientFallback(
                    excludeUserIds = excludeUserIds,
                    topic = topic,
                    audioMuted = audioMuted,
                    videoEnabled = videoEnabled
                )
            } else {
                throw err
            }
        }
    }

    private suspend fun startRandomCallClientFallback(
        excludeUserIds: List<String>,
        topic: String,
        audioMuted: Boolean,
        videoEnabled: Boolean
    ): CallJoinResult {
        val excluded = excludeUserIds.map { it.trim() }.filter { it.isNotEmpty() }.toMutableSet()
        val lobbyData = requestJson("GET", "/api/calls/rooms")
        val lobby = parseLobbySnapshot(lobbyData)

        val allActiveRooms = lobby.publicRooms + lobby.privateRooms + lobby.directCalls

        // If someone is already calling us in a random/direct invite not excluded, connect immediately
        val matchingInvite = lobby.incomingInvites.firstOrNull { invite ->
            val hostId = invite.hostUserId
            val busyElsewhere = if (hostId.isBlank()) {
                false
            } else {
                collectBusyUserIds(allActiveRooms.filter { it.id != invite.id }).contains(hostId)
            }
            invite.status == "ringing" &&
                hostId.isNotBlank() &&
                !excluded.contains(hostId) &&
                !busyElsewhere &&
                invite.effectiveRandom
        }
        if (matchingInvite != null) {
            val acceptPayload = JSONObject()
                .put("action", "accept")
                .put("audioMuted", audioMuted)
                .put("videoEnabled", videoEnabled)
            val acceptData = requestJson("POST", "/api/calls/rooms/${matchingInvite.id}/respond", acceptPayload)
            if (acceptData.has("transport") && !acceptData.isNull("transport")) {
                val res = parseJoinResult(acceptData)
                return res.copy(room = res.room.copy(isRandom = true))
            }
        }

        val busyIds = collectBusyUserIds(allActiveRooms)
        excluded.addAll(busyIds)

        val studentsData = requestJson("GET", "/api/chat/students")
        val studentsArr = studentsData.optJSONArray("students") ?: JSONArray()
        val parsedStudents = buildList {
            for (i in 0 until studentsArr.length()) {
                val obj = studentsArr.optJSONObject(i) ?: continue
                add(
                    ChatStudentSummary(
                        id = obj.optString("id").trim(),
                        name = obj.optString("name", "Student"),
                        badge = obj.optString("badge", "Student"),
                        learningLevel = obj.optString("learningLevel", "beginner"),
                        isOnline = obj.optBoolean("isOnline", false),
                        inCall = obj.optBoolean("inCall", false)
                    )
                )
            }
        }
        val candidates = filterRandomCallCandidates(parsedStudents, excluded)
        if (candidates.isEmpty()) {
            throw BackendApiException(
                "No online free students available right now. Everyone online is in another call or offline.",
                "NO_FREE_PARTNER",
                404
            )
        }
        val pickedId = candidates.random().id
        val directPayload = JSONObject()
            .put("mode", CallMode.DIRECT.apiValue)
            .put("targetUserId", pickedId)
            .put("topic", topic.trim())
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        val createdData = requestJson("POST", "/api/calls/rooms", directPayload)
        val joined = parseJoinResult(createdData)
        return joined.copy(room = joined.room.copy(isRandom = true))
    }

    suspend fun createGroupRoom(
        mode: CallMode,
        title: String,
        topic: String = "",
        learningLevel: String = "all",
        maxParticipants: Int = TalkRoomDefaults.MAX_CAPACITY,
        invitedUserIds: List<String> = emptyList(),
        startCall: Boolean = false,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ): Result<CallJoinResult> = safeCall {
        val clampedCapacity = TalkRoomDefaults.clampCapacity(maxParticipants)
        val payload = JSONObject()
            .put("mode", mode.apiValue)
            .put("title", title.trim())
            .put("topic", topic.trim())
            .put("learningLevel", learningLevel)
            .put("maxParticipants", clampedCapacity)
            .put("startCall", startCall)
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        if (invitedUserIds.isNotEmpty()) {
            payload.put("invitedUserIds", JSONArray(invitedUserIds.distinct()))
        }
        val data = requestJson("POST", "/api/calls/rooms", payload)
        parseJoinResult(data)
    }

    suspend fun fetchRoomState(roomId: String): Result<CallRoomSummary> = safeCall {
        val data = requestJson("GET", "/api/calls/rooms/$roomId")
        parseRoom(data.getJSONObject("room"))
    }

    suspend fun addRoomMembers(roomId: String, userIds: List<String>): Result<CallRoomSummary> = safeCall {
        val payload = JSONObject().put("userIds", JSONArray(userIds.distinct()))
        val data = requestJson("POST", "/api/calls/rooms/$roomId/members", payload)
        parseRoom(data.getJSONObject("room"))
    }

    suspend fun removeRoomMember(roomId: String, memberId: String): Result<CallRoomSummary> = safeCall {
        val encoded = URLEncoder.encode(memberId, "UTF-8")
        val data = requestJson("DELETE", "/api/calls/rooms/$roomId/members?memberId=$encoded")
        parseRoom(data.getJSONObject("room"))
    }

    suspend fun fetchRoomMessages(
        roomId: String,
        chatRoomId: String? = null,
        afterIso: String? = null
    ): Result<TalkRoomMessagesResult> = safeCall {
        val q = buildString {
            append("?limit=50")
            if (!afterIso.isNullOrBlank()) {
                append("&after=").append(URLEncoder.encode(afterIso, "UTF-8"))
            }
        }
        val data = try {
            requestJson("GET", "/api/calls/rooms/$roomId/messages$q")
        } catch (err: BackendApiException) {
            if (err.httpStatus == 404 && !chatRoomId.isNullOrBlank()) {
                requestJson("GET", "/api/chat/rooms/$chatRoomId/messages$q")
            } else {
                throw err
            }
        }
        val msgArr = data.optJSONArray("messages") ?: JSONArray()
        val callRoomObj = data.optJSONObject("callRoom")
        TalkRoomMessagesResult(
            aiConfigured = data.optBoolean("aiConfigured", false),
            chatRoomId = data.optJSONObject("room")?.optString("id")?.takeIf { it.isNotBlank() } ?: chatRoomId,
            callRoom = callRoomObj?.let { parseRoom(it) },
            messages = List(msgArr.length()) { i -> ChatRepository.parseMessage(msgArr.getJSONObject(i)) }
        )
    }

    suspend fun sendRoomMessage(
        roomId: String,
        chatRoomId: String? = null,
        text: String,
        replyToMessageId: String? = null,
        autoCorrect: Boolean = true
    ): Result<ChatMessageItem> = safeCall(NetworkClient.speaking) {
        val payload = JSONObject()
            .put("text", text.trim())
            .put("autoCorrect", autoCorrect)
        if (!replyToMessageId.isNullOrBlank()) {
            payload.put("replyToMessageId", replyToMessageId)
        }
        val data = try {
            requestJson("POST", "/api/calls/rooms/$roomId/messages", payload, NetworkClient.speaking)
        } catch (err: BackendApiException) {
            if (err.httpStatus == 404 && !chatRoomId.isNullOrBlank()) {
                requestJson("POST", "/api/chat/rooms/$chatRoomId/messages", payload, NetworkClient.speaking)
            } else {
                throw err
            }
        }
        ChatRepository.parseMessage(data.getJSONObject("message"))
    }

    suspend fun correctRoomMessage(messageId: String): Result<ChatMessageItem> =
        safeCall(NetworkClient.speaking) {
            val data = requestJson("POST", "/api/chat/messages/$messageId/correct", JSONObject(), NetworkClient.speaking)
            ChatRepository.parseMessage(data.getJSONObject("message"))
        }

    suspend fun joinRoom(
        roomId: String,
        roomCode: String? = null,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ): Result<CallJoinResult> = safeCall {
        val payload = JSONObject()
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        if (!roomCode.isNullOrBlank()) {
            payload.put("roomCode", roomCode.trim())
        }
        val data = requestJson("POST", "/api/calls/rooms/$roomId/join", payload)
        parseJoinResult(data)
    }

    suspend fun joinPrivateByCode(
        roomCode: String,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ): Result<CallJoinResult> = safeCall {
        val payload = JSONObject()
            .put("roomCode", roomCode.trim())
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        val data = requestJson("POST", "/api/calls/rooms/join-by-code", payload)
        parseJoinResult(data)
    }

    suspend fun respondToCall(
        roomId: String,
        action: String,
        audioMuted: Boolean = false,
        videoEnabled: Boolean = true
    ): Result<CallJoinResult?> = safeCall {
        val payload = JSONObject()
            .put("action", action)
            .put("audioMuted", audioMuted)
            .put("videoEnabled", videoEnabled)
        val data = requestJson("POST", "/api/calls/rooms/$roomId/respond", payload)
        if (data.has("transport") && !data.isNull("transport")) {
            parseJoinResult(data)
        } else {
            null
        }
    }

    suspend fun leaveRoom(roomId: String, endRoom: Boolean = false): Result<Unit> = safeCall {
        val payload = JSONObject().put("endRoom", endRoom)
        requestJson("POST", "/api/calls/rooms/$roomId/leave", payload).let { }
    }

    suspend fun pollRoom(
        roomId: String,
        afterIso: String? = null,
        audioMuted: Boolean? = null,
        videoEnabled: Boolean? = null
    ): Result<CallRoomPollResult> = safeCall {
        val q = buildString {
            val parts = mutableListOf<String>()
            if (!afterIso.isNullOrBlank()) {
                parts += "after=${URLEncoder.encode(afterIso, "UTF-8")}"
            }
            if (audioMuted != null) {
                parts += "audioMuted=${if (audioMuted) "1" else "0"}"
            }
            if (videoEnabled != null) {
                parts += "videoEnabled=${if (videoEnabled) "1" else "0"}"
            }
            if (parts.isNotEmpty()) {
                append("?").append(parts.joinToString("&"))
            }
        }
        val data = requestJson("GET", "/api/calls/rooms/$roomId$q")
        val sigArr = data.optJSONArray("signals") ?: JSONArray()
        CallRoomPollResult(
            serverTime = data.optString("serverTime"),
            room = parseRoom(data.getJSONObject("room")),
            signals = List(sigArr.length()) { i -> parseSignal(sigArr.getJSONObject(i)) }
        )
    }

    suspend fun sendSignal(
        roomId: String,
        toUserId: String,
        type: String,
        payload: String
    ): Result<Unit> = safeCall {
        val body = JSONObject()
            .put("toUserId", toUserId)
            .put("type", type)
            .put("payload", payload)
        requestJson("POST", "/api/calls/rooms/$roomId/signal", body).let { }
    }

    private suspend fun <T> safeCall(
        client: OkHttpClient = NetworkClient.standard,
        block: suspend () -> T
    ): Result<T> = withContext(Dispatchers.IO) {
        try {
            Result.success(block())
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            Result.failure(e.sanitizeForBackendFailure())
        }
    }

    private suspend fun requestJson(
        method: String,
        path: String,
        body: JSONObject? = null,
        client: OkHttpClient = NetworkClient.standard
    ): JSONObject = NetworkClient.executeAuthorizedJson(
        method = method,
        path = path,
        body = body,
        client = client,
        notFoundHint = "Talk Room API not found on server (404). Deploy the latest backend to Vercel."
    )

    companion object {
        fun parseProviderConfig(o: JSONObject): CallProviderConfig {
            return CallProviderConfig(
                provider = CallProviderType.fromApi(o.optString("provider")),
                providerLabel = o.optString("providerLabel", "Free WebRTC P2P ($0)"),
                costTier = o.optString("costTier", "free"),
                transportMode = o.optString("transportMode", "p2p_mesh"),
                signalingMode = o.optString("signalingMode", "http_poll"),
                maxGroupParticipants = o.optInt("maxGroupParticipants", 6),
                hasTurnRelay = o.optBoolean("hasTurnRelay", false),
                upgradeReady = o.optBoolean("upgradeReady", true),
                fallbackReason = o.optString("fallbackReason").takeIf { it.isNotBlank() && it != "null" }
            )
        }

        fun parseLobbySnapshot(data: JSONObject): CallLobbySnapshot {
            val configObj = data.optJSONObject("config") ?: JSONObject()
            val pubArr = data.optJSONArray("publicRooms") ?: JSONArray()
            val privArr = data.optJSONArray("privateRooms") ?: JSONArray()
            val directArr = data.optJSONArray("directCalls") ?: JSONArray()
            val inviteArr = data.optJSONArray("incomingInvites") ?: JSONArray()
            return CallLobbySnapshot(
                config = parseProviderConfig(configObj),
                publicRooms = List(pubArr.length()) { i -> parseRoom(pubArr.getJSONObject(i)) },
                privateRooms = List(privArr.length()) { i -> parseRoom(privArr.getJSONObject(i)) },
                directCalls = List(directArr.length()) { i -> parseRoom(directArr.getJSONObject(i)) },
                incomingInvites = List(inviteArr.length()) { i -> parseRoom(inviteArr.getJSONObject(i)) }
            )
        }

        fun parseJoinResult(data: JSONObject): CallJoinResult {
            val room = parseRoom(data.getJSONObject("room"))
            val transportObj = data.optJSONObject("transport")
            val transport = if (transportObj != null) {
                parseTransportSession(transportObj)
            } else {
                CallTransportSession()
            }
            return CallJoinResult(room = room, transport = transport)
        }

        fun parseTransportSession(o: JSONObject): CallTransportSession {
            val iceArr = o.optJSONArray("iceServers") ?: JSONArray()
            val iceServers = List(iceArr.length()) { i ->
                val item = iceArr.getJSONObject(i)
                val urlsArr = item.optJSONArray("urls")
                val urls = if (urlsArr != null) {
                    List(urlsArr.length()) { j -> urlsArr.optString(j) }.filter { it.isNotBlank() }
                } else {
                    listOfNotNull(item.optString("urls").takeIf { it.isNotBlank() })
                }
                CallIceServerConfig(
                    urls = urls,
                    username = item.optString("username").takeIf { it.isNotBlank() && it != "null" },
                    credential = item.optString("credential").takeIf { it.isNotBlank() && it != "null" }
                )
            }.filter { it.urls.isNotEmpty() }

            val sfuObj = o.optJSONObject("sfu")
            val sfu = if (sfuObj != null) {
                CallSfuSessionConfig(
                    provider = CallProviderType.fromApi(sfuObj.optString("provider")),
                    serverUrl = sfuObj.optString("serverUrl").takeIf { it.isNotBlank() && it != "null" },
                    roomName = sfuObj.optString("roomName"),
                    token = sfuObj.optString("token").takeIf { it.isNotBlank() && it != "null" },
                    appId = sfuObj.optString("appId").takeIf { it.isNotBlank() && it != "null" }
                )
            } else null

            return CallTransportSession(
                provider = CallProviderType.fromApi(o.optString("provider")),
                providerLabel = o.optString("providerLabel", "Free WebRTC P2P ($0)"),
                costTier = o.optString("costTier", "free"),
                transportMode = o.optString("transportMode", "p2p_mesh"),
                signalingMode = o.optString("signalingMode", "http_poll"),
                maxGroupParticipants = o.optInt("maxGroupParticipants", 6),
                hasTurnRelay = o.optBoolean("hasTurnRelay", false),
                iceServers = iceServers,
                sfu = sfu
            )
        }

        fun parseRoom(o: JSONObject): CallRoomSummary {
            val partsArr = o.optJSONArray("participants") ?: JSONArray()
            val participants = List(partsArr.length()) { i ->
                val p = partsArr.getJSONObject(i)
                CallParticipantSummary(
                    userId = p.optString("userId"),
                    name = p.optString("name", "Learner"),
                    badge = p.optString("badge", "Student"),
                    audioMuted = p.optBoolean("audioMuted", false),
                    videoEnabled = p.optBoolean("videoEnabled", true),
                    isSelf = p.optBoolean("isSelf", false)
                )
            }
            val memberIdsArr = o.optJSONArray("memberIds") ?: JSONArray()
            val memberIds = List(memberIdsArr.length()) { i -> memberIdsArr.optString(i) }
                .filter { it.isNotBlank() }

            val membersArr = o.optJSONArray("members") ?: JSONArray()
            val members = List(membersArr.length()) { i ->
                val m = membersArr.getJSONObject(i)
                CallRoomMemberSummary(
                    userId = m.optString("userId"),
                    name = m.optString("name", "Student"),
                    badge = m.optString("badge", "Student"),
                    isHost = m.optBoolean("isHost", false),
                    isSelf = m.optBoolean("isSelf", false)
                )
            }

            val mode = CallMode.fromApi(o.optString("mode"))
            val topic = o.optString("topic")
            val defaultMax = if (mode.isOneOnOne) 2 else TalkRoomDefaults.MAX_CAPACITY
            val memberCount = o.optInt(
                "memberCount",
                maxOf(members.size, memberIds.size, participants.size)
            )
            return CallRoomSummary(
                id = o.optString("id"),
                mode = mode,
                visibility = o.optString("visibility", "public"),
                title = o.optString("title", "English Talk Room"),
                topic = topic,
                learningLevel = o.optString("learningLevel", "all"),
                hostUserId = o.optString("hostUserId"),
                hostName = o.optString("hostName", "Learner"),
                targetUserId = o.optString("targetUserId").takeIf { it.isNotBlank() && it != "null" },
                targetName = o.optString("targetName"),
                roomCode = o.optString("roomCode"),
                chatRoomId = o.optString("chatRoomId").takeIf { it.isNotBlank() && it != "null" },
                status = o.optString("status", "active"),
                endedReason = o.optString("endedReason"),
                isRandom = o.optBoolean("isRandom", mode == CallMode.RANDOM || topic.contains("Random", ignoreCase = true)),
                provider = CallProviderType.fromApi(o.optString("provider")),
                maxParticipants = o.optInt("maxParticipants", defaultMax),
                participantCount = o.optInt("participantCount", participants.size),
                participants = participants,
                memberIds = memberIds,
                memberCount = memberCount,
                members = members,
                isHost = o.optBoolean("isHost", false),
                isMember = o.optBoolean("isMember", false),
                isJoined = o.optBoolean("isJoined", false),
                callActive = o.optBoolean("callActive", participants.isNotEmpty()),
                startedAt = o.optString("startedAt").takeIf { it.isNotBlank() && it != "null" },
                createdAt = o.optString("createdAt"),
                updatedAt = o.optString("updatedAt")
            )
        }

        fun canInitiateDirectCall(student: ChatStudentSummary): Boolean {
            return student.id.isNotBlank() && student.isOnline && !student.inCall
        }

        fun filterRandomCallCandidates(
            students: List<ChatStudentSummary>,
            excludedIds: Set<String> = emptySet(),
            busyIds: Set<String> = emptySet()
        ): List<ChatStudentSummary> {
            return students.filter { student ->
                student.id.isNotBlank() &&
                    student.isOnline &&
                    !student.inCall &&
                    !excludedIds.contains(student.id) &&
                    !busyIds.contains(student.id)
            }
        }

        fun collectBusyUserIds(rooms: List<CallRoomSummary>): Set<String> {
            val busy = mutableSetOf<String>()
            for (room in rooms) {
                if (room.status != "ringing" && room.status != "active") continue
                for (p in room.participants) {
                    if (p.userId.isNotBlank()) busy.add(p.userId)
                }
                if (room.status == "ringing" || room.participants.isNotEmpty()) {
                    if (room.hostUserId.isNotBlank()) busy.add(room.hostUserId)
                }
                val targetId = room.targetUserId
                if (!targetId.isNullOrBlank() && (room.status == "ringing" || (room.mode.isOneOnOne && room.participants.isNotEmpty()))) {
                    busy.add(targetId)
                }
            }
            return busy
        }

        fun parseSignal(o: JSONObject): CallSignalMessage {
            return CallSignalMessage(
                id = o.optString("id"),
                roomId = o.optString("roomId"),
                fromUserId = o.optString("fromUserId"),
                toUserId = o.optString("toUserId"),
                type = o.optString("type"),
                payload = o.optString("payload"),
                createdAt = o.optString("createdAt")
            )
        }
    }
}
