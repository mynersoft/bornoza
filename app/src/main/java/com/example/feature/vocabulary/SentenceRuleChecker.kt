package com.example.feature.vocabulary

import com.example.domain.model.SentenceCheckIssue
import com.example.domain.model.SentenceCheckResult
import com.example.domain.model.SentenceDictionaryInfo
import com.example.domain.model.SentenceToolsStatus
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.awaitAll
import kotlinx.coroutines.coroutineScope
import kotlinx.coroutines.withContext
import okhttp3.FormBody
import okhttp3.OkHttpClient
import okhttp3.Request
import org.json.JSONArray
import org.json.JSONObject
import java.net.URLEncoder
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.TimeUnit

/**
 * Non-AI English Sentence Checker combining:
 *  1. Rule-Based Validator (structure, target-word inflections, capitalization, punctuation, repetition)
 *  2. Custom Grammar Rules (a/an, pronoun I, subject-verb agreement, modals, infinitives, plurals, ESL fixes)
 *  3. LanguageTool API (public REST grammar/spell check when online)
 *  4. Dictionary API (free dictionaryapi.dev lookup for target word & unknown words when online)
 */
object SentenceRuleChecker {

    private const val LANGUAGETOOL_URL = "https://api.languagetool.org/v2/check"
    private const val DICTIONARY_API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en/"

    private data class SpanEdit(val start: Int, val end: Int, val replacement: String)

    private data class InternalRuleEval(
        val normalizedSentence: String,
        val words: List<String>,
        val containsWord: Boolean,
        val isValidBasic: Boolean,
        val issues: List<SentenceCheckIssue>,
        val edits: List<SpanEdit>,
        val capitalizeStart: Boolean,
        val endPunctuation: String
    )

    private data class DictLookup(
        val status: String,
        val exists: Boolean,
        val info: SentenceDictionaryInfo?
    )

    private val dictCache = ConcurrentHashMap<String, DictLookup>()

    private val irregularWordForms: Map<String, List<String>> = mapOf(
        "be" to listOf("am", "is", "are", "was", "were", "been", "being"),
        "have" to listOf("has", "had", "having"),
        "do" to listOf("does", "did", "done", "doing"),
        "go" to listOf("goes", "went", "gone", "going"),
        "come" to listOf("comes", "came", "coming"),
        "see" to listOf("sees", "saw", "seen", "seeing"),
        "take" to listOf("takes", "took", "taken", "taking"),
        "make" to listOf("makes", "made", "making"),
        "give" to listOf("gives", "gave", "given", "giving"),
        "get" to listOf("gets", "got", "gotten", "getting"),
        "know" to listOf("knows", "knew", "known", "knowing"),
        "think" to listOf("thinks", "thought", "thinking"),
        "say" to listOf("says", "said", "saying"),
        "tell" to listOf("tells", "told", "telling"),
        "find" to listOf("finds", "found", "finding"),
        "buy" to listOf("buys", "bought", "buying"),
        "bring" to listOf("brings", "brought", "bringing"),
        "teach" to listOf("teaches", "taught", "teaching"),
        "learn" to listOf("learns", "learned", "learnt", "learning"),
        "write" to listOf("writes", "wrote", "written", "writing"),
        "read" to listOf("reads", "reading"),
        "speak" to listOf("speaks", "spoke", "spoken", "speaking"),
        "eat" to listOf("eats", "ate", "eaten", "eating"),
        "drink" to listOf("drinks", "drank", "drunk", "drinking"),
        "run" to listOf("runs", "ran", "running"),
        "sit" to listOf("sits", "sat", "sitting"),
        "stand" to listOf("stands", "stood", "standing"),
        "sleep" to listOf("sleeps", "slept", "sleeping"),
        "wake" to listOf("wakes", "woke", "woken", "waking"),
        "feel" to listOf("feels", "felt", "feeling"),
        "keep" to listOf("keeps", "kept", "keeping"),
        "leave" to listOf("leaves", "left", "leaving"),
        "begin" to listOf("begins", "began", "begun", "beginning"),
        "break" to listOf("breaks", "broke", "broken", "breaking"),
        "build" to listOf("builds", "built", "building"),
        "choose" to listOf("chooses", "chose", "chosen", "choosing"),
        "drive" to listOf("drives", "drove", "driven", "driving"),
        "fall" to listOf("falls", "fell", "fallen", "falling"),
        "fly" to listOf("flies", "flew", "flown", "flying"),
        "forget" to listOf("forgets", "forgot", "forgotten", "forgetting"),
        "grow" to listOf("grows", "grew", "grown", "growing"),
        "hear" to listOf("hears", "heard", "hearing"),
        "hold" to listOf("holds", "held", "holding"),
        "lose" to listOf("loses", "lost", "losing"),
        "meet" to listOf("meets", "met", "meeting"),
        "pay" to listOf("pays", "paid", "paying"),
        "put" to listOf("puts", "putting"),
        "send" to listOf("sends", "sent", "sending"),
        "show" to listOf("shows", "showed", "shown", "showing"),
        "sing" to listOf("sings", "sang", "sung", "singing"),
        "spend" to listOf("spends", "spent", "spending"),
        "swim" to listOf("swims", "swam", "swum", "swimming"),
        "understand" to listOf("understands", "understood", "understanding"),
        "wear" to listOf("wears", "wore", "worn", "wearing"),
        "win" to listOf("wins", "won", "winning"),
        "good" to listOf("better", "best"),
        "bad" to listOf("worse", "worst"),
        "child" to listOf("children"),
        "man" to listOf("men"),
        "woman" to listOf("women"),
        "person" to listOf("people"),
        "foot" to listOf("feet"),
        "tooth" to listOf("teeth"),
        "mouse" to listOf("mice")
    )

