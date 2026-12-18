package com.example

import com.example.data.repository.PatternSummary
import com.example.data.repository.StudentDashboardRepository
import com.example.domain.model.StudentDashboardData
import com.example.domain.model.WeeklyActivityDay
import com.example.feature.dashboard.AppMainTab
import com.example.feature.pattern.PatternViewModel
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class StudentDashboardTest {

    @Test
    fun `bottom navigation exposes all 5 features in English`() {
        val labels = AppMainTab.entries.map { it.label }
        assertEquals(listOf("Home", "Vocab", "Patterns", "Chat", "Progress"), labels)
    }

    @Test
    fun `default student dashboard models have safe zeroed defaults`() {
        val data = StudentDashboardData()
        assertEquals("Free", data.user.planLabel)
        assertEquals(0, data.stats.streakDays)
        assertEquals(0, data.stats.speakingMinutes)
        assertEquals(0, data.stats.readingPassagesCompleted)
        assertEquals(0, data.stats.readingMinutes)
        assertEquals(0, data.readingReport.completedPassages)
        assertEquals(15, data.readingReport.dailyGoalMinutes)
        assertEquals(0, data.courseReport.overallPercent)
        assertTrue(data.weeklyActivity.isEmpty())
    }

    @Test
    fun `parseDashboardData filters out legacy speaking module from courseReport`() {
        val root = JSONObject().put(
            "courseReport",
            JSONObject()
                .put("overallPercent", 50)
                .put(
                    "modules",
                    JSONArray()
                        .put(JSONObject().put("key", "vocabulary").put("title", "Vocabulary").put("percent", 50).put("summary", "10 learned").put("route", "vocabulary"))
                        .put(JSONObject().put("key", "speaking").put("title", "AI Speaking").put("percent", 20).put("summary", "2 sessions").put("route", "speaking"))
                )
        )
        val parsed = StudentDashboardRepository.parseDashboardData(root)
        assertEquals(listOf("vocabulary"), parsed.courseReport.modules.map { it.key })
    }

    @Test
    fun `unified progress stats and recent activity defaults are safe`() {
        val data = StudentDashboardData()
        assertEquals(0, data.stats.videoCallSessions)
        assertEquals(0, data.stats.videoCallMinutes)
        assertEquals(0, data.stats.todayActiveMinutes)
        assertEquals(0, data.stats.todayGoalProgressPercent)
        assertTrue(data.recentActivities.isEmpty())

        val day = WeeklyActivityDay(
            date = "2026-11-28",
            dayNumber = "28",
            dayShort = "Sat",
            isToday = true,
            patternsActive = true,
            speakingActive = false,
            vocabularyActive = true,
            readingActive = true,
            practiceActive = false,
            videoCallActive = true
        )
        assertTrue(day.videoCallActive)
    }

    @Test
    fun `parseDashboardData parses CEFR levelProgress, designations, and badges accurately`() {
        val levelA1 = JSONObject()
            .put("level", "A1")
            .put("total", 20)
            .put("completed", 20)
            .put("mastered", 15)
            .put("percent", 100)
            .put("tier", "diamond")
            .put("tierLabel", "Diamond")
            .put("designation", "A1 Diamond")
            .put("nextTier", JSONObject.NULL)
            .put("nextTierLabel", JSONObject.NULL)
            .put("nextThresholdPercent", 100)

        val levelA2 = JSONObject()
            .put("level", "A2")
            .put("total", 10)
            .put("completed", 4)
            .put("mastered", 2)
            .put("percent", 40)
            .put("tier", "silver")
            .put("tierLabel", "Silver")
            .put("designation", "A2 Silver")
            .put("nextTier", "gold")
            .put("nextTierLabel", "Gold")
            .put("nextThresholdPercent", 65)

        val vocabMod = JSONObject()
            .put("moduleKey", "vocabulary")
            .put("title", "Vocabulary")
            .put("total", 30)
            .put("completed", 24)
            .put("mastered", 17)
            .put("percent", 80)
            .put("tier", "gold")
            .put("tierLabel", "Gold")
            .put("designation", "Gold Lexicon Explorer")
            .put("nextTierLabel", "Platinum")
            .put("nextThresholdPercent", 90)
            .put("levels", JSONArray().put(levelA1).put(levelA2))

        val levelProgressJson = JSONObject()
            .put(
                "overallRank",
                JSONObject()
                    .put("tier", "gold")
                    .put("tierLabel", "Gold")
                    .put("designation", "Gold Achiever")
                    .put("averagePercent", 72)
                    .put("nextTierLabel", "Platinum")
                    .put("nextThresholdPercent", 90)
                    .put("completedLevelsCount", 1)
            )
            .put("modules", JSONObject().put("vocabulary", vocabMod))
            .put(
                "earnedBadges",
                JSONArray().put(
                    JSONObject()
                        .put("key", "vocabulary_A1")
                        .put("module", "vocabulary")
                        .put("level", "A1")
                        .put("title", "Vocabulary A1 · Diamond")
                        .put("subtitle", "20/20 (100%)")
                        .put("tier", "diamond")
                        .put("tierLabel", "Diamond")
                        .put("percent", 100)
                )
            )

        val root = JSONObject().put("levelProgress", levelProgressJson)
        val parsed = StudentDashboardRepository.parseDashboardData(root)

        assertEquals("gold", parsed.levelProgress.overallRank.tier)
        assertEquals("Gold Achiever", parsed.levelProgress.overallRank.designation)
        assertEquals(72, parsed.levelProgress.overallRank.averagePercent)
        assertEquals("Platinum", parsed.levelProgress.overallRank.nextTier)
        assertEquals(90, parsed.levelProgress.overallRank.nextTierMinPercent)
        assertEquals(1, parsed.levelProgress.overallRank.completedLevelsCount)

        assertEquals(30, parsed.levelProgress.vocabulary.totalItems)
        assertEquals(24, parsed.levelProgress.vocabulary.completedItems)
        assertEquals(17, parsed.levelProgress.vocabulary.masteredItems)
        assertEquals(80, parsed.levelProgress.vocabulary.overallPercent)
        assertEquals("Gold Lexicon Explorer", parsed.levelProgress.vocabulary.designation)
        assertEquals(2, parsed.levelProgress.vocabulary.levels.size)
        assertEquals("A1 Diamond", parsed.levelProgress.vocabulary.levels[0].designation)
        assertEquals("A2 Silver", parsed.levelProgress.vocabulary.levels[1].designation)

        assertEquals(1, parsed.levelProgress.earnedBadges.size)
        assertEquals("Vocabulary A1 · Diamond", parsed.levelProgress.earnedBadges[0].designation)
    }

    @Test
    fun `parseDashboardData parses listening progress, listeningActive, activeLevel, and videoCallSeconds`() {
        val listeningMod = JSONObject()
            .put("moduleKey", "listening")
            .put("title", "Listening")
            .put("total", 10)
            .put("completed", 3)
            .put("percent", 30)
            .put("activeLevel", "A2")
            .put(
                "levels",
                JSONArray()
                    .put(JSONObject().put("level", "A1").put("total", 5).put("completed", 1).put("percent", 20))
                    .put(JSONObject().put("level", "A2").put("total", 5).put("completed", 2).put("percent", 40))
            )

        val root = JSONObject()
            .put(
                "stats",
                JSONObject()
                    .put("videoCallSessions", 2)
                    .put("videoCallMinutes", 3)
                    .put("videoCallSeconds", 195)
                    .put("listeningCompleted", 3)
                    .put("listeningTotal", 10)
            )
            .put(
                "weeklyActivity",
                JSONArray().put(
                    JSONObject()
                        .put("date", "2026-12-11")
                        .put("dayNumber", "11")
                        .put("dayShort", "Fri")
                        .put("isToday", true)
                        .put("listeningActive", true)
                )
            )
            .put(
                "levelProgress",
                JSONObject().put("modules", JSONObject().put("listening", listeningMod))
            )

        val parsed = StudentDashboardRepository.parseDashboardData(root)
        assertEquals(2, parsed.stats.videoCallSessions)
        assertEquals(3, parsed.stats.videoCallMinutes)
        assertEquals(195, parsed.stats.videoCallSeconds)
        assertEquals(3, parsed.stats.listeningCompleted)
        assertEquals(10, parsed.stats.listeningTotal)
        assertTrue(parsed.weeklyActivity.first().listeningActive)
        assertEquals("A2", parsed.levelProgress.listening.activeLevel)
        assertEquals(30, parsed.levelProgress.listening.overallPercent)
        assertEquals(2, parsed.levelProgress.listening.levels.size)
    }

    @Test
    fun `pattern activePatternSequence filters by both category and CEFR level`() {
        val sample = listOf(
            PatternSummary("1", "P1", "M1", "Daily", false, 1, 2, level = "A1"),
            PatternSummary("2", "P2", "M2", "Daily", false, 2, 2, level = "B1"),
            PatternSummary("3", "P3", "M3", "Travel", false, 3, 2, level = "B1")
        )
        val byLevel = PatternViewModel.activePatternSequence(sample, "All", "B1")
        assertEquals(listOf("2", "3"), byLevel.map { it.id })
        val byBoth = PatternViewModel.activePatternSequence(sample, "Daily", "B1")
        assertEquals(listOf("2"), byBoth.map { it.id })
    }
}
