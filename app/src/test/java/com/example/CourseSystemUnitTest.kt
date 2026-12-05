package com.example

import com.example.domain.model.ContentBlockType
import com.example.domain.model.CourseDomainUtils
import com.example.domain.model.CourseJsonMapper
import com.example.domain.model.CourseLevel
import com.example.domain.model.EnrollmentStatus
import com.example.domain.model.LessonContentBlock
import com.example.feature.courses.ui.RichTextBlock
import com.example.feature.courses.ui.RichTextParser
import org.json.JSONArray
import org.json.JSONObject
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [36])
class CourseSystemUnitTest {

    @Test
    fun `reorderList moves items accurately and handles invalid bounds safely`() {
        val original = listOf("A", "B", "C", "D")
        assertEquals(listOf("B", "C", "A", "D"), CourseDomainUtils.reorderList(original, 0, 2))
        assertEquals(listOf("D", "A", "B", "C"), CourseDomainUtils.reorderList(original, 3, 0))
        assertEquals(original, CourseDomainUtils.reorderList(original, -1, 2))
        assertEquals(original, CourseDomainUtils.reorderList(original, 1, 99))
    }

    @Test
    fun `normalizeBlockOrders assigns sequential 1-based orders`() {
        val blocks = listOf(
            LessonContentBlock(id = "b1", type = ContentBlockType.TEXT, text = "Intro", order = 5),
            LessonContentBlock(id = "b2", type = ContentBlockType.VIDEO, url = "https://cdn/v.mp4", order = 9),
            LessonContentBlock(id = "b3", type = ContentBlockType.PDF, url = "https://cdn/d.pdf", order = 2)
        )
        val normalized = CourseDomainUtils.normalizeBlockOrders(blocks)
        assertEquals(listOf(1, 2, 3), normalized.map { it.order })
        assertEquals(listOf("b1", "b2", "b3"), normalized.map { it.id })
    }

    @Test
    fun `calculateCourseCompletionPercent and isLessonLocked enforce access and percentage bounds`() {
        assertEquals(0, CourseDomainUtils.calculateCourseCompletionPercent(0, 0))
        assertEquals(50, CourseDomainUtils.calculateCourseCompletionPercent(2, 4))
        assertEquals(100, CourseDomainUtils.calculateCourseCompletionPercent(7, 5))
        assertEquals(0, CourseDomainUtils.calculateCourseCompletionPercent(-2, 5))

        assertTrue(CourseDomainUtils.isLessonLocked(lessonIsPremium = true, hasPremiumAccess = false))
        assertFalse(CourseDomainUtils.isLessonLocked(lessonIsPremium = true, hasPremiumAccess = true))
        assertFalse(CourseDomainUtils.isLessonLocked(lessonIsPremium = false, hasPremiumAccess = false))
    }

    @Test
    fun `formatDurationSeconds formats minutes and seconds with zero padding`() {
        assertEquals("0:00", CourseDomainUtils.formatDurationSeconds(-5))
        assertEquals("1:05", CourseDomainUtils.formatDurationSeconds(65))
        assertEquals("12:30", CourseDomainUtils.formatDurationSeconds(750))
    }

    @Test
    fun `RichTextParser parses markdown headings lists links bold and italic`() {
        val raw = """
            # Lesson Overview
            ## Key Grammar Rule
            Practice **present simple** with *daily habits* and visit [Grammar Guide](https://example.com/guide).
            - Subject + Verb
            1. First example
        """.trimIndent()

        val blocks = RichTextParser.parse(raw)
        assertTrue(blocks.any { it is RichTextBlock.Heading && it.level == 1 })
        assertTrue(blocks.any { it is RichTextBlock.Heading && it.level == 2 })
        assertTrue(blocks.any { it is RichTextBlock.BulletItem })
        assertTrue(blocks.any { it is RichTextBlock.NumberedItem && it.number == 1 })

        val paragraph = blocks.filterIsInstance<RichTextBlock.Paragraph>().first()
        assertTrue(paragraph.runs.any { it.bold && it.text == "present simple" })
        assertTrue(paragraph.runs.any { it.italic && it.text == "daily habits" })
        assertTrue(paragraph.runs.any { it.linkUrl == "https://example.com/guide" && it.text == "Grammar Guide" })
    }

    @Test
    fun `RichTextParser preserves HTML headings strong em anchors and list items`() {
        val html = "<h1>Welcome</h1><p>Use <strong>active</strong> and <em>clear</em> speech. <a href=\"https://example.com/notes\">Notes</a></p><ul><li>Read aloud</li></ul>"
        val blocks = RichTextParser.parse(html)

        assertTrue(blocks.any { it is RichTextBlock.Heading && it.level == 1 && it.runs.any { r -> r.text == "Welcome" } })
        val para = blocks.filterIsInstance<RichTextBlock.Paragraph>().first()
        assertTrue(para.runs.any { it.bold && it.text == "active" })
        assertTrue(para.runs.any { it.italic && it.text == "clear" })
        assertTrue(para.runs.any { it.linkUrl == "https://example.com/notes" && it.text == "Notes" })
        assertTrue(blocks.any { it is RichTextBlock.BulletItem && it.runs.any { r -> r.text == "Read aloud" } })
    }