    private val verbToBase = mapOf(
        "goes" to "go", "went" to "go", "gone" to "go", "going" to "go",
        "comes" to "come", "came" to "come", "coming" to "come",
        "likes" to "like", "liked" to "like",
        "loves" to "love", "loved" to "love",
        "wants" to "want", "wanted" to "want",
        "needs" to "need", "needed" to "need",
        "makes" to "make", "made" to "make",
        "takes" to "take", "took" to "take", "taken" to "take",
        "sees" to "see", "saw" to "see", "seen" to "see",
        "writes" to "write", "wrote" to "write", "written" to "write",
        "reads" to "read",
        "speaks" to "speak", "spoke" to "speak", "spoken" to "speak",
        "eats" to "eat", "ate" to "eat", "eaten" to "eat",
        "drinks" to "drink", "drank" to "drink", "drunk" to "drink",
        "closes" to "close", "closed" to "close", "closing" to "close",
        "opens" to "open", "opened" to "open",
        "works" to "work", "worked" to "work",
        "plays" to "play", "played" to "play",
        "studies" to "study", "studied" to "study",
        "tries" to "try", "tried" to "try",
        "buys" to "buy", "bought" to "buy",
        "gives" to "give", "gave" to "give", "given" to "give",
        "knows" to "know", "knew" to "know", "known" to "know",
        "thinks" to "think", "thought" to "think",
        "helps" to "help", "helped" to "help",
        "lives" to "live", "lived" to "live",
        "runs" to "run", "ran" to "run",
        "walks" to "walk", "walked" to "walk",
        "sleeps" to "sleep", "slept" to "sleep",
        "feels" to "feel", "felt" to "feel",
        "has" to "have", "had" to "have",
        "does" to "do", "did" to "do", "done" to "do"
    )

    private val commonBaseVerbs3Sg = mapOf(
        "go" to "goes", "do" to "does", "have" to "has", "come" to "comes",
        "like" to "likes", "love" to "loves", "want" to "wants", "need" to "needs",
        "make" to "makes", "take" to "takes", "see" to "sees", "write" to "writes",
        "read" to "reads", "speak" to "speaks", "eat" to "eats", "drink" to "drinks",
        "close" to "closes", "open" to "opens", "work" to "works", "play" to "plays",
        "study" to "studies", "try" to "tries", "buy" to "buys", "give" to "gives",
        "know" to "knows", "think" to "thinks", "help" to "helps", "live" to "lives",
        "run" to "runs", "walk" to "walks", "sleep" to "sleeps", "feel" to "feels",
        "watch" to "watches", "wash" to "washes", "teach" to "teaches", "learn" to "learns",
        "use" to "uses", "look" to "looks", "say" to "says", "tell" to "tells",
        "call" to "calls", "ask" to "asks", "keep" to "keeps", "start" to "starts",
        "stop" to "stops", "wait" to "waits", "stay" to "stays"
    )

    private val singularToPluralNouns = mapOf(
        "apple" to "apples", "book" to "books", "boy" to "boys", "girl" to "girls",
        "student" to "students", "friend" to "friends", "pen" to "pens", "car" to "cars",
        "day" to "days", "year" to "years", "week" to "weeks", "month" to "months",
        "hour" to "hours", "minute" to "minutes", "house" to "houses", "room" to "rooms",
        "door" to "doors", "window" to "windows", "word" to "words", "sentence" to "sentences",
        "teacher" to "teachers", "school" to "schools", "tree" to "trees", "flower" to "flowers",
        "city" to "cities", "country" to "countries", "child" to "children", "man" to "men",
        "woman" to "women", "person" to "people", "question" to "questions", "answer" to "answers",
        "lesson" to "lessons", "problem" to "problems", "idea" to "ideas", "thing" to "things",
        "way" to "ways", "time" to "times"
    )

    private val contractionFixes = mapOf(
        "im" to "I'm",
        "ive" to "I've",
        "dont" to "don't",
        "doesnt" to "doesn't",
        "didnt" to "didn't",
        "cant" to "can't",
        "wont" to "won't",
        "isnt" to "isn't",
        "arent" to "aren't",
        "wasnt" to "wasn't",
        "werent" to "weren't",
        "havent" to "haven't",
        "hasnt" to "hasn't",
        "hadnt" to "hadn't",
        "shouldnt" to "shouldn't",
        "couldnt" to "couldn't",
        "wouldnt" to "wouldn't",
        "mustnt" to "mustn't",
        "thats" to "that's",
        "whats" to "what's",
        "heres" to "here's",
        "theres" to "there's",
        "youre" to "you're",
        "theyre" to "they're"
    )

    private val irregularNounFixes = mapOf(
        "informations" to "information",
        "advices" to "advice",
        "furnitures" to "furniture",
        "homeworks" to "homework",
        "equipments" to "equipment",
        "sceneries" to "scenery",
        "luggages" to "luggage",
        "baggages" to "baggage",
        "peoples" to "people",
        "childrens" to "children",
        "mens" to "men",
        "womens" to "women",
        "mouses" to "mice",
        "foots" to "feet",
        "tooths" to "teeth"
    )

    private val anExceptions = setOf(
        "hour", "hours", "honest", "honestly", "honesty", "honor", "honour", "honorable", "heir"
    )

    private val aVowelSoundPrefixes = listOf("uni", "use", "usu", "eur", "one", "once", "uba", "uti", "uk")

