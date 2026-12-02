package com.example.core.common

import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

/**
 * API 24+ compatible ISO-8601 timestamp helpers (avoids java.time.* NewApi crashes on Android 7.0/7.1).
 */
object IsoTimeCompat {
    private val FRACTIONAL_SECONDS_REGEX = Regex("""(\.\d+)([Zz]|[+-]\d{2}:?\d{2})$""")
    private val OFFSET_COLON_REGEX = Regex("""([+-]\d{2}):(\d{2})$""")

    fun nowIsoUtc(nowMillis: Long = System.currentTimeMillis()): String {
        val formatter = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss.SSS'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        return formatter.format(Date(nowMillis))
    }

    fun parseIsoEpochMillisOrNull(iso: String?): Long? {
        val trimmed = iso?.trim().orEmpty()
        if (trimmed.isBlank()) return null

        var normalized = FRACTIONAL_SECONDS_REGEX.replace(trimmed) { match ->
            val frac = match.groupValues[1].drop(1) // digits after '.'
            val millis = frac.padEnd(3, '0').take(3)
            ".$millis${match.groupValues[2]}"
        }
        if (normalized.endsWith("Z") || normalized.endsWith("z")) {
            normalized = normalized.dropLast(1) + "+0000"
        } else {
            normalized = OFFSET_COLON_REGEX.replace(normalized) { m ->
                "${m.groupValues[1]}${m.groupValues[2]}"
            }
        }

        val patterns = listOf(
            "yyyy-MM-dd'T'HH:mm:ss.SSSZ",
            "yyyy-MM-dd'T'HH:mm:ssZ",
            "yyyy-MM-dd'T'HH:mm:ss.SSS",
            "yyyy-MM-dd'T'HH:mm:ss",
            "yyyy-MM-dd"
        )
        for (pattern in patterns) {
            val sdf = SimpleDateFormat(pattern, Locale.US).apply {
                isLenient = false
                if (!pattern.endsWith("Z")) {
                    timeZone = TimeZone.getTimeZone("UTC")
                }
            }
            val parsed = runCatching { sdf.parse(normalized) }.getOrNull()
            if (parsed != null) return parsed.time
        }
        return null
    }

    fun formatLocalTime(iso: String): String {
        val millis = parseIsoEpochMillisOrNull(iso) ?: return ""
        val formatter = SimpleDateFormat("h:mm a", Locale.US).apply {
            timeZone = TimeZone.getDefault()
        }
        return formatter.format(Date(millis))
    }

    fun formatDateDivider(iso: String, nowMillis: Long = System.currentTimeMillis()): String {
        val millis = parseIsoEpochMillisOrNull(iso) ?: return "Today"
        val targetCal = Calendar.getInstance().apply { timeInMillis = millis }
        val todayCal = Calendar.getInstance().apply { timeInMillis = nowMillis }
        if (isSameDay(targetCal, todayCal)) return "Today"

        val yesterdayCal = (todayCal.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, -1) }
        if (isSameDay(targetCal, yesterdayCal)) return "Yesterday"

        val formatter = SimpleDateFormat("MMM d, yyyy", Locale.US).apply {
            timeZone = TimeZone.getDefault()
        }
        return formatter.format(Date(millis))
    }

    private fun isSameDay(a: Calendar, b: Calendar): Boolean {
        return a.get(Calendar.ERA) == b.get(Calendar.ERA) &&
            a.get(Calendar.YEAR) == b.get(Calendar.YEAR) &&
            a.get(Calendar.DAY_OF_YEAR) == b.get(Calendar.DAY_OF_YEAR)
    }
}
