package com.example.data.local

import android.content.Context
import androidx.paging.PagingSource
import androidx.room.Dao
import androidx.room.Database
import androidx.room.Insert
import androidx.room.OnConflictStrategy
import androidx.room.Query
import androidx.room.Room
import androidx.room.RoomDatabase
import androidx.room.migration.Migration
import androidx.sqlite.db.SupportSQLiteDatabase
import kotlinx.coroutines.flow.Flow

@androidx.room.Entity(tableName = "cached_courses", primaryKeys = ["userId", "courseId"])
data class CachedCourseEntity(
    val userId: String,
    val courseId: String,
    val title: String,
    val slug: String,
    val subtitle: String,
    val description: String,
    val thumbnailUrl: String,
    val thumbnailPublicId: String,
    val level: String,
    val category: String,
    val durationDays: Int,
    val isPremium: Boolean,
    val price: Double,
    val isPublished: Boolean,
    val totalModules: Int,
    val totalLessons: Int,
    val completedLessons: Int,
    val completionPercentage: Int,
    val enrollmentStatus: String,
    val continueLessonId: String?,
    val hasAccess: Boolean,
    val isPurchased: Boolean = false,
    val isOfflineAvailable: Boolean,
    val updatedAt: String?,
    val cachedAtMs: Long
)

@androidx.room.Entity(tableName = "cached_modules", primaryKeys = ["userId", "moduleId"])
data class CachedModuleEntity(
    val userId: String,
    val moduleId: String,
    val courseId: String,
    val title: String,
    val description: String,
    val moduleOrder: Int,
    val isPublished: Boolean,
    val lessonCount: Int,
    val updatedAt: String?
)

@androidx.room.Entity(tableName = "cached_lessons", primaryKeys = ["userId", "lessonId"])
data class CachedLessonEntity(
    val userId: String,
    val lessonId: String,
    val courseId: String,
    val moduleId: String,
    val title: String,
    val subtitle: String,
    val description: String,
    val lessonOrder: Int,
    val estimatedDurationMinutes: Int,
    val isPremium: Boolean,
    val isPublished: Boolean,
    val isLocked: Boolean,
    val contentCount: Int,
    val contentTypesCsv: String,
    val contentJson: String,
    val hasFullContent: Boolean,
    val updatedAt: String?
)

@androidx.room.Entity(tableName = "cached_lesson_progress", primaryKeys = ["userId", "lessonId"])
data class CachedLessonProgressEntity(
    val userId: String,
    val lessonId: String,
    val courseId: String,
    val moduleId: String,
    val isCompleted: Boolean,
    val progressPercentage: Int,
    val lastContentId: String,
    val lastPositionSeconds: Int,
    val startedAt: String?,
    val completedAt: String?,
    val updatedAt: String?,
    val pendingSync: Boolean
)

@Dao
interface CourseOfflineDao {
    @Query("SELECT * FROM cached_courses WHERE userId = :userId ORDER BY updatedAt DESC, title ASC")
    fun observeCourses(userId: String): Flow<List<CachedCourseEntity>>

    @Query(
        """
        SELECT * FROM cached_courses
        WHERE userId = :userId
          AND (:level = '' OR :level = 'ALL' OR LOWER(level) = LOWER(:level))
          AND (:category = '' OR LOWER(category) = LOWER(:category))
          AND (:search = '' OR title LIKE '%' || :search || '%' OR subtitle LIKE '%' || :search || '%' OR category LIKE '%' || :search || '%')
        ORDER BY updatedAt DESC, title ASC
        """
    )
    fun pagingCourses(
        userId: String,
        level: String,
        category: String,
        search: String
    ): PagingSource<Int, CachedCourseEntity>

    @Query("SELECT * FROM cached_courses WHERE userId = :userId ORDER BY updatedAt DESC, title ASC")
    suspend fun getCourses(userId: String): List<CachedCourseEntity>

