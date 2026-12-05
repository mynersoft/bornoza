package com.example.feature.courses.ui

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.IntrinsicSize
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.selection.SelectionContainer
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilledTonalButton
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.minimumInteractiveComponentSize
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.AnnotatedString
import androidx.compose.ui.text.LinkAnnotation
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.TextLinkStyles
import androidx.compose.ui.text.TextRange
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontStyle
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.TextFieldValue
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextDecoration
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.ui.theme.LocalIsDarkTheme

enum class RichTextAlign {
    START,
    CENTER,
    END,
    JUSTIFY
}

sealed interface RichTextBlock {
    data class Heading(
        val level: Int,
        val runs: List<RichInlineRun>,
        val textAlign: RichTextAlign = RichTextAlign.START
    ) : RichTextBlock

    data class BulletItem(
        val runs: List<RichInlineRun>,
        val indentLevel: Int = 0
    ) : RichTextBlock

    data class NumberedItem(
        val number: Int,
        val runs: List<RichInlineRun>,
        val indentLevel: Int = 0
    ) : RichTextBlock

    data class Paragraph(
        val runs: List<RichInlineRun>,
        val textAlign: RichTextAlign = RichTextAlign.START
    ) : RichTextBlock

    data class Blockquote(
        val paragraphs: List<List<RichInlineRun>>
    ) : RichTextBlock

    data class CodeBlock(
        val code: String
    ) : RichTextBlock

    data object Divider : RichTextBlock

    data class TableBlock(
        val rows: List<List<TableCell>>
    ) : RichTextBlock
}

data class TableCell(
    val runs: List<RichInlineRun>,
    val isHeader: Boolean = false
)

data class RichInlineRun(
    val text: String,
    val bold: Boolean = false,
    val italic: Boolean = false,
    val linkUrl: String? = null,
    val underline: Boolean = false,
    val strikethrough: Boolean = false,
    val highlight: Boolean = false,
    val code: Boolean = false
)

object RichTextParser {
    private val htmlTagPresenceRegex = Regex(
        """<\s*/?\s*(p|div|h[1-6]|ul|ol|li|blockquote|pre|code|strong|b|em|i|u|s|del|strike|mark|hr|br|a|span|table|thead|tbody|tr|th|td)\b[^>]*>""",
        RegexOption.IGNORE_CASE
    )
    private val dangerousContainerRegex = Regex(
        """<\s*(script|style|iframe|object|embed|applet|noscript|template|svg|math|form|textarea|select|button)\b[^>]*>[\s\S]*?<\s*/\s*\1\s*>""",
        RegexOption.IGNORE_CASE
    )
    private val dangerousVoidRegex = Regex(
        """<\s*/?\s*(script|style|iframe|object|embed|applet|noscript|template|svg|math|form|input|meta|link|base)\b[^>]*>""",
        RegexOption.IGNORE_CASE
    )
    private val htmlCommentRegex = Regex("""<!--[\s\S]*?-->""")
    private val htmlEntityRegex = Regex("""&(#x[0-9a-fA-F]+|#\d+|[a-zA-Z0-9]+);""")
    private val numberedMarkdownRegex = Regex("""^(\d+)\.\s+(.+)$""")
    private val dividerMarkdownRegex = Regex("""^([-*_])\1{2,}$""")

    private val namedEntities = mapOf(
        "nbsp" to " ",
        "amp" to "&",
        "lt" to "<",
        "gt" to ">",
        "quot" to "\"",
        "apos" to "'",
        "rsquo" to "\u2019",
        "lsquo" to "\u2018",
        "rdquo" to "\u201D",
        "ldquo" to "\u201C",
        "mdash" to "\u2014",
        "ndash" to "\u2013",
        "hellip" to "\u2026",
        "bull" to "\u2022",
        "middot" to "\u00B7",
        "copy" to "\u00A9",
        "reg" to "\u00AE",
        "trade" to "\u2122",
        "times" to "\u00D7",
        "divide" to "\u00F7",
        "rarr" to "\u2192",
        "larr" to "\u2190"
    )

    fun looksLikeHtml(rawInput: String): Boolean {
        return rawInput.isNotBlank() && htmlTagPresenceRegex.containsMatchIn(rawInput)
    }

    fun decodeEntities(input: String): String {
        if (!input.contains('&')) return input
        return htmlEntityRegex.replace(input) { match ->
            val entity = match.groupValues[1]
            val lower = entity.lowercase()
            namedEntities[lower]?.let { return@replace it }
            if (lower.startsWith("#x")) {
                val code = lower.drop(2).toIntOrNull(16)
                if (code != null && code in 1..0x10FFFF) {
                    return@replace String(Character.toChars(code))
                }
            } else if (lower.startsWith("#")) {
                val code = lower.drop(1).toIntOrNull(10)
                if (code != null && code in 1..0x10FFFF) {
                    return@replace String(Character.toChars(code))
                }
            }
            match.value
        }
    }

    fun parse(rawInput: String): List<RichTextBlock> {
        if (rawInput.isBlank()) return emptyList()
        return if (looksLikeHtml(rawInput)) {
            parseHtml(rawInput)
        } else {
            parseMarkdownOrPlainText(rawInput)
        }
    }

