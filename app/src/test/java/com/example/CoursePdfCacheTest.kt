package com.example

import com.example.data.local.CourseMediaFileCache
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class CoursePdfCacheTest {

    @Test
    fun hasPdfHeader_acceptsStandardPdfSignature() {
        val bytes = "%PDF-1.7\n1 0 obj\n".toByteArray(Charsets.ISO_8859_1)
        assertTrue(CourseMediaFileCache.hasPdfHeader(bytes))
    }

    @Test
    fun hasPdfHeader_acceptsLeadingWhitespaceBeforeSignature() {
        val bytes = "\r\n  %PDF-1.4\n...".toByteArray(Charsets.ISO_8859_1)
        assertTrue(CourseMediaFileCache.hasPdfHeader(bytes))
    }

    @Test
    fun hasPdfHeader_rejectsHtmlErrorAndEmptyPayloads() {
        assertFalse(CourseMediaFileCache.hasPdfHeader(ByteArray(0)))
        assertFalse(CourseMediaFileCache.hasPdfHeader("401".toByteArray()))
        assertFalse(
            CourseMediaFileCache.hasPdfHeader(
                "<!DOCTYPE html><html><body>401 Unauthorized</body></html>".toByteArray()
            )
        )
    }
}
