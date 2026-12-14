package com.example

import android.content.Context
import androidx.room.Room
import androidx.sqlite.db.SupportSQLiteDatabase
import androidx.sqlite.db.SupportSQLiteOpenHelper
import androidx.sqlite.db.framework.FrameworkSQLiteOpenHelperFactory
import androidx.test.core.app.ApplicationProvider
import com.example.data.local.CachedCourseEntity
import com.example.data.local.CachedLessonEntity
import com.example.data.local.CachedLessonProgressEntity
import com.example.data.local.CachedModuleEntity
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.DownloadState
import com.example.data.local.DownloadedContentEntity
import com.example.data.local.LearningProgressEntity
import com.example.data.local.PendingOperationType
import com.example.data.local.PendingSyncEntity
import com.example.data.local.ReadingEntity
import com.example.data.local.SentencePatternEntity
import com.example.data.local.SyncStatus
import com.example.data.local.VocabularyCategoryEntity
import com.example.data.local.VocabularyEntity
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.runTest
import org.junit.After
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Before
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
import java.io.File

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class OfflineDatabaseMigrationTest {

    private lateinit var context: Context
    private lateinit var db: CourseOfflineDatabase

    @Before
    fun setUp() {
        context = ApplicationProvider.getApplicationContext()
        db = Room.inMemoryDatabaseBuilder(context, CourseOfflineDatabase::class.java)
            .allowMainThreadQueries()
            .build()
    }

    @After
    fun tearDown() {
        db.close()
    }

    @Test
    fun `inMemory database supports full CRUD and strict userId isolation across all DAOs`() = runTest {
        val now = 1_700_000_000_000L

        // Vocabulary + Categories
        db.vocabularyDao().upsertCategories(
            listOf(
                VocabularyCategoryEntity(userId = "u1", id = "cat_1", name = "Travel", wordCount = 12),
                VocabularyCategoryEntity(userId = "u2", id = "cat_1", name = "Travel", wordCount = 5)
            )
        )
        db.vocabularyDao().upsertWords(
            listOf(
                VocabularyEntity(
                    userId = "u1",
                    id = "w1",
                    word = "boarding",
                    meaning = "বোর্ডিং",
                    level = "A2",
                    categoryId = "cat_1",
                    status = "learning",
                    isInDailyList = true,
                    dailyListDate = "2026-11-29",
                    updatedAtMs = now
                ),
                VocabularyEntity(
                    userId = "u2",
                    id = "w1",
                    word = "boarding",
                    meaning = "বোর্ডিং",
                    level = "A2",
                    status = "new",
                    updatedAtMs = now
                )
            )
        )
        db.vocabularyDao().updateFavorite("u1", "w1", true, now + 100)

        val u1Words = db.vocabularyDao().observeWords("u1").first()
        val u2Words = db.vocabularyDao().observeWords("u2").first()
        assertEquals(1, u1Words.size)
        assertTrue(u1Words.first().isFavorite)
        assertEquals(1, db.vocabularyDao().getDailyWords("u1").size)
        assertEquals(1, u2Words.size)
        assertFalse(u2Words.first().isFavorite)

        // Reading
        db.readingDao().upsertPassage(
            ReadingEntity(
                userId = "u1",
                id = "p1",
                title = "Morning Market",
                level = "A1",
                categoryId = "rc1",
                englishText = "The market opens early.",
                bengaliTranslation = "বাজার সকালে খোলে।",
                hasFullDetail = true,
                status = "in_progress",
                updatedAtMs = now
            )
        )
        assertNotNull(db.readingDao().getPassageById("u1", "p1"))
        assertNull(db.readingDao().getPassageById("u2", "p1"))

        // Sentence Patterns
        db.sentencePatternDao().upsertPattern(
            SentencePatternEntity(
                userId = "u1",
                id = "pat_1",
                title = "I feel like...",
                meaning = "আমার ... করতে ইচ্ছা করছে",
                categoryName = "Daily",
                hasFullDetail = true,
                updatedAtMs = now
            )
        )
        db.sentencePatternDao().markPatternCompleted("u1", "pat_1", true, now + 50, now + 50)
        assertTrue(db.sentencePatternDao().getPatternById("u1", "pat_1")?.isCompleted == true)

        // Learning Progress
        db.learningProgressDao().upsert(
            LearningProgressEntity(
                userId = "u1",
                progressKey = "vocab_dashboard",
                moduleType = "vocabulary",
                entityId = "vocab_dashboard",
                status = "active",
                progressPercent = 70,
                syncState = SyncStatus.PENDING,
                updatedAtMs = now
            )
        )
        assertEquals(70, db.learningProgressDao().getByKey("u1", "vocab_dashboard")?.progressPercent)

        // Downloaded Content
        db.downloadedContentDao().upsert(
            DownloadedContentEntity(
                userId = "u1",
                contentId = "dl_1",
                courseId = "c1",
                lessonId = "l1",
                mediaType = "pdf",
                title = "Grammar PDF",
                remoteUrl = "https://cdn.example.com/g.pdf",
                localPath = "/tmp/g.pdf",
                status = DownloadState.COMPLETED,
                progressPercent = 100,
                createdAtMs = now,
                updatedAtMs = now
            )
        )
        assertEquals(1, db.downloadedContentDao().getCompletedForUser("u1").size)

        // Pending Sync
        db.pendingSyncDao().upsert(
            PendingSyncEntity(
                operationId = "op_1",
                userId = "u1",
                operationType = PendingOperationType.VOCAB_LEARN,
                entityId = "w1",
                payloadJson = """{"vocabularyId":"w1","knowsWord":true}""",
                idempotencyKey = "k1",
                createdAtMs = now,
                updatedAtMs = now
            )
        )
        assertEquals(1, db.pendingSyncDao().getPendingCount("u1"))
        assertEquals(0, db.pendingSyncDao().getPendingCount("u2"))

        // Courses
        db.courseDao().upsertCourses(
            listOf(
                CachedCourseEntity(
                    userId = "u1",
                    courseId = "c1",
                    title = "Spoken English",
                    slug = "spoken-english",
                    subtitle = "30 Days",
                    description = "Desc",
                    thumbnailUrl = "",
                    thumbnailPublicId = "",
                    level = "A1",
                    category = "Speaking",
                    durationDays = 30,
                    isPremium = false,
                    price = 0.0,
                    isPublished = true,
                    totalModules = 1,
                    totalLessons = 1,
                    completedLessons = 0,
                    completionPercentage = 0,
                    enrollmentStatus = "in_progress",
                    continueLessonId = "l1",
                    hasAccess = true,
                    isPurchased = true,
                    isOfflineAvailable = false,
                    updatedAt = null,
                    cachedAtMs = now
                )
            )
        )
        db.courseDao().upsertModules(
            listOf(CachedModuleEntity("u1", "m1", "c1", "Module 1", "Desc", 1, true, 1, null))
        )
        db.courseDao().upsertLessons(
            listOf(CachedLessonEntity("u1", "l1", "c1", "m1", "Lesson 1", "", "", 1, 10, false, true, false, 1, "pdf", "[]", true, null))
        )
        db.courseDao().upsertSingleProgress(
            CachedLessonProgressEntity("u1", "l1", "c1", "m1", true, 100, "b1", 0, null, null, null, pendingSync = true)
        )
        assertEquals(1, db.courseDao().getPendingSyncProgress("u1").size)
    }

    @Test
    fun `migration 1 to 2 to 3 upgrades legacy SQLite database and preserves existing course rows`() = runTest {
        val dbFile = File(context.cacheDir, "migration_test_${System.nanoTime()}.db")
        if (dbFile.exists()) dbFile.delete()

        val helperV1: SupportSQLiteOpenHelper = FrameworkSQLiteOpenHelperFactory().create(
            SupportSQLiteOpenHelper.Configuration.builder(context)
                .name(dbFile.absolutePath)
                .callback(object : SupportSQLiteOpenHelper.Callback(1) {
                    override fun onCreate(db: SupportSQLiteDatabase) {
                        db.execSQL(
                            """
                            CREATE TABLE IF NOT EXISTS `cached_courses` (
                                `userId` TEXT NOT NULL, `courseId` TEXT NOT NULL, `title` TEXT NOT NULL,
                                `slug` TEXT NOT NULL, `subtitle` TEXT NOT NULL, `description` TEXT NOT NULL,
                                `thumbnailUrl` TEXT NOT NULL, `thumbnailPublicId` TEXT NOT NULL, `level` TEXT NOT NULL,
                                `category` TEXT NOT NULL, `durationDays` INTEGER NOT NULL, `isPremium` INTEGER NOT NULL,
                                `price` REAL NOT NULL, `isPublished` INTEGER NOT NULL, `totalModules` INTEGER NOT NULL,
                                `totalLessons` INTEGER NOT NULL, `completedLessons` INTEGER NOT NULL,
                                `completionPercentage` INTEGER NOT NULL, `enrollmentStatus` TEXT NOT NULL,
                                `continueLessonId` TEXT, `hasAccess` INTEGER NOT NULL,
                                `isOfflineAvailable` INTEGER NOT NULL, `updatedAt` TEXT, `cachedAtMs` INTEGER NOT NULL,
                                PRIMARY KEY(`userId`, `courseId`)
                            )
                            """.trimIndent()
                        )
                        db.execSQL(
                            """
                            CREATE TABLE IF NOT EXISTS `cached_modules` (
                                `userId` TEXT NOT NULL, `moduleId` TEXT NOT NULL, `courseId` TEXT NOT NULL,
                                `title` TEXT NOT NULL, `description` TEXT NOT NULL, `moduleOrder` INTEGER NOT NULL,
                                `isPublished` INTEGER NOT NULL, `lessonCount` INTEGER NOT NULL, `updatedAt` TEXT,
                                PRIMARY KEY(`userId`, `moduleId`)
                            )
                            """.trimIndent()
                        )
                        db.execSQL(
                            """
                            CREATE TABLE IF NOT EXISTS `cached_lessons` (
                                `userId` TEXT NOT NULL, `lessonId` TEXT NOT NULL, `courseId` TEXT NOT NULL,
                                `moduleId` TEXT NOT NULL, `title` TEXT NOT NULL, `subtitle` TEXT NOT NULL,
                                `description` TEXT NOT NULL, `lessonOrder` INTEGER NOT NULL,
                                `estimatedDurationMinutes` INTEGER NOT NULL, `isPremium` INTEGER NOT NULL,
                                `isPublished` INTEGER NOT NULL, `isLocked` INTEGER NOT NULL,
                                `contentCount` INTEGER NOT NULL, `contentTypesCsv` TEXT NOT NULL,
                                `contentJson` TEXT NOT NULL, `hasFullContent` INTEGER NOT NULL, `updatedAt` TEXT,
                                PRIMARY KEY(`userId`, `lessonId`)
                            )
                            """.trimIndent()
                        )
                        db.execSQL(
                            """
                            CREATE TABLE IF NOT EXISTS `cached_lesson_progress` (
                                `userId` TEXT NOT NULL, `lessonId` TEXT NOT NULL, `courseId` TEXT NOT NULL,
                                `moduleId` TEXT NOT NULL, `isCompleted` INTEGER NOT NULL,
                                `progressPercentage` INTEGER NOT NULL, `lastContentId` TEXT NOT NULL,
                                `lastPositionSeconds` INTEGER NOT NULL, `startedAt` TEXT, `completedAt` TEXT,
                                `updatedAt` TEXT, `pendingSync` INTEGER NOT NULL,
                                PRIMARY KEY(`userId`, `lessonId`)
                            )
                            """.trimIndent()
                        )
                    }

                    override fun onUpgrade(db: SupportSQLiteDatabase, oldVersion: Int, newVersion: Int) = Unit
                })
                .build()
        )

        helperV1.writableDatabase.use { v1Db ->
            v1Db.execSQL(
                """
                INSERT INTO cached_courses (
                    userId, courseId, title, slug, subtitle, description,
                    thumbnailUrl, thumbnailPublicId, level, category, durationDays,
                    isPremium, price, isPublished, totalModules, totalLessons,
                    completedLessons, completionPercentage, enrollmentStatus,
                    continueLessonId, hasAccess, isOfflineAvailable, updatedAt, cachedAtMs
                ) VALUES (
                    'legacy_user', 'course_legacy', 'Legacy Course', 'legacy-course', 'Sub', 'Desc',
                    '', '', 'A1', 'Grammar', 10,
                    0, 0.0, 1, 2, 5,
                    1, 20, 'in_progress',
                    NULL, 1, 0, NULL, 123456
                )
                """.trimIndent()
            )
        }
        helperV1.close()

        val migratedRoomDb = Room.databaseBuilder(context, CourseOfflineDatabase::class.java, dbFile.absolutePath)
            .addMigrations(
                CourseOfflineDatabase.MIGRATION_1_2,
                CourseOfflineDatabase.MIGRATION_2_3,
                CourseOfflineDatabase.MIGRATION_3_4,
                CourseOfflineDatabase.MIGRATION_4_5,
                CourseOfflineDatabase.MIGRATION_5_6
            )
            .allowMainThreadQueries()
            .build()

        try {
            val preserved = migratedRoomDb.courseDao().getCourse("legacy_user", "course_legacy")
            assertNotNull(preserved)
            assertEquals("Legacy Course", preserved!!.title)
            assertFalse(preserved.isPurchased)

            // Verify all v3/v6 tables are writable & queryable after migration
            migratedRoomDb.vocabularyDao().upsertWords(
                listOf(
                    VocabularyEntity(
                        userId = "legacy_user",
                        id = "w_migrated",
                        word = "go",
                        meaning = "যাওয়া",
                        partOfSpeech = "verb",
                        verbFormV1 = "go",
                        verbFormV2 = "went",
                        verbFormV3 = "gone"
                    )
                )
            )
            assertEquals(1, migratedRoomDb.vocabularyDao().countWords("legacy_user", "ALL", "", 0, ""))
            val savedWord = migratedRoomDb.vocabularyDao().getWordsPage("legacy_user", "ALL", "", 0, "", 10, 0).first()
            assertEquals("go", savedWord.verbFormV1)
            assertEquals("went", savedWord.verbFormV2)
            assertEquals("gone", savedWord.verbFormV3)

            migratedRoomDb.sentencePatternDao().upsertPattern(
                SentencePatternEntity(
                    userId = "legacy_user",
                    id = "pat_migrated",
                    title = "Be used to + Verb-ing",
                    meaning = "অভ্যস্ত হওয়া",
                    level = "B1"
                )
            )
            val savedPattern = migratedRoomDb.sentencePatternDao().getPatternById("legacy_user", "pat_migrated")
            assertNotNull(savedPattern)
            assertEquals("B1", savedPattern!!.level)

            migratedRoomDb.pendingSyncDao().upsert(
                PendingSyncEntity(
                    operationId = "op_mig",
                    userId = "legacy_user",
                    operationType = PendingOperationType.PATTERN_PROGRESS,
                    entityId = "p1",
                    payloadJson = "{}",
                    idempotencyKey = "k_mig",
                    createdAtMs = 1L
                )
            )
            assertEquals(1, migratedRoomDb.pendingSyncDao().getPendingCount("legacy_user"))
        } finally {
            migratedRoomDb.close()
            dbFile.delete()
        }
    }
}
