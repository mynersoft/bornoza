package com.example

import android.content.Context
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.test.assertIsDisplayed
import androidx.compose.ui.test.hasTestTag
import androidx.compose.ui.test.junit4.createComposeRule
import androidx.compose.ui.test.onNodeWithTag
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performScrollTo
import androidx.compose.ui.test.performScrollToNode
import androidx.test.core.app.ApplicationProvider
import com.example.data.repository.VocabularyRepository
import com.example.domain.model.SentenceCheckIssue
import com.example.domain.model.SentenceCheckResult
import com.example.domain.model.SentenceToolsStatus
import com.example.domain.model.VocabDashboardData
import com.example.domain.model.VocabSettings
import com.example.domain.model.VocabWord
import com.example.feature.vocabulary.LocalVocabDarkTheme
import com.example.feature.vocabulary.QuizUiState
import com.example.feature.vocabulary.SentenceRuleChecker
import com.example.feature.vocabulary.SentenceUiState
import com.example.feature.vocabulary.VocabSentenceBuildingScreen
import com.example.ui.theme.EnglishAITheme
import com.example.ui.theme.LocalIsDarkTheme
import kotlinx.coroutines.runBlocking
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class VocabularyLogicTest {

    @get:Rule
    val composeRule = createComposeRule()

    @Test
    fun `offline dashboard cache returns null initially and parses valid cached payload`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val prefs = context.getSharedPreferences("english_ai_vocab_cache", Context.MODE_PRIVATE)
        prefs.edit().clear().commit()

        val repo = VocabularyRepository(context)
        assertNull(repo.getCachedDashboard())

        prefs.edit().putString(
            "last_dashboard_json",
            """
            {
              "greetingName": "Mahir",
              "date": "2026-11-24",
              "timezone": "Asia/Dhaka",
              "dailyGoal": 5,
              "newWordsDone": 3,
              "isGoalCompleted": false,
              "reviewedToday": 2,
              "dueReviews": 4,
              "totalLearned": 15,
              "masteredCount": 2,
              "streak": 6,
              "categories": [],
              "recentActivity": []
            }
            """.trimIndent()
        ).commit()

        val cached: VocabDashboardData? = repo.getCachedDashboard()
        assertNotNull(cached)
        assertEquals("Mahir", cached?.greetingName)
        assertEquals(5, cached?.dailyGoal)
        assertEquals(3, cached?.newWordsDone)
        assertEquals(6, cached?.streak)
        assertEquals(true, cached?.isFromOfflineCache)
    }

    @Test
    fun `default vocabulary settings and quiz state follow spec defaults`() {
        val defaults = VocabSettings()
        assertEquals(5, defaults.dailyGoal)
        assertEquals("A1", defaults.preferredLevel)
        assertEquals("Asia/Dhaka", defaults.timezone)
        assertTrue(defaults.autoPronounce)

        val quiz = QuizUiState()
        assertEquals(0, quiz.currentIndex)
        assertNull(quiz.result)
    }

    @Test
    fun `non-AI SentenceRuleChecker validates inflections, custom grammar, and scores accurately`() = runBlocking {
        val grammarRes = SentenceRuleChecker.evaluate(
            targetWord = "close",
            targetMeaning = "বন্ধ করা",
            sentence = "he close the door",
            isOnline = false
        )
        assertFalse(grammarRes.usesAi)
        assertEquals("rule_and_tool", grammarRes.checkerMode)
        assertTrue(grammarRes.containsWord)
        assertFalse(grammarRes.isCorrect)
        assertEquals("He closes the door.", grammarRes.correctedSentence)
        assertTrue(grammarRes.issues.any { it.ruleId == "THIRD_PERSON_SINGULAR_VERB" })

        val cleanRes = SentenceRuleChecker.evaluate(
            targetWord = "close",
            targetMeaning = "বন্ধ করা",
            sentence = "Please close the door before leaving.",
            isOnline = false
        )
        assertFalse(cleanRes.usesAi)
        assertTrue(cleanRes.isCorrect)
        assertEquals(100, cleanRes.score)
        assertTrue(cleanRes.issues.isEmpty())
    }

    @Test
    fun `SentenceRuleChecker catches broken ESL translations without false positives`() = runBlocking {
        val broken = SentenceRuleChecker.evaluate(
            targetWord = "teacher",
            targetMeaning = "শিক্ষক",
            sentence = "I not have go teacher.",
            isOnline = false
        )
        assertFalse(broken.isCorrect)
        assertTrue(broken.score < 100)
        assertTrue(broken.issues.any { it.ruleId == "MISSING_AUX_WITH_NOT" })
        assertTrue(broken.issues.any { it.ruleId == "HAVE_VERB_FORM_ERROR" })
        assertTrue(broken.issues.any { it.ruleId == "MISSING_PREPOSITION_TO" })
        assertEquals("I do not have to go to the teacher.", broken.correctedSentence)

        val missingArticle = SentenceRuleChecker.evaluate(
            targetWord = "teacher",
            targetMeaning = "শিক্ষক",
            sentence = "I am teacher.",
            isOnline = false
        )
        assertFalse(missingArticle.isCorrect)
        assertTrue(missingArticle.issues.any { it.ruleId == "MISSING_ARTICLE_A_AN" })
        assertEquals("I am a teacher.", missingArticle.correctedSentence)

        val missingBe = SentenceRuleChecker.evaluate(
            targetWord = "teacher",
            targetMeaning = "শিক্ষক",
            sentence = "My teacher very kind.",
            isOnline = false
        )
        assertFalse(missingBe.isCorrect)
        assertTrue(missingBe.issues.any { it.ruleId == "MISSING_COPULA_BE" })
        assertEquals("My teacher is very kind.", missingBe.correctedSentence)

        val noHave = SentenceRuleChecker.evaluate(
            targetWord = "teacher",
            targetMeaning = "শিক্ষক",
            sentence = "I no go to the teacher.",
            isOnline = false
        )
        assertFalse(noHave.isCorrect)
        assertTrue(noHave.issues.any { it.ruleId == "NO_INSTEAD_OF_NOT_VERB" })

        val modalWithTo = SentenceRuleChecker.evaluate(
            targetWord = "teacher",
            targetMeaning = "শিক্ষক",
            sentence = "I can to help my teacher.",
            isOnline = false
        )
        assertFalse(modalWithTo.isCorrect)
        assertTrue(modalWithTo.issues.any { it.ruleId == "MODAL_WITH_TO" })

        val validSentences = listOf(
            "teacher" to "My teacher is kind.",
            "like" to "She is like my sister.",
            "teacher" to "I do not have a teacher."
        )
        for ((word, text) in validSentences) {
            val res = SentenceRuleChecker.evaluate(
                targetWord = word,
                targetMeaning = "",
                sentence = text,
                isOnline = false
            )
            assertTrue("Expected valid sentence '$text' to pass, issues=${res.issues}", res.isCorrect)
            assertEquals(100, res.score)
        }
    }

    @Test
    fun `VocabSentenceBuildingScreen displays non-AI result card and tools badges cleanly`() {
        val word = VocabWord(
            id = "w1",
            word = "close",
            meaning = "বন্ধ করা",
            partOfSpeech = "verb",
            level = "A1"
        )
        val result = SentenceCheckResult(
            usesAi = false,
            checkerMode = "rule_and_tool",
            score = 88,
            isValidBasic = true,
            containsWord = true,
            isCorrect = false,
            correctedSentence = "Please close the door.",
            feedbackBn = "সংশোধনের পরামর্শ: ১. বাক্যের শেষে ফুলস্টপ বসান।",
            issues = listOf(
                SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "THIRD_PERSON_SINGULAR_VERB",
                    title = "3rd-person singular verb",
                    messageBn = "বর্তমান কালে He এর পরে closes বসে।",
                    suggestion = "He closes"
                )
            ),
            toolsUsed = SentenceToolsStatus(
                ruleValidator = "active",
                customGrammar = "active",
                languageTool = "active",
                dictionaryApi = "active"
            )
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(
                    LocalIsDarkTheme provides true,
                    LocalVocabDarkTheme provides true
                ) {
                    VocabSentenceBuildingScreen(
                        state = SentenceUiState(words = listOf(word), currentIndex = 0, result = result),
                        onBack = {},
                        onRetryLoad = {},
                        onMoveWord = {},
                        onCheckSentence = { _, _ -> }
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("vocab_sentence_check_button").assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_sentence_lazy_list")
            .performScrollToNode(hasTestTag("vocab_sentence_result_card"))
        composeRule.onNodeWithTag("vocab_sentence_result_card").assertIsDisplayed()
        composeRule.onNodeWithText("Score: 88/100").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithTag("vocab_sentence_apply_fix_button").performScrollTo().performClick()
        composeRule.onNodeWithText("LanguageTool: ON").performScrollTo().assertIsDisplayed()
    }

    @Test
    fun `VocabularyRepository parses AI sentence-check JSON and screen shows AI Teacher badge`() {
        val context = ApplicationProvider.getApplicationContext<Context>()
        val repo = VocabularyRepository(context)
        val aiJson = JSONObject(
            """
            {
              "usesAi": true,
              "aiConfigured": true,
              "checkerMode": "ai",
              "score": 25,
              "isValidBasic": true,
              "containsWord": true,
              "isCorrect": false,
              "correctedSentence": "I do not have to go to the teacher.",
              "feedbackBn": "বাক্যটিতে ব্যাকরণগত ভুল রয়েছে।",
              "issues": [
                {
                  "source": "ai",
                  "ruleId": "AI_GRAMMAR",
                  "category": "Grammar",
                  "title": "Missing auxiliary and preposition",
                  "messageBn": "'I not have go teacher.' সঠিক নয়।",
                  "suggestion": "I do not have to go to the teacher.",
                  "severity": "error"
                }
              ],
              "toolsUsed": {
                "aiTeacher": "active",
                "ruleValidator": "active",
                "customGrammar": "active"
              }
            }
            """.trimIndent()
        )
        val parsed = repo.parseSentenceCheckResponse(aiJson)
        assertTrue(parsed.usesAi)
        assertEquals("ai", parsed.checkerMode)
        assertFalse(parsed.isCorrect)
        assertEquals(25, parsed.score)
        assertEquals("active", parsed.toolsUsed.aiTeacher)
        assertEquals("ai", parsed.issues.firstOrNull()?.source)

        val word = VocabWord(
            id = "w_teacher",
            word = "teacher",
            meaning = "শিক্ষক",
            partOfSpeech = "noun",
            level = "A1"
        )
        composeRule.setContent {
            EnglishAITheme(darkTheme = true) {
                CompositionLocalProvider(
                    LocalIsDarkTheme provides true,
                    LocalVocabDarkTheme provides true
                ) {
                    VocabSentenceBuildingScreen(
                        state = SentenceUiState(words = listOf(word), currentIndex = 0, result = parsed),
                        onBack = {},
                        onRetryLoad = {},
                        onMoveWord = {},
                        onCheckSentence = { _, _ -> }
                    )
                }
            }
        }
        composeRule.waitForIdle()
        composeRule.onNodeWithTag("vocab_sentence_lazy_list")
            .performScrollToNode(hasTestTag("vocab_sentence_result_card"))
        composeRule.onNodeWithText("AI Teacher").performScrollTo().assertIsDisplayed()
        composeRule.onNodeWithText("AI Teacher: ON").performScrollTo().assertIsDisplayed()
    }
}
