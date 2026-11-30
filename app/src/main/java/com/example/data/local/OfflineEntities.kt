package com.example.data.local

import androidx.room.Entity
import androidx.room.Index

// Backward-compatible semantic aliases so new architecture code can refer to CourseEntity / ModuleEntity / LessonEntity
typealias CourseEntity = CachedCourseEntity
typealias ModuleEntity = CachedModuleEntity
typealias LessonEntity = CachedLessonEntity

@Entity(
    tableName = "vocabulary_items",
    primaryKeys = ["userId", "id"],
    indices = [
        Index(value = ["userId", "categoryId"]),
        Index(value = ["userId", "level"]),
        Index(value = ["userId", "status"]),
        Index(value = ["userId", "isFavorite"]),
        Index(value = ["userId", "isInDailyList"]),
        Index(value = ["userId", "nextReviewAt"]),
        Index(value = ["userId", "sortOrder"])
    ]
)
data class VocabularyEntity(
    val userId: String,
    val id: String,
    val word: String,
    val slug: String = "",
    val meaning: String = "",
    val pronunciation: String = "",
    val audioUrl: String? = null,
    val localAudioPath: String? = null,
    val imageUrl: String? = null,
    val localImagePath: String? = null,
    val partOfSpeech: String = "noun",
    val level: String = "A1",
    val categoryId: String = "",
    val categoryName: String = "",
    val examplesJson: String = "[]",
    val synonymsJson: String = "[]",
    val antonymsJson: String = "[]",
    val tagsJson: String = "[]",
    val difficulty: Int = 1,
    val isPublished: Boolean = true,
    val sortOrder: Int = 0,
    val status: String = "new", // new | learning | review | mastered
    val isFavorite: Boolean = false,
    val isKnown: Boolean = false,
    val correctCount: Int = 0,
    val wrongCount: Int = 0,
    val reviewCount: Int = 0,
    val intervalDays: Int = 0,
    val easeFactor: Double = 2.5,
    val repetition: Int = 0,
    val lastQuality: Int? = null,
    val nextReviewAt: String? = null,
    val learnedAt: String? = null,
    val isInDailyList: Boolean = false,
    val dailyListDate: String? = null,
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "vocabulary_categories",
    primaryKeys = ["userId", "id"]
)
data class VocabularyCategoryEntity(
    val userId: String,
    val id: String,
    val name: String,
    val slug: String = "",
    val description: String = "",
    val icon: String = "menu_book",
    val parentId: String? = null,
    val wordCount: Int = 0,
    val totalWordCount: Int = 0,
    val isActive: Boolean = true,
    val subcategoriesJson: String = "[]",
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "reading_passages",
    primaryKeys = ["userId", "id"],
    indices = [
        Index(value = ["userId", "level"]),
        Index(value = ["userId", "categoryId"]),
        Index(value = ["userId", "status"]),
        Index(value = ["userId", "updatedAtMs"])
    ]
)
data class ReadingEntity(
    val userId: String,
    val id: String,
    val title: String,
    val slug: String = "",
    val level: String = "A1",
    val categoryId: String = "",
    val categoryName: String = "",
    val estimatedMinutes: Int = 3,
    val sentenceCount: Int = 0,
    val vocabCount: Int = 0,
    val questionCount: Int = 0,
    val isPublished: Boolean = true,
    val englishText: String = "",
    val bengaliTranslation: String = "",
    val sentencesJson: String = "[]",
    val vocabularyJson: String = "[]",
    val questionsJson: String = "[]",
    val attemptsJson: String = "[]",
    val audioUrl: String? = null,
    val localAudioPath: String? = null,
    val hasFullDetail: Boolean = false,
    val status: String = "not_started",
    val lastSentenceIndex: Int = 0,
    val lastSentenceId: String = "",
    val readSentenceIdsJson: String = "[]",
    val progressPercent: Int = 0,
    val totalSeconds: Int = 0,
    val lastReadAt: String? = null,
    val completedAt: String? = null,
    val isOfflineDownloaded: Boolean = false,
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "sentence_patterns",
    primaryKeys = ["userId", "id"],
    indices = [
        Index(value = ["userId", "categoryName"]),
        Index(value = ["userId", "orderIndex"])
    ]
)
data class SentencePatternEntity(
    val userId: String,
    val id: String,
    val title: String,
    val meaning: String,
    val categoryName: String = "All",
    val explanation: String = "",
    val sentenceStructure: String = "",
    val isPremium: Boolean = false,
    val orderIndex: Int = 0,
    val sentenceCount: Int = 0,
    val audioTotal: Int = 0,
    val audioReady: Int = 0,
    val titleAudioUrl: String? = null,
    val titleAudioLocalPath: String? = null,
    val meaningAudioUrl: String? = null,
    val meaningAudioLocalPath: String? = null,
    val examplesJson: String = "[]",
    val exercisesJson: String = "[]",
    val hasFullDetail: Boolean = false,
    val isCompleted: Boolean = false,
    val completedAtMs: Long? = null,
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "learning_progress",
    primaryKeys = ["userId", "progressKey"],
    indices = [
        Index(value = ["userId", "moduleType"]),
        Index(value = ["userId", "syncState"])
    ]
)
data class LearningProgressEntity(
    val userId: String,
    val progressKey: String,
    val moduleType: String, // vocabulary | reading | pattern | course | quiz | student_dashboard
    val entityId: String,
    val status: String = "active",
    val progressPercent: Int = 0,
    val score: Int? = null,
    val payloadJson: String = "{}",
    val syncState: String = "SYNCED", // SYNCED | PENDING | FAILED
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "downloaded_content",
    primaryKeys = ["userId", "contentId"],
    indices = [
        Index(value = ["userId", "parentId"]),
        Index(value = ["userId", "courseId"]),
        Index(value = ["userId", "moduleId"]),
        Index(value = ["userId", "lessonId"]),
        Index(value = ["userId", "status"])
    ]
)
data class DownloadedContentEntity(
    val userId: String,
    val contentId: String,
    val parentId: String = "",
    val courseId: String = "",
    val moduleId: String = "",
    val lessonId: String = "",
    val contentType: String = "lesson", // lesson | module | course | reading | pattern | vocabulary
    val mediaType: String = "bundle", // image | audio | pdf | video | bundle
    val title: String = "",
    val remoteUrl: String = "",
    val localPath: String = "",
    val fileSizeBytes: Long = 0L,
    val downloadedBytes: Long = 0L,
    val progressPercent: Int = 0,
    val checksumSha256: String = "",
    val status: String = "QUEUED", // QUEUED | DOWNLOADING | PAUSED | COMPLETED | FAILED | CANCELLED
    val errorMessage: String? = null,
    val isAuthorizedOffline: Boolean = true,
    val createdAtMs: Long = 0L,
    val updatedAtMs: Long = 0L
)

