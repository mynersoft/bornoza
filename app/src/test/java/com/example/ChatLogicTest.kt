package com.example

import com.example.domain.model.ChatMessageItem
import com.example.feature.chat.displayTextForViewer
import com.example.feature.chat.formatDateDivider
import com.example.feature.chat.formatMessageTime
import com.example.core.common.IsoTimeCompat
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.time.Instant

class ChatLogicTest {

    @Test
    fun `formatDateDivider returns Today for current instant and formats past dates`() {
        val nowIso = Instant.now().toString()
        assertEquals("Today", formatDateDivider(nowIso))
        assertEquals("", formatMessageTime(""))
        assertTrue(formatMessageTime(nowIso).isNotBlank())
        assertEquals("Today", IsoTimeCompat.formatDateDivider("2026-12-01T12:00:00Z", IsoTimeCompat.parseIsoEpochMillisOrNull("2026-12-01T15:00:00.123456Z")!!))
        assertNotNull(IsoTimeCompat.parseIsoEpochMillisOrNull("2026-12-01T12:00:00.123456Z"))
        assertNotNull(IsoTimeCompat.parseIsoEpochMillisOrNull("2026-12-01T12:00:00+06:00"))
        assertNull(IsoTimeCompat.parseIsoEpochMillisOrNull("not-a-date"))
    }

    @Test
    fun `displayTextForViewer returns message text for incoming and outgoing messages`() {
        val incomingFromPeer = ChatMessageItem(
            id = "m1",
            roomId = "r1",
            senderId = "u2",
            senderName = "Peer",
            isMine = false,
            text = "I am planning to go to Dhaka"
        )
        val outgoingFromMe = incomingFromPeer.copy(isMine = true)

        assertEquals("I am planning to go to Dhaka", incomingFromPeer.displayTextForViewer())
        assertEquals("I am planning to go to Dhaka", outgoingFromMe.displayTextForViewer())
    }
}