    private enum class InlineTagType {
        BOLD, ITALIC, UNDERLINE, STRIKETHROUGH, HIGHLIGHT, CODE, LINK
    }

    private data class InlineFrame(
        val tagName: String,
        val type: InlineTagType,
        val linkUrl: String? = null
    )

    private data class ListContext(
        val ordered: Boolean,
        var nextNumber: Int
    )

    private enum class ActiveBlockType {
        PARAGRAPH, HEADING, LIST_ITEM
    }

    private fun parseHtml(rawInput: String): List<RichTextBlock> {
        val cleaned = rawInput
            .replace("\r\n", "\n")
            .replace(htmlCommentRegex, "")
            .replace(dangerousContainerRegex, "")
            .replace(dangerousVoidRegex, "")

        val blocks = mutableListOf<RichTextBlock>()
        val styleStack = mutableListOf<InlineFrame>()
        val listStack = mutableListOf<ListContext>()

        var activeType: ActiveBlockType? = null
        var headingLevel = 1
        var activeAlign = RichTextAlign.START
        var activeRuns = mutableListOf<RichInlineRun>()

        var inBlockquote = false
        var blockquoteParagraphs = mutableListOf<List<RichInlineRun>>()

        var inPre = false
        val preBuffer = StringBuilder()

        var inTable = false
        var currentTableRows = mutableListOf<List<TableCell>>()
        var currentRowCells = mutableListOf<TableCell>()
        var inTableCell = false
        var currentCellIsHeader = false
        var cellRuns = mutableListOf<RichInlineRun>()

        fun currentInlineStyle(): RichInlineRun {
            var bold = false
            var italic = false
            var underline = false
            var strike = false
            var highlight = false
            var code = false
            var linkUrl: String? = null
            for (frame in styleStack) {
                when (frame.type) {
                    InlineTagType.BOLD -> bold = true
                    InlineTagType.ITALIC -> italic = true
                    InlineTagType.UNDERLINE -> underline = true
                    InlineTagType.STRIKETHROUGH -> strike = true
                    InlineTagType.HIGHLIGHT -> highlight = true
                    InlineTagType.CODE -> code = true
                    InlineTagType.LINK -> if (!frame.linkUrl.isNullOrBlank()) linkUrl = frame.linkUrl
                }
            }
            return RichInlineRun(
                text = "",
                bold = bold,
                italic = italic,
                linkUrl = linkUrl,
                underline = underline,
                strikethrough = strike,
                highlight = highlight,
                code = code
            )
        }

        fun trimRuns(runs: List<RichInlineRun>): List<RichInlineRun> {
            if (runs.isEmpty()) return emptyList()
            val copy = runs.toMutableList()
            while (copy.isNotEmpty() && copy.first().text.isBlank()) {
                copy.removeAt(0)
            }
            while (copy.isNotEmpty() && copy.last().text.isBlank()) {
                copy.removeAt(copy.lastIndex)
            }
            if (copy.isEmpty()) return emptyList()
            copy[0] = copy[0].copy(text = copy[0].text.trimStart(' '))
            val lastIdx = copy.lastIndex
            copy[lastIdx] = copy[lastIdx].copy(text = copy[lastIdx].text.trimEnd(' '))
            return copy.filter { it.text.isNotEmpty() }
        }

        fun appendStyledText(target: MutableList<RichInlineRun>, rawText: String) {
            if (rawText.isEmpty()) return
            val collapsed = rawText.replace(Regex("[ \\t\\n]+"), " ")
            val normalized = if (target.isEmpty() || target.last().text.endsWith(' ') || target.last().text.endsWith('\n')) {
                collapsed.trimStart(' ')
            } else {
                collapsed
            }
            if (normalized.isEmpty()) return
            val style = currentInlineStyle()
            val run = style.copy(text = normalized)
            val prev = target.lastOrNull()
            if (prev != null &&
                prev.bold == run.bold &&
                prev.italic == run.italic &&
                prev.underline == run.underline &&
                prev.strikethrough == run.strikethrough &&
                prev.highlight == run.highlight &&
                prev.code == run.code &&
                prev.linkUrl == run.linkUrl
            ) {
                target[target.lastIndex] = prev.copy(text = prev.text + run.text)
            } else {
                target.add(run)
            }
        }

        fun appendLineBreak(target: MutableList<RichInlineRun>) {
            val prev = target.lastOrNull()
            if (prev != null && !prev.text.endsWith('\n')) {
                target[target.lastIndex] = prev.copy(text = prev.text + "\n")
            }
        }

        fun flushActiveBlock() {
            val trimmed = trimRuns(activeRuns)
            activeRuns = mutableListOf()
            val kind = activeType
            activeType = null
            val align = activeAlign
            activeAlign = RichTextAlign.START

            if (kind == null || trimmed.isEmpty()) return

            if (inBlockquote && kind != ActiveBlockType.LIST_ITEM) {
                blockquoteParagraphs.add(trimmed)
                return
            }

            when (kind) {
                ActiveBlockType.HEADING -> {
                    blocks.add(
                        RichTextBlock.Heading(
                            level = headingLevel.coerceIn(1, 6),
                            runs = trimmed,
                            textAlign = align
                        )
                    )
                }
                ActiveBlockType.PARAGRAPH -> {
                    blocks.add(
                        RichTextBlock.Paragraph(
                            runs = trimmed,
                            textAlign = align
                        )
                    )
                }
                ActiveBlockType.LIST_ITEM -> {
                    val ctx = listStack.lastOrNull()
                    val indent = (listStack.size - 1).coerceAtLeast(0)
                    if (ctx != null && ctx.ordered) {
                        blocks.add(
                            RichTextBlock.NumberedItem(
                                number = ctx.nextNumber,
                                runs = trimmed,
                                indentLevel = indent
                            )
                        )
                        ctx.nextNumber += 1
                    } else {
                        blocks.add(
                            RichTextBlock.BulletItem(
                                runs = trimmed,
                                indentLevel = indent
                            )
                        )
                    }
                }
            }
        }

        fun flushBlockquote() {
            flushActiveBlock()
            if (blockquoteParagraphs.isNotEmpty()) {
                blocks.add(RichTextBlock.Blockquote(blockquoteParagraphs.toList()))
                blockquoteParagraphs = mutableListOf()
            }
            inBlockquote = false
        }

        var cursor = 0
        val length = cleaned.length
        while (cursor < length) {
            val ltIdx = cleaned.indexOf('<', cursor)
            if (ltIdx == -1) {
                val tail = decodeEntities(cleaned.substring(cursor))
                when {
                    inPre -> preBuffer.append(tail)
                    inTableCell -> appendStyledText(cellRuns, tail)
                    else -> {
                        if (activeType == null && tail.isNotBlank()) {
                            activeType = ActiveBlockType.PARAGRAPH
                        }
                        if (activeType != null) {
                            appendStyledText(activeRuns, tail)
                        }
                    }
                }
                break
            }

            if (ltIdx > cursor) {
                val chunk = decodeEntities(cleaned.substring(cursor, ltIdx))
                when {
                    inPre -> preBuffer.append(chunk)
                    inTableCell -> appendStyledText(cellRuns, chunk)
                    else -> {
                        if (activeType == null && chunk.isNotBlank()) {
                            activeType = ActiveBlockType.PARAGRAPH
                        }
                        if (activeType != null) {
                            appendStyledText(activeRuns, chunk)
                        }
                    }
                }
            }

            val gtIdx = cleaned.indexOf('>', ltIdx + 1)
            if (gtIdx == -1) {
                val rest = decodeEntities(cleaned.substring(ltIdx))
                if (inPre) preBuffer.append(rest)
                else if (activeType != null) appendStyledText(activeRuns, rest)
                break
            }

            val rawTagContent = cleaned.substring(ltIdx + 1, gtIdx).trim()
            cursor = gtIdx + 1
            if (rawTagContent.isEmpty() || rawTagContent.startsWith("!")) continue

            val isClosing = rawTagContent.startsWith("/")
            val body = if (isClosing) rawTagContent.drop(1).trim() else rawTagContent.removeSuffix("/").trim()
            val spaceIdx = body.indexOfFirst { it.isWhitespace() }
            val tagName = (if (spaceIdx == -1) body else body.substring(0, spaceIdx)).lowercase()
            val rawAttrs = if (spaceIdx == -1) "" else body.substring(spaceIdx + 1)

            if (inPre) {
                if (isClosing && tagName == "pre") {
                    inPre = false
                    val codeText = preBuffer.toString().trim('\n')
                    preBuffer.clear()
                    if (codeText.isNotEmpty()) {
                        blocks.add(RichTextBlock.CodeBlock(codeText))
                    }
                } else if (tagName == "br" && !isClosing) {
                    preBuffer.append('\n')
                }
                continue
            }

            if (isClosing) {
                when (tagName) {
                    "h1", "h2", "h3", "h4", "h5", "h6" -> flushActiveBlock()
                    "p", "div" -> {
                        if (activeType != ActiveBlockType.LIST_ITEM && !inTableCell) {
                            flushActiveBlock()
                        }
                    }
                    "li" -> flushActiveBlock()
                    "ul", "ol" -> {
                        if (activeType == ActiveBlockType.LIST_ITEM) {
                            flushActiveBlock()
                        }
                        if (listStack.isNotEmpty()) {
                            listStack.removeAt(listStack.lastIndex)
                        }
                    }
                    "blockquote" -> flushBlockquote()
                    "td", "th" -> {
                        if (inTableCell) {
                            currentRowCells.add(
                                TableCell(
                                    runs = trimRuns(cellRuns),
                                    isHeader = currentCellIsHeader
                                )
                            )
                            cellRuns = mutableListOf()
                            inTableCell = false
                        }
                    }
                    "tr" -> {
                        if (inTable && currentRowCells.isNotEmpty()) {
                            currentTableRows.add(currentRowCells.toList())
                            currentRowCells = mutableListOf()
                        }
                    }
                    "table" -> {
                        if (inTable && currentTableRows.isNotEmpty()) {
                            blocks.add(RichTextBlock.TableBlock(currentTableRows.toList()))
                        }
                        inTable = false
                        currentTableRows = mutableListOf()
                        currentRowCells = mutableListOf()
                        inTableCell = false
                        cellRuns = mutableListOf()
                    }
                    "strong", "b", "em", "i", "u", "ins", "s", "del", "strike", "mark", "code", "a", "span" -> {
                        val popIdx = styleStack.indexOfLast { it.tagName == tagName }
                        if (popIdx >= 0) {
                            styleStack.removeAt(popIdx)
                        }
                    }
                }
            } else {
                when (tagName) {
                    "br" -> {
                        if (inTableCell) appendLineBreak(cellRuns)
                        else if (activeType != null) appendLineBreak(activeRuns)
                    }
                    "hr" -> {
                        flushActiveBlock()
                        if (inBlockquote) flushBlockquote()
                        blocks.add(RichTextBlock.Divider)
                    }
                    "pre" -> {
                        flushActiveBlock()
                        inPre = true
                        preBuffer.clear()
                    }
                    "blockquote" -> {
                        flushActiveBlock()
                        inBlockquote = true
                        blockquoteParagraphs = mutableListOf()
                    }
                    "h1", "h2", "h3", "h4", "h5", "h6" -> {
                        flushActiveBlock()
                        activeType = ActiveBlockType.HEADING
                        headingLevel = tagName.drop(1).toIntOrNull() ?: 2
                        activeAlign = extractTextAlign(rawAttrs)
                    }
                    "p", "div" -> {
                        if (inTableCell) {
                            if (cellRuns.isNotEmpty()) appendLineBreak(cellRuns)
                        } else if (activeType == ActiveBlockType.LIST_ITEM) {
                            // Tiptap places <p> inside <li>; keep it inline inside the list item
                            if (activeRuns.isNotEmpty()) appendLineBreak(activeRuns)
                        } else {
                            flushActiveBlock()
                            activeType = ActiveBlockType.PARAGRAPH
                            activeAlign = extractTextAlign(rawAttrs)
                        }
                    }
                    "ul" -> {
                        if (activeType == ActiveBlockType.LIST_ITEM) {
                            flushActiveBlock()
                        } else {
                            flushActiveBlock()
                        }
                        listStack.add(ListContext(ordered = false, nextNumber = 1))
                    }
                    "ol" -> {
                        if (activeType == ActiveBlockType.LIST_ITEM) {
                            flushActiveBlock()
                        } else {
                            flushActiveBlock()
                        }
                        val startNum = extractIntAttr(rawAttrs, "start")?.coerceAtLeast(1) ?: 1
                        listStack.add(ListContext(ordered = true, nextNumber = startNum))
                    }
                    "li" -> {
                        flushActiveBlock()
                        if (listStack.isEmpty()) {
                            listStack.add(ListContext(ordered = false, nextNumber = 1))
                        }
                        activeType = ActiveBlockType.LIST_ITEM
                    }
                    "table" -> {
                        flushActiveBlock()
                        inTable = true
                        currentTableRows = mutableListOf()
                        currentRowCells = mutableListOf()
                    }
                    "tr" -> {
                        if (inTable) {
                            currentRowCells = mutableListOf()
                        }
                    }
                    "th", "td" -> {
                        if (inTable) {
                            inTableCell = true
                            currentCellIsHeader = (tagName == "th")
                            cellRuns = mutableListOf()
                        }
                    }
                    "strong", "b" -> styleStack.add(InlineFrame(tagName, InlineTagType.BOLD))
                    "em", "i" -> styleStack.add(InlineFrame(tagName, InlineTagType.ITALIC))
                    "u", "ins" -> styleStack.add(InlineFrame(tagName, InlineTagType.UNDERLINE))
                    "s", "del", "strike" -> styleStack.add(InlineFrame(tagName, InlineTagType.STRIKETHROUGH))
                    "mark" -> styleStack.add(InlineFrame(tagName, InlineTagType.HIGHLIGHT))
                    "code" -> styleStack.add(InlineFrame(tagName, InlineTagType.CODE))
                    "a" -> {
                        val href = extractSafeHref(rawAttrs)
                        styleStack.add(InlineFrame(tagName, InlineTagType.LINK, href))
                    }
                    "span" -> {
                        val styleAttr = extractAttr(rawAttrs, "style").lowercase()
                        when {
                            styleAttr.contains("font-weight: bold") || styleAttr.contains("font-weight: 700") -> {
                                styleStack.add(InlineFrame(tagName, InlineTagType.BOLD))
                            }
                            styleAttr.contains("font-style: italic") -> {
                                styleStack.add(InlineFrame(tagName, InlineTagType.ITALIC))
                            }
                            styleAttr.contains("underline") -> {
                                styleStack.add(InlineFrame(tagName, InlineTagType.UNDERLINE))
                            }
                            styleAttr.contains("line-through") -> {
                                styleStack.add(InlineFrame(tagName, InlineTagType.STRIKETHROUGH))
                            }
                        }
                    }
                }
            }
        }

        if (inPre && preBuffer.isNotEmpty()) {
            blocks.add(RichTextBlock.CodeBlock(preBuffer.toString().trim('\n')))
        }
        if (inBlockquote) {
            flushBlockquote()
        } else {
            flushActiveBlock()
        }
        return blocks
    }

