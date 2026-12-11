package com.example.feature.writing

import com.example.core.network.api.WritingMatchDto

object WritingMatchUtils {

    fun applySingleCorrection(
        source: String,
        match: WritingMatchDto,
        replacement: String
    ): String {
        val start = match.offset.coerceIn(0, source.length)
        val end = (match.offset + match.length).coerceIn(start, source.length)
        if (end <= start) return source
        return buildString(source.length + replacement.length) {
            append(source, 0, start)
            append(replacement)
            append(source, end, source.length)
        }
    }

    fun applyAllCorrections(
        source: String,
        matches: List<WritingMatchDto>
    ): String {
        val actionable = matches
            .filter { it.replacements.isNotEmpty() && it.length > 0 && it.offset >= 0 }
            .sortedByDescending { it.offset }

        var updated = source
        var lastAppliedStart = Int.MAX_VALUE
        for (match in actionable) {
            val end = match.offset + match.length
            if (end > lastAppliedStart) continue
            val candidate = match.replacements.firstOrNull()?.value ?: continue
            val start = match.offset.coerceIn(0, updated.length)
            val safeEnd = end.coerceIn(start, updated.length)
            if (safeEnd <= start) continue
            updated = buildString {
                append(updated, 0, start)
                append(candidate)
                append(updated, safeEnd, updated.length)
            }
            lastAppliedStart = start
        }
        return updated
    }

    fun countIssues(matches: List<WritingMatchDto>): Pair<Int, Int> {
        var spelling = 0
        var grammar = 0
        for (m in matches) {
            val issueType = m.rule.issueType.lowercase()
            val ruleId = m.rule.id.uppercase()
            if (issueType == "misspelling" || ruleId.contains("MORFOLOGIK") || ruleId.contains("SPELL")) {
                spelling += 1
            } else {
                grammar += 1
            }
        }
        return spelling to grammar
    }
}
