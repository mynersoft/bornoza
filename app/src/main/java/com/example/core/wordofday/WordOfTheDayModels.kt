package com.example.core.wordofday

import androidx.compose.runtime.Immutable
import org.json.JSONObject
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import kotlin.math.abs

enum class WordOfTheDaySlot(
    val id: String,
    val label: String,
    val defaultHour: Int,
    val defaultMinute: Int,
    val requestCode: Int
) {
    MORNING("morning", "Morning Word of the Day", 8, 0, 4308),
    LUNCH("lunch", "Lunchtime Word of the Day", 13, 0, 4309),
    EVENING("evening", "Evening Word of the Day", 19, 0, 4310);

    companion object {
        fun fromId(raw: String?): WordOfTheDaySlot =
            entries.firstOrNull { it.id.equals(raw?.trim(), ignoreCase = true) } ?: MORNING
    }
}

@Immutable
data class WordOfTheDayScheduleConfig(
    val enabled: Boolean = true,
    val morningTime: String = "08:00",
    val lunchTime: String = "13:00",
    val eveningTime: String = "19:00",
    val timezone: String = "Asia/Dhaka"
) {
    fun timeForSlot(slot: WordOfTheDaySlot): Pair<Int, Int> {
        val raw = when (slot) {
            WordOfTheDaySlot.MORNING -> morningTime
            WordOfTheDaySlot.LUNCH -> lunchTime
            WordOfTheDaySlot.EVENING -> eveningTime
        }
        return WordOfTheDayRules.parseHourMinute(raw, slot.defaultHour, slot.defaultMinute)
    }

    fun toJson(): JSONObject = JSONObject()
        .put("enabled", enabled)
        .put("morningTime", morningTime)
        .put("lunchTime", lunchTime)
        .put("eveningTime", eveningTime)
        .put("timezone", timezone)

    companion object {
        fun fromJson(obj: JSONObject?): WordOfTheDayScheduleConfig {
            if (obj == null) return WordOfTheDayScheduleConfig()
            return WordOfTheDayScheduleConfig(
                enabled = obj.optBoolean("enabled", true),
                morningTime = obj.optString("morningTime", "08:00").ifBlank { "08:00" },
                lunchTime = obj.optString("lunchTime", "13:00").ifBlank { "13:00" },
                eveningTime = obj.optString("eveningTime", "19:00").ifBlank { "19:00" },
                timezone = obj.optString("timezone", "Asia/Dhaka").ifBlank { "Asia/Dhaka" }
            )
        }
    }
}

@Immutable
data class WordOfTheDayEntry(
    val vocabularyId: String = "",
    val word: String,
    val meaning: String,
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val level: String = "A1",
    val exampleEn: String = "",
    val exampleBn: String = "",
    val dateKey: String = ""
) {
    fun normalizedKey(): String = word.trim().lowercase(Locale.US)

    fun toJson(): JSONObject = JSONObject()
        .put("id", vocabularyId)
        .put("word", word)
        .put("meaning", meaning)
        .put("pronunciation", pronunciation)
        .put("partOfSpeech", partOfSpeech)
        .put("level", level)
        .put("exampleEn", exampleEn)
        .put("exampleBn", exampleBn)
        .put("date", dateKey)

    companion object {
        fun fromJson(obj: JSONObject?): WordOfTheDayEntry? {
            if (obj == null) return null
            val word = obj.optString("word").trim()
            val meaning = obj.optString("meaning").trim()
            if (word.isBlank() || meaning.isBlank()) return null
            val examplesArr = obj.optJSONArray("examples")
            val firstEx = examplesArr?.optJSONObject(0)
            val exEn = obj.optString("exampleEn").trim()
                .ifBlank { firstEx?.optString("en")?.trim().orEmpty() }
            val exBn = obj.optString("exampleBn").trim()
                .ifBlank { firstEx?.optString("bn")?.trim().orEmpty() }
            return WordOfTheDayEntry(
                vocabularyId = obj.optString("id").trim(),
                word = word,
                meaning = meaning,
                pronunciation = obj.optString("pronunciation").trim(),
                partOfSpeech = obj.optString("partOfSpeech").trim(),
                level = obj.optString("level", "A1").trim().ifBlank { "A1" },
                exampleEn = exEn,
                exampleBn = exBn,
                dateKey = obj.optString("date").trim()
            )
        }
    }
}

