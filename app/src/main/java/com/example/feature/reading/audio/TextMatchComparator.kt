package com.example.feature.reading.audio

import com.example.domain.model.TextMatchComparisonResult
import com.example.domain.model.WordMatchStatus
import com.example.domain.model.WordMatchToken

object TextMatchComparator {

    fun normalizeWord(raw: String): String =
        raw.trim()
            .lowercase()
            .replace("’", "'")
            .replace(Regex("[^a-z0-9']"), "")
            .trim('\'')

    private data class TokenPair(
        val raw: String,
        val normalized: String
    )

    private fun tokenize(text: String): List<TokenPair> =
        text.trim()
            .split(Regex("\\s+"))
            .mapNotNull { part ->
                val norm = normalizeWord(part)
                if (norm.isBlank()) null else TokenPair(raw = part.trim(), normalized = norm)
            }

    fun compare(expectedText: String, spokenText: String): TextMatchComparisonResult {
        val expected = tokenize(expectedText)
        val spoken = tokenize(spokenText)

        if (expected.isEmpty()) {
            val extra = spoken.map { it.normalized }
            return TextMatchComparisonResult(
                expectedText = expectedText,
                spokenText = spokenText,
                matchedCount = 0,
                missingWords = emptyList(),
                extraWords = extra,
                mismatchedPairs = emptyList(),
                expectedTokens = emptyList(),
                spokenTokens = spoken.map { WordMatchToken(it.raw, WordMatchStatus.EXTRA) },
                matchPercent = 0
            )
        }

        if (spoken.isEmpty()) {
            return TextMatchComparisonResult(
                expectedText = expectedText,
                spokenText = spokenText,
                matchedCount = 0,
                missingWords = expected.map { it.normalized },
                extraWords = emptyList(),
                mismatchedPairs = emptyList(),
                expectedTokens = expected.map { WordMatchToken(it.raw, WordMatchStatus.MISSING) },
                spokenTokens = emptyList(),
                matchPercent = 0
            )
        }

        // Longest Common Subsequence (LCS) alignment between expected and spoken words
        val n = expected.size
        val m = spoken.size
        val dp = Array(n + 1) { IntArray(m + 1) }
        for (i in n - 1 downTo 0) {
            for (j in m - 1 downTo 0) {
                dp[i][j] = if (expected[i].normalized == spoken[j].normalized) {
                    dp[i + 1][j + 1] + 1
                } else {
                    maxOf(dp[i + 1][j], dp[i][j + 1])
                }
            }
        }

        val matches = mutableListOf<Pair<Int, Int>>()
        var i = 0
        var j = 0
        while (i < n && j < m) {
            when {
                expected[i].normalized == spoken[j].normalized -> {
                    matches.add(i to j)
                    i++
                    j++
                }
                dp[i + 1][j] >= dp[i][j + 1] -> i++
                else -> j++
            }
        }

        val expectedTokens = mutableListOf<WordMatchToken>()
        val spokenTokens = mutableListOf<WordMatchToken>()
        val missingWords = mutableListOf<String>()
        val extraWords = mutableListOf<String>()
        val mismatchedPairs = mutableListOf<Pair<String, String>>()

        fun processGap(expStart: Int, expEnd: Int, spStart: Int, spEnd: Int) {
            val expCount = expEnd - expStart
            val spCount = spEnd - spStart
            val pairCount = minOf(expCount, spCount)

            for (k in 0 until pairCount) {
                val expTok = expected[expStart + k]
                val spTok = spoken[spStart + k]
                mismatchedPairs.add(expTok.normalized to spTok.normalized)
                expectedTokens.add(
                    WordMatchToken(
                        text = expTok.raw,
                        status = WordMatchStatus.MISMATCHED,
                        expectedWord = expTok.normalized
                    )
                )
                spokenTokens.add(
                    WordMatchToken(
                        text = spTok.raw,
                        status = WordMatchStatus.MISMATCHED,
                        expectedWord = expTok.normalized
                    )
                )
            }
            for (k in pairCount until expCount) {
                val expTok = expected[expStart + k]
                missingWords.add(expTok.normalized)
                expectedTokens.add(WordMatchToken(text = expTok.raw, status = WordMatchStatus.MISSING))
            }
            for (k in pairCount until spCount) {
                val spTok = spoken[spStart + k]
                extraWords.add(spTok.normalized)
                spokenTokens.add(WordMatchToken(text = spTok.raw, status = WordMatchStatus.EXTRA))
            }
        }

        var prevExp = 0
        var prevSp = 0
        for ((matchExp, matchSp) in matches) {
            processGap(prevExp, matchExp, prevSp, matchSp)
            val expTok = expected[matchExp]
            val spTok = spoken[matchSp]
            expectedTokens.add(WordMatchToken(text = expTok.raw, status = WordMatchStatus.MATCHED))
            spokenTokens.add(WordMatchToken(text = spTok.raw, status = WordMatchStatus.MATCHED))
            prevExp = matchExp + 1
            prevSp = matchSp + 1
        }
        processGap(prevExp, n, prevSp, m)

        val matchedCount = matches.size
        val matchPercent = ((matchedCount * 100.0) / n).toInt().coerceIn(0, 100)

        return TextMatchComparisonResult(
            expectedText = expectedText,
            spokenText = spokenText,
            matchedCount = matchedCount,
            missingWords = missingWords,
            extraWords = extraWords,
            mismatchedPairs = mismatchedPairs,
            expectedTokens = expectedTokens,
            spokenTokens = spokenTokens,
            matchPercent = matchPercent
        )
    }
}