    private fun extractAttr(rawAttrs: String, attrName: String): String {
        if (rawAttrs.isBlank()) return ""
        val regex = Regex("""\b$attrName\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))""", RegexOption.IGNORE_CASE)
        val match = regex.find(rawAttrs) ?: return ""
        return decodeEntities(match.groupValues[1].ifEmpty { match.groupValues[2].ifEmpty { match.groupValues[3] } }).trim()
    }

    private fun extractIntAttr(rawAttrs: String, attrName: String): Int? {
        return extractAttr(rawAttrs, attrName).toIntOrNull()
    }

    private fun extractSafeHref(rawAttrs: String): String? {
        val raw = extractAttr(rawAttrs, "href")
        if (raw.isBlank()) return null
        val cleaned = raw.replace(Regex("[\\u0000-\\u0020]+"), "")
        return if (cleaned.startsWith("https://", ignoreCase = true) ||
            cleaned.startsWith("http://", ignoreCase = true) ||
            cleaned.startsWith("mailto:", ignoreCase = true) ||
            cleaned.startsWith("tel:", ignoreCase = true)
        ) {
            cleaned
        } else {
            null
        }
    }

    private fun extractTextAlign(rawAttrs: String): RichTextAlign {
        val style = extractAttr(rawAttrs, "style").lowercase()
        val match = Regex("""text-align\s*:\s*(left|center|right|justify)""").find(style) ?: return RichTextAlign.START
        return when (match.groupValues[1]) {
            "center" -> RichTextAlign.CENTER
            "right" -> RichTextAlign.END
            "justify" -> RichTextAlign.JUSTIFY
            else -> RichTextAlign.START
        }
    }