    private val commonEnglishWords: Set<String> = buildSet {
        addAll(
            listOf(
                "i", "you", "he", "she", "it", "we", "they", "me", "him", "her", "us", "them",
                "my", "your", "his", "its", "our", "their", "mine", "yours", "hers", "ours", "theirs",
                "this", "that", "these", "those", "a", "an", "the", "some", "any", "no", "every",
                "each", "all", "both", "many", "much", "more", "most", "few", "little", "several",
                "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
                "who", "whom", "whose", "which", "what", "where", "when", "why", "how",
                "in", "on", "at", "to", "for", "from", "by", "with", "about", "against", "between",
                "into", "through", "during", "before", "after", "above", "below", "under", "over",
                "near", "beside", "behind", "around", "of", "off", "up", "down", "out", "without",
                "and", "or", "but", "so", "because", "although", "though", "if", "unless", "while",
                "since", "until", "than", "as", "then", "also", "too", "very", "really", "quite",
                "always", "usually", "often", "sometimes", "never", "already", "yet", "still", "soon",
                "today", "yesterday", "tomorrow", "now", "here", "there", "please", "sorry", "thank", "thanks",
                "be", "am", "is", "are", "was", "were", "been", "being",
                "have", "has", "had", "having", "do", "does", "did", "done", "doing",
                "can", "could", "will", "would", "shall", "should", "may", "might", "must",
                "not", "yes", "ok", "okay", "hello", "hi", "good", "bad", "nice", "great", "fine",
                "happy", "sad", "angry", "tired", "hungry", "thirsty", "busy", "free", "ready", "late",
                "early", "big", "small", "tall", "short", "long", "new", "old", "young", "hot", "cold",
                "warm", "cool", "clean", "dirty", "easy", "hard", "difficult", "fast", "slow", "right",
                "wrong", "true", "false", "same", "different", "important", "special", "safe", "close",
                "water", "food", "tea", "coffee", "milk", "rice", "bread", "bus", "train", "road",
                "street", "village", "world", "shop", "market", "office", "hospital", "bank", "phone",
                "computer", "internet", "music", "movie", "game", "sport", "job", "money", "name",
                "english", "bangla", "language", "morning", "evening", "night", "home", "family",
                "mother", "father", "brother", "sister", "table", "chair", "paper", "class"
            )
        )
        addAll(commonBaseVerbs3Sg.keys)
        addAll(commonBaseVerbs3Sg.values)
        addAll(verbToBase.keys)
        addAll(verbToBase.values)
        addAll(singularToPluralNouns.keys)
        addAll(singularToPluralNouns.values)
        addAll(irregularWordForms.keys)
        irregularWordForms.values.forEach(::addAll)
    }

    fun buildTargetWordForms(targetWord: String): List<String> {
        val clean = targetWord.trim().lowercase()
        if (clean.isEmpty()) return emptyList()
        if (clean.contains(' ')) return listOf(clean)

        val forms = linkedSetOf(clean)
        irregularWordForms[clean]?.let { forms.addAll(it) }

        forms.add("${clean}s")
        forms.add("${clean}es")
        forms.add("${clean}ed")
        forms.add("${clean}ing")
        forms.add("${clean}er")
        forms.add("${clean}est")
        forms.add("${clean}ly")

        if (clean.endsWith("e") && clean.length > 2) {
            val stem = clean.dropLast(1)
            forms.add("${stem}ed")
            forms.add("${stem}es")
            forms.add("${stem}ing")
            forms.add("${stem}er")
            forms.add("${stem}est")
            forms.add("${stem}d")
        }

        if (clean.endsWith("y") && clean.length > 2 && clean[clean.length - 2] !in setOf('a', 'e', 'i', 'o', 'u')) {
            val stem = clean.dropLast(1)
            forms.add("${stem}ies")
            forms.add("${stem}ied")
            forms.add("${stem}ier")
            forms.add("${stem}iest")
            forms.add("${stem}ily")
        }

        if (Regex(".*[bcdfghjklmnpqrstvwxyz][aeiou][bcdfghjklmnpqrstvwz]$").matches(clean) && clean.length <= 6) {
            val last = clean.last()
            forms.add("$clean${last}ed")
            forms.add("$clean${last}ing")
            forms.add("$clean${last}er")
            forms.add("$clean${last}est")
        }

        return forms.toList()
    }

    fun sentenceContainsTargetWord(sentence: String, targetWord: String): Boolean {
        val cleanSentence = sentence.trim()
        val cleanTarget = targetWord.trim().lowercase()
        if (cleanSentence.isEmpty() || cleanTarget.isEmpty()) return false
        if (cleanTarget.contains(' ')) {
            return Regex("\\b${Regex.escape(cleanTarget)}\\b", RegexOption.IGNORE_CASE)
                .containsMatchIn(cleanSentence)
        }
        val forms = buildTargetWordForms(cleanTarget)
        val pattern = forms.joinToString("|") { Regex.escape(it) }
        return Regex("\\b(?:$pattern)\\b", RegexOption.IGNORE_CASE).containsMatchIn(cleanSentence)
    }

    private fun isKnownCommonWord(token: String): Boolean {
        val clean = token.trim().lowercase()
        if (clean.isEmpty()) return true
        if (clean in commonEnglishWords) return true
        for (suffix in listOf("s", "es", "ed", "ing", "ly", "er", "est")) {
            if (clean.endsWith(suffix) && clean.length > suffix.length + 2) {
                val stem = clean.dropLast(suffix.length)
                if (stem in commonEnglishWords || "${stem}e" in commonEnglishWords) {
                    return true
                }
            }
        }
        return false
    }

    private fun matchCase(replacement: String, original: String): String {
        if (original.isEmpty() || replacement.isEmpty()) return replacement
        if (original == original.uppercase() && original.any { it.isLetter() }) {
            return replacement.uppercase()
        }
        if (original[0].isUpperCase()) {
            return replacement.replaceFirstChar { it.uppercaseChar() }
        }
        return replacement
    }

    private fun expectsAn(nextWordRaw: String): Boolean {
        val w = nextWordRaw.lowercase()
        if (w.isEmpty()) return false
        if (w in anExceptions) return true
        if (aVowelSoundPrefixes.any { w.startsWith(it) }) return false
        return w[0] in setOf('a', 'e', 'i', 'o', 'u')
    }

    private fun applySpanEdits(text: String, edits: List<SpanEdit>): String {
        val sorted = edits
            .filter { it.start in 0..it.end && it.end <= text.length }
            .sortedWith(compareBy<SpanEdit> { it.start }.thenByDescending { it.end - it.start })
        val chosen = mutableListOf<SpanEdit>()
        var cursor = 0
        for (e in sorted) {
            if (e.start >= cursor) {
                chosen.add(e)
                cursor = e.end
            }
        }
        val sb = StringBuilder()
        var pos = 0
        for (e in chosen) {
            sb.append(text, pos, e.start)
            sb.append(e.replacement)
            pos = e.end
        }
        sb.append(text, pos, text.length)
        return sb.toString()
    }