    @Query("SELECT * FROM cached_courses WHERE userId = :userId AND courseId = :courseId LIMIT 1")
    suspend fun getCourse(userId: String, courseId: String): CachedCourseEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertCourses(items: List<CachedCourseEntity>)

    @Query("UPDATE cached_courses SET isOfflineAvailable = :available WHERE userId = :userId AND courseId = :courseId")
    suspend fun setCourseOfflineAvailable(userId: String, courseId: String, available: Boolean)

    @Query("SELECT * FROM cached_modules WHERE userId = :userId AND courseId = :courseId ORDER BY moduleOrder ASC")
    suspend fun getModulesForCourse(userId: String, courseId: String): List<CachedModuleEntity>

    @Query("SELECT * FROM cached_modules WHERE userId = :userId AND moduleId = :moduleId LIMIT 1")
    suspend fun getModule(userId: String, moduleId: String): CachedModuleEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertModules(items: List<CachedModuleEntity>)

    @Query("DELETE FROM cached_modules WHERE userId = :userId AND courseId = :courseId")
    suspend fun deleteModulesForCourse(userId: String, courseId: String)

    @Query("SELECT * FROM cached_lessons WHERE userId = :userId AND courseId = :courseId ORDER BY lessonOrder ASC")
    suspend fun getLessonsForCourse(userId: String, courseId: String): List<CachedLessonEntity>

    @Query("SELECT * FROM cached_lessons WHERE userId = :userId AND moduleId = :moduleId ORDER BY lessonOrder ASC")
    suspend fun getLessonsForModule(userId: String, moduleId: String): List<CachedLessonEntity>

    @Query("SELECT * FROM cached_lessons WHERE userId = :userId AND lessonId = :lessonId LIMIT 1")
    suspend fun getLesson(userId: String, lessonId: String): CachedLessonEntity?

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertLessons(items: List<CachedLessonEntity>)

    @Query("DELETE FROM cached_lessons WHERE userId = :userId AND courseId = :courseId")
    suspend fun deleteLessonsForCourse(userId: String, courseId: String)

    @Query("SELECT * FROM cached_lesson_progress WHERE userId = :userId AND courseId = :courseId")
    suspend fun getProgressForCourse(userId: String, courseId: String): List<CachedLessonProgressEntity>

    @Query("SELECT * FROM cached_lesson_progress WHERE userId = :userId AND lessonId = :lessonId LIMIT 1")
    suspend fun getLessonProgress(userId: String, lessonId: String): CachedLessonProgressEntity?

    @Query("SELECT * FROM cached_lesson_progress WHERE userId = :userId AND pendingSync = 1")
    suspend fun getPendingSyncProgress(userId: String): List<CachedLessonProgressEntity>

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertProgress(items: List<CachedLessonProgressEntity>)

    @Insert(onConflict = OnConflictStrategy.REPLACE)
    suspend fun upsertSingleProgress(item: CachedLessonProgressEntity)

    @Query("DELETE FROM cached_courses WHERE userId = :userId")
    suspend fun deleteCoursesForUser(userId: String)

    @Query("DELETE FROM cached_modules WHERE userId = :userId")
    suspend fun deleteModulesForUser(userId: String)

    @Query("DELETE FROM cached_lessons WHERE userId = :userId")
    suspend fun deleteLessonsForUser(userId: String)

    @Query("DELETE FROM cached_lesson_progress WHERE userId = :userId")
    suspend fun deleteProgressForUser(userId: String)
}

