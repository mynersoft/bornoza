import { decodeUnicodeEscapes, parseAiJsonObject } from "./speakingJson.js";

const VALID_SHORT_EXPRESSIONS = new Set([
  "thank you",
  "thanks",
  "thanks a lot",
  "many thanks",
  "good morning",
  "good afternoon",
  "good evening",
  "good night",
  "good job",
  "well done",
  "great job",
  "nice work",
  "keep going",
  "carry on",
  "hold on",
  "hang on",
  "come in",
  "come on",
  "go ahead",
  "go on",
  "move on",
  "wake up",
  "get up",
  "sit down",
  "stand up",
  "calm down",
  "never give up",
  "good luck",
  "all the best",
  "see you",
  "see you soon",
  "see you later",
  "take care",
  "you are welcome",
  "youre welcome",
  "no problem",
  "of course",
  "excuse me",
  "sorry",
  "i am sorry",
  "im sorry",
  "please help",
  "nice to meet you",
  "happy birthday",
  "congratulations",
  "how are you",
  "yes",
  "no",
  "maybe",
  "hello",
  "hi",
  "hey",
  "bye",
  "goodbye",
]);

const DANGLING_END_WORDS = new Set([
  "to",
  "for",
  "of",
  "in",
  "on",
  "at",
  "with",
  "from",
  "by",
  "into",
  "onto",
  "about",
  "after",
  "before",
  "under",
  "over",
  "between",
  "through",
  "without",
  "because",
  "although",
  "though",
  "unless",
  "since",
  "while",
  "whereas",
  "than",
  "a",
  "an",
  "the",
  "my",
  "your",
  "his",
  "her",
  "our",
  "their",
  "this",
  "that",
  "these",
  "those",
  "and",
  "or",
  "but",
]);

const VALID_INTRANSITIVE_PHRASAL_ENDINGS = new Set([
  "come in",
  "go in",
  "stay in",
  "check in",
  "sign in",
  "log in",
  "fill in",
  "join in",
  "break in",
  "settle in",
  "come on",
  "go on",
  "hold on",
  "carry on",
  "move on",
  "hang on",
  "keep on",
  "turn on",
  "put on",
  "try on",
  "pass out",
  "work out",
  "hang out",
  "check out",
  "watch out",
  "look out",
  "go out",
  "come out",
  "eat out",
  "find out",
  "stand out",
  "speak out",
  "drop by",
  "stop by",
  "stand by",
  "get by",
  "pass by",
  "come by",
  "come over",
  "stop over",
  "wake up",
  "get up",
  "grow up",
  "show up",
  "give up",
  "sit down",
  "stand up",
  "calm down",
  "run away",
  "go away",
  "come back",
  "go back",
  "look around",
  "turn around",
  "chill out",
  "move in",
  "move out",
  "speak up",
  "hurry up",
  "listen up",
  "cheer up",
]);

const OBLIGATORY_OBJECT_VERBS = new Set([
  "carry",
  "bring",
  "take",
  "give",
  "send",
  "put",
  "tell",
  "buy",
  "make",
  "use",
  "need",
  "want",
  "have",
  "own",
  "keep",
  "throw",
  "catch",
  "build",
  "create",
  "explain",
  "describe",
  "discuss",
  "enjoy",
  "prefer",
  "receive",
  "borrow",
  "lend",
  "fix",
  "check",
  "open",
  "close",
]);

