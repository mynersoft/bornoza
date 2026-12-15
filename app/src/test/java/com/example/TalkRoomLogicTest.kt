package com.example

import com.example.domain.model.CallMode
import com.example.domain.model.CallRoomMemberSummary
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.TalkRoomDefaults
import com.example.feature.call.TalkRoomUiState
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class TalkRoomLogicTest {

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
}