    private fun applyPostFormatting(
        text: String,
        capitalizeStart: Boolean,
        endPunctuation: String
    ): String {
        var out = text.trim()
        if (out.isEmpty()) return out
        if (capitalizeStart && out[0] in 'a'..'z') {
            out = out[0].uppercaseChar() + out.substring(1)
        }
        if (endPunctuation.isNotEmpty() && out.last() !in setOf('.', '!', '?')) {
            out += endPunctuation
        }
        return out
    }

    private fun runLocalRules(targetWord: String, targetMeaning: String, sentence: String): InternalRuleEval {
        val raw = sentence
        val trimmed = raw.trim()
        val normalized = trimmed.replace(Regex("\\s+"), " ")
        val issues = mutableListOf<SentenceCheckIssue>()
        val edits = mutableListOf<SpanEdit>()

        val words = normalized.split(Regex("\\s+"))
            .map { it.replace(Regex("^[^a-zA-Z0-9']+|[^a-zA-Z0-9']+$"), "") }
            .filter { it.isNotEmpty() }

        val containsWord = if (targetWord.isBlank()) true else sentenceContainsTargetWord(normalized, targetWord)

        if (normalized.any { it.code > 127 && it !in setOf('\u2018', '\u2019', '\u201C', '\u201D', '\u2013', '\u2014') }) {
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "ENGLISH_SCRIPT_ONLY",
                category = "Format",
                title = "Use English characters",
                message = "Write the sentence using English letters only.",
                messageBn = "দয়া করে শুধুমাত্র ইংরেজি অক্ষর ব্যবহার করে বাক্যটি লিখুন।",
                severity = "error"
            )
        }