const COMMON_VERBS_AND_AUX = new Set([
  "am",
  "is",
  "are",
  "was",
  "were",
  "be",
  "been",
  "being",
  "have",
  "has",
  "had",
  "having",
  "do",
  "does",
  "did",
  "done",
  "doing",
  "will",
  "would",
  "shall",
  "should",
  "can",
  "could",
  "may",
  "might",
  "must",
  "go",
  "goes",
  "went",
  "gone",
  "going",
  "come",
  "comes",
  "came",
  "coming",
  "make",
  "makes",
  "made",
  "making",
  "take",
  "takes",
  "took",
  "taken",
  "taking",
  "give",
  "gives",
  "gave",
  "given",
  "giving",
  "get",
  "gets",
  "got",
  "gotten",
  "getting",
  "know",
  "knows",
  "knew",
  "known",
  "think",
  "thinks",
  "thought",
  "see",
  "sees",
  "saw",
  "seen",
  "say",
  "says",
  "said",
  "tell",
  "tells",
  "told",
  "find",
  "finds",
  "found",
  "want",
  "wants",
  "wanted",
  "need",
  "needs",
  "needed",
  "like",
  "likes",
  "liked",
  "love",
  "loves",
  "loved",
  "try",
  "tries",
  "tried",
  "trying",
  "use",
  "uses",
  "used",
  "using",
  "work",
  "works",
  "worked",
  "working",
  "study",
  "studies",
  "studied",
  "studying",
  "learn",
  "learns",
  "learned",
  "learnt",
  "learning",
  "practice",
  "practise",
  "practices",
  "practises",
  "practiced",
  "practised",
  "practicing",
  "read",
  "reads",
  "reading",
  "write",
  "writes",
  "wrote",
  "written",
  "writing",
  "speak",
  "speaks",
  "spoke",
  "spoken",
  "speaking",
  "talk",
  "talks",
  "talked",
  "talking",
  "listen",
  "listens",
  "listened",
  "listening",
  "look",
  "looks",
  "looked",
  "looking",
  "watch",
  "watches",
  "watched",
  "watching",
  "help",
  "helps",
  "helped",
  "helping",
  "keep",
  "keeps",
  "kept",
  "keeping",
  "carry",
  "carries",
  "carried",
  "carrying",
  "live",
  "lives",
  "lived",
  "living",
  "stay",
  "stays",
  "stayed",
  "staying",
  "play",
  "plays",
  "played",
  "playing",
  "eat",
  "eats",
  "ate",
  "eaten",
  "eating",
  "drink",
  "drinks",
  "drank",
  "drunk",
  "drinking",
  "sleep",
  "sleeps",
  "slept",
  "sleeping",
  "run",
  "runs",
  "ran",
  "running",
  "walk",
  "walks",
  "walked",
  "walking",
  "feel",
  "feels",
  "felt",
  "feeling",
  "seem",
  "seems",
  "seemed",
  "become",
  "becomes",
  "became",
  "start",
  "starts",
  "started",
  "starting",
  "begin",
  "begins",
  "began",
  "begun",
  "stop",
  "stops",
  "stopped",
  "wait",
  "waits",
  "waited",
  "waiting",
  "meet",
  "meets",
  "met",
  "meeting",
  "send",
  "sends",
  "sent",
  "sending",
  "bring",
  "brings",
  "brought",
  "buy",
  "buys",
  "bought",
  "buying",
  "pay",
  "pays",
  "paid",
  "open",
  "opens",
  "opened",
  "close",
  "closes",
  "closed",
  "call",
  "calls",
  "called",
  "ask",
  "asks",
  "asked",
  "answer",
  "answers",
  "answered",
  "understand",
  "understands",
  "understood",
  "believe",
  "believes",
  "believed",
  "agree",
  "agrees",
  "agreed",
  "hope",
  "hopes",
  "hoped",
  "wish",
  "wishes",
  "wished",
  "enjoy",
  "enjoys",
  "enjoyed",
  "move",
  "moves",
  "moved",
  "show",
  "shows",
  "showed",
  "shown",
  "teach",
  "teaches",
  "taught",
  "teaching",
  "sit",
  "sits",
  "sat",
  "stand",
  "stands",
  "stood",
  "drive",
  "drives",
  "drove",
  "travel",
  "travels",
  "traveled",
  "visit",
  "visits",
  "visited",
  "wake",
  "wakes",
  "woke",
  "woken",
  "thank",
  "thanks",
  "thanked",
  "please",
  "sorry",
  "welcome",
]);

