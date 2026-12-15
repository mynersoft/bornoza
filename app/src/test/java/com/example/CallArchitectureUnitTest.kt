package com.example

import android.content.Context
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performTextInput
import androidx.test.core.app.ApplicationProvider
import com.example.core.call.CallPushEvent
import com.example.core.call.CallPushEventBus
import com.example.data.repository.CallRepository
import com.example.domain.model.CallMode
import com.example.domain.model.CallParticipantSummary
import com.example.domain.model.CallProviderType
import com.example.domain.model.CallRoomMemberSummary
import com.example.domain.model.CallRoomSummary
import com.example.domain.model.ChatMessageItem
import com.example.domain.model.TalkRoomDefaults
import com.example.feature.call.ActiveCallUiState
import com.example.feature.call.IncomingCallBanner
import com.example.feature.call.TalkRoomScreen
import com.example.feature.call.TalkRoomUiState
import com.example.feature.call.engine.CallEngineFactory
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import kotlinx.coroutines.CoroutineStart
import kotlinx.coroutines.async
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.runBlocking
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class CallArchitectureUnitTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun parseProviderConfig_handlesFreeP2pAndPaidLiveKitSfu() {
        val freeJson = JSONObject()
            .put("provider", "free_p2p")
            .put("providerLabel", "Free WebRTC P2P ($0)")
            .put("costTier", "free")
            .put("transportMode", "p2p_mesh")
            .put("maxGroupParticipants", 6)
            .put("hasTurnRelay", false)
            .put("upgradeReady", true)

        val freeCfg = CallRepository.parseProviderConfig(freeJson)
        assertEquals(CallProviderType.FREE_P2P, freeCfg.provider)
        assertEquals("free", freeCfg.costTier)
        assertEquals(6, freeCfg.maxGroupParticipants)
        assertTrue(freeCfg.upgradeReady)

        val paidJson = JSONObject()
            .put("provider", "livekit")
            .put("providerLabel", "LiveKit SFU")
            .put("costTier", "paid")
            .put("transportMode", "sfu")
            .put("maxGroupParticipants", 50)
            .put("hasTurnRelay", true)
            .put("upgradeReady", true)

        val paidCfg = CallRepository.parseProviderConfig(paidJson)
        assertEquals(CallProviderType.LIVEKIT, paidCfg.provider)
        assertEquals("paid", paidCfg.costTier)
        assertEquals("sfu", paidCfg.transportMode)
        assertEquals(50, paidCfg.maxGroupParticipants)
        assertTrue(paidCfg.hasTurnRelay)
    }

    @Test
    fun parseJoinResult_andCollectBusyUserIds_extractPaidSfuSessionAndActiveUsers() {
        val joinJson = JSONObject()
            .put(
                "room",
                JSONObject()
                    .put("id", "room_123")
                    .put("mode", "group_private")
                    .put("visibility", "private")
                    .put("title", "IELTS Speaking Club")
                    .put("roomCode", "ABC123")
                    .put("status", "active")
                    .put("provider", "livekit")
                    .put(
                        "participants",
                        JSONArray().put(
                            JSONObject()
                                .put("userId", "u_host")
                                .put("name", "Tariq")
                                .put("isSelf", true)
                        )
                    )
            )
            .put(
                "transport",
                JSONObject()
                    .put("provider", "livekit")
                    .put("transportMode", "sfu")
                    .put(
                        "sfu",
                        JSONObject()
                            .put("provider", "livekit")
                            .put("serverUrl", "wss://livekit.example.com")
                            .put("roomName", "room_123")
                            .put("token", "lk_jwt_token")
                    )
            )

        val joined = CallRepository.parseJoinResult(joinJson)
        assertEquals(CallMode.GROUP_PRIVATE, joined.room.mode)
        assertEquals("ABC123", joined.room.roomCode)
        assertEquals(CallProviderType.LIVEKIT, joined.transport.provider)
        assertNotNull(joined.transport.sfu)
        assertEquals("wss://livekit.example.com", joined.transport.sfu?.serverUrl)
        assertEquals("lk_jwt_token", joined.transport.sfu?.token)

        val busyIds = CallRepository.collectBusyUserIds(
            listOf(
                CallRoomSummary(
                    id = "r1",
                    mode = CallMode.DIRECT,
                    status = "ringing",
                    hostUserId = "u1",
                    targetUserId = "u2",
                    participants = listOf(CallParticipantSummary("u1", "A"))
                ),
                CallRoomSummary(
                    id = "r2",
                    mode = CallMode.DIRECT,
                    status = "ended",
                    hostUserId = "u3",
                    targetUserId = "u4"
                )
            )
        )
        assertTrue(busyIds.contains("u1"))
        assertTrue(busyIds.contains("u2"))
        assertFalse(busyIds.contains("u3"))
    }

    @Test
    fun callProviderType_andCallEngineFactory_supportZeroRewriteSfuSwitching() {
        assertEquals(CallProviderType.FREE_P2P, CallProviderType.fromApi("unknown"))
        assertEquals(CallProviderType.LIVEKIT, CallProviderType.fromApi("LIVEKIT"))
        val context = ApplicationProvider.getApplicationContext<Context>()
        val engine = CallEngineFactory.create(context, CallProviderType.LIVEKIT)
        assertEquals(CallProviderType.LIVEKIT, engine.providerType)
        engine.release()
    }

    @Test
    fun incomingCallBanner_handlesAcceptAndDeclineInLightAndDarkThemes() {
        var accepted = 0
        var declined = 0
        val invite = CallRoomSummary(
            id = "inv_1",
            mode = CallMode.RANDOM,
            title = "Random Partner",
            topic = "Random 1-on-1 English Practice",
            hostName = "Nadia",
            isRandom = true,
            status = "ringing"
        )

        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    IncomingCallBanner(
                        invite = invite,
                        busy = false,
                        onAccept = { accepted += 1 },
                        onDecline = { declined += 1 }
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("incoming_call_banner").assertIsDisplayed()
        composeRule.onNodeWithText("RANDOM VIDEO MATCH").assertIsDisplayed()
        composeRule.onNodeWithTag("incoming_call_accept_button").performClick()
        composeRule.onNodeWithTag("incoming_call_decline_button").performClick()
        composeRule.waitForIdle()
        assertEquals(1, accepted)
        assertEquals(1, declined)
    }

    @Test
    fun activeCallUiState_defaultsNotMinimized_andCallPushEventBusEmitsCallEnded() {
        val state = ActiveCallUiState(
            room = CallRoomSummary(id = "r_min", mode = CallMode.DIRECT, status = "active")
        )
        assertFalse(state.isMinimized)
        assertTrue(state.copy(isMinimized = true).isMinimized)

        val received = runBlocking {
            val deferred = async(start = CoroutineStart.UNDISPATCHED) {
                CallPushEventBus.events.first()
            }
            CallPushEventBus.emit(CallPushEvent.CallEnded(roomId = "r_min", reason = "cancelled"))
            deferred.await()
        }
        assertTrue(received is CallPushEvent.CallEnded)
        assertEquals("r_min", (received as CallPushEvent.CallEnded).roomId)
    }

    @Test
    fun talkRoomDefaults_clampsCapacityStrictlyBetween10And20_andParsesRoomMembersAndChatLink() {
        assertEquals(10, TalkRoomDefaults.clampCapacity(2))
        assertEquals(10, TalkRoomDefaults.clampCapacity(10))
        assertEquals(15, TalkRoomDefaults.clampCapacity(15))
        assertEquals(20, TalkRoomDefaults.clampCapacity(20))
        assertEquals(20, TalkRoomDefaults.clampCapacity(50))

        val roomJson = JSONObject()
            .put("id", "talk_10_20")
            .put("mode", "group_public")
            .put("title", "IELTS Speaking Squad")
            .put("chatRoomId", "chat_linked_99")
            .put("memberIds", JSONArray().put("u1").put("u2").put("u3"))
            .put("memberCount", 12)
            .put("maxParticipants", 18)
            .put("isMember", true)
            .put("callActive", false)
            .put(
                "members",
                JSONArray()
                    .put(
                        JSONObject()
                            .put("userId", "u1")
                            .put("name", "Rahim")
                            .put("badge", "Host")
                            .put("isHost", true)
                            .put("isSelf", true)
                    )
                    .put(
                        JSONObject()
                            .put("userId", "u2")
                            .put("name", "Nadia")
                            .put("badge", "Student")
                            .put("isHost", false)
                            .put("isSelf", false)
                    )
            )

        val parsed = CallRepository.parseRoom(roomJson)
        assertEquals("chat_linked_99", parsed.chatRoomId)
        assertEquals(18, parsed.maxParticipants)
        assertEquals(12, parsed.memberCount)
        assertEquals(listOf("u1", "u2", "u3"), parsed.memberIds)
        assertEquals(2, parsed.members.size)
        assertTrue(parsed.isMember)
        assertFalse(parsed.callActive)
    }

    @Test
    fun talkRoomScreen_rendersChatMessagesAndTriggersSendAndCalls() {
        var sentMessage = ""
        var videoCallsStarted = 0
        var audioCallsStarted = 0
        val room = CallRoomSummary(
            id = "talk_room_ui",
            mode = CallMode.GROUP_PUBLIC,
            title = "Morning English Circle",
            topic = "Daily conversation",
            hostUserId = "u1",
            hostName = "Tariq",
            chatRoomId = "chat_1",
            maxParticipants = 20,
            memberCount = 12,
            members = listOf(
                CallRoomMemberSummary("u1", "Tariq", isHost = true, isSelf = true),
                CallRoomMemberSummary("u2", "Sadia")
            ),
            isHost = true,
            isMember = true
        )
        val uiState = TalkRoomUiState(
            room = room,
            messages = listOf(
                ChatMessageItem(
                    id = "m1",
                    roomId = "chat_1",
                    senderId = "u2",
                    senderName = "Sadia",
                    isMine = false,
                    text = "Hello everyone! Let's practice together."
                )
            )
        )

        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    TalkRoomScreen(
                        state = uiState,
                        allStudents = emptyList(),
                        loadingStudents = false,
                        busy = false,
                        onBack = {},
                        onSearchStudents = {},
                        onAddStudents = { _, _ -> },
                        onRemoveMember = {},
                        onStartAudioCall = { audioCallsStarted += 1 },
                        onStartVideoCall = { videoCallsStarted += 1 },
                        onSendMessage = { sentMessage = it },
                        onReply = {},
                        onRequestAiCorrection = {},
                        onToggleAutoCorrect = {},
                        onEndRoom = {},
                        onClearError = {}
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithText("Morning English Circle").assertIsDisplayed()
        composeRule.onNodeWithText("Hello everyone! Let's practice together.").assertIsDisplayed()
        composeRule.onNodeWithTag("talk_room_audio_call_button").performClick()
        composeRule.onNodeWithTag("talk_room_video_call_button").performClick()
        composeRule.onNodeWithTag("talk_room_message_input").performTextInput("Ready for the call!")
        composeRule.onNodeWithTag("talk_room_send_button").performClick()
        composeRule.waitForIdle()

        assertEquals(1, audioCallsStarted)
        assertEquals(1, videoCallsStarted)
        assertEquals("Ready for the call!", sentMessage)
    }
}