@Database(
    entities = [
        CachedCourseEntity::class,
        CachedModuleEntity::class,
        CachedLessonEntity::class,
        CachedLessonProgressEntity::class,
        VocabularyEntity::class,
        VocabularyCategoryEntity::class,
        ReadingEntity::class,
        SentencePatternEntity::class,
        LearningProgressEntity::class,
        DownloadedContentEntity::class,
        PendingSyncEntity::class
    ],
    version = 6,
    exportSchema = false
)
abstract class CourseOfflineDatabase : RoomDatabase() {
    abstract fun courseDao(): CourseOfflineDao
    abstract fun vocabularyDao(): VocabularyDao
    abstract fun readingDao(): ReadingDao
    abstract fun sentencePatternDao(): SentencePatternDao
    abstract fun learningProgressDao(): LearningProgressDao
    abstract fun downloadedContentDao(): DownloadedContentDao
    abstract fun pendingSyncDao(): PendingSyncDao

    companion object {
        const val DATABASE_NAME = "course_offline_cache.db"

        @Volatile
        private var INSTANCE: CourseOfflineDatabase? = null

        val MIGRATION_1_2: Migration = object : Migration(1, 2) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "ALTER TABLE cached_courses ADD COLUMN isPurchased INTEGER NOT NULL DEFAULT 0"
                )
            }
        }

        val MIGRATION_2_3: Migration = object : Migration(2, 3) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `vocabulary_items` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `word` TEXT NOT NULL,
                        `slug` TEXT NOT NULL,
                        `meaning` TEXT NOT NULL,
                        `pronunciation` TEXT NOT NULL,
                        `audioUrl` TEXT,
                        `localAudioPath` TEXT,
                        `imageUrl` TEXT,
                        `localImagePath` TEXT,
                        `partOfSpeech` TEXT NOT NULL,
                        `level` TEXT NOT NULL,
                        `categoryId` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `examplesJson` TEXT NOT NULL,
                        `synonymsJson` TEXT NOT NULL,
                        `antonymsJson` TEXT NOT NULL,
                        `tagsJson` TEXT NOT NULL,
                        `difficulty` INTEGER NOT NULL,
                        `isPublished` INTEGER NOT NULL,
                        `sortOrder` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `isFavorite` INTEGER NOT NULL,
                        `isKnown` INTEGER NOT NULL,
                        `correctCount` INTEGER NOT NULL,
                        `wrongCount` INTEGER NOT NULL,
                        `reviewCount` INTEGER NOT NULL,
                        `intervalDays` INTEGER NOT NULL,
                        `easeFactor` REAL NOT NULL,
                        `repetition` INTEGER NOT NULL,
                        `lastQuality` INTEGER,
                        `nextReviewAt` TEXT,
                        `learnedAt` TEXT,
                        `isInDailyList` INTEGER NOT NULL,
                        `dailyListDate` TEXT,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_categoryId` ON `vocabulary_items` (`userId`, `categoryId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_level` ON `vocabulary_items` (`userId`, `level`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_status` ON `vocabulary_items` (`userId`, `status`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_isFavorite` ON `vocabulary_items` (`userId`, `isFavorite`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_isInDailyList` ON `vocabulary_items` (`userId`, `isInDailyList`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_nextReviewAt` ON `vocabulary_items` (`userId`, `nextReviewAt`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_sortOrder` ON `vocabulary_items` (`userId`, `sortOrder`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `vocabulary_categories` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `name` TEXT NOT NULL,
                        `slug` TEXT NOT NULL,
                        `description` TEXT NOT NULL,
                        `icon` TEXT NOT NULL,
                        `parentId` TEXT,
                        `wordCount` INTEGER NOT NULL,
                        `totalWordCount` INTEGER NOT NULL,
                        `isActive` INTEGER NOT NULL,
                        `subcategoriesJson` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `reading_passages` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `slug` TEXT NOT NULL,
                        `level` TEXT NOT NULL,
                        `categoryId` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `estimatedMinutes` INTEGER NOT NULL,
                        `sentenceCount` INTEGER NOT NULL,
                        `vocabCount` INTEGER NOT NULL,
                        `questionCount` INTEGER NOT NULL,
                        `isPublished` INTEGER NOT NULL,
                        `englishText` TEXT NOT NULL,
                        `bengaliTranslation` TEXT NOT NULL,
                        `sentencesJson` TEXT NOT NULL,
                        `vocabularyJson` TEXT NOT NULL,
                        `questionsJson` TEXT NOT NULL,
                        `attemptsJson` TEXT NOT NULL,
                        `audioUrl` TEXT,
                        `localAudioPath` TEXT,
                        `hasFullDetail` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `lastSentenceIndex` INTEGER NOT NULL,
                        `lastSentenceId` TEXT NOT NULL,
                        `readSentenceIdsJson` TEXT NOT NULL,
                        `progressPercent` INTEGER NOT NULL,
                        `totalSeconds` INTEGER NOT NULL,
                        `lastReadAt` TEXT,
                        `completedAt` TEXT,
                        `isOfflineDownloaded` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_level` ON `reading_passages` (`userId`, `level`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_categoryId` ON `reading_passages` (`userId`, `categoryId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_status` ON `reading_passages` (`userId`, `status`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_updatedAtMs` ON `reading_passages` (`userId`, `updatedAtMs`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `sentence_patterns` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `meaning` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `explanation` TEXT NOT NULL,
                        `sentenceStructure` TEXT NOT NULL,
                        `isPremium` INTEGER NOT NULL,
                        `orderIndex` INTEGER NOT NULL,
                        `sentenceCount` INTEGER NOT NULL,
                        `audioTotal` INTEGER NOT NULL,
                        `audioReady` INTEGER NOT NULL,
                        `titleAudioUrl` TEXT,
                        `titleAudioLocalPath` TEXT,
                        `meaningAudioUrl` TEXT,
                        `meaningAudioLocalPath` TEXT,
                        `examplesJson` TEXT NOT NULL,
                        `exercisesJson` TEXT NOT NULL,
                        `hasFullDetail` INTEGER NOT NULL,
                        `isCompleted` INTEGER NOT NULL,
                        `completedAtMs` INTEGER,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_sentence_patterns_userId_categoryName` ON `sentence_patterns` (`userId`, `categoryName`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_sentence_patterns_userId_orderIndex` ON `sentence_patterns` (`userId`, `orderIndex`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `learning_progress` (
                        `userId` TEXT NOT NULL,
                        `progressKey` TEXT NOT NULL,
                        `moduleType` TEXT NOT NULL,
                        `entityId` TEXT NOT NULL,
                        `status` TEXT NOT NULL,
                        `progressPercent` INTEGER NOT NULL,
                        `score` INTEGER,
                        `payloadJson` TEXT NOT NULL,
                        `syncState` TEXT NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `progressKey`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_learning_progress_userId_moduleType` ON `learning_progress` (`userId`, `moduleType`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_learning_progress_userId_syncState` ON `learning_progress` (`userId`, `syncState`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `downloaded_content` (
                        `userId` TEXT NOT NULL,
                        `contentId` TEXT NOT NULL,
                        `parentId` TEXT NOT NULL,
                        `courseId` TEXT NOT NULL,
                        `moduleId` TEXT NOT NULL,
                        `lessonId` TEXT NOT NULL,
                        `contentType` TEXT NOT NULL,
                        `mediaType` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `remoteUrl` TEXT NOT NULL,
                        `localPath` TEXT NOT NULL,
                        `fileSizeBytes` INTEGER NOT NULL,
                        `downloadedBytes` INTEGER NOT NULL,
                        `progressPercent` INTEGER NOT NULL,
                        `checksumSha256` TEXT NOT NULL,
                        `status` TEXT NOT NULL,
                        `errorMessage` TEXT,
                        `isAuthorizedOffline` INTEGER NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `contentId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_downloaded_content_userId_parentId` ON `downloaded_content` (`userId`, `parentId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_downloaded_content_userId_courseId` ON `downloaded_content` (`userId`, `courseId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_downloaded_content_userId_moduleId` ON `downloaded_content` (`userId`, `moduleId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_downloaded_content_userId_lessonId` ON `downloaded_content` (`userId`, `lessonId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_downloaded_content_userId_status` ON `downloaded_content` (`userId`, `status`)")

                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `pending_sync_operations` (
                        `operationId` TEXT NOT NULL,
                        `userId` TEXT NOT NULL,
                        `operationType` TEXT NOT NULL,
                        `entityId` TEXT NOT NULL,
                        `payloadJson` TEXT NOT NULL,
                        `idempotencyKey` TEXT NOT NULL,
                        `createdAtMs` INTEGER NOT NULL,
                        `syncStatus` TEXT NOT NULL,
                        `retryCount` INTEGER NOT NULL,
                        `maxRetries` INTEGER NOT NULL,
                        `lastError` TEXT,
                        `nextRetryAtMs` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`operationId`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_pending_sync_operations_userId_syncStatus_createdAtMs` ON `pending_sync_operations` (`userId`, `syncStatus`, `createdAtMs`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_pending_sync_operations_idempotencyKey` ON `pending_sync_operations` (`idempotencyKey`)")
            }
        }

        val MIGRATION_3_4: Migration = object : Migration(3, 4) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL("DROP TABLE IF EXISTS `vocabulary_items`")
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `vocabulary_items` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `word` TEXT NOT NULL,
                        `slug` TEXT NOT NULL,
                        `meaning` TEXT NOT NULL,
                        `pronunciation` TEXT NOT NULL,
                        `imageUrl` TEXT,
                        `localImagePath` TEXT,
                        `partOfSpeech` TEXT NOT NULL,
                        `level` TEXT NOT NULL,
                        `categoryId` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `examplesJson` TEXT NOT NULL,
                        `synonymsJson` TEXT NOT NULL,
                        `antonymsJson` TEXT NOT NULL,
                        `tagsJson` TEXT NOT NULL,
                        `difficulty` INTEGER NOT NULL,
                        `isPublished` INTEGER NOT NULL,
                        `sortOrder` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `isFavorite` INTEGER NOT NULL,
                        `isKnown` INTEGER NOT NULL,
                        `correctCount` INTEGER NOT NULL,
                        `wrongCount` INTEGER NOT NULL,
                        `reviewCount` INTEGER NOT NULL,
                        `intervalDays` INTEGER NOT NULL,
                        `easeFactor` REAL NOT NULL,
                        `repetition` INTEGER NOT NULL,
                        `lastQuality` INTEGER,
                        `nextReviewAt` TEXT,
                        `learnedAt` TEXT,
                        `isInDailyList` INTEGER NOT NULL,
                        `dailyListDate` TEXT,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_categoryId` ON `vocabulary_items` (`userId`, `categoryId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_level` ON `vocabulary_items` (`userId`, `level`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_status` ON `vocabulary_items` (`userId`, `status`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_isFavorite` ON `vocabulary_items` (`userId`, `isFavorite`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_isInDailyList` ON `vocabulary_items` (`userId`, `isInDailyList`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_nextReviewAt` ON `vocabulary_items` (`userId`, `nextReviewAt`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_vocabulary_items_userId_sortOrder` ON `vocabulary_items` (`userId`, `sortOrder`)")

                db.execSQL("DROP TABLE IF EXISTS `reading_passages`")
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `reading_passages` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `slug` TEXT NOT NULL,
                        `level` TEXT NOT NULL,
                        `categoryId` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `estimatedMinutes` INTEGER NOT NULL,
                        `sentenceCount` INTEGER NOT NULL,
                        `vocabCount` INTEGER NOT NULL,
                        `questionCount` INTEGER NOT NULL,
                        `isPublished` INTEGER NOT NULL,
                        `englishText` TEXT NOT NULL,
                        `bengaliTranslation` TEXT NOT NULL,
                        `sentencesJson` TEXT NOT NULL,
                        `vocabularyJson` TEXT NOT NULL,
                        `questionsJson` TEXT NOT NULL,
                        `attemptsJson` TEXT NOT NULL,
                        `hasFullDetail` INTEGER NOT NULL,
                        `status` TEXT NOT NULL,
                        `lastSentenceIndex` INTEGER NOT NULL,
                        `lastSentenceId` TEXT NOT NULL,
                        `readSentenceIdsJson` TEXT NOT NULL,
                        `progressPercent` INTEGER NOT NULL,
                        `totalSeconds` INTEGER NOT NULL,
                        `lastReadAt` TEXT,
                        `completedAt` TEXT,
                        `isOfflineDownloaded` INTEGER NOT NULL,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_level` ON `reading_passages` (`userId`, `level`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_categoryId` ON `reading_passages` (`userId`, `categoryId`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_status` ON `reading_passages` (`userId`, `status`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_reading_passages_userId_updatedAtMs` ON `reading_passages` (`userId`, `updatedAtMs`)")

                db.execSQL("DROP TABLE IF EXISTS `sentence_patterns`")
                db.execSQL(
                    """
                    CREATE TABLE IF NOT EXISTS `sentence_patterns` (
                        `userId` TEXT NOT NULL,
                        `id` TEXT NOT NULL,
                        `title` TEXT NOT NULL,
                        `meaning` TEXT NOT NULL,
                        `categoryName` TEXT NOT NULL,
                        `explanation` TEXT NOT NULL,
                        `sentenceStructure` TEXT NOT NULL,
                        `isPremium` INTEGER NOT NULL,
                        `orderIndex` INTEGER NOT NULL,
                        `sentenceCount` INTEGER NOT NULL,
                        `examplesJson` TEXT NOT NULL,
                        `exercisesJson` TEXT NOT NULL,
                        `hasFullDetail` INTEGER NOT NULL,
                        `isCompleted` INTEGER NOT NULL,
                        `completedAtMs` INTEGER,
                        `updatedAtMs` INTEGER NOT NULL,
                        PRIMARY KEY(`userId`, `id`)
                    )
                    """.trimIndent()
                )
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_sentence_patterns_userId_categoryName` ON `sentence_patterns` (`userId`, `categoryName`)")
                db.execSQL("CREATE INDEX IF NOT EXISTS `index_sentence_patterns_userId_orderIndex` ON `sentence_patterns` (`userId`, `orderIndex`)")
            }
        }

        val MIGRATION_4_5: Migration = object : Migration(4, 5) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "ALTER TABLE sentence_patterns ADD COLUMN level TEXT NOT NULL DEFAULT 'A1'"
                )
            }
        }

        val MIGRATION_5_6: Migration = object : Migration(5, 6) {
            override fun migrate(db: SupportSQLiteDatabase) {
                db.execSQL(
                    "ALTER TABLE vocabulary_items ADD COLUMN verbFormV1 TEXT NOT NULL DEFAULT ''"
                )
                db.execSQL(
                    "ALTER TABLE vocabulary_items ADD COLUMN verbFormV2 TEXT NOT NULL DEFAULT ''"
                )
                db.execSQL(
                    "ALTER TABLE vocabulary_items ADD COLUMN verbFormV3 TEXT NOT NULL DEFAULT ''"
                )
            }
        }

        fun getInstance(context: Context): CourseOfflineDatabase {
            return INSTANCE ?: synchronized(this) {
                INSTANCE ?: Room.databaseBuilder(
                    context.applicationContext,
                    CourseOfflineDatabase::class.java,
                    DATABASE_NAME
                )
                    .addMigrations(
                        MIGRATION_1_2,
                        MIGRATION_2_3,
                        MIGRATION_3_4,
                        MIGRATION_4_5,
                        MIGRATION_5_6
                    )
                    .build()
                    .also { INSTANCE = it }
            }
        }
    }
}