const SUBORDINATING_STARTERS = new Set([
  "because",
  "although",
  "though",
  "unless",
  "whereas",
]);

const QUESTION_STARTERS = new Set([
  "who",
  "whom",
  "whose",
  "what",
  "which",
  "where",
  "when",
  "how",
]);

function createMeaningMatch({
  offset,
  length,
  message,
  shortMessage = "Meaning & Clarity",
  explanationBn,
  replacements = [],
  ruleId = "BORNOZA_MEANING_FRAGMENT",
}) {
  return {
    message,
    shortMessage,
    offset,
    length,
    replacements: replacements
      .map((v) => ({ value: String(v || "").trim() }))
      .filter((r) => r.value)
      .slice(0, 5),
    rule: {
      id: ruleId,
      issueType: "meaning",
      category: {
        id: "MEANING",
        name: "Meaning & Clarity",
      },
    },
    explanationBn,
  };
}

/**
 * Splits normalized text into individual sentence spans with exact character offsets.
 */
export function splitSentenceSpans(text) {
  const spans = [];
  const regex = /[^.!?\n]+(?:[.!?]+|$)/g;
  let match;

  while ((match = regex.exec(text)) !== null) {
    const raw = match[0];
    const leadTrim = raw.length - raw.trimStart().length;
    const trimmed = raw.trim();
    if (!trimmed) continue;

    spans.push({
      text: trimmed,
      offset: match.index + leadTrim,
      length: trimmed.length,
    });
  }

  return spans;
}