    @Test
    fun `RichTextParser handles Tiptap HTML lists, quotes, code blocks, highlights, entities, and XSS safely`() {
        val tiptapHtml = """
            <h2 style="text-align: center">Daily &amp; Key Rules &mdash; Day 1</h2>
            <p><strong><em>Important</em></strong> &nbsp;<u>underline</u>, <s>old</s>, <mark>highlight</mark>, and <code>be + verb-ing</code>.</p>
            <ul>
              <li><p>First bullet item</p></li>
              <li><p>Second <strong>bold</strong> bullet</p></li>
            </ul>
            <ol start="3">
              <li><p>Third step</p></li>
              <li><p>Fourth step</p></li>
            </ol>
            <blockquote><p>Practice 5 minutes daily.</p></blockquote>
            <pre><code>I am learning.
You are learning.</code></pre>
            <hr />
            <script>alert('xss')</script>
            <p><a href="javascript:alert(1)">Unsafe</a> <a href="https://bornoza.app/docs">Safe Link</a></p>
        """.trimIndent()

        val blocks = RichTextParser.parse(tiptapHtml)

        val heading = blocks.filterIsInstance<RichTextBlock.Heading>().first()
        assertEquals(2, heading.level)
        assertEquals(com.example.feature.courses.ui.RichTextAlign.CENTER, heading.textAlign)
        assertEquals("Daily & Key Rules \u2014 Day 1", heading.runs.joinToString("") { it.text })

        val bullets = blocks.filterIsInstance<RichTextBlock.BulletItem>()
        assertEquals(2, bullets.size)
        assertEquals("First bullet item", bullets[0].runs.joinToString("") { it.text })
        assertTrue(bullets[1].runs.any { it.bold && it.text == "bold" })

        val numbered = blocks.filterIsInstance<RichTextBlock.NumberedItem>()
        assertEquals(2, numbered.size)
        assertEquals(3, numbered[0].number)
        assertEquals(4, numbered[1].number)

        val paras = blocks.filterIsInstance<RichTextBlock.Paragraph>()
        val firstPara = paras.first()
        assertTrue(firstPara.runs.any { it.bold && it.italic && it.text == "Important" })
        assertTrue(firstPara.runs.any { it.underline && it.text == "underline" })
        assertTrue(firstPara.runs.any { it.strikethrough && it.text == "old" })
        assertTrue(firstPara.runs.any { it.highlight && it.text == "highlight" })
        assertTrue(firstPara.runs.any { it.code && it.text == "be + verb-ing" })

        val quote = blocks.filterIsInstance<RichTextBlock.Blockquote>().first()
        assertEquals("Practice 5 minutes daily.", quote.paragraphs.first().joinToString("") { it.text })

        val code = blocks.filterIsInstance<RichTextBlock.CodeBlock>().first()
        assertTrue(code.code.contains("I am learning.\nYou are learning."))

        assertTrue(blocks.any { it is RichTextBlock.Divider })

        val linkPara = paras.last()
        assertFalse(linkPara.runs.any { (it.linkUrl ?: "").contains("javascript", ignoreCase = true) })
        assertTrue(linkPara.runs.any { it.linkUrl == "https://bornoza.app/docs" && it.text == "Safe Link" })
        assertFalse(blocks.toString().contains("alert('xss')"))
    }

    @Test
    fun `RichTextParser keeps snake_case underscores intact in plain text`() {
        val blocks = RichTextParser.parse("Use variable my_lesson_title cleanly and _italic_ properly.")
        val para = blocks.filterIsInstance<RichTextBlock.Paragraph>().first()
        assertTrue(para.runs.any { !it.italic && it.text.contains("my_lesson_title") })
        assertTrue(para.runs.any { it.italic && it.text == "italic" })
    }

