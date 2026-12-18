package com.example.domain.model

data class StudentProfileSummary(
    val id: String = "",
    val name: String = "Learner",
    val email: String = "",
    val photoUrl: String? = null,
    val role: String = "student",
    val planLabel: String = "Free",
    val learningLevel: String = "Beginner",
    val dailyGoalMinutes: Int = 20,
    val timezone: String = "Asia/Dhaka"
)

data class StudentDashboardStats(
    val streakDays: Int = 0,
    val vocabularyLearned: Int = 0,
    val patternsPracticed: Int = 0,
    val speakingSessions: Int = 0,
    val speakingMinutes: Int = 0,
    val chatMessagesSent: Int = 0,
    val quizzesCompleted: Int = 0,
    val activeChatRooms: Int = 0,
    val readingPassagesCompleted: Int = 0,
    val readingMinutes: Int = 0,
    val videoCallSessions: Int = 0,
    val videoCallMinutes: Int = 0,
    val videoCallSeconds: Int = 0,
    val listeningCompleted: Int = 0,
    val listeningTotal: Int = 0,
    val todayActiveMinutes: Int = 0,
    val todayGoalProgressPercent: Int = 0,
    val purchasedCoursesCount: Int = 0
)

data class PurchasedCourseItem(
    val courseId: String,
    val title: String,
    val subtitle: String = "",
    val level: String = "Beginner",
    val category: String = "General",
    val price: Double = 0.0,
    val currency: String = "BDT",
    val amountPaid: Double = 0.0,
    val paidAt: String = "",
    val tranId: String = "",
    val totalLessons: Int = 0,
    val completedLessons: Int = 0,
    val completionPercent: Int = 0
)

data class RecommendedCourseItem(
    val courseId: String,
    val title: String,
    val subtitle: String = "",
    val level: String = "Beginner",
    val category: String = "General",
    val isPremium: Boolean = false,
    val price: Double = 0.0,
    val totalLessons: Int = 0,
    val durationDays: Int = 30
)

data class WeeklyActivityDay(
    val date: String,
    val dayNumber: String,
    val dayShort: String,
    val isToday: Boolean,
    val patternsActive: Boolean,
    val speakingActive: Boolean,
    val vocabularyActive: Boolean,
    val readingActive: Boolean = false,
    val listeningActive: Boolean = false,
    val practiceActive: Boolean,
    val videoCallActive: Boolean = false
)

data class StreakCalendarData(
    val monthLabel: String = "",
    val year: Int = 2026,
    val month: Int = 1,
    val daysInMonth: Int = 30,
    val firstDayOfWeek: Int = 0,
    val todayDay: Int = 1,
    val activeDaysOfMonth: List<Int> = emptyList(),
    val longestStreak: Int = 0,
    val totalActiveDays: Int = 0
)

data class CourseReportModule(
    val key: String,
    val title: String,
    val percent: Int,
    val summary: String,
    val route: String
)

data class CourseReportData(
    val overallPercent: Int = 0,
    val modules: List<CourseReportModule> = emptyList()
)

data class ReadingReportRecentAttempt(
    val id: String = "",
    val passageId: String = "",
    val passageTitle: String = "",
    val level: String = "A1",
    val mode: String = "comprehension",
    val scorePercent: Int = 0,
    val createdAt: String = ""
)

data class ReadingReportSummary(
    val completedPassages: Int = 0,
    val inProgressPassages: Int = 0,
    val totalPassages: Int = 0,
    val completionPercent: Int = 0,
    val totalMinutes: Int = 0,
    val todayMinutes: Int = 0,
    val dailyGoalMinutes: Int = 15,
    val quizAttemptsCount: Int = 0,
    val averageQuizScore: Int = 0,
    val readAloudCount: Int = 0,
    val averageReadAloudScore: Int = 0,
    val recentAttempts: List<ReadingReportRecentAttempt> = emptyList()
)

data class RecentActivityItem(
    val id: String = "",
    val type: String = "",
    val title: String = "",
    val subtitle: String = "",
    val detail: String = "",
    val route: String = "",
    val createdAt: String = ""
)

data class CefrLevelProgressItem(
    val level: String = "A1",
    val total: Int = 0,
    val completed: Int = 0,
    val mastered: Int = 0,
    val inProgress: Int = 0,
    val percent: Int = 0,
    val tier: String = "starter",
    val tierLabel: String = "Starter",
    val designation: String = "A1 Starter",
    val nextTier: String? = "Bronze",
    val nextTierMinPercent: Int? = 10
)

data class ModuleLevelProgressSummary(
    val moduleKey: String = "vocabulary",
    val title: String = "",
    val totalItems: Int = 0,
    val completedItems: Int = 0,
    val masteredItems: Int = 0,
    val overallPercent: Int = 0,
    val tier: String = "starter",
    val tierLabel: String = "Starter",
    val designation: String = "Starter",
    val nextTier: String? = "Bronze",
    val nextTierMinPercent: Int? = 10,
    val completedLevelsCount: Int = 0,
    val activeLevelsCount: Int = 0,
    val activeLevel: String = "A1",
    val levels: List<CefrLevelProgressItem> = emptyList()
)

data class OverallRankSummary(
    val averagePercent: Int = 0,
    val tier: String = "starter",
    val tierLabel: String = "Starter",
    val designation: String = "Starter",
    val nextTier: String? = "Bronze",
    val nextTierMinPercent: Int? = 10,
    val completedLevelsCount: Int = 0
)

data class EarnedBadgeItem(
    val id: String = "",
    val module: String = "",
    val moduleTitle: String = "",
    val level: String? = null,
    val tier: String = "starter",
    val tierLabel: String = "Starter",
    val designation: String = "",
    val percent: Int = 0
)

data class StudentLevelProgressData(
    val overallRank: OverallRankSummary = OverallRankSummary(),
    val vocabulary: ModuleLevelProgressSummary = ModuleLevelProgressSummary(
        moduleKey = "vocabulary",
        title = "Vocabulary"
    ),
    val reading: ModuleLevelProgressSummary = ModuleLevelProgressSummary(
        moduleKey = "reading",
        title = "Reading Practice"
    ),
    val patterns: ModuleLevelProgressSummary = ModuleLevelProgressSummary(
        moduleKey = "patterns",
        title = "Sentence Patterns"
    ),
    val listening: ModuleLevelProgressSummary = ModuleLevelProgressSummary(
        moduleKey = "listening",
        title = "Listening"
    ),
    val earnedBadges: List<EarnedBadgeItem> = emptyList()
)

data class StudentDashboardData(
    val user: StudentProfileSummary = StudentProfileSummary(),
    val stats: StudentDashboardStats = StudentDashboardStats(),
    val purchasedCourses: List<PurchasedCourseItem> = emptyList(),
    val recommendedCourses: List<RecommendedCourseItem> = emptyList(),
    val weekRangeLabel: String = "",
    val weeklyActivity: List<WeeklyActivityDay> = emptyList(),
    val streakCalendar: StreakCalendarData = StreakCalendarData(),
    val readingReport: ReadingReportSummary = ReadingReportSummary(),
    val courseReport: CourseReportData = CourseReportData(),
    val recentActivities: List<RecentActivityItem> = emptyList(),
    val levelProgress: StudentLevelProgressData = StudentLevelProgressData()
)