function tokenizeWords(sentence) {
  const withoutPunct = sentence.replace(/[.!?,;:()"']/g, " ").trim();
  const rawTokens = withoutPunct ? withoutPunct.split(/\s+/) : [];
  return rawTokens
    .map((t) => t.toLowerCase().replace(/[^a-z']/g, ""))
    .filter(Boolean);
}

/**
 * Fast, deterministic check for sentence completeness and meaningfulness.
 * Always runs locally (even if AI is disabled/unconfigured) so incomplete
 * fragments like "Carry to." are reliably caught.
 */
export function detectLocalMeaningIssues(text) {
  if (typeof text !== "string" || !text.trim()) return [];
  const spans = splitSentenceSpans(text);
  const issues = [];

  for (const span of spans) {
    const raw = span.text;
    const endedWithQuestion = /\?\s*$/.test(raw);
    const words = tokenizeWords(raw);
    if (words.length === 0) continue;

    const normalizedPhrase = words.join(" ");
    if (VALID_SHORT_EXPRESSIONS.has(normalizedPhrase)) {
      continue;
    }

    const firstWord = words[0];
    const lastWord = words[words.length - 1];
    const lastTwo = words.length >= 2 ? `${words[words.length - 2]} ${lastWord}` : "";

    // 1. Dangling preposition, infinitive marker, conjunction, or determiner at sentence end
    // Example: "Carry to.", "She went to.", "Wait for.", "Book of."
    if (DANGLING_END_WORDS.has(lastWord)) {
      const isWhQuestion = endedWithQuestion && QUESTION_STARTERS.has(firstWord);
      const isValidPhrasalEnding = VALID_INTRANSITIVE_PHRASAL_ENDINGS.has(lastTwo);

      if (!isWhQuestion && !isValidPhrasalEnding) {
        const prefixWithoutLast = raw
          .replace(/[.!?]+$/, "")
          .trim()
          .replace(/\s+\S+$/, "")
          .trim();

        const suggestions = [];
        if (lastWord === "to" && /^carry$/i.test(prefixWithoutLast)) {
          suggestions.push("Carry on.", "Carry it to the table.", "Let's carry this together.");
        } else if (lastWord === "to" && words.length >= 2) {
          suggestions.push(`${raw.replace(/[.!?]+$/, "").trim()} do this.`);
        } else if (prefixWithoutLast && words.length >= 2) {
          suggestions.push(`${raw.replace(/[.!?]+$/, "").trim()} something.`);
        }

        issues.push(
          createMeaningMatch({
            offset: span.offset,
            length: span.length,
            ruleId: "BORNOZA_MEANING_DANGLING_END",
            message: `Incomplete sentence: "${raw}" ends with "${lastWord}" and does not express a complete meaning.`,
            explanationBn: `"${raw}" বাক্যটি অসম্পূর্ণ—শেষের "${lastWord}" শব্দটির পর কী বা কোথায় তা উল্লেখ না করায় অর্থ পরিষ্কার হচ্ছে না। সম্পূর্ণ ও অর্থবহ বাক্য লেখো।`,
            replacements: suggestions,
          })
        );
        continue;
      }
    }

    // 2. Standalone incomplete transitive verb without object (e.g., "Carry.", "I carry.", "She gives.")
    if (
      (words.length === 1 && OBLIGATORY_OBJECT_VERBS.has(firstWord)) ||
      (words.length === 2 &&
        ["i", "we", "you", "they", "he", "she", "it"].includes(firstWord) &&
        OBLIGATORY_OBJECT_VERBS.has(words[1].replace(/s$/, "")))
    ) {
      const baseVerb = words.length === 1 ? firstWord : words[1];
      const prefix = raw.replace(/[.!?]+$/, "").trim();
      issues.push(
        createMeaningMatch({
          offset: span.offset,
          length: span.length,
          ruleId: "BORNOZA_MEANING_INCOMPLETE_VERB",
          message: `Incomplete sentence: "${baseVerb}" usually needs an object or extra detail to be meaningful.`,
          explanationBn: `"${raw}" বাক্যটি অসম্পূর্ণ। "${baseVerb}"-এর পর কী বা কাকে বোঝানো হচ্ছে তা যোগ করলে বাক্যটি অর্থবহ হবে।`,
          replacements: [`${prefix} it.`, `${prefix} this every day.`],
        })
      );
      continue;
    }

    // 3. Isolated subordinate clause without a main clause (e.g., "Because I was tired.")
    if (
      SUBORDINATING_STARTERS.has(firstWord) &&
      !raw.includes(",") &&
      !endedWithQuestion &&
      words.length >= 2
    ) {
      const cleanBody = raw.replace(/[.!?]+$/, "").trim();
      issues.push(
        createMeaningMatch({
          offset: span.offset,
          length: span.length,
          ruleId: "BORNOZA_MEANING_SUBORDINATE_FRAGMENT",
          message: `Sentence fragment: a clause starting with "${firstWord}" needs a main clause to be complete and meaningful.`,
          explanationBn: `"${firstWord}" দিয়ে শুরু হওয়া অংশের সাথে মূল বাক্য (main clause) যুক্ত নেই, তাই একা এটি পূর্ণ অর্থ প্রকাশ করছে না।`,
          replacements: [`I stayed home ${cleanBody.charAt(0).toLowerCase()}${cleanBody.slice(1)}.`],
        })
      );
      continue;
    }

    // 4. Multi-word declarative without any finite verb / auxiliary / contraction (e.g., "Book pen table chair.")
    const hasApostropheVerb = /\b\w+'(m|s|re|ve|ll|d|t)\b/i.test(raw);
    const hasVerb =
      hasApostropheVerb || words.some((w) => COMMON_VERBS_AND_AUX.has(w));
    if (!hasVerb && words.length >= 3 && !endedWithQuestion) {
      issues.push(
        createMeaningMatch({
          offset: span.offset,
          length: span.length,
          ruleId: "BORNOZA_MEANING_NO_VERB",
          message: `This phrase lacks a clear action or linking verb, so the sentence meaning is unclear.`,
          explanationBn: `"${raw}" অংশে কোনো স্পষ্ট verb (ক্রিয়া) নেই, ফলে এটি একটি অর্থবহ ইংরেজি বাক্য হচ্ছে না। Subject এবং Verb যোগ করে পূর্ণ বাক্য লেখো।`,
          replacements: [],
        })
      );
    }
  }

  return issues;
}

function locateSnippetInText(haystack, snippet) {
  const target = String(snippet || "").trim();
  if (!target) return null;

  let idx = haystack.indexOf(target);
  if (idx !== -1) {
    return { offset: idx, length: target.length };
  }

  const lowerHaystack = haystack.toLowerCase();
  const lowerTarget = target.toLowerCase();
  idx = lowerHaystack.indexOf(lowerTarget);
  if (idx !== -1) {
    return { offset: idx, length: target.length };
  }

  // Try stripping trailing punctuation mismatch
  const stripped = target.replace(/[.!?]+$/, "").trim();
  if (stripped.length >= 3) {
    idx = lowerHaystack.indexOf(stripped.toLowerCase());
    if (idx !== -1) {
      // Include trailing punctuation if immediately present
      const after = haystack.slice(idx + stripped.length);
      const punctMatch = after.match(/^[.!?]+/);
      return {
        offset: idx,
        length: stripped.length + (punctMatch ? punctMatch[0].length : 0),
      };
    }
  }

  return null;
}

const MEANING_AI_SYSTEM_PROMPT = `You are a supportive English writing checker for Bengali learners on Bornoza.
Inspect the user's English text strictly for MEANINGFULNESS, COMPLETENESS, AND LOGICAL SENSE.

Flag ONLY sentences or phrases that:
1. Are incomplete fragments or make no sense (e.g. "Carry to.", "Want to.", "Because I am tired.", "Table book sleep.")
2. Have broken or illogical meaning (e.g. "I eat water.", "My phone is hungry.", "He go yesterday school very.")
3. Contain literal Bangla-to-English phrasing that sounds nonsensical in English (e.g. "Open the fan.", "I am agree.", "Very much headache eating me.")

DO NOT flag:
- Short valid sentences or imperatives like "Keep going.", "I am a student.", "I will help you.", "Good job!"
- Minor spacing/comma preferences if the sentence is already completely clear and meaningful.

Return ONLY valid JSON matching this schema:
{
  "issues": [
    {
      "original": "exact verbatim sentence or phrase copied from the user's text",
      "message": "Short clear English explanation of why it is incomplete or not meaningful",
      "explanationBn": "সহজ বাংলায় ব্যাখ্যা কেন বাক্যটি অসম্পূর্ণ বা অর্থবহ নয় এবং কীভাবে ঠিক করতে হবে",
      "suggestions": ["Natural meaningful replacement 1", "Alternative meaningful replacement 2"]
    }
  ]
}

If ALL sentences are meaningful and complete, return {"issues": []}.`;

/**
 * Runs semantic meaningfulness check using Bornoza's configured AI provider.
 * Gracefully returns [] if AI is disabled, unconfigured, or unreachable so
 * LanguageTool + deterministic rules always continue working smoothly.
 */
export async function analyzeTextMeaningWithAi({
  text,
  language = "en-US",
  userId = "system",
  isPremium = false,
  deps = {},
}) {
  const cleanText = String(text || "").trim();
  if (!cleanText || cleanText.length > 2500) return [];

  try {
    const getEffectiveAiConfigFn =
      deps.getEffectiveAiConfig ||
      (await import("../modules/ai/aiConfig.service.js")).getEffectiveAiConfig;
    const isAiProviderConfiguredFn =
      deps.isAiProviderConfigured ||
      (await import("./aiConfigUtils.js")).isAiProviderConfigured;
    const generateTextFn =
      deps.generateText || (await import("./aiProvider.js")).generateText;

    const config = await getEffectiveAiConfigFn();
    if (!config || config.isEnabled === false) return [];
    const provider = config.provider || "gemini";
    if (!isAiProviderConfiguredFn(provider, process.env)) return [];

    const raw = await generateTextFn({
      system: MEANING_AI_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: `Dialect: ${language}\nCheck every sentence for meaningfulness:\n"""\n${cleanText}\n"""`,
        },
      ],
      json: true,
      maxTokens: 600,
      temperature: 0.15,
      feature: "chat_grammar",
      userId: userId || "system",
      isPremium: Boolean(isPremium),
    });

    const parsed = parseAiJsonObject(raw);
    const items = Array.isArray(parsed?.issues) ? parsed.issues : [];
    const results = [];

    for (const item of items.slice(0, 8)) {
      if (!item || typeof item !== "object") continue;
      const original = decodeUnicodeEscapes(item.original || "").trim();
      const loc = locateSnippetInText(text, original);
      if (!loc) continue;

      const message =
        decodeUnicodeEscapes(item.message || "").trim() ||
        "This sentence does not express a complete or natural meaning.";
      const explanationBn =
        decodeUnicodeEscapes(item.explanationBn || "").trim() ||
        "বাক্যটির অর্থ পরিষ্কার বা সম্পূর্ণ নয়। সম্পূর্ণ ও স্বাভাবিক ইংরেজি বাক্য লেখো।";
      const suggestions = Array.isArray(item.suggestions)
        ? item.suggestions
            .map((s) => decodeUnicodeEscapes(s || "").trim())
            .filter(Boolean)
            .slice(0, 4)
        : [];

      results.push(
        createMeaningMatch({
          offset: loc.offset,
          length: loc.length,
          ruleId: "BORNOZA_AI_MEANING_CHECK",
          message,
          explanationBn,
          replacements: suggestions,
        })
      );
    }

    return results;
  } catch {
    return [];
  }
}

function rangesOverlap(a, b) {
  const aEnd = a.offset + a.length;
  const bEnd = b.offset + b.length;
  return a.offset < bEnd && b.offset < aEnd;
}

/**
 * Merges LanguageTool matches, local completeness/meaning rules, and AI semantic matches.
 * Avoids overlapping duplicate highlights on the exact same text span.
 */
export function mergeWritingMatches({
  languageToolMatches = [],
  localMeaningMatches = [],
  aiMeaningMatches = [],
}) {
  const merged = [];

  // 1. Keep AI meaning matches first (richest context-aware feedback & suggestions)
  for (const aiMatch of aiMeaningMatches) {
    if (!aiMatch || aiMatch.length <= 0) continue;
    if (!merged.some((existing) => rangesOverlap(existing, aiMatch))) {
      merged.push(aiMatch);
    }
  }

  // 2. Add deterministic local meaning matches when not already covered by AI meaning match
  for (const localMatch of localMeaningMatches) {
    if (!localMatch || localMatch.length <= 0) continue;
    if (!merged.some((existing) => rangesOverlap(existing, localMatch))) {
      merged.push(localMatch);
    }
  }

  // 3. Add LanguageTool spelling/grammar matches when not overlapping an already flagged meaning fragment
  for (const ltMatch of languageToolMatches) {
    if (!ltMatch || ltMatch.length <= 0) continue;
    const isSpelling = ltMatch.rule?.issueType === "misspelling";
    const overlapsMeaning = merged.some((existing) => rangesOverlap(existing, ltMatch));
    // Still show spelling mistakes inside a sentence even if the sentence also has a meaning note,
    // unless both spans are identical
    if (
      !overlapsMeaning ||
      (isSpelling &&
        !merged.some(
          (existing) => existing.offset === ltMatch.offset && existing.length === ltMatch.length
        ))
    ) {
      merged.push(ltMatch);
    }
  }

  return merged.sort((a, b) => a.offset - b.offset || b.length - a.length);
}
