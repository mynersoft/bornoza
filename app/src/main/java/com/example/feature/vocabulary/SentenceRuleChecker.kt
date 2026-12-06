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
                "mother", "father", "brother", "sister", "table", "chair", "paper", "class",
                "kind", "nice", "smart", "helpful", "friendly", "strict", "clever", "polite",
                "funny", "brave", "rich", "poor", "sick", "healthy", "strong", "weak", "sweet",
                "bright", "dark", "quiet", "loud", "honest"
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

    private val predicativeAdjectives = setOf(
        "happy", "sad", "angry", "tired", "hungry", "thirsty", "busy", "ready", "late",
        "sorry", "fine", "good", "afraid", "sure", "well", "right", "wrong", "early",
        "free", "big", "small", "tall", "short", "old", "young", "hot", "cold", "warm",
        "cool", "clean", "dirty", "easy", "hard", "difficult", "fast", "slow", "important",
        "special", "safe", "kind", "nice", "smart", "helpful", "friendly", "strict",
        "clever", "polite", "funny", "brave", "rich", "poor", "sick", "healthy", "strong",
        "weak", "sweet", "bright", "dark", "quiet", "loud", "honest"
    )

    private val strictHaveParticipleFixes = mapOf(
        "go" to "gone", "went" to "gone", "do" to "done", "did" to "done",
        "see" to "seen", "saw" to "seen", "eat" to "eaten", "ate" to "eaten",
        "write" to "written", "wrote" to "written", "speak" to "spoken", "spoke" to "spoken",
        "take" to "taken", "took" to "taken", "give" to "given", "gave" to "given",
        "know" to "known", "knew" to "known", "break" to "broken", "broke" to "broken",
        "choose" to "chosen", "chose" to "chosen", "drive" to "driven", "drove" to "driven",
        "fall" to "fallen", "fell" to "fallen", "fly" to "flown", "flew" to "flown",
        "forget" to "forgotten", "forgot" to "forgotten", "grow" to "grown", "grew" to "grown",
        "begin" to "begun", "began" to "begun", "sing" to "sung", "sang" to "sung",
        "swim" to "swum", "swam" to "swum", "wear" to "worn", "wore" to "worn",
        "wake" to "woken", "woke" to "woken", "be" to "been", "am" to "been",
        "is" to "been", "are" to "been", "was" to "been", "were" to "been"
    )

    private val strictBeBareVerbs = setOf(
        "go", "come", "eat", "write", "speak", "teach", "learn", "buy", "take", "give",
        "know", "want", "need", "have", "do", "see", "hear", "wake", "sit", "stand",
        "sing", "swim", "send", "find", "bring", "make", "lose", "meet", "pay", "spend",
        "forget", "understand", "remember", "live", "try", "ask", "tell", "say", "keep",
        "leave", "begin", "break", "build", "choose", "fall", "wear", "win"
    )

    private val bareToDestinations = setOf("school", "class", "college", "university", "bed")
    private val articleToDestinations = setOf(
        "teacher", "doctor", "dentist", "market", "office", "hospital", "bank",
        "station", "airport", "library", "park", "store", "shop", "mosque",
        "church", "temple", "village", "city", "room", "kitchen"
    )
    private val singularCountableAfterVerb = setOf(
        "teacher", "student", "doctor", "nurse", "engineer", "driver", "farmer", "writer", "player",
        "book", "pen", "pencil", "apple", "orange", "umbrella", "house", "car", "bus", "dog", "cat",
        "friend", "boy", "girl", "man", "woman", "child", "problem", "question", "answer", "lesson",
        "phone", "computer", "table", "chair"
    )

    private val allKnownVerbOrAuxWords: Set<String> = buildSet {
        addAll(
            listOf(
                "be", "am", "is", "are", "was", "were", "been", "being",
                "have", "has", "had", "having", "do", "does", "did", "done", "doing",
                "can", "could", "will", "would", "shall", "should", "may", "might", "must", "cannot",
                "i'm", "i've", "i'll", "i'd", "you're", "you've", "you'll", "he's", "she's", "it's",
                "we're", "we've", "we'll", "they're", "they've", "they'll", "that's", "there's", "here's",
                "what's", "don't", "doesn't", "didn't", "can't", "won't", "isn't", "aren't", "wasn't",
                "weren't", "haven't", "hasn't", "hadn't", "shouldn't", "couldn't", "wouldn't", "let's"
            )
        )
        addAll(commonBaseVerbs3Sg.keys)
        addAll(commonBaseVerbs3Sg.values)
        addAll(verbToBase.keys)
        addAll(verbToBase.values)
        addAll(strictHaveParticipleFixes.keys)
        addAll(strictHaveParticipleFixes.values)
        addAll(strictBeBareVerbs)
    }

    private fun toPresentParticiple(base: String): String {
        val b = base.lowercase()
        val irregularIng = mapOf(
            "be" to "being", "see" to "seeing", "lie" to "lying", "die" to "dying", "tie" to "tying",
            "sit" to "sitting", "run" to "running", "swim" to "swimming", "begin" to "beginning",
            "win" to "winning", "forget" to "forgetting"
        )
        irregularIng[b]?.let { return it }
        if (b.endsWith("e") && !b.endsWith("ee") && b.length > 2) return "${b.dropLast(1)}ing"
        return "${b}ing"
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

        // Custom Grammar: Missing "be" verb before predicative adjective ("I happy." / "I very happy." / "My teacher very kind.")
        Regex(
            "\\b(I|He|She|It|They|We|You)\\s+(?:(very|so|too|really|quite)\\s+)?(happy|sad|angry|tired|hungry|thirsty|busy|ready|late|sorry|fine|good|afraid|kind|nice|smart|helpful|friendly|strict|clever|polite)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val prefix = normalized.substring(0, m.range.first).trim().lowercase()
            val hasLinkingVerb = Regex("\\b(am|is|are|was|were|be|feel|feels|felt|look|looks|looked|seem|seems|get|gets|got|become|stay|been|being)$").containsMatchIn(prefix)
            if (!hasLinkingVerb) {
                val subjLower = m.groupValues[1].lowercase()
                val beForm = when (subjLower) {
                    "i" -> "am"
                    "he", "she", "it" -> "is"
                    else -> "are"
                }
                val subjFixed = if (subjLower == "i") "I" else m.groupValues[1]
                val advPart = if (m.groupValues[2].isNotEmpty()) "${m.groupValues[2]} " else ""
                val rep = "$subjFixed $beForm $advPart${m.groupValues[3]}"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "MISSING_COPULA_BE",
                    category = "Grammar",
                    title = "Missing \"$beForm\" verb",
                    message = "Add \"$beForm\" after \"$subjFixed\": \"$rep\".",
                    messageBn = "\"$subjFixed\" এর পরে \"$beForm\" ব্যবহার করুন: \"$rep\"।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        Regex(
            "\\b(my|our|your|his|her|their|the|this|that|these|those)\\s+([a-z]+)\\s+(very|so|too|really|quite)\\s+([a-z]+)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val prefix = normalized.substring(0, m.range.first).trim().lowercase()
            val hasVerbBefore = Regex("\\b(am|is|are|was|were|feel|feels|felt|look|looks|looked|seem|seems|found|find|made|make|consider|called|kept)\\b").containsMatchIn(prefix)
            val noun = m.groupValues[2]
            if (!hasVerbBefore && noun.lowercase() !in allKnownVerbOrAuxWords) {
                val det = m.groupValues[1]
                val isPlural = det.lowercase() in setOf("these", "those") || (noun.lowercase().endsWith("s") && noun.length > 3)
                val beForm = if (isPlural) "are" else "is"
                val rep = "$det $noun $beForm ${m.groupValues[3]} ${m.groupValues[4]}"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "MISSING_COPULA_BE",
                    category = "Grammar",
                    title = "Missing \"$beForm\" verb",
                    message = "Add \"$beForm\" in \"${m.value}\": \"$rep\".",
                    messageBn = "\"$det $noun\" এর পরে \"$beForm\" যোগ করুন: \"$rep\"।",
                    original = m.value,
                    suggestion = rep,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, rep)
            }
        }

        // Custom Grammar: Missing auxiliary before "not" ("I not have" -> "I do not have")
        Regex("\\b(i|you|we|they|he|she|it)\\s+(not)\\s+([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val subj = m.groupValues[1]
            val subjLower = subj.lowercase()
            val fixedSubj = if (subjLower == "i") "I" else subj
            val nextRaw = m.groupValues[3]
            val nextLower = nextRaw.lowercase()
            val prefix = normalized.substring(0, m.range.first).trim().lowercase()
            val hasPrefixAux = Regex("\\b(?:am|is|are|was|were|do|does|did|can|could|will|would|shall|should|may|might|must|have|has|had|if|why)$").containsMatchIn(prefix)
            if (!hasPrefixAux && nextLower !in setOf("only", "just", "even", "really", "always", "often", "at", "all", "yet")) {
                val notEnd = m.range.first + subj.length + 1 + m.groupValues[2].length
                when (nextLower) {
                    "am", "is", "are", "was", "were" -> {
                        val rep = "$fixedSubj $nextLower not"
                        issues += SentenceCheckIssue(
                            source = "custom_grammar",
                            ruleId = "NOT_ORDER_AFTER_BE",
                            category = "Grammar",
                            title = "\"not\" comes after \"$nextLower\"",
                            message = "Place \"not\" after \"$nextLower\": \"$rep\".",
                            messageBn = "\"not\" শব্দটি \"$nextLower\" এর আগে নয়, পরে বসবে: \"$rep\"।",
                            original = m.value,
                            suggestion = rep,
                            severity = "error"
                        )
                        edits += SpanEdit(m.range.first, m.range.last + 1, rep)
                    }
                    "can", "could", "will", "would", "shall", "should", "may", "might", "must" -> {
                        val modalRep = if (nextLower == "can") "cannot" else "$nextLower not"
                        val rep = "$fixedSubj $modalRep"
                        issues += SentenceCheckIssue(
                            source = "custom_grammar",
                            ruleId = "NOT_ORDER_AFTER_MODAL",
                            category = "Grammar",
                            title = "\"not\" comes after \"$nextLower\"",
                            message = "Place \"not\" after \"$nextLower\": \"$rep\".",
                            messageBn = "modal verb \"$nextLower\" এর আগে নয়, পরে \"not\" বসে: \"$rep\"।",
                            original = m.value,
                            suggestion = rep,
                            severity = "error"
                        )
                        edits += SpanEdit(m.range.first, m.range.last + 1, rep)
                    }
                    in predicativeAdjectives -> {
                        val beForm = when (subjLower) {
                            "i" -> "am"
                            "he", "she", "it" -> "is"
                            else -> "are"
                        }
                        val rep = "$fixedSubj $beForm not $nextRaw"
                        issues += SentenceCheckIssue(
                            source = "custom_grammar",
                            ruleId = "MISSING_BE_WITH_NOT",
                            category = "Grammar",
                            title = "Missing \"$beForm\" before \"not\"",
                            message = "Use \"$rep\" instead of \"${m.value}\".",
                            messageBn = "\"$fixedSubj\" এবং \"not $nextRaw\" এর মাঝে \"$beForm\" যোগ করুন: \"$rep\"।",
                            original = m.value,
                            suggestion = rep,
                            severity = "error"
                        )
                        edits += SpanEdit(m.range.first, notEnd, "$fixedSubj $beForm not")
                    }
                    else -> {
                        val aux = if (subjLower in setOf("he", "she", "it")) "does" else "do"
                        val baseVerb = verbToBase[nextLower] ?: nextRaw
                        val phraseRep = "$fixedSubj $aux not $baseVerb"
                        issues += SentenceCheckIssue(
                            source = "custom_grammar",
                            ruleId = "MISSING_AUX_WITH_NOT",
                            category = "Grammar",
                            title = "Missing \"$aux\" before \"not\"",
                            message = "English negatives need \"$aux not\": use \"$phraseRep\" instead of \"${m.value}\".",
                            messageBn = "না-বোধক বাক্যে \"$fixedSubj\" এর পরে সরাসরি \"not\" না বসিয়ে \"$aux not\" ব্যবহার করুন: \"$phraseRep\"।",
                            original = m.value,
                            suggestion = phraseRep,
                            severity = "error"
                        )
                        edits += SpanEdit(m.range.first, notEnd, "$fixedSubj $aux not")
                    }
                }
            }
        }

        // Custom Grammar: "Subject + no + verb"
        Regex(
            "\\b(i|you|we|they|he|she|it)\\s+(no)\\s+(am|is|are|have|has|go|goes|come|comes|like|likes|want|wants|need|needs|know|knows|see|saw|eat|drink|sleep|work|play|study|speak|write|read|do|does|did|close|teach)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val subj = m.groupValues[1]
            val subjLower = subj.lowercase()
            val fixedSubj = if (subjLower == "i") "I" else subj
            val aux = if (subjLower in setOf("he", "she", "it")) "does" else "do"
            val baseVerb = verbToBase[m.groupValues[3].lowercase()] ?: m.groupValues[3]
            val noEnd = m.range.first + subj.length + 1 + m.groupValues[2].length
            val suggestion = "$fixedSubj $aux not $baseVerb"
            issues += SentenceCheckIssue(
                source = "custom_grammar",
                ruleId = "NO_INSTEAD_OF_NOT_VERB",
                category = "Grammar",
                title = "Use \"$aux not\" instead of \"no\"",
                message = "Use \"$suggestion\" instead of \"${m.value}\".",
                messageBn = "verb-এর আগে \"no\" নয়, \"$aux not\" ব্যবহার করুন: \"$suggestion\"।",
                original = m.value,
                suggestion = suggestion,
                severity = "error"
            )
            edits += SpanEdit(m.range.first, noEnd, "$fixedSubj $aux not")
        }

        // Custom Grammar: "have/has/had" + bare or past-simple verb
        Regex("\\b(have|has|had)\\s+([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val auxHave = m.groupValues[1]
            val vRaw = m.groupValues[2]
            val vLower = vRaw.lowercase()
            val pp = strictHaveParticipleFixes[vLower]
            val baseFrom3Sg = verbToBase[vLower]
            val is3SgAfterHave = baseFrom3Sg != null && vLower.endsWith("s") && vLower != "is" && vLower != "was"
            if (pp != null || is3SgAfterHave) {
                val prefix = normalized.substring(0, m.range.first).trim().lowercase()
                val isObligationNegOrModal = Regex("\\b(?:not|do|does|did|don't|doesn't|didn't|will|would|can|could|should|must|may|might)$").containsMatchIn(prefix)
                val base = verbToBase[vLower] ?: vLower
                if (isObligationNegOrModal && vLower == base) {
                    val haveEnd = m.range.first + auxHave.length
                    val suggestion = "$auxHave to $vRaw"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "HAVE_VERB_FORM_ERROR",
                        category = "Grammar",
                        title = "Missing \"to\" or wrong verb form after \"$auxHave\"",
                        message = "\"${m.value}\" is ungrammatical. Use \"$suggestion\" (or past participle).",
                        messageBn = "\"$auxHave\" এর পরে সরাসরি \"$vRaw\" বসে না; \"$suggestion\" ব্যবহার করুন।",
                        original = m.value,
                        suggestion = suggestion,
                        severity = "error"
                    )
                    edits += SpanEdit(m.range.first, haveEnd, "$auxHave to")
                } else {
                    val targetForm = pp ?: strictHaveParticipleFixes[baseFrom3Sg] ?: "${baseFrom3Sg}ed"
                    val suggestion = "$auxHave $targetForm"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "HAVE_VERB_FORM_ERROR",
                        category = "Grammar",
                        title = "Use past participle after \"$auxHave\"",
                        message = "After \"$auxHave\", use \"$targetForm\" (or \"$auxHave to $base\") instead of \"$vRaw\".",
                        messageBn = "\"$auxHave\" এর পরে \"$vRaw\" নয়, past participle \"$targetForm\" (অথবা \"$auxHave to $base\") ব্যবহার করুন।",
                        original = m.value,
                        suggestion = suggestion,
                        severity = "error"
                    )
                    edits += SpanEdit(m.range.first, m.range.last + 1, suggestion)
                }
            }
        }

        // Custom Grammar: Personal pronoun + be-verb + bare action / -s verb
        Regex("\\b(i|you|we|they|he|she|it)\\s+(am|is|are|was|were)\\s+(?:(not)\\s+)?([a-z]+)\\b", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val subj = m.groupValues[1]
            val beVerb = m.groupValues[2]
            val neg = if (m.groupValues[3].isNotEmpty()) "${m.groupValues[3]} " else ""
            val rawVerb = m.groupValues[4]
            val vLower = rawVerb.lowercase()
            val baseFrom3Sg = verbToBase[vLower]
            val isBareAction = vLower in strictBeBareVerbs
            val is3SgAction = baseFrom3Sg != null && vLower.endsWith("s") && baseFrom3Sg in strictBeBareVerbs
            if (isBareAction || is3SgAction) {
                val base = if (is3SgAction) baseFrom3Sg!! else vLower
                val ingForm = toPresentParticiple(base)
                val fixedSubj = if (subj.equals("i", ignoreCase = true)) "I" else subj
                val suggestion = "$fixedSubj $beVerb $neg$ingForm"
                issues += SentenceCheckIssue(
                    source = "custom_grammar",
                    ruleId = "BE_PLUS_BARE_VERB",
                    category = "Grammar",
                    title = "Wrong verb form after \"$beVerb\"",
                    message = "After \"$beVerb\", use \"$ingForm\" (e.g. \"$suggestion\") instead of \"$rawVerb\".",
                    messageBn = "\"$beVerb\" এর পরে সরাসরি \"$rawVerb\" বসে না; \"$ingForm\" ব্যবহার করুন বা \"$beVerb\" বাদ দিন।",
                    original = m.value,
                    suggestion = suggestion,
                    severity = "error"
                )
                edits += SpanEdit(m.range.first, m.range.last + 1, suggestion)
            }
        }

        // Custom Grammar: "go/goes/went" + destination/person noun missing "to"
        Regex("\\b(go|goes|went|going|gone)\\s+([a-z]+)(?:\\s+([a-z]+))?", RegexOption.IGNORE_CASE).findAll(normalized).forEach { m ->
            val goWord = m.groupValues[1]
            val nounRaw = m.groupValues[2]
            val nounLower = nounRaw.lowercase()
            val afterNoun = m.groupValues[3].lowercase()
            if (afterNoun !in setOf("bus", "teacher", "mate", "bag", "trip", "uniform", "day", "work", "time", "house", "room")) {
                val isBareTo = nounLower in bareToDestinations
                val isArticleTo = nounLower in articleToDestinations
                if (isBareTo || isArticleTo) {
                    val prepPrefix = if (isArticleTo) "to the" else "to"
                    val nounStart = m.range.first + goWord.length + 1
                    val nounEnd = nounStart + nounRaw.length
                    val suggestion = "$goWord $prepPrefix $nounRaw"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "MISSING_PREPOSITION_TO",
                        category = "Grammar",
                        title = "Missing \"$prepPrefix\" after \"$goWord\"",
                        message = "Use \"$suggestion\" instead of \"$goWord $nounRaw\".",
                        messageBn = "\"$goWord\" এর পরে \"$nounRaw\" বসাতে মাঝে \"$prepPrefix\" ব্যবহার করুন: \"$suggestion\"।",
                        original = "$goWord $nounRaw",
                        suggestion = suggestion,
                        severity = "error"
                    )
                    edits += SpanEdit(nounStart, nounEnd, "$prepPrefix $nounRaw")
                }
            }
        }

        // Custom Grammar: Missing article "a"/"an" before singular countable noun
        Regex(
            "\\b(am|is|are|was|were|become|became|have|has|had|want|need|buy|bought|find|found|see|saw|meet|met)\\s+(?:(not)\\s+)?([a-z]+)(?:\\s+([a-z]+))?",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val verb = m.groupValues[1]
            val neg = if (m.groupValues[2].isNotEmpty()) "${m.groupValues[2]} " else ""
            val nounRaw = m.groupValues[3]
            val nounLower = nounRaw.lowercase()
            val followingWord = m.groupValues[4].lowercase()
            val allowedFollowing = setOf(
                "", "in", "on", "at", "to", "for", "with", "from", "of", "by", "near",
                "today", "yesterday", "tomorrow", "here", "there", "now", "who",
                "that", "which", "and", "or", "but", "because", "too", "also"
            )
            if (nounLower in singularCountableAfterVerb && followingWord in allowedFollowing) {
                val prefix = normalized.substring(0, m.range.first).trim().lowercase()
                if (!Regex("\\b(?:go|goes|went|going|gone)$").containsMatchIn(prefix)) {
                    val isPluralAre = (verb.equals("are", ignoreCase = true) || verb.equals("were", ignoreCase = true)) &&
                        Regex("\\b(?:we|they|you)$").containsMatchIn(prefix)
                    val article = if (expectsAn(nounLower)) "an" else "a"
                    val nounStart = m.range.first + verb.length + 1 + neg.length
                    val nounEnd = nounStart + nounRaw.length
                    val originalPhrase = "$verb $neg$nounRaw"
                    val spanReplacement = if (isPluralAre) {
                        singularToPluralNouns[nounLower] ?: "${nounRaw}s"
                    } else {
                        "$article $nounRaw"
                    }
                    val replacementPhrase = "$verb $neg$spanReplacement"
                    issues += SentenceCheckIssue(
                        source = "custom_grammar",
                        ruleId = "MISSING_ARTICLE_A_AN",
                        category = "Grammar",
                        title = if (isPluralAre) "Use plural noun" else "Missing \"$article\" before \"$nounRaw\"",
                        message = "Use \"$replacementPhrase\" instead of \"$originalPhrase\".",
                        messageBn = if (isPluralAre) {
                            "বহুবচনের সাথে \"$nounRaw\" এর বদলে \"$spanReplacement\" ব্যবহার করুন।"
                        } else {
                            "একবচন noun \"$nounRaw\" এর আগে \"$article\" ব্যবহার করুন: \"$replacementPhrase\"।"
                        },
                        original = originalPhrase,
                        suggestion = replacementPhrase,
                        severity = "error"
                    )
                    edits += SpanEdit(nounStart, nounEnd, spanReplacement)
                }
            }
        }

        // Custom Grammar: Modal + "to" + verb
        Regex(
            "\\b(can|could|will|would|shall|should|may|might|must|cannot|can't|won't|wouldn't|shouldn't|couldn't)\\s+to\\s+([a-z]+)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val suggestion = "${m.groupValues[1]} ${m.groupValues[2]}"
            issues += SentenceCheckIssue(
                source = "custom_grammar",
                ruleId = "MODAL_WITH_TO",
                category = "Grammar",
                title = "Remove \"to\" after \"${m.groupValues[1]}\"",
                message = "Do not use \"to\" after \"${m.groupValues[1]}\"; write \"$suggestion\".",
                messageBn = "\"${m.groupValues[1]}\" এর পরে \"to\" বসে না; সরাসরি \"$suggestion\" লিখুন।",
                original = m.value,
                suggestion = suggestion,
                severity = "error"
            )
            edits += SpanEdit(m.range.first, m.range.last + 1, suggestion)
        }

        // Custom Grammar: Two main verbs without "to"
        Regex(
            "\\b(want|wants|wanted|need|needs|needed|try|tries|tried|decide|decides|decided|hope|hopes|hoped|plan|plans|planned|prefer|prefers|forget|forgets|forgot|promise|promises|promised)\\s+(go|come|eat|write|speak|teach|learn|buy|take|give|see|meet|close|open|live|fly|sing|swim)\\b",
            RegexOption.IGNORE_CASE
        ).findAll(normalized).forEach { m ->
            val v1 = m.groupValues[1]
            val v2 = m.groupValues[2]
            val v2Start = m.range.first + v1.length + 1
            val v2End = v2Start + v2.length
            val suggestion = "$v1 to $v2"
            issues += SentenceCheckIssue(
                source = "custom_grammar",
                ruleId = "MISSING_TO_BETWEEN_VERBS",
                category = "Grammar",
                title = "Missing \"to\" before \"$v2\"",
                message = "Use \"$suggestion\" instead of \"${m.value}\".",
                messageBn = "\"$v1\" এবং \"$v2\" দুটি verb-এর মাঝে \"to\" বসান: \"$suggestion\"।",
                original = m.value,
                suggestion = suggestion,
                severity = "error"
            )
            edits += SpanEdit(v2Start, v2End, "to $v2")
        }

        // Custom Grammar: Verbless / incomplete sentence detection
        val hasAddedVerbFix = issues.any {
            it.ruleId in setOf("MISSING_AUX_WITH_NOT", "MISSING_BE_WITH_NOT", "MISSING_COPULA_BE", "NO_INSTEAD_OF_NOT_VERB")
        }
        if (words.size >= 3 && !hasAddedVerbFix) {
            val lowerWords = words.map { it.lowercase() }
            val allWordsKnown = lowerWords.all { it in commonEnglishWords }
            val hasAnyVerb = lowerWords.any { w ->
                w in allKnownVerbOrAuxWords || (w.length > 4 && (w.endsWith("ed") || w.endsWith("ing")))
            }
            if (allWordsKnown && !hasAnyVerb) {
                issues += SentenceCheckIssue(
                    source = "rule_validator",
                    ruleId = "NO_VERB_DETECTED",
                    category = "Structure",
                    title = "Missing verb in sentence",
                    message = "A complete English sentence needs a verb (such as am/is/are, have, or an action verb).",
                    messageBn = "বাক্যে কোনো verb নেই। ইংরেজি পূর্ণ বাক্যে একটি verb (যেমন am/is/are বা action verb) থাকতে হবে।",
                    original = normalized,
                    severity = "error"
                )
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

    private fun lookupDatamuseFallbackSync(clean: String, client: OkHttpClient): DictLookup? {
        return runCatching {
            val encoded = URLEncoder.encode(clean, "UTF-8")
            val req = Request.Builder()
                .url("https://api.datamuse.com/words?sp=$encoded&md=dp&max=1")
                .get()
                .header("Accept", "application/json")
                .build()
            client.newCall(req).execute().use { res ->
                if (!res.isSuccessful) return@runCatching null
                val arr = JSONArray(res.body?.string().orEmpty())
                val first = arr.optJSONObject(0) ?: return@runCatching null
                if (!first.optString("word").equals(clean, ignoreCase = true)) return@runCatching null
                val tags = first.optJSONArray("tags") ?: JSONArray()
                val posMap = mapOf("n" to "noun", "v" to "verb", "adj" to "adjective", "adv" to "adverb")
                val posList = buildList {
                    for (i in 0 until tags.length()) {
                        posMap[tags.optString(i)]?.let { if (it !in this) add(it) }
                    }
                }
                val rawDef = first.optJSONArray("defs")?.optString(0).orEmpty()
                    .replace(Regex("^[a-z]+\\t"), "")
                    .trim()
                DictLookup(
                    status = "active",
                    exists = true,
                    info = SentenceDictionaryInfo(
                        word = first.optString("word", clean).ifBlank { clean },
                        phonetic = "",
                        partsOfSpeech = posList,
                        definition = rawDef
                    )
                )
            }
        }.getOrNull()
    }

    private fun lookupDictionarySync(word: String, client: OkHttpClient): DictLookup {
        val clean = word.trim().lowercase().replace(Regex("[^a-z-]"), "")
        if (clean.isEmpty()) return DictLookup("skipped", false, null)
        dictCache[clean]?.let { return it }

        val primary = runCatching {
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
                    return@runCatching null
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
        }.getOrNull()

        if (primary != null) return primary
        return lookupDatamuseFallbackSync(clean, client)?.also { dictCache[clean] = it }
            ?: DictLookup("unavailable", true, null)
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