@Entity(
    tableName = "pending_sync_operations",
    primaryKeys = ["operationId"],
    indices = [
        Index(value = ["userId", "syncStatus", "createdAtMs"]),
        Index(value = ["idempotencyKey"])
    ]
)
data class PendingSyncEntity(
    val operationId: String,
    val userId: String,
    val operationType: String,
    val entityId: String,
    val payloadJson: String,
    val idempotencyKey: String,
    val createdAtMs: Long,
    val syncStatus: String = SyncStatus.PENDING,
    val retryCount: Int = 0,
    val maxRetries: Int = 5,
    val lastError: String? = null,
    val nextRetryAtMs: Long = 0L,
    val updatedAtMs: Long = 0L
)

object SyncStatus {
    const val PENDING = "PENDING"
    const val IN_PROGRESS = "IN_PROGRESS"
    const val SYNCED = "SYNCED"
    const val FAILED_RETRYABLE = "FAILED_RETRYABLE"
    const val FAILED_PERMANENT = "FAILED_PERMANENT"
}

object DownloadState {
    const val QUEUED = "QUEUED"
    const val DOWNLOADING = "DOWNLOADING"
    const val PAUSED = "PAUSED"
    const val COMPLETED = "COMPLETED"
    const val FAILED = "FAILED"
    const val CANCELLED = "CANCELLED"
}

object PendingOperationType {
    const val VOCAB_LEARN = "VOCAB_LEARN"
    const val VOCAB_REVIEW = "VOCAB_REVIEW"
    const val VOCAB_FAVORITE = "VOCAB_FAVORITE"
    const val VOCAB_QUIZ_SUBMIT = "VOCAB_QUIZ_SUBMIT"
    const val VOCAB_SETTINGS_UPDATE = "VOCAB_SETTINGS_UPDATE"
    const val READING_PROGRESS = "READING_PROGRESS"
    const val READING_ATTEMPT = "READING_ATTEMPT"
    const val READING_SAVE_WORD = "READING_SAVE_WORD"
    const val READING_SETTINGS_UPDATE = "READING_SETTINGS_UPDATE"
    const val PATTERN_PROGRESS = "PATTERN_PROGRESS"
    const val LESSON_PROGRESS = "LESSON_PROGRESS"
    const val STUDENT_ACTIVITY = "STUDENT_ACTIVITY"
}
