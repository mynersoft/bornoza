package com.example

import com.example.feature.courses.ui.RichTextAlign
import com.example.feature.courses.ui.RichTextBlock
import com.example.feature.courses.ui.RichTextParser
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class RichTextParserTest {

    @Test
    fun `parse handles Tiptap HTML lists, quotes, code blocks, marks, entities, and XSS safely`() {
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
        assertEquals(RichTextAlign.CENTER, heading.textAlign)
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
    fun `parse preserves inline spacing between HTML tags and nested lists`() {
        val html = "<p><strong>Hello</strong> <em>world</em>!</p><ul><li><p>Outer</p><ul><li><p>Inner</p></li></ul></li></ul>"
        val blocks = RichTextParser.parse(html)

        val para = blocks.filterIsInstance<RichTextBlock.Paragraph>().first()
        assertEquals("Hello world!", para.runs.joinToString("") { it.text })

        val bullets = blocks.filterIsInstance<RichTextBlock.BulletItem>()
        assertEquals(2, bullets.size)
        assertEquals(0, bullets[0].indentLevel)
        assertEquals("Outer", bullets[0].runs.joinToString("") { it.text })
        assertEquals(1, bullets[1].indentLevel)
        assertEquals("Inner", bullets[1].runs.joinToString("") { it.text })
    }

    @Test
    fun `parse handles tables and snake_case plain text properly`() {
        val tableHtml = "<table><thead><tr><th>Word</th><th>Meaning</th></tr></thead><tbody><tr><td><p>Book</p></td><td><p>বই</p></td></tr></tbody></table>"
        val tableBlocks = RichTextParser.parse(tableHtml)
        val table = tableBlocks.filterIsInstance<RichTextBlock.TableBlock>().first()
        assertEquals(2, table.rows.size)
        assertTrue(table.rows[0][0].isHeader)
        assertEquals("Book", table.rows[1][0].runs.joinToString("") { it.text })
        assertEquals("বই", table.rows[1][1].runs.joinToString("") { it.text })

        val plainBlocks = RichTextParser.parse("Use variable my_lesson_title cleanly and _italic_ properly.")
        val para = plainBlocks.filterIsInstance<RichTextBlock.Paragraph>().first()
        assertTrue(para.runs.any { !it.italic && it.text.contains("my_lesson_title") })
        assertTrue(para.runs.any { it.italic && it.text == "italic" })
    }
}