    private fun parseMarkdownOrPlainText(rawInput: String): List<RichTextBlock> {
        val text = decodeEntities(rawInput.replace("\r\n", "\n"))
        val blocks = mutableListOf<RichTextBlock>()
        val lines = text.lines()
        val paragraphBuffer = mutableListOf<String>()
        val quoteBuffer = mutableListOf<String>()
        var inFence = false
        val codeBuffer = mutableListOf<String>()

        fun flushParagraph() {
            if (paragraphBuffer.isNotEmpty()) {
                val joined = paragraphBuffer.joinToString("\n").trim()
                if (joined.isNotBlank()) {
                    blocks.add(RichTextBlock.Paragraph(parseInlineRuns(joined)))
                }
                paragraphBuffer.clear()
            }
        }

        fun flushQuote() {
            if (quoteBuffer.isNotEmpty()) {
                blocks.add(RichTextBlock.Blockquote(quoteBuffer.map { parseInlineRuns(it) }))
                quoteBuffer.clear()
            }
        }

        for (rawLine in lines) {
            val trimmed = rawLine.trimEnd().trim()
            if (trimmed.startsWith("```")) {
                flushParagraph()
                flushQuote()
                if (inFence) {
                    inFence = false
                    if (codeBuffer.isNotEmpty()) {
                        blocks.add(RichTextBlock.CodeBlock(codeBuffer.joinToString("\n")))
                        codeBuffer.clear()
                    }
                } else {
                    inFence = true
                }
                continue
            }
            if (inFence) {
                codeBuffer.add(rawLine.trimEnd())
                continue
            }

            if (trimmed.startsWith("> ")) {
                flushParagraph()
                quoteBuffer.add(trimmed.removePrefix("> ").trim())
                continue
            } else {
                flushQuote()
            }

            when {
                trimmed.isEmpty() -> flushParagraph()
                dividerMarkdownRegex.matches(trimmed) -> {
                    flushParagraph()
                    blocks.add(RichTextBlock.Divider)
                }
                trimmed.startsWith("### ") -> {
                    flushParagraph()
                    blocks.add(RichTextBlock.Heading(3, parseInlineRuns(trimmed.removePrefix("### ").trim())))
                }
                trimmed.startsWith("## ") -> {
                    flushParagraph()
                    blocks.add(RichTextBlock.Heading(2, parseInlineRuns(trimmed.removePrefix("## ").trim())))
                }
                trimmed.startsWith("# ") -> {
                    flushParagraph()
                    blocks.add(RichTextBlock.Heading(1, parseInlineRuns(trimmed.removePrefix("# ").trim())))
                }
                trimmed.startsWith("- ") || trimmed.startsWith("* ") || trimmed.startsWith("• ") -> {
                    flushParagraph()
                    blocks.add(RichTextBlock.BulletItem(parseInlineRuns(trimmed.drop(2).trim())))
                }
                numberedMarkdownRegex.matches(trimmed) -> {
                    flushParagraph()
                    val m = numberedMarkdownRegex.find(trimmed)!!
                    val num = m.groupValues[1].toIntOrNull() ?: 1
                    blocks.add(RichTextBlock.NumberedItem(num, parseInlineRuns(m.groupValues[2].trim())))
                }
                else -> paragraphBuffer.add(trimmed)
            }
        }
        if (inFence && codeBuffer.isNotEmpty()) {
            blocks.add(RichTextBlock.CodeBlock(codeBuffer.joinToString("\n")))
        }
        flushQuote()
        flushParagraph()
        return blocks
    }

