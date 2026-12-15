package com.example

import com.example.data.repository.CallRepository
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallRoomMemberSummary
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.ChatStudentSummary
import com.example.domain.model.TalkRoomDefaults
import com.example.feature.call.TalkRoomUiState
import com.example.feature.call.engine.WebRtcMeshCallEngine
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TalkRoomLogicTest {

    @Test
    fun webRtcCameraSelection_picksOppositeFacingCameraOnMultiLensDevices() {
        val multiLensDevices = listOf("back_main", "back_wide", "front_main", "back_macro")
        val isFront: (String) -> Boolean = { it.startsWith("front") }
        val isBack: (String) -> Boolean = { it.startsWith("back") }

        val initialFront = WebRtcMeshCallEngine.selectCameraName(
            deviceNames = multiLensDevices,
            preferFront = true,
            isFrontFacing = isFront,
            isBackFacing = isBack
        )
        assertEquals("front_main", initialFront)

        val flippedToBack = WebRtcMeshCallEngine.selectOppositeCameraName(
            deviceNames = multiLensDevices,
            currentName = initialFront,
            targetFront = false,
            isFrontFacing = isFront,
            isBackFacing = isBack
        )
        assertEquals("back_main", flippedToBack)

        val flippedToFront = WebRtcMeshCallEngine.selectOppositeCameraName(
            deviceNames = multiLensDevices,
            currentName = flippedToBack,
            targetFront = true,
            isFrontFacing = isFront,
            isBackFacing = isBack
        )
        assertEquals("front_main", flippedToFront)

        // Single camera device returns null so fallback can safely handle or skip
        assertNull(
            WebRtcMeshCallEngine.selectOppositeCameraName(
                deviceNames = listOf("only_cam"),
                currentName = "only_cam",
                targetFront = false,
                isFrontFacing = { true },
                isBackFacing = { false }
            )
        )
    }

    @Test
    fun talkRoomDefaults_enforces10To20CapacityRange() {
        assertEquals(10, TalkRoomDefaults.clampCapacity(0))
        assertEquals(10, TalkRoomDefaults.clampCapacity(6))
        assertEquals(10, TalkRoomDefaults.clampCapacity(10))
        assertEquals(14, TalkRoomDefaults.clampCapacity(14))
        assertEquals(20, TalkRoomDefaults.clampCapacity(20))
        assertEquals(20, TalkRoomDefaults.clampCapacity(35))
    }

    @Test
    fun callRoomSummary_computesEffectiveMemberCountAndSelfUserIdForTalkRooms() {
        val room = CallRoomSummary(
            id = "room_talk_1",
            mode = CallMode.GROUP_PRIVATE,
            visibility = "private",
            title = "Spoken Practice Batch A",
            topic = "Job interviews",
            roomCode = "SPK482",
            chatRoomId = "chat_room_abc",
            hostUserId = "u1",
            hostName = "Tariq",
            maxParticipants = 16,
            participantCount = 0,
            participants = emptyList(),
            memberIds = listOf("u1", "u2", "u3"),
            memberCount = 12,
            members = listOf(
                CallRoomMemberSummary(userId = "u1", name = "Tariq", isHost = true, isSelf = false),
                CallRoomMemberSummary(userId = "u2", name = "Nadia", isHost = false, isSelf = true)
            ),
            isHost = false,
            isMember = true,
            isJoined = false,
            callActive = false
        )

        assertEquals(12, room.effectiveMemberCount)
        assertEquals("u2", room.selfUserId)
        assertFalse(room.callActive)
        assertTrue(room.isMember)
    }

    @Test
    fun talkRoomUiState_hasSafeDefaults() {
        val state = TalkRoomUiState()
        assertNull(state.room)
        assertTrue(state.messages.isEmpty())
        assertTrue(state.autoCorrectEnabled)
        assertFalse(state.sendingMessage)
        assertFalse(state.updatingMembers)
    }

    @Test
    fun directAndRandomCallFilters_requireOnlineAndNotInAnotherCall() {
        val onlineFree = ChatStudentSummary(id = "s1", name = "Amina", isOnline = true, inCall = false)
        val onlineBusy = ChatStudentSummary(id = "s2", name = "Rafi", isOnline = true, inCall = true)
        val offlineFree = ChatStudentSummary(id = "s3", name = "Tariq", isOnline = false, inCall = false)
        val excludedOnline = ChatStudentSummary(id = "s4", name = "Nadia", isOnline = true, inCall = false)

        assertTrue(CallRepository.canInitiateDirectCall(onlineFree))
        assertFalse(CallRepository.canInitiateDirectCall(onlineBusy))
        assertFalse(CallRepository.canInitiateDirectCall(offlineFree))

        val busyFromRooms = CallRepository.collectBusyUserIds(
            listOf(
                CallRoomSummary(
                    id = "r1",
                    mode = CallMode.DIRECT,
                    status = "ringing",
                    hostUserId = "u_ring",
                    targetUserId = "s5",
                    participants = listOf(CallParticipantSummary(userId = "u_ring", name = "Caller"))
                ),
                CallRoomSummary(
                    id = "r2",
                    mode = CallMode.GROUP_PUBLIC,
                    status = "active",
                    hostUserId = "u_group_host",
                    participants = listOf(CallParticipantSummary(userId = "s6", name = "InGroup"))
                ),
                CallRoomSummary(
                    id = "r3",
                    mode = CallMode.DIRECT,
                    status = "active",
                    hostUserId = "u_stale_host",
                    targetUserId = "s1",
                    participants = emptyList()
                )
            )
        )
        assertTrue(busyFromRooms.contains("s5"))
        assertTrue(busyFromRooms.contains("s6"))
        assertFalse(busyFromRooms.contains("s1"))

        val s5 = ChatStudentSummary(id = "s5", name = "Ringed", isOnline = true, inCall = false)
        val candidates = CallRepository.filterRandomCallCandidates(
            students = listOf(onlineFree, onlineBusy, offlineFree, excludedOnline, s5),
            excludedIds = setOf("s4"),
            busyIds = busyFromRooms
        )
        assertEquals(listOf(onlineFree), candidates)
    }
}