object WordOfTheDayRules {
    const val DEFAULT_MORNING_HOUR = 8
    const val DEFAULT_MORNING_MINUTE = 0

    fun formatDateKey(millis: Long): String {
        val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US)
        return formatter.format(Date(millis))
    }

    fun nextMorningTriggerMillis(
        nowMillis: Long,
        hour: Int = DEFAULT_MORNING_HOUR,
        minute: Int = DEFAULT_MORNING_MINUTE
    ): Long {
        val clampedHour = hour.coerceIn(0, 23)
        val clampedMinute = minute.coerceIn(0, 59)
        val cal = Calendar.getInstance().apply {
            timeInMillis = nowMillis
            set(Calendar.HOUR_OF_DAY, clampedHour)
            set(Calendar.MINUTE, clampedMinute)
            set(Calendar.SECOND, 0)
            set(Calendar.MILLISECOND, 0)
            if (timeInMillis <= nowMillis) {
                add(Calendar.DAY_OF_YEAR, 1)
            }
        }
        return cal.timeInMillis
    }

    fun shouldNotifyForDate(lastNotifiedDate: String?, todayDateKey: String): Boolean {
        return lastNotifiedDate != todayDateKey
    }

    fun shouldNotifyForSlot(
        lastNotifiedSlotKey: String?,
        todayDateKey: String,
        slot: WordOfTheDaySlot
    ): Boolean = lastNotifiedSlotKey != "${todayDateKey}:${slot.id}"

    fun parseHourMinute(raw: String?, fallbackHour: Int, fallbackMinute: Int): Pair<Int, Int> {
        val parts = raw?.trim()?.split(":")
        if (parts == null || parts.size != 2) return fallbackHour to fallbackMinute
        val h = parts[0].toIntOrNull()?.takeIf { it in 0..23 } ?: fallbackHour
        val m = parts[1].toIntOrNull()?.takeIf { it in 0..59 } ?: fallbackMinute
        return h to m
    }

    fun pickNextUnshownWord(
        candidates: List<WordOfTheDayEntry>,
        shownKeys: Set<String>,
        seedDateKey: String
    ): WordOfTheDayEntry? {
        val valid = candidates.filter { it.word.isNotBlank() && it.meaning.isNotBlank() }
        if (valid.isEmpty()) return null

        val unshownExactDate = valid.firstOrNull {
            it.dateKey == seedDateKey && !shownKeys.contains(it.normalizedKey())
        }
        if (unshownExactDate != null) return unshownExactDate

        val firstUnshown = valid.firstOrNull { !shownKeys.contains(it.normalizedKey()) }
        if (firstUnshown != null) return firstUnshown

        val idx = abs(seedDateKey.hashCode()) % valid.size
        return valid[idx]
    }

    fun formatNotificationTitle(entry: WordOfTheDayEntry): String =
        "Word of the Day: ${entry.word}"

    fun formatNotificationTitleForSlot(
        entry: WordOfTheDayEntry,
        slot: WordOfTheDaySlot
    ): String = "${slot.label}: ${entry.word}"

    fun formatNotificationSummary(entry: WordOfTheDayEntry): String {
        val ex = entry.exampleEn.trim()
        return if (ex.isNotBlank()) {
            "${entry.meaning} — \"$ex\""
        } else {
            entry.meaning
        }
    }

    fun formatNotificationBigText(entry: WordOfTheDayEntry): String = buildString {
        append("Meaning: ").append(entry.meaning)
        val meta = listOfNotNull(
            entry.pronunciation.takeIf { it.isNotBlank() },
            entry.partOfSpeech.takeIf { it.isNotBlank() }
        )
        if (meta.isNotEmpty()) {
            append("\n").append(meta.joinToString(" • "))
        }
        if (entry.exampleEn.isNotBlank()) {
            append("\nExample: \"").append(entry.exampleEn).append("\"")
        }
        if (entry.exampleBn.isNotBlank()) {
            append("\n(").append(entry.exampleBn).append(")")
        }
    }
}