    private val tokenRegex = Regex(
        """(\[([^\]]+)\]\((https?://[^\s)]+)\))|(`([^`\n]+)`)|(==(.+?)==)|(~~(.+?)~~)|(\*\*(.+?)\*\*)|(__(.+?)__)|(\*(.+?)\*)|((?<![\p{L}\p{N}_])_([^_\n]+?)_(?![\p{L}\p{N}_]))|(https?://[^\s<>"']+)""",
        setOf(RegexOption.DOT_MATCHES_ALL)
    )

    fun parseInlineRuns(input: String): List<RichInlineRun> {
        if (input.isEmpty()) return emptyList()
        val runs = mutableListOf<RichInlineRun>()
        var cursor = 0
        for (match in tokenRegex.findAll(input)) {
            if (match.range.first > cursor) {
                runs.add(RichInlineRun(text = input.substring(cursor, match.range.first)))
            }
            when {
                match.groups[1] != null -> {
                    runs.add(
                        RichInlineRun(
                            text = match.groupValues[2],
                            linkUrl = match.groupValues[3]
                        )
                    )
                }
                match.groups[4] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[5], code = true))
                }
                match.groups[6] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[7], highlight = true))
                }
                match.groups[8] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[9], strikethrough = true))
                }
                match.groups[10] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[11], bold = true))
                }
                match.groups[12] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[13], bold = true))
                }
                match.groups[14] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[15], italic = true))
                }
                match.groups[16] != null -> {
                    runs.add(RichInlineRun(text = match.groupValues[17], italic = true))
                }
                match.groups[18] != null -> {
                    val url = match.groupValues[18]
                    runs.add(RichInlineRun(text = url, linkUrl = url))
                }
            }
            cursor = match.range.last + 1
        }
        if (cursor < input.length) {
            runs.add(RichInlineRun(text = input.substring(cursor)))
        }
        return runs
    }
}

