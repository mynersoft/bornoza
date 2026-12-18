package com.example

import com.example.domain.model.CefrLevelProgressItem
import com.example.domain.model.ModuleLevelProgressSummary
import com.example.feature.dashboard.formatConnectedTalkDuration
import com.example.feature.dashboard.formatTimesTalkedLabel
import com.example.feature.dashboard.normalizeCefrLevels
import com.example.feature.dashboard.resolveActiveCefrLevel
import com.example.feature.dashboard.shortSkillName
import org.junit.Assert.assertEquals
import org.junit.Test

class ProgressFormattingTest {

    @Test
    fun `formatConnectedTalkDuration formats zero, seconds, minutes, and hours cleanly`() {
        assertEquals("0 min", formatConnectedTalkDuration(0))
        assertEquals("0 min", formatConnectedTalkDuration(-5))
        assertEquals("1 sec", formatConnectedTalkDuration(1))
        assertEquals("45 sec", formatConnectedTalkDuration(45))
        assertEquals("1 min", formatConnectedTalkDuration(60))
        assertEquals("2 min", formatConnectedTalkDuration(125))
        assertEquals("1h", formatConnectedTalkDuration(3600))
        assertEquals("1h 15m", formatConnectedTalkDuration(4500))
    }

    @Test
    fun `formatTimesTalkedLabel handles singular and plural counts`() {
        assertEquals("times talked", formatTimesTalkedLabel(0))
        assertEquals("time talked", formatTimesTalkedLabel(1))
        assertEquals("times talked", formatTimesTalkedLabel(2))
    }

    @Test
    fun `shortSkillName returns concise labels for all four core skills`() {
        assertEquals("Vocabulary", shortSkillName("vocabulary"))
        assertEquals("Patterns", shortSkillName("patterns"))
        assertEquals("Reading", shortSkillName("reading"))
        assertEquals("Listening", shortSkillName("listening"))
    }

    @Test
    fun `normalizeCefrLevels fills all six CEFR levels and clamps percentages`() {
        val summary = ModuleLevelProgressSummary(
            moduleKey = "vocabulary",
            levels = listOf(
                CefrLevelProgressItem(level = "b1", total = 10, completed = 1, percent = 10),
                CefrLevelProgressItem(level = "A1", total = -2, completed = 0, percent = 140)
            )
        )
        val normalized = normalizeCefrLevels(summary)
        assertEquals(listOf("A1", "A2", "B1", "B2", "C1", "C2"), normalized.map { it.level })
        assertEquals(0, normalized[0].total)
        assertEquals(100, normalized[0].percent)
        assertEquals(10, normalized[2].percent)
        assertEquals(0, normalized[5].total)
    }

    @Test
    fun `resolveActiveCefrLevel honors explicit activeLevel, falls back to highest completed, then first non-empty`() {
        val explicit = ModuleLevelProgressSummary(
            moduleKey = "vocabulary",
            activeLevel = "A2",
            levels = listOf(
                CefrLevelProgressItem(level = "A1", total = 10, completed = 10, percent = 100),
                CefrLevelProgressItem(level = "A2", total = 10, completed = 1, percent = 10)
            )
        )
        assertEquals("A2", resolveActiveCefrLevel(explicit).level)
        assertEquals(10, resolveActiveCefrLevel(explicit).percent)

        val highestCompleted = ModuleLevelProgressSummary(
            moduleKey = "listening",
            activeLevel = "C2", // empty -> skip
            levels = listOf(
                CefrLevelProgressItem(level = "A1", total = 5, completed = 2, percent = 40),
                CefrLevelProgressItem(level = "B1", total = 5, completed = 1, percent = 20)
            )
        )
        assertEquals("B1", resolveActiveCefrLevel(highestCompleted).level)

        val firstNonEmpty = ModuleLevelProgressSummary(
            moduleKey = "patterns",
            activeLevel = "",
            levels = listOf(
                CefrLevelProgressItem(level = "B2", total = 8, completed = 0, percent = 0)
            )
        )
        assertEquals("B2", resolveActiveCefrLevel(firstNonEmpty).level)

        assertEquals("A1", resolveActiveCefrLevel(ModuleLevelProgressSummary()).level)
    }
}
