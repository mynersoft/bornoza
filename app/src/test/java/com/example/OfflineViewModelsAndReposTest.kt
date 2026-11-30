package com.example

import android.app.Application
import android.content.Context
import androidx.lifecycle.SavedStateHandle
import androidx.room.Room
import androidx.test.core.app.ApplicationProvider
import com.example.core.common.UiState
import com.example.data.local.CachedCourseEntity
import com.example.data.local.CachedLessonEntity
import com.example.data.local.CachedModuleEntity
import com.example.data.local.CourseOfflineDatabase
import com.example.data.local.LearningProgressEntity
import com.example.data.local.OfflineCoreProvider
import com.example.data.local.ReadingEntity
import com.example.data.local.SentencePatternEntity
import com.example.data.local.SyncPreferencesDataStore
import com.example.data.local.SyncStatus
import com.example.data.local.VocabularyEntity
import com.example.data.repository.CourseRepository
import com.example.data.repository.PatternRepository
import com.example.data.repository.ReadingRepository
import com.example.data.repository.VocabularyRepository
import com.example.data.sync.PendingSyncQueue
import com.example.feature.vocabulary.VocabularyViewModel
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.ExperimentalCoroutinesApi
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.test.StandardTestDispatcher
import kotlinx.coroutines.test.advanceUntilIdle
import kotlinx.coroutines.test.resetMain
import kotlinx.coroutines.test.runTest
import kotlinx.coroutines.test.setMain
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