@Composable
fun RichTextContentView(
    rawText: String,
    modifier: Modifier = Modifier
) {
    val isDark = LocalIsDarkTheme.current
    val blocks = remember(rawText) { RichTextParser.parse(rawText) }
    val linkColor = MaterialTheme.colorScheme.primary
    val bodyColor = MaterialTheme.colorScheme.onSurface
    val codeBg = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = if (isDark) 0.7f else 0.85f)
    val codeFg = MaterialTheme.colorScheme.onSurface
    val highlightBg = if (isDark) Color(0xFFFACC15).copy(alpha = 0.28f) else Color(0xFFFEF08A)
    val highlightFg = if (isDark) Color(0xFFFEF9C3) else Color(0xFF1E293B)

    SelectionContainer(modifier = modifier.fillMaxWidth()) {
        Column(
            modifier = Modifier.fillMaxWidth(),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            blocks.forEach { block ->
                when (block) {
                    is RichTextBlock.Heading -> {
                        val annotated = remember(block, linkColor, isDark) {
                            buildRunsAnnotatedString(
                                runs = block.runs,
                                linkColor = linkColor,
                                codeBg = codeBg,
                                codeFg = codeFg,
                                highlightBg = highlightBg,
                                highlightFg = highlightFg
                            )
                        }
                        val style = when (block.level) {
                            1 -> MaterialTheme.typography.titleLarge.copy(
                                fontWeight = FontWeight.ExtraBold,
                                lineHeight = 28.sp
                            )
                            2 -> MaterialTheme.typography.titleMedium.copy(
                                fontWeight = FontWeight.Bold,
                                lineHeight = 24.sp
                            )
                            else -> MaterialTheme.typography.titleSmall.copy(
                                fontWeight = FontWeight.Bold,
                                lineHeight = 22.sp
                            )
                        }
                        Text(
                            text = annotated,
                            style = style.copy(
                                color = bodyColor,
                                textAlign = block.textAlign.toComposeTextAlign()
                            ),
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(top = if (block.level == 1) 4.dp else 2.dp)
                        )
                    }

                    is RichTextBlock.BulletItem -> {
                        val annotated = remember(block, linkColor, isDark) {
                            buildRunsAnnotatedString(
                                runs = block.runs,
                                linkColor = linkColor,
                                codeBg = codeBg,
                                codeFg = codeFg,
                                highlightBg = highlightBg,
                                highlightFg = highlightFg
                            )
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = (6 + block.indentLevel * 14).dp),
                            horizontalArrangement = Arrangement.spacedBy(10.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Text(
                                text = if (block.indentLevel % 2 == 0) "•" else "◦",
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = annotated,
                                style = MaterialTheme.typography.bodyLarge.copy(
                                    color = bodyColor,
                                    lineHeight = 25.sp
                                ),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    is RichTextBlock.NumberedItem -> {
                        val annotated = remember(block, linkColor, isDark) {
                            buildRunsAnnotatedString(
                                runs = block.runs,
                                linkColor = linkColor,
                                codeBg = codeBg,
                                codeFg = codeFg,
                                highlightBg = highlightBg,
                                highlightFg = highlightFg
                            )
                        }
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(start = (6 + block.indentLevel * 14).dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.Top
                        ) {
                            Text(
                                text = "${block.number}.",
                                style = MaterialTheme.typography.bodyLarge,
                                fontWeight = FontWeight.Bold,
                                color = MaterialTheme.colorScheme.primary
                            )
                            Text(
                                text = annotated,
                                style = MaterialTheme.typography.bodyLarge.copy(
                                    color = bodyColor,
                                    lineHeight = 25.sp
                                ),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }

                    is RichTextBlock.Paragraph -> {
                        val annotated = remember(block, linkColor, isDark) {
                            buildRunsAnnotatedString(
                                runs = block.runs,
                                linkColor = linkColor,
                                codeBg = codeBg,
                                codeFg = codeFg,
                                highlightBg = highlightBg,
                                highlightFg = highlightFg
                            )
                        }
                        Text(
                            text = annotated,
                            style = MaterialTheme.typography.bodyLarge.copy(
                                color = bodyColor,
                                lineHeight = 25.sp,
                                textAlign = block.textAlign.toComposeTextAlign()
                            ),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    is RichTextBlock.Blockquote -> {
                        Surface(
                            shape = RoundedCornerShape(topEnd = 12.dp, bottomEnd = 12.dp, topStart = 4.dp, bottomStart = 4.dp),
                            color = MaterialTheme.colorScheme.primaryContainer.copy(alpha = if (isDark) 0.24f else 0.35f),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Row(modifier = Modifier.height(IntrinsicSize.Min)) {
                                Box(
                                    modifier = Modifier
                                        .width(4.dp)
                                        .fillMaxHeight()
                                        .background(MaterialTheme.colorScheme.primary)
                                )
                                Column(
                                    modifier = Modifier
                                        .weight(1f)
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    block.paragraphs.forEach { paraRuns ->
                                        val annotated = remember(paraRuns, linkColor, isDark) {
                                            buildRunsAnnotatedString(
                                                runs = paraRuns,
                                                linkColor = linkColor,
                                                codeBg = codeBg,
                                                codeFg = codeFg,
                                                highlightBg = highlightBg,
                                                highlightFg = highlightFg
                                            )
                                        }
                                        Text(
                                            text = annotated,
                                            style = MaterialTheme.typography.bodyMedium.copy(
                                                color = MaterialTheme.colorScheme.onSurface,
                                                lineHeight = 23.sp
                                            )
                                        )
                                    }
                                }
                            }
                        }
                    }

                    is RichTextBlock.CodeBlock -> {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = if (isDark) Color(0xFF090D16) else Color(0xFF0F172A),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.45f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = block.code,
                                style = TextStyle(
                                    fontFamily = FontFamily.Monospace,
                                    fontSize = 13.sp,
                                    lineHeight = 20.sp,
                                    color = Color(0xFFF8FAFC)
                                ),
                                modifier = Modifier
                                    .horizontalScroll(rememberScrollState())
                                    .padding(12.dp)
                            )
                        }
                    }

                    RichTextBlock.Divider -> {
                        HorizontalDivider(
                            modifier = Modifier.padding(vertical = 4.dp),
                            color = MaterialTheme.colorScheme.outlineVariant
                        )
                    }

                    is RichTextBlock.TableBlock -> {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, MaterialTheme.colorScheme.outlineVariant),
                            color = MaterialTheme.colorScheme.surface,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                        ) {
                            Column(modifier = Modifier.fillMaxWidth()) {
                                block.rows.forEachIndexed { rowIdx, row ->
                                    val isHeaderRow = row.any { it.isHeader }
                                    Row(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .background(
                                                if (isHeaderRow) {
                                                    MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.6f)
                                                } else {
                                                    Color.Transparent
                                                }
                                            )
                                            .padding(horizontal = 10.dp, vertical = 8.dp),
                                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                                    ) {
                                        row.forEach { cell ->
                                            val cellText = remember(cell, linkColor, isDark) {
                                                buildRunsAnnotatedString(
                                                    runs = cell.runs,
                                                    linkColor = linkColor,
                                                    codeBg = codeBg,
                                                    codeFg = codeFg,
                                                    highlightBg = highlightBg,
                                                    highlightFg = highlightFg
                                                )
                                            }
                                            Text(
                                                text = cellText,
                                                style = MaterialTheme.typography.bodyMedium.copy(
                                                    color = bodyColor,
                                                    fontWeight = if (cell.isHeader) FontWeight.Bold else FontWeight.Normal,
                                                    lineHeight = 20.sp
                                                ),
                                                modifier = Modifier.weight(1f)
                                            )
                                        }
                                    }
                                    if (rowIdx < block.rows.lastIndex) {
                                        HorizontalDivider(color = MaterialTheme.colorScheme.outlineVariant.copy(alpha = 0.7f))
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

private fun RichTextAlign.toComposeTextAlign(): TextAlign {
    return when (this) {
        RichTextAlign.START -> TextAlign.Start
        RichTextAlign.CENTER -> TextAlign.Center
        RichTextAlign.END -> TextAlign.End
        RichTextAlign.JUSTIFY -> TextAlign.Justify
    }
}

private fun buildRunsAnnotatedString(
    runs: List<RichInlineRun>,
    linkColor: Color,
    codeBg: Color,
    codeFg: Color,
    highlightBg: Color,
    highlightFg: Color
): AnnotatedString {
    return buildAnnotatedString {
        runs.forEach { run ->
            val hasLink = !run.linkUrl.isNullOrBlank()
            if (hasLink) {
                pushLink(
                    LinkAnnotation.Url(
                        url = run.linkUrl!!,
                        styles = TextLinkStyles(
                            style = SpanStyle(
                                color = linkColor,
                                fontWeight = FontWeight.SemiBold,
                                textDecoration = TextDecoration.Underline
                            )
                        )
                    )
                )
            }

            val start = length
            append(run.text)
            val end = length

            val decorations = buildList {
                if (run.underline || hasLink) add(TextDecoration.Underline)
                if (run.strikethrough) add(TextDecoration.LineThrough)
            }

            if (run.bold || run.italic || decorations.isNotEmpty() || run.highlight || run.code) {
                addStyle(
                    SpanStyle(
                        fontWeight = if (run.bold) FontWeight.Bold else null,
                        fontStyle = if (run.italic) FontStyle.Italic else null,
                        textDecoration = if (decorations.isNotEmpty()) TextDecoration.combine(decorations) else null,
                        fontFamily = if (run.code) FontFamily.Monospace else null,
                        fontSize = if (run.code) 13.sp else androidx.compose.ui.unit.TextUnit.Unspecified,
                        background = when {
                            run.highlight -> highlightBg
                            run.code -> codeBg
                            else -> Color.Unspecified
                        },
                        color = when {
                            hasLink -> Color.Unspecified
                            run.highlight -> highlightFg
                            run.code -> codeFg
                            else -> Color.Unspecified
                        }
                    ),
                    start,
                    end
                )
            }

            if (hasLink) {
                pop()
            }
        }
    }
}

@Composable
fun RichTextToolbarEditor(
    value: String,
    onValueChange: (String) -> Unit,
    label: String = "Rich Text Content",
    modifier: Modifier = Modifier
) {
    var fieldValue by remember {
        mutableStateOf(TextFieldValue(text = value, selection = TextRange(value.length)))
    }
    if (fieldValue.text != value) {
        fieldValue = TextFieldValue(
            text = value,
            selection = TextRange(value.length.coerceAtMost(fieldValue.selection.end))
        )
    }

    fun applyWrap(prefix: String, suffix: String, placeholder: String) {
        val current = fieldValue.text
        val start = fieldValue.selection.min.coerceIn(0, current.length)
        val end = fieldValue.selection.max.coerceIn(0, current.length)
        val selected = current.substring(start, end).ifEmpty { placeholder }
        val inserted = "$prefix$selected$suffix"
        val updated = current.substring(0, start) + inserted + current.substring(end)
        val cursorEnd = start + inserted.length
        fieldValue = TextFieldValue(updated, TextRange(cursorEnd))
        onValueChange(updated)
    }

    fun applyLinePrefix(prefix: String) {
        val current = fieldValue.text
        val pos = fieldValue.selection.start.coerceIn(0, current.length)
        val lineStart = current.lastIndexOf('\n', (pos - 1).coerceAtLeast(0)).let {
            if (it == -1) 0 else it + 1
        }
        val updated = current.substring(0, lineStart) + prefix + current.substring(lineStart)
        val newCursor = (pos + prefix.length).coerceAtMost(updated.length)
        fieldValue = TextFieldValue(updated, TextRange(newCursor))
        onValueChange(updated)
    }

    Column(
        modifier = modifier.fillMaxWidth(),
        verticalArrangement = Arrangement.spacedBy(8.dp)
    ) {
        Surface(
            shape = RoundedCornerShape(12.dp),
            color = MaterialTheme.colorScheme.surfaceVariant.copy(alpha = 0.55f),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier
                    .horizontalScroll(rememberScrollState())
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.spacedBy(6.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                FormatChipButton("H1", "rich_btn_h1") { applyLinePrefix("# ") }
                FormatChipButton("H2", "rich_btn_h2") { applyLinePrefix("## ") }
                FormatChipButton("B", "rich_btn_bold") { applyWrap("**", "**", "bold text") }
                FormatChipButton("I", "rich_btn_italic") { applyWrap("*", "*", "italic text") }
                FormatChipButton("• List", "rich_btn_bullet") { applyLinePrefix("- ") }
                FormatChipButton("1. List", "rich_btn_numbered") { applyLinePrefix("1. ") }
                FormatChipButton("Link", "rich_btn_link") {
                    applyWrap("[", "](https://example.com)", "Link text")
                }
            }
        }

        OutlinedTextField(
            value = fieldValue,
            onValueChange = { next ->
                fieldValue = next
                onValueChange(next.text)
            },
            label = { Text(label) },
            placeholder = {
                Text("# Heading\nWrite paragraphs with **bold**, *italic*, - bullet lists, and [links](https://...)")
            },
            modifier = Modifier
                .fillMaxWidth()
                .heightIn(min = 140.dp)
                .testTag("rich_text_editor_field"),
            minLines = 5,
            maxLines = 12
        )
    }
}

@Composable
private fun FormatChipButton(
    text: String,
    tag: String,
    onClick: () -> Unit
) {
    FilledTonalButton(
        onClick = onClick,
        shape = RoundedCornerShape(8.dp),
        contentPadding = PaddingValues(horizontal = 10.dp, vertical = 4.dp),
        colors = ButtonDefaults.filledTonalButtonColors(
            containerColor = MaterialTheme.colorScheme.surface
        ),
        modifier = Modifier
            .minimumInteractiveComponentSize()
            .testTag(tag)
    ) {
        Text(text, style = MaterialTheme.typography.labelMedium, fontWeight = FontWeight.SemiBold)
    }
}