    @Test
    fun `CourseJsonMapper parses course lesson content blocks and progress cleanly`() {
        val courseJson = JSONObject().apply {
            put("id", "course_1")
            put("title", "Fluent Everyday English")
            put("level", "Intermediate")
            put("category", "Speaking")
            put("durationDays", 21)
            put("isPremium", true)
            put("price", 19.99)
            put("isPublished", true)
            put("totalModules", 3)
            put("totalLessons", 12)
            put("completedLessons", 6)
            put("completionPercentage", 50)
            put("enrollmentStatus", "in_progress")
            put("hasAccess", true)
            put("isPurchased", true)
        }
        val parsedCourse = CourseJsonMapper.parseCourse(courseJson)
        assertEquals("course_1", parsedCourse.id)
        assertEquals(CourseLevel.INTERMEDIATE, parsedCourse.level)
        assertEquals(EnrollmentStatus.IN_PROGRESS, parsedCourse.enrollmentStatus)
        assertEquals(50, parsedCourse.completionPercentage)
        assertTrue(parsedCourse.isPremium)
        assertTrue(parsedCourse.isPurchased)

        val blocksInput = listOf(
            LessonContentBlock(
                id = "blk_2",
                type = ContentBlockType.PDF,
                title = "Worksheet",
                url = "https://res.cloudinary.com/demo/raw/upload/sheet.pdf",
                publicId = "courses/sheet",
                order = 2,
                isDownloadable = true
            ),
            LessonContentBlock(
                id = "blk_1",
                type = ContentBlockType.VIDEO,
                title = "Intro Video",
                url = "https://res.cloudinary.com/demo/video/upload/intro.mp4",
                publicId = "courses/intro",
                durationSeconds = 180,
                order = 1,
                isDownloadable = false
            )
        )
        val serialized = CourseJsonMapper.contentBlocksToJsonArray(blocksInput)
        assertEquals(2, serialized.length())
        assertEquals(1, serialized.getJSONObject(0).getInt("order"))
        assertEquals(2, serialized.getJSONObject(1).getInt("order"))

        val lessonJson = JSONObject().apply {
            put("id", "lesson_1")
            put("courseId", "course_1")
            put("moduleId", "mod_1")
            put("title", "Greetings")
            put("order", 1)
            put("estimatedDurationMinutes", 15)
            put("isPublished", true)
            put("content", JSONArray().apply {
                put(serialized.getJSONObject(1))
                put(serialized.getJSONObject(0))
            })
            put("progress", JSONObject().apply {
                put("lessonId", "lesson_1")
                put("isCompleted", false)
                put("progressPercentage", 45)
                put("lastContentId", "blk_1")
                put("lastPositionSeconds", 82)
            })
        }
        val parsedLesson = CourseJsonMapper.parseLesson(lessonJson)
        assertEquals("lesson_1", parsedLesson.id)
        assertEquals(2, parsedLesson.content.size)
        assertNotNull(parsedLesson.progress)
        assertEquals(82, parsedLesson.progress?.lastPositionSeconds)
        assertEquals("blk_1", parsedLesson.progress?.lastContentId)
    }

    @Test
    fun `SSLCOMMERZ price formatting and payload parsing handle fallback and verified purchase`() {
        assertEquals("৳499", CourseDomainUtils.formatCoursePrice(0.0))
        assertEquals("৳499", CourseDomainUtils.formatCoursePrice(5.0))
        assertEquals("৳990", CourseDomainUtils.formatCoursePrice(990.0))
        assertEquals("৳499.50", CourseDomainUtils.formatCoursePrice(499.5))
        assertEquals("USD 25", CourseDomainUtils.formatCoursePrice(25.0, "USD"))

        val sessionJson = JSONObject().apply {
            put("purchaseId", "pur_123")
            put("tranId", "SSL_COURSE_ABC")
            put("courseId", "course_1")
            put("courseTitle", "IELTS Speaking Mastery")
            put("amount", 990)
            put("currency", "BDT")
            put("gatewayUrl", "https://sandbox.sslcommerz.com/gwprocess/v4/gw.php?Q=PAY")
            put("isSandbox", true)
        }
        val session = CourseJsonMapper.parseSslCommerzSession(sessionJson)
        assertEquals("pur_123", session.purchaseId)
        assertEquals("SSL_COURSE_ABC", session.tranId)
        assertEquals(990.0, session.amount, 0.01)
        assertEquals("BDT", session.currency)
        assertTrue(session.isSandbox)
        assertTrue(session.gatewayUrl.startsWith("https://"))

        val statusJson = JSONObject().apply {
            put("purchaseId", "pur_123")
            put("tranId", "SSL_COURSE_ABC")
            put("courseId", "course_1")
            put("status", "paid")
            put("amount", 990)
            put("currency", "BDT")
            put("cardType", "BKASH-BKash")
            put("cardIssuer", "bKash MobileBanking")
            put("bankTranId", "BANK123")
            put("hasAccess", true)
            put("message", "Payment verified! Course is unlocked.")
        }
        val status = CourseJsonMapper.parsePurchaseStatus(statusJson)
        assertEquals("paid", status.status)
        assertTrue(status.hasAccess)
        assertEquals("BKASH-BKash", status.cardType)
        assertEquals("BANK123", status.bankTranId)
    }
}
