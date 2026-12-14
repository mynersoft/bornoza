package com.example.core.network.api

import kotlinx.serialization.SerialName
import kotlinx.serialization.Serializable
import kotlinx.serialization.json.JsonElement

/* ============================================================================
 * VOCABULARY DTOs
 * ========================================================================== */

@Serializable
data class VocabCategoryDto(
    val id: String = "",
    val name: String = "",
    val slug: String = "",
    val description: String = "",
    val icon: String = "menu_book",
    val parentId: String? = null,
    val wordCount: Int = 0,
    val totalWordCount: Int = 0,
    val isActive: Boolean = true,
    val subcategories: List<VocabCategoryDto> = emptyList()
)

@Serializable
data class VocabExampleDto(
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class VocabWordProgressDto(
    val status: String = "new",
    val isFavorite: Boolean = false,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val reviewCount: Int = 0,
    val intervalDays: Int = 0,
    val easeFactor: Double = 2.5,
    val repetition: Int = 0,
    val lastQuality: Int? = null,
    val nextReviewAt: String? = null,
    val learnedAt: String? = null,
    val isKnown: Boolean = false
)

@Serializable
data class VocabWordDto(
    val id: String = "",
    val word: String = "",
    val slug: String = "",
    val meaning: String = "",
    val pronunciation: String = "",
    val imageUrl: String? = null,
    val partOfSpeech: String = "noun",
    val level: String = "A1",
    val categoryId: String = "",
    val categoryName: String = "",
    val examples: List<VocabExampleDto> = emptyList(),
    val synonyms: List<String> = emptyList(),
    val antonyms: List<String> = emptyList(),
    val tags: List<String> = emptyList(),
    val difficulty: Int = 1,
    val isPublished: Boolean = true,
    val sortOrder: Int = 0,
    val progress: VocabWordProgressDto? = null,
    val status: String? = null,
    val isFavorite: Boolean? = null
)

@Serializable
data class VocabRecentActivityDto(
    val type: String = "",
    val title: String = "",
    val subtitle: String = "",
    val timestamp: String = ""
)

@Serializable
data class VocabDashboardDto(
    val greetingName: String = "Learner",
    val date: String = "",
    val timezone: String = "Asia/Dhaka",
    val dailyGoal: Int = 5,
    val newWordsDone: Int = 0,
    val isGoalCompleted: Boolean = false,
    val reviewedToday: Int = 0,
    val dueReviews: Int = 0,
    val totalLearned: Int = 0,
    val masteredCount: Int = 0,
    val bookmarksCount: Int = 0,
    val streak: Int = 0,
    val preferredLevel: String = "A1",
    val categories: List<VocabCategoryDto> = emptyList(),
    val recentActivity: List<VocabRecentActivityDto> = emptyList()
)

@Serializable
data class VocabLearnSessionDto(
    val date: String = "",
    val timezone: String = "Asia/Dhaka",
    val dailyGoal: Int = 5,
    val newWordsDone: Int = 0,
    val isGoalCompleted: Boolean = false,
    val words: List<VocabWordDto> = emptyList()
)

@Serializable
data class LearnWordRequestDto(
    val vocabularyId: String,
    val knowsWord: Boolean
)

@Serializable
data class VocabDailyMetaDto(
    val date: String = "",
    val timezone: String = "Asia/Dhaka",
    val dailyGoal: Int = 5,
    val newWordsDone: Int = 0,
    val isGoalCompleted: Boolean = false
)

@Serializable
data class VocabLearnActionResponseDto(
    val wordId: String = "",
    val vocabularyId: String = "",
    val daily: VocabDailyMetaDto? = null,
    val progress: VocabWordProgressDto? = null,
    val newWordsDone: Int = 0,
    val dailyGoal: Int = 5,
    val isGoalCompleted: Boolean = false
)

@Serializable
data class ReviewCountsDto(
    val due: Int = 0,
    val difficult: Int = 0,
    val learning: Int = 0,
    val mastered: Int = 0
)

@Serializable
data class ReviewTabResponseDto(
    val tab: String = "due",
    val page: Int = 1,
    val limit: Int = 30,
    val total: Int = 0,
    val counts: ReviewCountsDto = ReviewCountsDto(),
    val items: List<VocabWordDto> = emptyList()
)

@Serializable
data class ReviewWordRequestDto(
    val vocabularyId: String,
    val quality: Int
)

@Serializable
data class PaginatedVocabWordsDto(
    val items: List<VocabWordDto> = emptyList(),
    val page: Int = 1,
    val limit: Int = 20,
    val total: Int = 0,
    val totalPages: Int = 1
)

@Serializable
data class VocabWordDetailEnvelopeDto(
    val word: VocabWordDto
)

@Serializable
data class VocabCategoriesResponseDto(
    val categories: List<VocabCategoryDto> = emptyList()
)

@Serializable
data class ToggleFavoriteRequestDto(
    val vocabularyId: String,
    val isFavorite: Boolean? = null
)

@Serializable
data class ToggleFavoriteResponseDto(
    val vocabularyId: String = "",
    val wordId: String = "",
    val isFavorite: Boolean = false
)

@Serializable
data class QuizMatchingLeftDto(
    val vocabularyId: String = "",
    val word: String = "",
    val pronunciation: String = ""
)

@Serializable
data class QuizMatchingRightDto(
    val optionId: String = "",
    val meaning: String = ""
)

@Serializable
data class QuizQuestionDto(
    val vocabularyId: String = "",
    val questionType: String = "",
    val prompt: String = "",
    val hint: String = "",
    val options: List<String> = emptyList(),
    val leftItems: List<QuizMatchingLeftDto> = emptyList(),
    val rightItems: List<QuizMatchingRightDto> = emptyList()
)

@Serializable
data class QuizSessionDto(
    val quizType: String = "mixed",
    val questions: List<QuizQuestionDto> = emptyList()
)

@Serializable
data class QuizAnswerDto(
    val vocabularyId: String,
    val questionType: String,
    val selectedAnswer: String
)

@Serializable
data class QuizSubmitRequestDto(
    val quizType: String,
    val timeTaken: Int,
    val answers: List<QuizAnswerDto>
)

@Serializable
data class QuizResultRowDto(
    val vocabularyId: String = "",
    val questionType: String = "",
    val word: String = "",
    val meaning: String = "",
    val selectedAnswer: String = "",
    val correctAnswer: String = "",
    val isCorrect: Boolean = false
)

@Serializable
data class QuizSubmitResponseDto(
    val attemptId: String = "",
    val quizType: String = "",
    val totalQuestions: Int = 0,
    val correctAnswers: Int = 0,
    val wrongAnswers: Int = 0,
    val score: Int = 0,
    val timeTaken: Int = 0,
    val results: List<QuizResultRowDto> = emptyList()
)

@Serializable
data class WeeklyActivityPointDto(
    val date: String = "",
    val newWords: Int = 0,
    val reviewedWords: Int = 0,
    val quizCount: Int = 0,
    val speakingMinutes: Int = 0,
    val isGoalCompleted: Boolean = false
)

@Serializable
data class VocabStatusBreakdownDto(
    val new: Int = 0,
    val learning: Int = 0,
    val review: Int = 0,
    val mastered: Int = 0
)

@Serializable
data class VocabQuizStatsDto(
    val totalQuizzes: Int = 0,
    val averageScore: Int = 0,
    val accuracyPercent: Int = 0
)

@Serializable
data class VocabSpeakingStatsDto(
    val totalSessions: Int = 0,
    val avgGrammarScore: Int = 0,
    val avgVocabularyScore: Int = 0,
    val avgFluencyScore: Int = 0
)

@Serializable
data class VocabProgressAnalyticsDto(
    val timezone: String = "Asia/Dhaka",
    val streak: Int = 0,
    val weeklyActivity: List<WeeklyActivityPointDto> = emptyList(),
    val statusBreakdown: VocabStatusBreakdownDto = VocabStatusBreakdownDto(),
    val quizStats: VocabQuizStatsDto = VocabQuizStatsDto(),
    val speakingStats: VocabSpeakingStatsDto = VocabSpeakingStatsDto()
)

@Serializable
data class VocabSettingsDto(
    val dailyGoal: Int = 5,
    val preferredLevel: String = "A1",
    val preferredCategoryIds: List<String> = emptyList(),
    val autoPronounce: Boolean = true,
    val reminderEnabled: Boolean = false,
    val reminderTime: String = "20:00",
    val timezone: String = "Asia/Dhaka"
)

@Serializable
data class VocabSettingsEnvelopeDto(
    val settings: VocabSettingsDto = VocabSettingsDto()
)

/* ============================================================================
 * READING DTOs
 * ========================================================================== */

@Serializable
data class ReadingCategoryDto(
    val id: String = "",
    val name: String = "",
    val slug: String = "",
    val description: String = "",
    val icon: String = "menu_book",
    val isActive: Boolean = true,
    val passageCount: Int = 0
)

@Serializable
data class ReadingSentenceDto(
    val sentenceId: String = "",
    val order: Int = 0,
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class ReadingVocabItemDto(
    val word: String = "",
    val meaningBn: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val example: String = ""
)

@Serializable
data class ReadingQuestionDto(
    val questionId: String = "",
    val type: String = "mcq",
    val prompt: String = "",
    val options: List<String> = emptyList(),
    val correctAnswer: String = "",
    val explanationBn: String = ""
)

@Serializable
data class ReadingPassageSummaryDto(
    val id: String = "",
    val title: String = "",
    val slug: String = "",
    val level: String = "A1",
    val categoryId: String = "",
    val categoryName: String = "",
    val estimatedMinutes: Int = 3,
    val sentenceCount: Int = 0,
    val vocabCount: Int = 0,
    val questionCount: Int = 0,
    val isPublished: Boolean = true,
    val status: String = "not_started",
    val lastSentenceIndex: Int = 0,
    val progressPercent: Int = 0,
    val totalSeconds: Int = 0,
    val lastReadAt: String? = null,
    val completedAt: String? = null
)

@Serializable
data class ReadingPassageDetailDto(
    val id: String = "",
    val title: String = "",
    val slug: String = "",
    val level: String = "A1",
    val categoryId: String = "",
    val categoryName: String = "",
    val estimatedMinutes: Int = 3,
    val sentenceCount: Int = 0,
    val vocabCount: Int = 0,
    val questionCount: Int = 0,
    val isPublished: Boolean = true,
    val status: String = "not_started",
    val lastSentenceIndex: Int = 0,
    val progressPercent: Int = 0,
    val totalSeconds: Int = 0,
    val lastReadAt: String? = null,
    val completedAt: String? = null,
    val englishText: String = "",
    val bengaliTranslation: String = "",
    val sentences: List<ReadingSentenceDto> = emptyList(),
    val vocabulary: List<ReadingVocabItemDto> = emptyList(),
    val questions: List<ReadingQuestionDto> = emptyList()
)

@Serializable
data class ReadingUserProgressDto(
    val status: String = "not_started",
    val lastSentenceIndex: Int = 0,
    val lastSentenceId: String = "",
    val readSentenceIds: List<String> = emptyList(),
    val progressPercent: Int = 0,
    val totalSeconds: Int = 0,
    val deduplicated: Boolean = false
)

@Serializable
data class ReadingAttemptAnswerResultDto(
    val questionId: String = "",
    val userAnswer: String = "",
    val isCorrect: Boolean = false,
    val correctAnswer: String = "",
    val explanationBn: String = ""
)

@Serializable
data class TextMatchingSummaryDto(
    val matchedWords: Int = 0,
    val missingWords: Int = 0,
    val extraWords: Int = 0,
    val mismatchedWords: Int = 0
)

@Serializable
data class ReadingAttemptRecordDto(
    val id: String = "",
    val passageId: String = "",
    val passageTitle: String = "",
    val level: String = "A1",
    val mode: String = "comprehension",
    val scorePercent: Int = 0,
    val correctCount: Int = 0,
    val totalCount: Int = 0,
    val answers: List<ReadingAttemptAnswerResultDto> = emptyList(),
    val textMatchingSummary: TextMatchingSummaryDto? = null,
    val createdAt: String = ""
)

@Serializable
data class ReadingWeeklyDayDto(
    val date: String = "",
    val dayNumber: String = "",
    val dayShort: String = "",
    val isToday: Boolean = false,
    val minutes: Int = 0,
    val completedCount: Int = 0,
    val isActive: Boolean = false
)

@Serializable
data class ReadingDashboardStatsDto(
    val dailyGoalMinutes: Int = 15,
    val todayMinutes: Int = 0,
    val completedPassagesCount: Int = 0,
    val totalPublishedPassages: Int = 0,
    val streakDays: Int = 0,
    val longestStreak: Int = 0,
    val totalReadingMinutes: Int = 0
)

@Serializable
data class ReadingSettingsDto(
    val preferredLevel: String = "ALL",
    val accent: String = "en-US",
    val voiceName: String = "",
    val defaultSpeed: Float = 1.0f,
    val showBengali: Boolean = true,
    val dailyGoalMinutes: Int = 15,
    val reminderEnabled: Boolean = false,
    val reminderTime: String = "20:00",
    val timezone: String = "Asia/Dhaka"
)

@Serializable
data class ReadingSettingsEnvelopeDto(
    val settings: ReadingSettingsDto = ReadingSettingsDto()
)

@Serializable
data class ReadingDashboardDto(
    val stats: ReadingDashboardStatsDto = ReadingDashboardStatsDto(),
    val continueReading: ReadingPassageSummaryDto? = null,
    val recent: List<ReadingPassageSummaryDto> = emptyList(),
    val recommended: List<ReadingPassageSummaryDto> = emptyList(),
    val history: List<ReadingAttemptRecordDto> = emptyList(),
    val weekRangeLabel: String = "",
    val weeklyActivity: List<ReadingWeeklyDayDto> = emptyList(),
    val categories: List<ReadingCategoryDto> = emptyList(),
    val settings: ReadingSettingsDto = ReadingSettingsDto()
)

@Serializable
data class PaginatedReadingPassagesDto(
    val items: List<ReadingPassageSummaryDto> = emptyList(),
    val page: Int = 1,
    val limit: Int = 15,
    val total: Int = 0,
    val totalPages: Int = 1
)

@Serializable
data class ReadingPassageBundleDto(
    val passage: ReadingPassageDetailDto,
    val progress: ReadingUserProgressDto? = null,
    val attempts: List<ReadingAttemptRecordDto> = emptyList()
)

@Serializable
data class ReadingProgressRequestDto(
    val lastSentenceIndex: Int,
    val lastSentenceId: String,
    val readSentenceIds: List<String>,
    val elapsedDeltaSeconds: Int,
    val clientSequence: Int,
    val markCompleted: Boolean
)

@Serializable
data class ReadingAttemptAnswerInputDto(
    val questionId: String,
    val answer: String
)

@Serializable
data class ReadingAttemptRequestDto(
    val mode: String,
    val answers: List<ReadingAttemptAnswerInputDto>? = null,
    val matchedWords: Int? = null,
    val missingWords: Int? = null,
    val extraWords: Int? = null,
    val mismatchedWords: Int? = null
)

@Serializable
data class ReadingAttemptResponseDto(
    val attempt: ReadingAttemptRecordDto
)

@Serializable
data class ReadingWordLookupDto(
    val word: String = "",
    val found: Boolean = false,
    val meaningBn: String? = null,
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val example: String = "",
    val existingVocabularyId: String? = null,
    val inUserVocabulary: Boolean = false
)

@Serializable
data class ReadingSaveWordRequestDto(
    val word: String,
    val passageId: String = "",
    val meaningBn: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "",
    val example: String = "",
    val level: String = "A1"
)

@Serializable
data class ReadingSaveWordResponseDto(
    val saved: Boolean = true,
    val alreadyExisted: Boolean = false,
    val vocabularyId: String = "",
    val word: String = ""
)

/* ============================================================================
 * SENTENCE PATTERNS DTOs (Direct JSON endpoints)
 * ========================================================================== */

@Serializable
data class PatternSummaryDto(
    val id: String = "",
    @SerialName("_id") val mongoId: String? = null,
    val title: String = "",
    val meaning: String = "",
    val categoryName: String = "All",
    val level: String = "A1",
    val explanation: String = "",
    val isPremium: Boolean = false,
    val order: Int = 0,
    val sentenceCount: Int = 0,
    val examples: List<PatternExampleDto> = emptyList()
)

@Serializable
data class PatternExampleDto(
    val id: String = "",
    @SerialName("_id") val mongoId: String? = null,
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class PatternDetailDto(
    val id: String = "",
    @SerialName("_id") val mongoId: String? = null,
    val title: String = "",
    val meaning: String = "",
    val categoryName: String = "All",
    val level: String = "A1",
    val explanation: String = "",
    val isPremium: Boolean = false,
    val order: Int = 0,
    val examples: List<PatternExampleDto> = emptyList()
)

@Serializable
data class PatternProgressRequestDto(
    val completed: Boolean = true
)

@Serializable
data class PatternProgressResponseDto(
    val ok: Boolean = true,
    val patternId: String = "",
    val isCompleted: Boolean = false,
    val completedCount: Int = 0
)

/* ============================================================================
 * COURSES & LESSONS DTOs
 * ========================================================================== */

@Serializable
data class LessonContentBlockDto(
    val id: String = "",
    val type: String = "text",
    val title: String = "",
    val description: String = "",
    val url: String = "",
    val publicId: String = "",
    val text: String = "",
    val alt: String = "",
    val durationSeconds: Int = 0,
    val order: Int = 1,
    val isDownloadable: Boolean = false
)

@Serializable
data class LessonProgressDto(
    val id: String = "",
    val userId: String = "",
    val courseId: String = "",
    val moduleId: String = "",
    val lessonId: String = "",
    val isCompleted: Boolean = false,
    val progressPercentage: Int = 0,
    val lastContentId: String = "",
    val lastPositionSeconds: Int = 0,
    val startedAt: String? = null,
    val completedAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class LessonSummaryDto(
    val id: String = "",
    val courseId: String = "",
    val moduleId: String = "",
    val title: String = "",
    val subtitle: String = "",
    val description: String = "",
    val order: Int = 1,
    val estimatedDurationMinutes: Int = 10,
    val isPremium: Boolean = false,
    val isPublished: Boolean = false,
    val isLocked: Boolean = false,
    val contentCount: Int = 0,
    val contentTypes: List<String> = emptyList(),
    val content: List<LessonContentBlockDto> = emptyList(),
    val progress: LessonProgressDto? = null,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class ModuleWithLessonsDto(
    val id: String = "",
    val courseId: String = "",
    val title: String = "",
    val description: String = "",
    val order: Int = 1,
    val isPublished: Boolean = false,
    val lessonCount: Int = 0,
    val lessons: List<LessonSummaryDto> = emptyList(),
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class CourseSummaryDto(
    val id: String = "",
    val title: String = "",
    val slug: String = "",
    val subtitle: String = "",
    val description: String = "",
    val thumbnailUrl: String = "",
    val thumbnailPublicId: String = "",
    val level: String = "Beginner",
    val category: String = "General",
    val durationDays: Int = 30,
    val isPremium: Boolean = false,
    val price: Double = 0.0,
    val isPublished: Boolean = false,
    val totalModules: Int = 0,
    val totalLessons: Int = 0,
    val completedLessons: Int = 0,
    val completionPercentage: Int = 0,
    val enrollmentStatus: String = "not_started",
    val continueLessonId: String? = null,
    val hasAccess: Boolean = true,
    val isPurchased: Boolean = false,
    val createdAt: String? = null,
    val updatedAt: String? = null
)

@Serializable
data class CoursePaginationDto(
    val page: Int = 1,
    val limit: Int = 20,
    val total: Int = 0,
    val totalPages: Int = 1
)

@Serializable
data class StudentCourseListDto(
    val courses: List<CourseSummaryDto> = emptyList(),
    val categories: List<String> = emptyList(),
    val hasPremiumAccess: Boolean = false,
    val pagination: CoursePaginationDto = CoursePaginationDto(),
    val serverTimestamp: String? = null
)

@Serializable
data class CourseDetailResponseDto(
    val course: CourseSummaryDto,
    val modules: List<ModuleWithLessonsDto> = emptyList(),
    val hasPremiumAccess: Boolean = false,
    val serverTimestamp: String? = null
)

@Serializable
data class LessonNavLinkDto(
    val id: String = "",
    val moduleId: String = "",
    val title: String = "",
    val isPremium: Boolean = false
)

@Serializable
data class LessonDetailResponseDto(
    val lesson: LessonSummaryDto,
    val course: CourseSummaryDto? = null,
    val module: ModuleWithLessonsDto? = null,
    val progress: LessonProgressDto? = null,
    val previousLesson: LessonNavLinkDto? = null,
    val nextLesson: LessonNavLinkDto? = null
)

@Serializable
data class LessonProgressRequestDto(
    val isCompleted: Boolean? = null,
    val progressPercentage: Int? = null,
    val lastContentId: String? = null,
    val lastPositionSeconds: Int? = null
)

@Serializable
data class LessonProgressResponseDto(
    val progress: LessonProgressDto
)

/* ============================================================================
 * STUDENT ACTIVITY / DASHBOARD DTOs
 * ========================================================================== */

@Serializable
data class StudentActivityRequestDto(
    val type: String,
    val patternId: String? = null,
    val durationSeconds: Int? = null,
    val topic: String? = null
)

@Serializable
data class StudentActivityResponseDto(
    val recorded: Boolean = true,
    val date: String = "",
    val addedMinutes: Int = 0
)

@Serializable
data class RawStudentDashboardEnvelopeDto(
    val user: JsonElement? = null
)

/* ============================================================================
 * STUDENT PROFILE & USERNAME SYNC DTOs
 * ========================================================================== */

@Serializable
data class BackendPublicUserDto(
    val id: String = "",
    val name: String = "",
    val username: String? = null,
    val email: String = "",
    val role: String = "student",
    val status: String = "active",
    val learningLevel: String? = null,
    val photoUrl: String? = null,
    val subscriptionStatus: String = "free",
    val communityXp: Int = 0
)

@Serializable
data class StudentProfileEnvelopeDto(
    val user: BackendPublicUserDto = BackendPublicUserDto()
)

@Serializable
data class UpdateStudentProfileRequestDto(
    val name: String? = null,
    val username: String? = null
)

/* ============================================================================
 * COMMUNITY & XP LEADERBOARD DTOs
 * ========================================================================== */

@Serializable
data class CommunityLevelDto(
    val level: Int = 1,
    val title: String = "Starter Writer",
    val xp: Int = 0,
    val currentFloor: Int = 0,
    val nextThreshold: Int? = null,
    val nextTitle: String? = null,
    val xpToNext: Int = 0,
    val progressPercent: Int = 0
)

@Serializable
data class CommunityStatsDto(
    val postsCount: Int = 0,
    val commentsCount: Int = 0,
    val likesGivenCount: Int = 0,
    val likesReceivedCount: Int = 0
)

@Serializable
data class CommunityAuthorDto(
    val id: String = "",
    val name: String = "Learner",
    val username: String? = null,
    val profileUrl: String? = null,
    val photoUrl: String? = null,
    val communityXp: Int = 0,
    val communityLevel: CommunityLevelDto = CommunityLevelDto()
)

@Serializable
data class CommunityProfileSummaryDto(
    val id: String = "",
    val name: String = "Learner",
    val username: String? = null,
    val profileUrl: String? = null,
    val photoUrl: String? = null,
    val communityXp: Int = 0,
    val communityLevel: CommunityLevelDto = CommunityLevelDto(),
    val communityStats: CommunityStatsDto = CommunityStatsDto()
)

@Serializable
data class CommunityPublicUserProfileDto(
    val id: String = "",
    val name: String = "Learner",
    val username: String? = null,
    val profileUrl: String? = null,
    val photoUrl: String? = null,
    val communityXp: Int = 0,
    val communityLevel: CommunityLevelDto = CommunityLevelDto(),
    val communityStats: CommunityStatsDto = CommunityStatsDto(),
    val learningLevel: String? = null,
    val joinedAt: String? = null,
    val isOwnProfile: Boolean = false
)

@Serializable
data class CommunityPostDto(
    val id: String = "",
    val content: String = "",
    val likeCount: Int = 0,
    val commentCount: Int = 0,
    val likedByMe: Boolean = false,
    val isOwner: Boolean = false,
    val edited: Boolean = false,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val author: CommunityAuthorDto = CommunityAuthorDto()
)

@Serializable
data class CommunityFeedPageDto(
    val items: List<CommunityPostDto> = emptyList(),
    val page: Int = 1,
    val limit: Int = 10,
    val total: Int = 0,
    val hasMore: Boolean = false,
    val myProfile: CommunityProfileSummaryDto? = null
)

@Serializable
data class CreatePostRequestDto(
    val content: String
)

@Serializable
data class CommunityCreatePostResponseDto(
    val post: CommunityPostDto = CommunityPostDto(),
    val xpSummary: CommunityProfileSummaryDto? = null
)

@Serializable
data class CommunityPostEnvelopeDto(
    val post: CommunityPostDto = CommunityPostDto()
)

@Serializable
data class CommunityDeletePostResponseDto(
    val deleted: Boolean = true,
    val postId: String = "",
    val xpSummary: CommunityProfileSummaryDto? = null
)

@Serializable
data class CommunityToggleLikeResponseDto(
    val postId: String = "",
    val likedByMe: Boolean = false,
    val likeCount: Int = 0,
    val xpSummary: CommunityProfileSummaryDto? = null,
    val authorXp: Int? = null
)

@Serializable
data class CommunityCommentDto(
    val id: String = "",
    val postId: String = "",
    val content: String = "",
    val isOwner: Boolean = false,
    val createdAt: String? = null,
    val updatedAt: String? = null,
    val author: CommunityAuthorDto = CommunityAuthorDto()
)

@Serializable
data class CommunityCommentsPageDto(
    val items: List<CommunityCommentDto> = emptyList(),
    val page: Int = 1,
    val limit: Int = 20,
    val total: Int = 0,
    val hasMore: Boolean = false
)

@Serializable
data class CreateCommentRequestDto(
    val content: String
)

@Serializable
data class CommunityCreateCommentResponseDto(
    val comment: CommunityCommentDto = CommunityCommentDto(),
    val commentCount: Int = 0,
    val xpSummary: CommunityProfileSummaryDto? = null
)

@Serializable
data class CommunityDeleteCommentResponseDto(
    val deleted: Boolean = true,
    val postId: String = "",
    val commentId: String = "",
    val commentCount: Int = 0,
    val xpSummary: CommunityProfileSummaryDto? = null
)

@Serializable
data class CommunityLeaderboardEntryDto(
    val rank: Int = 1,
    val id: String = "",
    val name: String = "Learner",
    val username: String? = null,
    val profileUrl: String? = null,
    val photoUrl: String? = null,
    val communityXp: Int = 0,
    val communityLevel: CommunityLevelDto = CommunityLevelDto(),
    val communityStats: CommunityStatsDto = CommunityStatsDto(),
    val isMe: Boolean = false
)

@Serializable
data class CommunityLeaderboardResponseDto(
    val items: List<CommunityLeaderboardEntryDto> = emptyList(),
    val myRank: Int = 1,
    val myProfile: CommunityProfileSummaryDto? = null
)

@Serializable
data class CommunityPublicProfileResponseDto(
    val profile: CommunityPublicUserProfileDto = CommunityPublicUserProfileDto(),
    val posts: CommunityFeedPageDto = CommunityFeedPageDto()
)

/* ============================================================================
 * WRITING ASSISTANT DTOs
 * ========================================================================== */

@Serializable
data class WritingCheckRequestDto(
    val text: String,
    val language: String = "en-US",
    val maxChars: Int? = null
)

@Serializable
data class WritingReplacementDto(
    val value: String = ""
)

@Serializable
data class WritingRuleCategoryDto(
    val id: String = "",
    val name: String = ""
)

@Serializable
data class WritingRuleDto(
    val id: String = "",
    val issueType: String = "",
    val category: WritingRuleCategoryDto = WritingRuleCategoryDto()
)

@Serializable
data class WritingMatchDto(
    val message: String = "",
    val shortMessage: String = "",
    val offset: Int = 0,
    val length: Int = 0,
    val replacements: List<WritingReplacementDto> = emptyList(),
    val rule: WritingRuleDto = WritingRuleDto(),
    val explanationBn: String = ""
)

@Serializable
data class WritingCheckResponseDto(
    val language: String = "en-US",
    val matches: List<WritingMatchDto> = emptyList(),
    val checkedAt: String = "",
    val cached: Boolean = false
)

/* ============================================================================
 * 4-STRAND DAILY PLAN, PLACEMENT & SPEAKING MISTAKES DTOs
 * ========================================================================== */

@Serializable
data class PlanRecallWordDto(
    val id: String = "",
    val word: String = "",
    val meaning: String = "",
    val pronunciation: String = "",
    val partOfSpeech: String = "word",
    val level: String = "A1",
    val exampleEn: String = "",
    val exampleBn: String = "",
    val isDueReview: Boolean = false,
    val isPreviouslyLearned: Boolean = false
)

@Serializable
data class PlanPatternExampleDto(
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class PlanPatternDto(
    val id: String = "",
    val title: String = "",
    val meaning: String = "",
    val level: String = "A1",
    val explanation: String = "",
    val isCompletedRevision: Boolean = false,
    val examples: List<PlanPatternExampleDto> = emptyList()
)

@Serializable
data class PlanSpeakingMistakeDto(
    val id: String = "",
    val original: String = "",
    val corrected: String = "",
    val explanationBn: String = "",
    val topic: String = "Daily Life",
    val mistakeCount: Int = 1,
    val reviewCount: Int = 0,
    val isDue: Boolean = true,
    val nextReviewAt: String? = null
)

@Serializable
data class PlanSentenceDto(
    val sentenceId: String = "",
    val en: String = "",
    val bn: String = ""
)

@Serializable
data class PlanInputPassageDto(
    val id: String = "",
    val title: String = "",
    val level: String = "A1",
    val estimatedMinutes: Int = 3,
    val sentences: List<PlanSentenceDto> = emptyList(),
    val dictationTarget: String = ""
)

@Serializable
data class DailyPlanCefrLevelsDto(
    val vocabulary: String = "A1",
    val patterns: String = "A1",
    val reading: String = "A1"
)

@Serializable
data class DailyPlanPlacementSummaryDto(
    val completed: Boolean = false,
    val cefrLevel: String = "A1",
    val learningLevel: String = "beginner",
    val scorePercent: Int? = null
)

@Serializable
data class DailyPlanTodayProgressDto(
    val completedStrands: List<String> = emptyList(),
    val completedCount: Int = 0,
    val totalStrands: Int = 2,
    val percentComplete: Int = 0,
    val totalRoutinesCompleted: Int = 0,
    val lastWpm: Int = 0,
    val todayActiveSpeakingTurns: Int = 0,
    val todayDictationCount: Int = 0
)

@Serializable
data class DailyPlanStrand1Dto(
    val id: String = "strand1",
    val title: String = "Language-Focused Learning",
    val subtitle: String = "",
    val estimatedMinutes: Int = 5,
    val words: List<PlanRecallWordDto> = emptyList(),
    val vocabularyCefr: String = "A1",
    val patternsCefr: String = "A1",
    val pattern: PlanPatternDto? = null,
    val dueMistakes: List<PlanSpeakingMistakeDto> = emptyList(),
    val dueMistakeCount: Int = 0
)

@Serializable
data class DailyPlanStrand2Dto(
    val id: String = "strand2",
    val title: String = "Meaning-Focused Input",
    val subtitle: String = "",
    val estimatedMinutes: Int = 5,
    val passage: PlanInputPassageDto? = null
)

@Serializable
data class DailyPlanStrand3Dto(
    val id: String = "strand3",
    val title: String = "Fluency Development",
    val subtitle: String = "",
    val estimatedMinutes: Int = 5,
    val passageTitle: String = "Familiar Fluency Drill",
    val sentences: List<PlanSentenceDto> = emptyList(),
    val retellPrompt: String = ""
)

@Serializable
data class DailyPlanStrand4Dto(
    val id: String = "strand4",
    val title: String = "Meaning-Focused Output",
    val subtitle: String = "",
    val estimatedMinutes: Int = 5,
    val topic: String = "Daily Conversation",
    val level: String = "beginner",
    val targetWords: List<String> = emptyList(),
    val targetPattern: String = "",
    val speakingPrompt: String = ""
)

@Serializable
data class DailyPlanDto(
    val goalName: String = "10 min Goal",
    val revisionGoalMinutes: Int = 10,
    val todayDate: String = "",
    val timezone: String = "Asia/Dhaka",
    val dailyGoalWords: Int = 5,
    val cefrLevels: DailyPlanCefrLevelsDto = DailyPlanCefrLevelsDto(),
    val placement: DailyPlanPlacementSummaryDto = DailyPlanPlacementSummaryDto(),
    val todayProgress: DailyPlanTodayProgressDto = DailyPlanTodayProgressDto(),
    val revisionPatterns: List<PlanPatternDto> = emptyList(),
    val strand1: DailyPlanStrand1Dto = DailyPlanStrand1Dto(),
    val strand2: DailyPlanStrand2Dto = DailyPlanStrand2Dto(),
    val strand3: DailyPlanStrand3Dto = DailyPlanStrand3Dto(),
    val strand4: DailyPlanStrand4Dto = DailyPlanStrand4Dto()
)

@Serializable
data class DailyPlanProgressRequestDto(
    val strandId: String,
    val minutesAdded: Int = 5,
    val dictationCount: Int = 0,
    val wpm: Int = 0
)

@Serializable
data class DailyPlanProgressResponseDto(
    val todayDate: String = "",
    val completedStrands: List<String> = emptyList(),
    val completedCount: Int = 0,
    val totalStrands: Int = 2,
    val percentComplete: Int = 0,
    val routineJustCompleted: Boolean = false
)

@Serializable
data class PlacementOptionDto(
    val id: String = "",
    val text: String = ""
)

@Serializable
data class PlacementQuestionDto(
    val id: String = "",
    val level: String = "A1",
    val skill: String = "",
    val prompt: String = "",
    val options: List<PlacementOptionDto> = emptyList()
)

@Serializable
data class PlacementStateDto(
    val completed: Boolean = false,
    val cefrLevel: String = "A1",
    val learningLevel: String = "beginner",
    val scorePercent: Int? = null,
    val completedAt: String? = null,
    val questions: List<PlacementQuestionDto> = emptyList()
)

@Serializable
data class PlacementAnswerInputDto(
    val questionId: String,
    val selectedId: String
)

@Serializable
data class PlacementSubmitRequestDto(
    val answers: List<PlacementAnswerInputDto>
)

@Serializable
data class PlacementBreakdownDto(
    val questionId: String = "",
    val level: String = "",
    val skill: String = "",
    val isCorrect: Boolean = false,
    val correctId: String = ""
)

@Serializable
data class PlacementSubmitResponseDto(
    val cefrLevel: String = "A1",
    val learningLevel: String = "beginner",
    val correctCount: Int = 0,
    val totalCount: Int = 6,
    val scorePercent: Int = 0,
    val summaryBn: String = "",
    val breakdown: List<PlacementBreakdownDto> = emptyList(),
    val completed: Boolean = true,
    val completedAt: String = ""
)

@Serializable
data class MistakeReviewRequestDto(
    val mistakeId: String,
    val wasCorrect: Boolean
)

@Serializable
data class MistakeReviewResponseDto(
    val id: String = "",
    val reviewCount: Int = 0,
    val intervalDays: Int = 1,
    val resolved: Boolean = false,
    val nextReviewAt: String? = null
)

@Serializable
data class SpeakingMistakesListResponseDto(
    val dueCount: Int = 0,
    val totalActive: Int = 0,
    val items: List<PlanSpeakingMistakeDto> = emptyList()
)

/* ============================================================================
 * NOTIFICATIONS DTOs
 * ========================================================================== */

@Serializable
data class StudentNotificationDto(
    val id: String = "",
    val userId: String = "",
    val type: String = "info",
    val title: String = "",
    val message: String = "",
    val actionRoute: String = "",
    val actionLabel: String = "",
    val isRead: Boolean = false,
    val readAt: String? = null,
    val source: String = "system",
    val createdAt: String? = null
)

@Serializable
data class NotificationsListResponseDto(
    val items: List<StudentNotificationDto> = emptyList(),
    val unreadCount: Int = 0
)

@Serializable
data class NotificationReadAllResponseDto(
    val modifiedCount: Int = 0,
    val unreadCount: Int = 0
)

@Serializable
data class NotificationSingleResponseDto(
    val notification: StudentNotificationDto? = null,
    val unreadCount: Int = 0
)

@Serializable
data class NotificationDeleteResponseDto(
    val deleted: Boolean = true,
    val unreadCount: Int = 0
)