        if (words.size < 2 || normalized.length < 5) {
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "TOO_SHORT",
                category = "Structure",
                title = "Sentence is too short",
                message = "Write a complete sentence with at least 3 words.",
                messageBn = "বাক্যটি খুবই ছোট। অন্তত ২–৩টি শব্দ দিয়ে একটি পূর্ণ ইংরেজি বাক্য লিখুন।",
                original = normalized,
                severity = "error"
            )
        }

        if (targetWord.isNotBlank() && !containsWord) {
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "TARGET_WORD_MISSING",
                category = "Target Word",
                title = "Missing \"$targetWord\"",
                message = "Include the target word \"$targetWord\" in your sentence.",
                messageBn = buildString {
                    append("বাক্যে লক্ষ্য শব্দ \"$targetWord\"")
                    if (targetMeaning.isNotBlank()) append(" ($targetMeaning)")
                    append(" ব্যবহার করুন।")
                },
                suggestion = targetWord,
                severity = "error"
            )
        }

        if (trimmed != normalized) {
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "MULTIPLE_SPACES",
                category = "Formatting",
                title = "Extra spaces detected",
                message = "Use a single space between words.",
                messageBn = "শব্দের মাঝে অতিরিক্ত স্পেস ব্যবহার করবেন না।",
                original = "  ",
                suggestion = " ",
                severity = "warning"
            )
        }

        val dupRx = Regex("\\b([a-zA-Z]+)\\s+\\1\\b", RegexOption.IGNORE_CASE)
        dupRx.findAll(normalized).forEach { m ->
            val word = m.groupValues[1]
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "REPEATED_WORD",
                category = "Clarity",
                title = "Repeated word",
                message = "The word \"$word\" is repeated twice in a row.",
                messageBn = "\"$word\" শব্দটি পরপর দুইবার লেখা হয়েছে; একবার রাখুন।",
                original = m.value,
                suggestion = word,
                severity = "error"
            )
            edits += SpanEdit(m.range.first, m.range.last + 1, word)
        }

        var capitalizeStart = false
        if (normalized.isNotEmpty() && normalized[0] in 'a'..'z') {
            val firstUp = normalized[0].uppercaseChar().toString()
            capitalizeStart = true
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "CAPITALIZE_START",
                category = "Capitalization",
                title = "Capitalize first letter",
                message = "Start the sentence with an uppercase \"$firstUp\".",
                messageBn = "ইংরেজি বাক্যের প্রথম অক্ষর বড় হাতের (\"$firstUp\") দিয়ে শুরু করুন।",
                original = normalized[0].toString(),
                suggestion = firstUp,
                severity = "warning"
            )
        }

        var endPunctuation = ""
        if (normalized.isNotEmpty() && normalized.last() !in setOf('.', '!', '?')) {
            val looksLikeQuestion = Regex(
                "^(who|what|where|when|why|how|do|does|did|is|are|am|was|were|can|could|will|would|shall|should|have|has|had|may)\\b",
                RegexOption.IGNORE_CASE
            ).containsMatchIn(normalized)
            endPunctuation = if (looksLikeQuestion) "?" else "."
            issues += SentenceCheckIssue(
                source = "rule_validator",
                ruleId = "MISSING_END_PUNCTUATION",
                category = "Punctuation",
                title = "Missing end punctuation",
                message = if (looksLikeQuestion) "Questions should end with \"?\"." else "End your sentence with \".\".",
                messageBn = if (looksLikeQuestion) "প্রশ্নবোধক বাক্যের শেষে প্রশ্নচিহ্ন (\"?\") বসান।" else "বাক্যের শেষে ফুলস্টপ (\".\") বসান।",
                original = normalized.takeLast(1),
                suggestion = "${normalized.takeLast(1)}$endPunctuation",
                severity = "warning"
            )
        }

        // Custom Grammar: standalone lowercase i
        Regex("\\b(i(?:'(?:m|ve|ll|d))?)\\b").findAll(normalized).forEach { m ->
            if (m.range.first != 0 && m.value.startsWith("i")) {
                val fixed = "I" + m.value.drop(1)
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "PRONOUN_I_CAPITAL",
                    category = "Grammar",
                    title = "Capitalize pronoun \"I\"",
                    message = "Always capitalize \"${m.value}\" as \"$fixed\".",
                    messageBn = "\"${m.value}\" সর্বদা বড় হাতের \"$fixed\" হিসেবে লিখুন।",
                    original = m.value,
                    suggestion = fixed,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, fixed)
            }
        }

        // Custom Grammar: missing apostrophes & irregular noun fixes
        Regex("\\b([a-zA-Z]+)\\b").findAll(normalized).forEach { m ->
            val w = m.value
            val lower = w.lowercase()
            contractionFixes[lower]?.let { fixed ->
                val rep = if (lower == "im" || lower == "ive") fixed else matchCase(fixed, w)
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "CONTRACTION_APOSTROPHE",
                    category = "Punctuation",
                    title = "Missing apostrophe",
                    message = "Use \"$rep\" instead of \"$w\".",
                    messageBn = "\"$w\" এর পরিবর্তে সঠিক সংক্ষিপ্ত রূপ \"$rep\" ব্যবহার করুন।",
                    original = w,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
            irregularNounFixes[lower]?.let { fixed ->
                val rep = matchCase(fixed, w)
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "IRREGULAR_OR_UNCOUNTABLE_NOUN",
                    category = "Grammar",
                    title = "Incorrect noun form",
                    message = "\"$w\" should be written as \"$rep\".",
                    messageBn = "\"$w\" এর সঠিক ইংরেজি রূপ হলো \"$rep\"।",
                    original = w,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: a / an article check
        Regex("\\b(a|an)\\s+([a-zA-Z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val article = m.groupValues[1]
            val nextWord = m.groupValues[2]
            val shouldBeAn = expectsAn(nextWord)
            val isAn = article.equals("an", ignoreCase = true)
            if (shouldBeAn != isAn) {
                val targetArt = matchCase(if (shouldBeAn) "an" else "a", article)
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "ARTICLE_A_AN",
                    category = "Grammar",
                    title = "Use \"$targetArt\" before \"$nextWord\"",
                    message = "Use \"$targetArt $nextWord\" instead of \"$article $nextWord\".",
                    messageBn = "\"$nextWord\" শব্দের আগে \"$article\" এর বদলে \"$targetArt\" বসবে।",
                    original = m.value,
                    suggestion = "$targetArt $nextWord",
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.first + article.length, targetArt)
            }
        }

        // Custom Grammar: be-verb agreement
        val beChecks = listOf(
            Triple(Regex("\\b(I)\\s+(is|are)\\b", RegexOption.IGNORE_CASE), { s: String -> "$s am" }, { s: String, v: String -> "\"$s\" এর সাথে \"$v\" নয়, \"am\" বসে।" }),
            Triple(Regex("\\b(he|she|it)\\s+(am|are)\\b", RegexOption.IGNORE_CASE), { s: String -> "$s is" }, { s: String, v: String -> "\"$s\" এর সাথে \"$v\" নয়, \"is\" বসে।" }),
            Triple(Regex("\\b(you|we|they)\\s+(am|is)\\b", RegexOption.IGNORE_CASE), { s: String -> "$s are" }, { s: String, v: String -> "\"$s\" এর সাথে \"$v\" নয়, \"are\" বসে।" }),
            Triple(Regex("\\b(you|we|they)\\s+(was)\\b", RegexOption.IGNORE_CASE), { s: String -> "$s were" }, { s: String, v: String -> "অতীত কালে \"$s\" এর সাথে \"$v\" নয়, \"were\" বসে।" })
        )
        for ((rx, fixer, bnMsg) in beChecks) {
            rx.findAll(normalized).forEach { m ->
                val rep = fixer(m.groupValues[1])
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "BE_VERB_AGREEMENT",
                    category = "Grammar",
                    title = "Subject-verb agreement",
                    message = "Use \"$rep\" instead of \"${m.value}\".",
                    messageBn = bnMsg(m.groupValues[1], m.groupValues[2]),
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: 3rd person singular present-simple ("He go" -> "He goes")
        Regex("\\b(he|she|it)\\s+([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val subj = m.groupValues[1]
            val rawVerb = m.groupValues[2]
            val prefix = normalized.substring(0, m.range.first).trim().lowercase()
            val afterAux = Regex("\\b(?:do|does|did|can|could|will|would|shall|should|may|might|must|let|make|help|made|saw|heard)$").containsMatchIn(prefix)
            if (!afterAux) {
                val correct = commonBaseVerbs3Sg[rawVerb.lowercase()]
                if (correct != null) {
                    val rep = "$subj $correct"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "THIRD_PERSON_SINGULAR_VERB",
                        category = "Grammar",
                        title = "3rd-person singular verb",
                        message = "With \"$subj\", use \"$correct\" instead of \"$rawVerb\".",
                        messageBn = "বর্তমান কালে \"$subj\" এর পরে \"$rawVerb\" নয়, \"$correct\" বসে।",
                        original = m.value,
                        suggestion = rep,
                        severity = "error"
                    )
                    edits += SpanEdit(m.range.first, m.range.last + 1, rep)
                }
            }
        }

        // Custom Grammar: Plural subject + base verb ("They goes" -> "They go")
        Regex("\\b(i|you|we|they)\\s+([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val subj = m.groupValues[1]
            val rawVerb = m.groupValues[2]
            val vLower = rawVerb.lowercase()
            val fixedSubj = if (subj.equals("i", ignoreCase = true)) "I" else subj
            if (vLower == "has" || vLower == "does") {
                val fixed = if (vLower == "has") "have" else "do"
                val rep = "$fixedSubj $fixed"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "SUBJECT_VERB_AGREEMENT",
                    category = "Grammar",
                    title = "Subject-verb agreement",
                    message = "Use \"$rep\" instead of \"${m.value}\".",
                    messageBn = "\"$fixedSubj\" এর সাথে \"$rawVerb\" নয়, \"$fixed\" ব্যবহার করুন।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            } else if (vLower != "is" && vLower != "was" && vLower != "as" && vLower.endsWith("s")) {
                val base = verbToBase[vLower]
                if (base != null) {
                    val rep = "$fixedSubj $base"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "PLURAL_SUBJECT_BASE_VERB",
                        category = "Grammar",
                        title = "Use base verb",
                        message = "With \"$fixedSubj\", use \"$base\" instead of \"$rawVerb\".",
                        messageBn = "\"$fixedSubj\" এর পরে মূল verb \"$base\" বসে (\"$rawVerb\" নয়)।",
                        original = m.value,
                        suggestion = rep,
                        severity = "error"
                    )
                    edits += SpanEdit(m.range.first, m.range.last + 1, rep)
                }
            }
        }

        // Custom Grammar: Modal/Auxiliary + base verb ("did not went" -> "did not go", "can closes" -> "can close")
        Regex(
            "\\b(do|does|did|don't|doesn't|didn't|can|could|will|would|shall|should|may|might|must|cannot|can't|won't|wouldn't|shouldn't|couldn't)\\s+(?:(not)\\s+)?([a-z]+)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val aux = m.groupValues[1]
            val neg = if (m.groupValues[2].isNotEmpty()) "${m.groupValues[2]} " else ""
            val verb = m.groupValues[3]
            val base = verbToBase[verb.lowercase()]
            if (base != null && base != verb.lowercase() && !verb.lowercase().endsWith("ing")) {
                val rep = "$aux $neg$base"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "MODAL_AUX_BASE_VERB",
                    category = "Grammar",
                    title = "Use base verb after \"$aux\"",
                    message = "After \"$aux\", use \"$base\" instead of \"$verb\".",
                    messageBn = "\"$aux\" এর পরে সর্বদা verb-এর মূল রূপ \"$base\" বসে (\"$verb\" নয়)।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: Infinitive "to" + base verb ("to goes", "to closed")
        Regex("\\b(to)\\s+([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val rawVerb = m.groupValues[2]
            val vLower = rawVerb.lowercase()
            val base = verbToBase[vLower]
            if (base != null && base != vLower && !vLower.endsWith("ing")) {
                val rep = "${m.groupValues[1]} $base"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "INFINITIVE_TO_BASE",
                    category = "Grammar",
                    title = "Use base verb after \"to\"",
                    message = "After \"to\", use \"$base\" instead of \"$rawVerb\".",
                    messageBn = "\"to\" এর পরে verb-এর base form \"$base\" ব্যবহার করুন (\"$rawVerb\" নয়)।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: Quantifier + plural noun ("two apple" -> "two apples")
        Regex(
            "\\b(two|three|four|five|six|seven|eight|nine|ten|many|several|few|multiple|2|3|4|5|6|7|8|9|10)\\s+([a-z]+)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val plural = singularToPluralNouns[m.groupValues[2].lowercase()]
            if (plural != null) {
                val rep = "${m.groupValues[1]} ${matchCase(plural, m.groupValues[2])}"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "PLURAL_AFTER_QUANTIFIER",
                    category = "Grammar",
                    title = "Use plural noun",
                    message = "Use plural \"$plural\" after \"${m.groupValues[1]}\".",
                    messageBn = "\"${m.groupValues[1]}\" এর পরে বহুবচন \"$plural\" ব্যবহার করুন।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: Common ESL redundancies
        val redundancies = listOf(
            Triple(Regex("\\bdiscuss\\s+about\\b", RegexOption.IGNORE_CASE), "discuss", "\"discuss\" শব্দের পরে \"about\" লাগে না।"),
            Triple(Regex("\\breturn\\s+back\\b", RegexOption.IGNORE_CASE), "return", "\"return\" শব্দের পরে \"back\" অপ্রয়োজনীয়।"),
            Triple(Regex("\\brepeat\\s+again\\b", RegexOption.IGNORE_CASE), "repeat", "\"repeat\" শব্দের পরে \"again\" অপ্রয়োজনীয়।"),
            Triple(Regex("\\bmore\\s+better\\b", RegexOption.IGNORE_CASE), "better", "\"more better\" নয়, শুধু \"better\" ব্যবহার করুন।"),
            Triple(Regex("\\bmore\\s+easier\\b", RegexOption.IGNORE_CASE), "easier", "\"more easier\" নয়, শুধু \"easier\" ব্যবহার করুন।"),
            Triple(Regex("\\bmore\\s+faster\\b", RegexOption.IGNORE_CASE), "faster", "\"more faster\" নয়, শুধু \"faster\" ব্যবহার করুন।")
        )
        for ((rx, repWord, bn) in redundancies) {
            rx.findAll(normalized).forEach { m ->
                val rep = matchCase(repWord, m.value)
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "ESL_REDUNDANCY",
                    category = "Grammar",
                    title = "Avoid redundant wording",
                    message = "Use \"$rep\" instead of \"${m.value}\".",
                    messageBn = bn,
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: Missing "be" verb before predicative adjective
        Regex(
            "\\b(I|He|She|It|They|We|You)\\s+(happy|sad|angry|tired|hungry|thirsty|busy|ready|late|sorry|fine|good|afraid)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val prefix = normalized.substring(0, m.range.first).trim().lowercase()
            val hasLinkingVerb = Regex("\\b(am|is|are|was|were|be|feel|feels|felt|look|looks|looked|seem|seems|get|gets|got|become|stay)$").containsMatchIn(prefix)
            if (!hasLinkingVerb) {
                val subjLower = m.groupValues[1].lowercase()
                val beForm = when (subjLower) {
                    "i" -> "am"
                    "he", "she", "it" -> "is"
                    else -> "are"
                }
                val subjFixed = if (subjLower == "i") "I" else m.groupValues[1]
                val rep = "$subjFixed $beForm ${m.groupValues[2]}"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "MISSING_COPULA_BE",
                    category = "Grammar",
                    title = "Missing \"$beForm\" verb",
                    message = "Add \"$beForm\" between \"$subjFixed\" and \"${m.groupValues[2]}\".",
                    messageBn = "\"$subjFixed\" এবং \"${m.groupValues[2]}\" এর মাঝে \"$beForm\" ব্যবহার করুন: \"$rep\"।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        val isValidBasic = words.size >= 2 && normalized.length >= 5 && containsWord
        return InternalRuleEval(
            normalizedSentence = normalized,
            words = words,
            containsWord = containsWord,
            isValidBasic = isValidBasic,
            issues = issues,
            edits = edits,
            capitalizeStart = capitalizeStart,
            endPunctuation = endPunctuation
        )
    }

    private fun checkLanguageToolSync(text: String, client: OkHttpClient): Pair<String, List<JSONObject>> {
        if (text.isBlank()) return "skipped" to emptyList()
        return runCatching {
            val form = FormBody.Builder()
                .add("text", text)
                .add("language", "en-US")
                .add("enabledOnly", "false")
                .build()
            val req = Request.Builder()
                .url(LANGUAGETOOL_URL)
                .post(form)
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@runCatching "unavailable" to emptyList()
                val json = JSONObject(res.body?.string().orEmpty())
                val arr = json.optJSONArray("matches") ?: JSONArray()
                val list = List(arr.length()) { i -> arr.getJSONObject(i) }
                "active" to list
            }
        }.getOrDefault("unavailable" to emptyList())
    }

    private fun lookupDictionarySync(word: String, client: OkHttpClient): DictLookup {
        val clean = word.trim().lowercase().replace(Regex("[^a-z-]"), "")
        if (clean.isEmpty()) return DictLookup("skipped", false, null)
        dictCache[clean]?.let { return it }

        return runCatching {
            val encoded = URLEncoder.encode(clean, "UTF-8")
            val req = Request.Builder()
                .url("$DICTIONARY_API_BASE$encoded")
                .get()
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (res.code == 404) {
                    return@runCatching DictLookup("active", false, null).also { dictCache[clean] = it }
                }
                if (!res.isSuccessful) {
                    return@runCatching DictLookup("unavailable", true, null)
                }
                val arr = JSONArray(res.body?.string().orEmpty())
                val first = arr.optJSONObject(0) ?: return@runCatching DictLookup("active", false, null)
                val meanings = first.optJSONArray("meanings") ?: JSONArray()
                val posList = buildList {
                    for (i in 0 until meanings.length()) {
                        val pos = meanings.optJSONObject(i)?.optString("partOfSpeech").orEmpty().trim()
                        if (pos.isNotBlank() && pos !in this) add(pos)
                    }
                }
                val firstDef = meanings.optJSONObject(0)
                    ?.optJSONArray("definitions")
                    ?.optJSONObject(0)
                    ?.optString("definition")
                    .orEmpty()
                var phonetic = first.optString("phonetic").trim()
                if (phonetic.isBlank()) {
                    val phonetics = first.optJSONArray("phonetics") ?: JSONArray()
                    for (i in 0 until phonetics.length()) {
                        val p = phonetics.optJSONObject(i)?.optString("text").orEmpty().trim()
                        if (p.isNotBlank()) {
                            phonetic = p
                            break
                        }
                    }
                }
                val info = SentenceDictionaryInfo(
                    word = first.optString("word", clean).ifBlank { clean },
                    phonetic = phonetic,
                    partsOfSpeech = posList,
                    definition = firstDef
                )
                DictLookup("active", true, info).also { dictCache[clean] = it }
            }
        }.getOrDefault(DictLookup("unavailable", true, null))
    }

    /**
     * Evaluates a sentence using local Rule-Based Validator + Custom Grammar Rules,
     * and optionally LanguageTool API + Dictionary API when [httpClient] is provided and [isOnline] is true.
     */
    suspend fun evaluate(
        targetWord: String,
        targetMeaning: String,
        sentence: String,
        isOnline: Boolean = false,
        httpClient: OkHttpClient? = null
    ): SentenceCheckResult {
        val local = runLocalRules(targetWord, targetMeaning, sentence)
        val normalized = local.normalizedSentence
        val combinedIssues = local.issues.toMutableList()
        val combinedEdits = local.edits.toMutableList()

        var languageToolStatus = if (isOnline && httpClient != null) "unavailable" else "offline"
        var dictionaryStatus = if (isOnline && httpClient != null) "unavailable" else "offline"
        var dictionaryInfo: SentenceDictionaryInfo? = null

        if (isOnline && httpClient != null && normalized.length >= 2) {
            val shortClient = httpClient.newBuilder()
                .connectTimeout(3500, TimeUnit.MILLISECONDS)
                .readTimeout(4500, TimeUnit.MILLISECONDS)
                .callTimeout(5000, TimeUnit.MILLISECONDS)
                .build()

            val ltDeferred = coroutineScope {
                val ltJob = async(Dispatchers.IO) { checkLanguageToolSync(normalized, shortClient) }

                val targetRoot = targetWord.trim().split(Regex("\\s+")).firstOrNull().orEmpty()
                val targetDictJob = async(Dispatchers.IO) {
                    if (targetRoot.isNotBlank()) lookupDictionarySync(targetRoot, shortClient) else null
                }

                val candidateUnknowns = local.words
                    .map { it.trim('\'') }
                    .filter {
                        it.length >= 3 &&
                            it.all { ch -> ch in 'a'..'z' || ch in 'A'..'Z' } &&
                            it[0].isLowerCase() &&
                            !it.equals(targetWord.trim(), ignoreCase = true) &&
                            !isKnownCommonWord(it)
                    }
                    .distinct()
                    .take(3)

                val wordDictJobs = candidateUnknowns.map { tok ->
                    async(Dispatchers.IO) { tok to lookupDictionarySync(tok, shortClient) }
                }

                val (ltStatus, ltMatches) = ltJob.await()
                val targetDict = targetDictJob.await()
                val wordDicts = wordDictJobs.awaitAll()
                Triple(ltStatus to ltMatches, targetDict, wordDicts)
            }

            val (ltPair, targetDict, wordDicts) = ltDeferred
            languageToolStatus = ltPair.first

            for (match in ltPair.second) {
                val offset = match.optInt("offset", -1)
                val length = match.optInt("length", 0)
                val end = offset + length
                val ruleObj = match.optJSONObject("rule")
                val ruleId = ruleObj?.optString("id").orEmpty().ifBlank { "LANGUAGETOOL" }
                val catId = ruleObj?.optJSONObject("category")?.optString("id").orEmpty()

                if ((ruleId == "UPPERCASE_SENTENCE_START" || ruleId == "WHITESPACE_RULE") &&
                    combinedIssues.any { it.ruleId == "CAPITALIZE_START" || it.ruleId == "MULTIPLE_SPACES" }
                ) {
                    continue
                }

                val overlapsLocal = combinedEdits.any { e ->
                    offset >= 0 && offset < e.end && e.start < end
                }
                if (overlapsLocal) continue

                val reps = match.optJSONArray("replacements")
                val suggestion = reps?.optJSONObject(0)?.optString("value").orEmpty().trim()
                val original = if (offset in 0 until normalized.length && end <= normalized.length) {
                    normalized.substring(offset, end)
                } else ""

                val upperCat = catId.uppercase()
                val upperRule = ruleId.uppercase()
                val (category, bnPrefix) = when {
                    "TYPOS" in upperCat || "MORFOLOGIK" in upperRule || "SPELL" in upperRule ->
                        "Spelling" to "বানান যাচাই"
                    "PUNCT" in upperCat || "TYPOGRAPHY" in upperCat ->
                        "Punctuation" to "বিরামচিহ্ন ও স্পেসিং"
                    "CASING" in upperCat ->
                        "Capitalization" to "বড়/ছোট হাতের অক্ষর"
                    "STYLE" in upperCat || "REDUNDANCY" in upperCat ->
                        "Style" to "বাক্যের স্বাভাবিকতা"
                    else -> "Grammar" to "ব্যাকরণ"
                }

                val msg = match.optString("shortMessage").ifBlank {
                    match.optString("message", "Grammar or spelling suggestion.")
                }
                val msgBn = if (suggestion.isNotBlank()) {
                    "$bnPrefix: \"$original\" এর পরিবর্তে \"$suggestion\" ব্যবহার করা ভালো।"
                } else {
                    "$bnPrefix: $msg"
                }

                combinedIssues += SentenceCheckIssue(
                    source = "languagetool",
                    ruleId = ruleId,
                    category = category,
                    title = match.optString("shortMessage").ifBlank { category },
                    message = msg,
                    messageBn = msgBn,
                    original = original,
                    suggestion = suggestion,
                    severity = if (category == "Spelling" || category == "Grammar") "error" else "warning"
                )
                if (suggestion.isNotBlank() && offset >= 0 && end > offset && end <= normalized.length) {
                    combinedEdits += SpanEdit(offset, end, suggestion)
                }
            }

            if (targetDict?.status == "active") {
                dictionaryStatus = "active"
                dictionaryInfo = targetDict.info
            }
            val ltSpellingWords = combinedIssues
                .filter { it.source == "languagetool" && it.category == "Spelling" && it.original.isNotBlank() }
                .map { it.original.lowercase() }
                .toSet()

            for ((tok, res) in wordDicts) {
                if (res.status == "active") {
                    dictionaryStatus = "active"
                    if (!res.exists && tok.lowercase() !in ltSpellingWords) {
                        combinedIssues += SentenceCheckIssue(
                            source = "dictionary_api",
                            ruleId = "UNKNOWN_OR_MISSPELLED_WORD",
                            category = "Dictionary",
                            title = "Check spelling of \"$tok\"",
                            message = "\"$tok\" was not found in the English dictionary. Check spelling.",
                            messageBn = "\"$tok\" শব্দটি ইংরেজি অভিধানে পাওয়া যায়নি — বানানটি যাচাই করুন।",
                            original = tok,
                            severity = "warning"
                        )
                    }
                }
            }
        }

        val correctedSentence = applyPostFormatting(
            applySpanEdits(normalized, combinedEdits),
            capitalizeStart = local.capitalizeStart,
            endPunctuation = local.endPunctuation
        ).let {
            if (it.isNotBlank() && it != normalized) it else normalized
        }

        val errorCount = combinedIssues.count { it.severity == "error" }
        val warningCount = combinedIssues.count { it.severity != "error" }

        var score = 100
        if (!local.containsWord && targetWord.isNotBlank()) score -= 40
        if (!local.isValidBasic) score -= 25
        score -= errorCount * 12
        score -= warningCount * 6
        score = score.coerceIn(0, 100)

        val isCorrect = local.containsWord && local.isValidBasic && combinedIssues.isEmpty()

        val feedbackBn = if (isCorrect) {
            "দারুণ হয়েছে! \"$targetWord\" ব্যবহার করে লেখা আপনার বাক্যটি ব্যাকরণ, বানান ও গঠন অনুযায়ী সঠিক।"
        } else {
            val tips = combinedIssues.take(3).mapIndexed { index, issue ->
                "${index + 1}. ${issue.messageBn.ifBlank { issue.message }}"
            }.joinToString(" ")
            "সংশোধনের পরামর্শ: $tips"
        }

        return SentenceCheckResult(
            aiConfigured = true,
            usesAi = false,
            checkerMode = "rule_and_tool",
            score = score,
            isValidBasic = local.isValidBasic,
            containsWord = local.containsWord,
            isCorrect = isCorrect,
            correctedSentence = correctedSentence,
            feedbackBn = feedbackBn,
            issues = combinedIssues,
            toolsUsed = SentenceToolsStatus(
                ruleValidator = "active",
                customGrammar = "active",
                languageTool = languageToolStatus,
                dictionaryApi = dictionaryStatus
            ),
            dictionaryInfo = dictionaryInfo
        )
    }
}
