package com.example.feature.listening

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class YouTubeUrlParserTest {

    private val sampleId = "dQw4w9WgXcQ"

    @Test
    fun extractsVideoIdFromStandardFormats() {
        val inputs = listOf(
            sampleId,
            "https://www.youtube.com/watch?v=$sampleId",
            "https://youtube.com/watch?v=$sampleId&t=42s",
            "https://m.youtube.com/watch?list=PL123&v=$sampleId",
            "https://music.youtube.com/watch?v=$sampleId",
            "https://youtu.be/$sampleId?si=abc123",
            "https://www.youtube.com/shorts/$sampleId",
            "https://www.youtube.com/embed/$sampleId?rel=0",
            "https://www.youtube-nocookie.com/embed/$sampleId",
            "https://www.youtube.com/live/$sampleId?feature=share",
            "https://www.youtube.com/v/$sampleId",
            "  https://youtu.be/$sampleId  ",
            "http://youtu.be/$sampleId"
        )
        for (input in inputs) {
            assertEquals("Failed for $input", sampleId, YouTubeUrlParser.extractVideoId(input))
        }
    }

    @Test
    fun acceptsIdsWithHyphensAndUnderscores() {
        val id = "aB3_dE6-gH9"
        assertTrue(YouTubeUrlParser.isValidVideoId(id))
        assertEquals(id, YouTubeUrlParser.extractVideoId("https://youtu.be/$id"))
    }

    @Test
    fun rejectsUnsafeSchemesNonYoutubeHostsAndMalformedInputs() {
        val invalid = listOf(
            null,
            "",
            "   ",
            "short",
            "toolongvideoid123",
            "javascript:alert(1)",
            "data:text/html,<script>alert(1)</script>",
            "file:///etc/passwd",
            "intent://youtu.be/$sampleId#Intent;end",
            "https://evil-youtube.com/watch?v=$sampleId",
            "https://youtube.com.evil.com/watch?v=$sampleId",
            "https://vimeo.com/123456789",
            "https://www.youtube.com/watch?v=bad",
            "https://www.youtube.com/watch",
            "https://www.youtube.com/channel/UC123456789",
            "https://user@www.youtube.com/watch?v=$sampleId",
            "https://youtu.be/../../etc/passwd",
            "https://www.youtube.com/embed/<script>123"
        )
        for (input in invalid) {
            assertNull("Should reject $input", YouTubeUrlParser.extractVideoId(input))
        }
    }

    @Test
    fun buildsCanonicalUrlsOnlyForValidIds() {
        assertEquals(
            "https://www.youtube-nocookie.com/embed/$sampleId?rel=0&modestbranding=1&playsinline=1",
            YouTubeUrlParser.embedUrl(sampleId)
        )
        assertEquals(
            "https://www.youtube.com/watch?v=$sampleId",
            YouTubeUrlParser.watchUrl(sampleId)
        )
        assertEquals(
            "https://i.ytimg.com/vi/$sampleId/hqdefault.jpg",
            YouTubeUrlParser.thumbnailUrl(sampleId)
        )
        assertEquals("", YouTubeUrlParser.embedUrl("bad"))
        assertEquals("", YouTubeUrlParser.watchUrl("bad"))
        assertEquals("", YouTubeUrlParser.thumbnailUrl("bad"))
    }

    @Test
    fun allowlistsOnlyHttpsEmbedAndWatchUrls() {
        assertTrue(YouTubeUrlParser.isAllowedEmbedUrl(YouTubeUrlParser.embedUrl(sampleId)))
        assertTrue(YouTubeUrlParser.isAllowedEmbedUrl("https://www.youtube.com/embed/$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedEmbedUrl("http://www.youtube-nocookie.com/embed/$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedEmbedUrl("https://www.youtube.com/watch?v=$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedEmbedUrl("https://www.youtube.com/embed/$sampleId/extra"))
        assertFalse(YouTubeUrlParser.isAllowedEmbedUrl("https://evil.com/embed/$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedEmbedUrl("javascript:alert(1)"))

        assertTrue(YouTubeUrlParser.isAllowedWatchUrl(YouTubeUrlParser.watchUrl(sampleId)))
        assertTrue(YouTubeUrlParser.isAllowedWatchUrl("https://youtu.be/$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedWatchUrl("http://www.youtube.com/watch?v=$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedWatchUrl("https://evil.com/watch?v=$sampleId"))
        assertFalse(YouTubeUrlParser.isAllowedWatchUrl("https://user@youtu.be/$sampleId"))
    }
}