@OptIn(ExperimentalCoroutinesApi::class)
@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class OfflineViewModelsAndReposTest {

    private lateinit var app: Application
    private lateinit var db: CourseOfflineDatabase
    private lateinit var syncPrefs: SyncPreferencesDataStore
    private lateinit var queue: PendingSyncQueue
    private val mainDispatcher = StandardTestDispatcher()

    @Before
    fun setUp() {
        Dispatchers.setMain(mainDispatcher)
        app = ApplicationProvider.getApplicationContext()
        if (FirebaseApp.getApps(app).isEmpty()) {
            FirebaseApp.initializeApp(
                app,
                FirebaseOptions.Builder()
                    .setApiKey("test-api-key")
                    .setApplicationId("1:123456:android:test")
                    .setProjectId("test-project")
                    .build()
            )
        }
        OfflineCoreProvider.init(app)
        app.getSharedPreferences("english_ai_vocab_cache", Context.MODE_PRIVATE).edit().clear().commit()

        db = Room.inMemoryDatabaseBuilder(app, CourseOfflineDatabase::class.java)
            .allowMainThreadQueries()
            .build()
        syncPrefs = SyncPreferencesDataStore(app)
        queue = PendingSyncQueue(app, db.pendingSyncDao(), syncPrefs)
    }

    @After
    fun tearDown() {
        app.getSharedPreferences("english_ai_vocab_cache", Context.MODE_PRIVATE).edit().clear().commit()
        db.close()
        Dispatchers.resetMain()
    }

    @Test
    fun `VocabularyViewModel shows cached dashboard without error banner when network refresh fails offline`() = runTest {
        // Seed Room vocabulary + cached dashboard progress row for default uid
        db.learningProgressDao().upsert(
            LearningProgressEntity(
                userId = "default",
                progressKey = "vocab_dashboard",
                moduleType = "vocabulary",
                entityId = "vocab_dashboard",
                status = "active",
                progressPercent = 27,
                payloadJson = """
                    {
                      "greetingName": "Mahir",
                      "date": "2026-11-29",
                      "timezone": "Asia/Dhaka",
                      "streakDays": 2,
                      "dailyGoal": 30,
                      "newWordsDone": 8,
                      "isGoalCompleted": false,
                      "dueReviews": 0,
                      "totalLearned": 18,
                      "masteredCount": 3,
                      "categories": []
                    }
                """.trimIndent(),
                syncState = SyncStatus.SYNCED,
                updatedAtMs = System.currentTimeMillis()
            )
        )

        // Seed SharedPreferences vocab cache as real synced session does
        app.getSharedPreferences("english_ai_vocab_cache", Context.MODE_PRIVATE)
            .edit()
            .putString(
                "vocab_dashboard_json",
                """
                {
                  "greetingName": "Mahir",
                  "date": "2026-11-29",
                  "timezone": "Asia/Dhaka",
                  "streakDays": 2,
                  "dailyGoal": 30,
                  "newWordsDone": 8,
                  "isGoalCompleted": false,
                  "dueReviews": 0,
                  "totalLearned": 18,
                  "masteredCount": 3,
                  "categories": []
                }
                """.trimIndent()
            )
            .commit()

        val vocabRepo = VocabularyRepository(app, db, queue, syncPrefs)
        assertNotNull(vocabRepo.getCachedDashboardSuspend())

        val vm = VocabularyViewModel(app, SavedStateHandle())
        advanceUntilIdle()

        val state = vm.dashboardState.value
        assertTrue("Expected cached Success state instead of Error, got $state", state is UiState.Success)
        val dash = (state as UiState.Success).data
        assertEquals(8, dash.newWordsDone)
        assertEquals(18, dash.totalLearned)
        assertEquals(3, dash.masteredCount)
        assertTrue(dash.isFromOfflineCache)

        // Regression check: no alarming red backend/network error feedback shown over valid cache
        assertNull(vm.feedback.value.message)
        assertFalse(vm.feedback.value.isError)
    }

    @Test
    fun `ReadingRepository and PatternRepository serve cached Room content offline cleanly`() = runTest {
        db.readingDao().upsertPassage(
            ReadingEntity(
                userId = "default",
                id = "read_offline_1",
                title = "Rainy Evening",
                level = "A1",
                categoryId = "story",
                categoryName = "Stories",
                englishText = "Rain falls softly on the roof.",
                bengaliTranslation = "ছাদে মৃদু বৃষ্টি পড়ছে।",
                sentencesJson = """[{"id":"s1","index":0,"en":"Rain falls softly on the roof.","bn":"ছাদে মৃদু বৃষ্টি পড়ছে।"}]""",
                hasFullDetail = true,
                status = "in_progress",
                progressPercent = 50,
                updatedAtMs = System.currentTimeMillis()
            )
        )
        val readingRepo = ReadingRepository(app, db, queue, syncPrefs)
        val observedPassages = readingRepo.observePassages().first()
        assertEquals(1, observedPassages.size)
        assertEquals("Rainy Evening", observedPassages.first().title)
        val bundle = readingRepo.observePassageBundle("read_offline_1").first()
        assertNotNull(bundle)
        assertEquals(1, bundle!!.passage.sentences.size)

        db.sentencePatternDao().upsertPattern(
            SentencePatternEntity(
                userId = "default",
                id = "pat_offline_1",
                title = "I am planning to...",
                meaning = "আমি ... করার পরিকল্পনা করছি",
                categoryName = "Plans",
                explanation = "Expresses future intention",
                examplesJson = """[{"id":"e1","en":"I am planning to go to Dhaka.","bn":"আমি ঢাকায় যাওয়ার পরিকল্পনা করছি।"}]""",
                hasFullDetail = true,
                updatedAtMs = System.currentTimeMillis()
            )
        )
        val patternRepo = PatternRepository(app, db, queue)
        val patterns = patternRepo.observePatterns().first()
        assertEquals(1, patterns.size)
        val detail = patternRepo.observePatternDetail("pat_offline_1").first()
        assertNotNull(detail)
        assertEquals("I am planning to...", detail!!.title)
    }

    @Test
    fun `CourseRepository reads cached course detail offline and persists pendingSync progress`() = runTest {
        val now = System.currentTimeMillis()
        db.courseDao().upsertCourses(
            listOf(
                CachedCourseEntity(
                    userId = "guest",
                    courseId = "crs_off_1",
                    title = "Daily English Fluency",
                    slug = "daily-english-fluency",
                    subtitle = "Core course",
                    description = "Full offline support",
                    thumbnailUrl = "",
                    thumbnailPublicId = "",
                    level = "A2",
                    category = "Speaking",
                    durationDays = 15,
                    isPremium = false,
                    price = 0.0,
                    isPublished = true,
                    totalModules = 1,
                    totalLessons = 1,
                    completedLessons = 0,
                    completionPercentage = 0,
                    enrollmentStatus = "in_progress",
                    continueLessonId = "les_off_1",
                    hasAccess = true,
                    isPurchased = false,
                    isOfflineAvailable = true,
                    updatedAt = null,
                    cachedAtMs = now
                )
            )
        )
        db.courseDao().upsertModules(
            listOf(
                CachedModuleEntity("guest", "mod_off_1", "crs_off_1", "Foundations", "Intro", 1, true, 1, null)
            )
        )
        db.courseDao().upsertLessons(
            listOf(
                CachedLessonEntity(
                    userId = "guest",
                    lessonId = "les_off_1",
                    courseId = "crs_off_1",
                    moduleId = "mod_off_1",
                    title = "Greetings",
                    subtitle = "Natural openings",
                    description = "Lesson 1",
                    lessonOrder = 1,
                    estimatedDurationMinutes = 5,
                    isPremium = false,
                    isPublished = true,
                    isLocked = false,
                    contentCount = 1,
                    contentTypesCsv = "text",
                    contentJson = """[{"id":"blk_1","type":"text","text":"Hello there!","order":1}]""",
                    hasFullContent = true,
                    updatedAt = null
                )
            )
        )

        val courseRepo = CourseRepository(app, db, queue, syncPrefs, downloadManagerOverride = null)
        val cachedCourses = courseRepo.observeCourses().first()
        assertEquals(1, cachedCourses.size)
        assertTrue(cachedCourses.first().isOfflineAvailable)

        val detailPayload = courseRepo.getStudentCourseDetail("crs_off_1")
        assertNotNull(detailPayload)
        assertEquals(1, detailPayload.modules.size)
        assertEquals("Greetings", detailPayload.modules.first().lessons.first().title)

        // Save lesson progress offline -> persists locally with pendingSync = true and returns updated model
        val savedProgress = courseRepo.saveLessonProgress(
            lessonId = "les_off_1",
            courseId = "crs_off_1",
            moduleId = "mod_off_1",
            isCompleted = true,
            progressPercentage = 100,
            lastContentId = "blk_1",
            lastPositionSeconds = 0
        )
        assertTrue(savedProgress.isCompleted)
        assertEquals(100, savedProgress.progressPercentage)

        val storedRow = db.courseDao().getLessonProgress("guest", "les_off_1")
        assertNotNull(storedRow)
        assertTrue(storedRow!!.isCompleted)
        assertTrue(storedRow.pendingSync)
    }
}
