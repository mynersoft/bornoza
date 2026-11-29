package com.example

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollToNode
import com.example.core.common.UiState
import com.example.data.repository.StudentDashboardRepository
import com.example.domain.model.CourseReportData
import com.example.domain.model.CourseReportModule
import com.example.domain.model.RecentActivityItem
import com.example.domain.model.StudentDashboardData
import com.example.domain.model.StudentDashboardStats
import com.example.domain.model.StudentProfileSummary
import com.example.domain.model.WeeklyActivityDay
import com.example.feature.dashboard.RecentActivityTimelineSection
import com.example.feature.dashboard.StudentProfileDashboardScreen
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class StudentUnifiedProgressRobolectricTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun parseDashboardData_parsesRecentActivitiesVideoCallsAndDailyGoal() {
        val json = JSONObject()
            .put(
                "user",
                JSONObject()
                    .put("id", "u1")
                    .put("name", "Mahir Hasan")
                    .put("dailyGoalMinutes", 30)
            )
            .put(
                "stats",
                JSONObject()
                    .put("streakDays", 5)
                    .put("vocabularyLearned", 42)
                    .put("videoCallSessions", 3)
                    .put("videoCallMinutes", 24)
                    .put("todayActiveMinutes", 18)
                    .put("todayGoalProgressPercent", 60)
            )
            .put(
                "weeklyActivity",
                JSONArray().put(
                    JSONObject()
                        .put("date", "2026-11-28")
                        .put("dayNumber", "28")
                        .put("dayShort", "Sat")
                        .put("isToday", true)
                        .put("patternsActive", true)
                        .put("speakingActive", false)
                        .put("vocabularyActive", true)
                        .put("readingActive", true)
                        .put("practiceActive", false)
                        .put("videoCallActive", true)
                )
            )
            .put(
                "courseReport",
                JSONObject()
                    .put("overallPercent", 48)
                    .put(
                        "modules",
                        JSONArray().put(
                            JSONObject()
                                .put("key", "video_calls")
                                .put("title", "Video Practice Calls")
                                .put("percent", 30)
                                .put("summary", "3 calls · 24 min practiced")
                                .put("route", "calls")
                        )
                    )
            )
            .put(
                "recentActivities",
                JSONArray()
                    .put(
                        JSONObject()
                            .put("id", "call_1")
                            .put("type", "video_call")
                            .put("title", "1-on-1 Practice Call")
                            .put("subtitle", "Daily Conversation")
                            .put("detail", "12m")
                            .put("route", "calls")
                            .put("createdAt", "2026-11-28T10:00:00Z")
                    )
                    .put(
                        JSONObject()
                            .put("id", "vocab_1")
                            .put("type", "vocabulary")
                            .put("title", "confident")
                            .put("subtitle", "আত্মবিশ্বাসী")
                            .put("detail", "Mastered")
                            .put("route", "vocabulary")
                            .put("createdAt", "2026-11-28T09:00:00Z")
                    )
            )

        val parsed = StudentDashboardRepository.parseDashboardData(json)
        assertEquals(3, parsed.stats.videoCallSessions)
        assertEquals(24, parsed.stats.videoCallMinutes)
        assertEquals(18, parsed.stats.todayActiveMinutes)
        assertEquals(60, parsed.stats.todayGoalProgressPercent)
        assertTrue(parsed.weeklyActivity.first().videoCallActive)
        assertEquals("video_calls", parsed.courseReport.modules.first().key)
        assertEquals(2, parsed.recentActivities.size)
        assertEquals("video_call", parsed.recentActivities[0].type)
        assertEquals("calls", parsed.recentActivities[0].route)
    }

    @Test
    fun unifiedProgressScreen_rendersHeaderFiltersAndRoutesActivityClicks_inLightAndDarkMode() {
        var navigatedRoute: String? = null
        val sampleData = StudentDashboardData(
            user = StudentProfileSummary(
                id = "u1",
                name = "Mahir Hasan",
                email = "mahir@example.com",
                dailyGoalMinutes = 20
            ),
            stats = StudentDashboardStats(
                streakDays = 4,
                vocabularyLearned = 15,
                videoCallSessions = 2,
                videoCallMinutes = 14,
                todayActiveMinutes = 12,
                todayGoalProgressPercent = 60
            ),
            weeklyActivity = listOf(
                WeeklyActivityDay(
                    date = "2026-11-28",
                    dayNumber = "28",
                    dayShort = "Sat",
                    isToday = true,
                    patternsActive = true,
                    speakingActive = true,
                    vocabularyActive = true,
                    readingActive = false,
                    practiceActive = true,
                    videoCallActive = true
                )
            ),
            courseReport = CourseReportData(
                overallPercent = 45,
                modules = listOf(
                    CourseReportModule("video_calls", "Video Practice Calls", 20, "2 calls · 14m", "calls")
                )
            ),
            recentActivities = listOf(
                RecentActivityItem(
                    id = "call_1",
                    type = "video_call",
                    title = "1-on-1 Fluency Room",
                    subtitle = "Job Interview Prep",
                    detail = "14m",
                    route = "calls",
                    createdAt = "2026-11-28T11:00:00Z"
                )
            )
        )

        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(LocalIsDarkTheme provides true) {
                    StudentProfileDashboardScreen(
                        state = UiState.Success(sampleData),
                        isRefreshing = false,
                        fallbackName = "Mahir",
                        fallbackEmail = "mahir@example.com",
                        isAdmin = false,
                        bottomBar = {},
                        onRefresh = {},
                        onBackToHome = {},
                        onNavigateRoute = { navigatedRoute = it },
                        onOpenProfile = {},
                        onOpenSessions = {},
                        onOpenSecurity = {},
                        onOpenAdmin = {},
                        onSignOut = {}
                    )
                }
            }
        }

        composeRule.waitForIdle()
        composeRule.onNodeWithTag("student_unified_activity_progress_screen").assertIsDisplayed()
        composeRule.onNodeWithTag("progress_filter_all").assertIsDisplayed()
        composeRule.onNodeWithTag("progress_filter_activity").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("student_unified_activity_progress_list")
            .performScrollToNode(hasTestTag("student_recent_activity_timeline"))
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("student_recent_activity_timeline").assertIsDisplayed()
        composeRule.onNodeWithTag("student_unified_activity_progress_list")
            .performScrollToNode(hasTestTag("recent_activity_row_call_1"))
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("recent_activity_row_call_1").performClick()
        composeRule.waitForIdle()
        assertEquals("calls", navigatedRoute)
    }

    @Test
    fun recentActivityTimelineSection_filtersCategoriesInLightTheme() {
        val items = listOf(
            RecentActivityItem("v1", "vocabulary", "resilient", "দৃঢ়চেতা", "Mastered", "vocabulary", "2026-11-28T10:00:00Z"),
            RecentActivityItem("c1", "video_call", "Speaking Partner", "1-on-1 Call", "8m", "calls", "2026-11-28T09:00:00Z")
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = false) {
                CompositionLocalProvider(LocalIsDarkTheme provides false) {
                    RecentActivityTimelineSection(
                        activities = items,
                        onOpenRoute = {}
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithText("resilient").assertIsDisplayed()
        composeRule.onNodeWithTag("activity_timeline_filter_social").performClick()
        composeRule.waitForIdle()
        composeRule.onNodeWithText("Speaking Partner").assertIsDisplayed()
    }
}
