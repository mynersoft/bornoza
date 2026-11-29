package com.example.feature.reading

import com.example.domain.model.ReadingSentence

/**
 * Pure Kotlin deterministic sentence splitter matching backend readingUtils.splitTextIntoSentences.
 */
object ReadingSentenceSplitter {
    private val ABBREV_REGEX =
        Regex("\\b(Mr|Mrs|Ms|Dr|Prof|Sr|Jr|St|vs|etc|e\\.g|i\\.e|a\\.m|p\\.m|U\\.S|U\\.K)\\.", RegexOption.IGNORE_CASE)

    fun splitEnglishText(englishText: String): List<ReadingSentence> {
        val cleaned = englishText.trim().replace(Regex("\\s+"), " ")
        if (cleaned.isEmpty()) return emptyList()

        val protected = ABBREV_REGEX.replace(cleaned) { mr ->
            mr.value.replace('.', '\u0000')
        }
        val decimalProtected = Regex("(\\d)\\.(\\d)").replace(protected) { mr ->
            "${mr.groupValues[1]}\u0000${mr.groupValues[2]}"
        }

        val rawParts = Regex("(?<=[.!?])\\s+").split(decimalProtected)
        return rawParts
            .map { it.replace('\u0000', '.').trim() }
            .filter { it.isNotEmpty() }
            .mapIndexed { idx, text ->
                ReadingSentence(
                    sentenceId = "s_${idx + 1}",
                    order = idx,
                    en = text,
                    bn = ""
                )
            }
    }

    fun splitBengaliText(bengaliTranslation: String): List<String> {
        val normalized = bengaliTranslation
            .replace("\r\n", "\n")
            .trim()
        if (normalized.isEmpty()) return emptyList()

        val result = mutableListOf<String>()
        val lines = normalized.split(Regex("\\n+"))
            .map { it.trim() }
            .filter { it.isNotEmpty() }

        for (line in lines) {
            val parts = Regex("(?<=[।॥.!?][\"'”’)]?)\\s+")
                .split(line)
                .map { it.trim() }
                .filter { it.isNotEmpty() }
            result.addAll(parts)
        }
        return result
    }

    fun alignSentenceTranslations(
        sentences: List<ReadingSentence>,
        bengaliTranslation: String
    ): List<ReadingSentence> {
        if (sentences.isEmpty()) return emptyList()
        if (bengaliTranslation.isBlank() || sentences.all { it.bn.isNotBlank() }) {
            return sentences
        }
        val bnParts = splitBengaliText(bengaliTranslation)
        if (bnParts.isEmpty()) return sentences
        if (sentences.size == 1 && sentences[0].bn.isBlank()) {
            return listOf(sentences[0].copy(bn = bengaliTranslation.trim()))
        }
        return sentences.mapIndexed { idx, sentence ->
            if (sentence.bn.isNotBlank()) {
                sentence
            } else {
                val matchedBn = bnParts.getOrNull(idx).orEmpty()
                if (matchedBn.isNotBlank()) sentence.copy(bn = matchedBn) else sentence
            }
        }
    }
}
