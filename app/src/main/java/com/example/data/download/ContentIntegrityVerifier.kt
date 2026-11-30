package com.example.data.download

import java.io.File
import java.security.MessageDigest
import javax.inject.Inject
import javax.inject.Singleton

data class IntegrityCheckResult(
    val isValid: Boolean,
    val actualSha256: String = "",
    val actualSizeBytes: Long = 0L,
    val failureReason: String? = null
)

@Singleton
class ContentIntegrityVerifier @Inject constructor() {

    fun verify(
        file: File,
        mediaType: String,
        expectedSha256: String = "",
        expectedSizeBytes: Long = 0L
    ): IntegrityCheckResult {
        if (!file.exists() || !file.isFile) {
            return IntegrityCheckResult(
                isValid = false,
                failureReason = "Downloaded file is missing."
            )
        }
        val size = file.length()
        if (size <= 0L) {
            return IntegrityCheckResult(
                isValid = false,
                actualSizeBytes = 0L,
                failureReason = "Downloaded file is empty."
            )
        }
        if (expectedSizeBytes > 0L && size != expectedSizeBytes) {
            return IntegrityCheckResult(
                isValid = false,
                actualSizeBytes = size,
                failureReason = "Incomplete download ($size / $expectedSizeBytes bytes)."
            )
        }

        val head = readHeadBytes(file, 1024)
        if (looksLikeHtmlErrorPage(head)) {
            return IntegrityCheckResult(
                isValid = false,
                actualSizeBytes = size,
                failureReason = "Server returned an HTML error page instead of media content."
            )
        }

        if (!matchesMagicBytes(head, mediaType)) {
            return IntegrityCheckResult(
                isValid = false,
                actualSizeBytes = size,
                failureReason = "Downloaded ${mediaType.lowercase()} file failed format validation."
            )
        }

        val sha256 = computeSha256(file)
        if (expectedSha256.isNotBlank() && !sha256.equals(expectedSha256.trim(), ignoreCase = true)) {
            return IntegrityCheckResult(
                isValid = false,
                actualSha256 = sha256,
                actualSizeBytes = size,
                failureReason = "Checksum mismatch for downloaded content."
            )
        }

        return IntegrityCheckResult(
            isValid = true,
            actualSha256 = sha256,
            actualSizeBytes = size
        )
    }

    fun computeSha256(file: File): String {
        val digest = MessageDigest.getInstance("SHA-256")
        val buffer = ByteArray(8192)
        file.inputStream().use { input ->
            var read: Int
            while (input.read(buffer).also { read = it } != -1) {
                digest.update(buffer, 0, read)
            }
        }
        return digest.digest().joinToString("") { "%02x".format(it) }
    }

    private fun readHeadBytes(file: File, maxBytes: Int): ByteArray {
        val buf = ByteArray(maxBytes)
        val count = file.inputStream().use { it.read(buf) }
        return if (count <= 0) ByteArray(0) else buf.copyOf(count)
    }

    private fun looksLikeHtmlErrorPage(head: ByteArray): Boolean {
        if (head.isEmpty()) return false
        val text = String(head, Charsets.ISO_8859_1).trimStart().lowercase()
        return text.startsWith("<!doctype html") ||
            text.startsWith("<html") ||
            text.startsWith("<head")
    }

    private fun matchesMagicBytes(head: ByteArray, mediaType: String): Boolean {
        val kind = mediaType.trim().lowercase()
        if (kind.isBlank() || kind == "bundle" || kind == "other") return true
        if (head.size < 3) return false

        return when (kind) {
            "pdf" -> String(head, Charsets.ISO_8859_1).contains("%PDF-")
            "image" -> isImageHeader(head)
            "audio" -> isAudioHeader(head)
            "video" -> isVideoHeader(head)
            else -> true
        }
    }

    private fun isImageHeader(b: ByteArray): Boolean {
        // JPEG
        if (b.size >= 3 && b[0] == 0xFF.toByte() && b[1] == 0xD8.toByte() && b[2] == 0xFF.toByte()) return true
        // PNG
        if (b.size >= 4 && b[0] == 0x89.toByte() && b[1] == 0x50.toByte() && b[2] == 0x4E.toByte() && b[3] == 0x47.toByte()) return true
        // GIF
        if (b.size >= 4 && String(b, 0, 4, Charsets.ISO_8859_1) == "GIF8") return true
        // WebP (RIFF....WEBP)
        if (b.size >= 12 &&
            String(b, 0, 4, Charsets.ISO_8859_1) == "RIFF" &&
            String(b, 8, 4, Charsets.ISO_8859_1) == "WEBP"
        ) return true
        // BMP
        if (b.size >= 2 && b[0] == 'B'.code.toByte() && b[1] == 'M'.code.toByte()) return true
        // SVG
        val text = String(b, Charsets.ISO_8859_1).trimStart().lowercase()
        return text.startsWith("<svg") || (text.startsWith("<?xml") && text.contains("<svg"))
    }

    private fun isAudioHeader(b: ByteArray): Boolean {
        if (b.size >= 3 && String(b, 0, 3, Charsets.ISO_8859_1) == "ID3") return true
        if (b.size >= 4 && String(b, 0, 4, Charsets.ISO_8859_1) == "OggS") return true
        if (b.size >= 4 && String(b, 0, 4, Charsets.ISO_8859_1) == "RIFF") return true
        if (b.size >= 4 && String(b, 0, 4, Charsets.ISO_8859_1) == "fLaC") return true
        if (b.size >= 8 && String(b, 4, 4, Charsets.ISO_8859_1) == "ftyp") return true
        // MP3 / AAC ADTS frame sync
        if (b.size >= 2 && b[0] == 0xFF.toByte() && (b[1].toInt() and 0xE0) == 0xE0) return true
        return false
    }

    private fun isVideoHeader(b: ByteArray): Boolean {
        if (b.size >= 8 && String(b, 4, 4, Charsets.ISO_8859_1) == "ftyp") return true
        // WebM / Matroska
        if (b.size >= 4 && b[0] == 0x1A.toByte() && b[1] == 0x45.toByte() && b[2] == 0xDF.toByte() && b[3] == 0xA3.toByte()) return true
        // AVI
        if (b.size >= 4 && String(b, 0, 4, Charsets.ISO_8859_1) == "RIFF") return true
        // FLV
        if (b.size >= 3 && String(b, 0, 3, Charsets.ISO_8859_1) == "FLV") return true
        return false
    }
}
