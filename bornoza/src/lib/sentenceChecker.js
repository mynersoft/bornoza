import { AppError } from "./errors.js";
import {
  buildVocabSentenceSystemPrompt,
  getProviderPrimaryEnvVar,
  isAiProviderConfigured,
} from "./aiConfigUtils.js";
import { decodeUnicodeEscapes, parseAiJsonObject } from "./speakingJson.js";
import {
  applyPostSentenceFormatting,
  applySpanEdits,
  isKnownCommonEnglishWord,
  validateSentenceWithRules,
} from "./sentenceRules.js";

const LANGUAGETOOL_ENDPOINT = "https://api.languagetool.org/v2/check";
const DICTIONARY_API_BASE = "https://api.dictionaryapi.dev/api/v2/entries/en";

// In-memory bounded TTL cache for Dictionary API lookups (30 min)
const DICT_CACHE = new Map();
const DICT_CACHE_TTL_MS = 30 * 60 * 1000;
const DICT_CACHE_MAX_ENTRIES = 300;

function getCachedDict(wordKey) {
  const entry = DICT_CACHE.get(wordKey);
  if (!entry) return undefined;
  if (Date.now() - entry.ts > DICT_CACHE_TTL_MS) {
    DICT_CACHE.delete(wordKey);
    return undefined;
  }
  return entry.value;
}

function setCachedDict(wordKey, value) {
  if (DICT_CACHE.size >= DICT_CACHE_MAX_ENTRIES) {
    const oldestKey = DICT_CACHE.keys().next().value;
    if (oldestKey) DICT_CACHE.delete(oldestKey);
  }
  DICT_CACHE.set(wordKey, { value, ts: Date.now() });
}

function categoryToBanglaLabel(catId = "", ruleId = "") {
  const upperCat = String(catId || "").toUpperCase();
  const upperRule = String(ruleId || "").toUpperCase();
  if (upperCat.includes("TYPOS") || upperRule.includes("MORFOLOGIK") || upperRule.includes("SPELL")) {
    return { category: "Spelling", bnPrefix: "বানান যাচাই" };
  }
  if (upperCat.includes("PUNCT") || upperCat.includes("TYPOGRAPHY")) {
    return { category: "Punctuation", bnPrefix: "বিরামচিহ্ন ও স্পেসিং" };
  }
  if (upperCat.includes("CASING")) {
    return { category: "Capitalization", bnPrefix: "বড়/ছোট হাতের অক্ষর" };
  }
  if (upperCat.includes("STYLE") || upperCat.includes("REDUNDANCY")) {
    return { category: "Style", bnPrefix: "বাক্যের স্বাভাবিকতা" };
  }
  return { category: "Grammar", bnPrefix: "ব্যাকরণ" };
}

function spansOverlap(aStart, aEnd, bStart, bEnd) {
  if (!Number.isInteger(aStart) || !Number.isInteger(bStart)) return false;
  return aStart < bEnd && bStart < aEnd;
}

/**
 * Queries the public LanguageTool API (no AI, no API key required).
 */
export async function checkWithLanguageTool(
  text,
  { fetchImpl = globalThis.fetch, timeoutMs = 4500 } = {}
) {
  if (typeof fetchImpl !== "function" || !text.trim()) {
    return { status: "unavailable", matches: [] };
  }
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const body = new URLSearchParams({
      text,
      language: "en-US",
      enabledOnly: "false",
    }).toString();

    const res = await fetchImpl(LANGUAGETOOL_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/x-www-form-urlencoded",
        Accept: "application/json",
      },
      body,
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (!res.ok) {
      return { status: "unavailable", matches: [] };
    }

    const json = await res.json();
    const matches = Array.isArray(json?.matches) ? json.matches : [];
    return { status: "active", matches };
  } catch {
    return { status: "unavailable", matches: [] };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

const DATAMUSE_API_BASE = "https://api.datamuse.com/words";

async function lookupDatamuseFallback(cleanWord, fetchImpl, timeoutMs) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    const res = await fetchImpl(
      `${DATAMUSE_API_BASE}?sp=${encodeURIComponent(cleanWord)}&md=dp&max=1`,
      {
        method: "GET",
        headers: { Accept: "application/json" },
        ...(controller ? { signal: controller.signal } : {}),
      }
    );
    if (!res.ok) return null;
    const rows = await res.json();
    const first = Array.isArray(rows) ? rows[0] : null;
    if (!first || String(first.word || "").toLowerCase() !== cleanWord) return null;

    const tags = Array.isArray(first.tags) ? first.tags : [];
    const posMap = { n: "noun", v: "verb", adj: "adjective", adv: "adverb" };
    const partsOfSpeech = Array.from(
      new Set(tags.map((t) => posMap[t]).filter(Boolean))
    );
    const defs = Array.isArray(first.defs) ? first.defs : [];
    const rawDef = String(defs[0] || "").replace(/^[a-z]+\t/, "").trim();

    return {
      status: "active",
      exists: true,
      info: {
        word: String(first.word || cleanWord),
        phonetic: "",
        partsOfSpeech,
        definition: rawDef,
        example: "",
      },
    };
  } catch {
    return null;
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Looks up a single English word via Free Dictionary API (dictionaryapi.dev)
 * with Datamuse fallback if dictionaryapi.dev times out or is unavailable.
 */
export async function lookupDictionaryWord(
  word,
  { fetchImpl = globalThis.fetch, timeoutMs = 4500 } = {}
) {
  const clean = String(word || "").trim().toLowerCase().replace(/[^a-z-]/g, "");
  if (!clean) return { status: "skipped", exists: false, info: null };

  const cached = getCachedDict(clean);
  if (cached !== undefined) {
    return cached;
  }

  if (typeof fetchImpl !== "function") {
    return { status: "unavailable", exists: true, info: null };
  }

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;

  try {
    const res = await fetchImpl(`${DICTIONARY_API_BASE}/${encodeURIComponent(clean)}`, {
      method: "GET",
      headers: { Accept: "application/json" },
      ...(controller ? { signal: controller.signal } : {}),
    });

    if (res.status === 404) {
      const miss = { status: "active", exists: false, info: null };
      setCachedDict(clean, miss);
      return miss;
    }

    if (!res.ok) {
      const dm = await lookupDatamuseFallback(clean, fetchImpl, timeoutMs);
      if (dm) {
        setCachedDict(clean, dm);
        return dm;
      }
      return { status: "unavailable", exists: true, info: null };
    }

    const entries = await res.json();
    const first = Array.isArray(entries) ? entries[0] : null;
    if (!first) {
      const miss = { status: "active", exists: false, info: null };
      setCachedDict(clean, miss);
      return miss;
    }

    const meanings = Array.isArray(first.meanings) ? first.meanings : [];
    const partsOfSpeech = Array.from(
      new Set(meanings.map((m) => String(m?.partOfSpeech || "").trim()).filter(Boolean))
    );
    const firstDef = meanings[0]?.definitions?.[0];
    const phonetic =
      first.phonetic ||
      (Array.isArray(first.phonetics)
        ? first.phonetics.find((p) => p?.text)?.text
        : "") ||
      "";

    const hit = {
      status: "active",
      exists: true,
      info: {
        word: String(first.word || clean),
        phonetic: String(phonetic || ""),
        partsOfSpeech,
        definition: String(firstDef?.definition || ""),
        example: String(firstDef?.example || ""),
      },
    };
    setCachedDict(clean, hit);
    return hit;
  } catch {
    const dm = await lookupDatamuseFallback(clean, fetchImpl, timeoutMs);
    if (dm) {
      setCachedDict(clean, dm);
      return dm;
    }
    return { status: "unavailable", exists: true, info: null };
  } finally {
    if (timer) clearTimeout(timer);
  }
}

/**
 * Evaluates a student's vocabulary sentence without any AI/LLM calls.
 * Combines:
 *  1. JavaScript Rule-Based Validator
 *  2. Custom Grammar Rules
 *  3. LanguageTool API
 *  4. Dictionary API
 */
export async function evaluateSentenceWithTools({
  wordObj,
  sentence,
  fetchImpl = globalThis.fetch,
  enableExternalApis = true,
}) {
  const targetWord = String(wordObj?.word || "").trim();
  const targetMeaning = String(wordObj?.meaning || "").trim();

  // 1 & 2. Run local JS Rule-Based Validator + Custom Grammar Rules
  const ruleEval = validateSentenceWithRules({
    targetWord,
    targetMeaning,
    sentence,
  });

  const normalized = ruleEval.normalizedSentence;
  const combinedIssues = [...ruleEval.issues];
  const combinedEdits = [...ruleEval.edits];

  let languageToolStatus = enableExternalApis ? "unavailable" : "skipped";
  let dictionaryStatus = enableExternalApis ? "unavailable" : "skipped";
  let dictionaryInfo = null;

  if (enableExternalApis && normalized.length >= 2) {
    const candidateUnknowns = Array.from(
      new Set(
        ruleEval.words
          .map((w) => w.replace(/^'+|'+$/g, ""))
          .filter(
            (w) =>
              w.length >= 3 &&
              /^[a-z]+$/i.test(w) &&
              w[0] === w[0].toLowerCase() && // skip likely proper nouns
              w.toLowerCase() !== targetWord.toLowerCase() &&
              !isKnownCommonEnglishWord(w)
          )
      )
    ).slice(0, 3);

    const targetRoot = targetWord.includes(" ") ? targetWord.split(/\s+/)[0] : targetWord;

    // 3 & 4. Run LanguageTool API & Dictionary API concurrently for low latency
    const [ltResult, targetDictRes, ...wordDictResults] = await Promise.all([
      checkWithLanguageTool(normalized, { fetchImpl }),
      targetRoot ? lookupDictionaryWord(targetRoot, { fetchImpl }) : Promise.resolve(null),
      ...candidateUnknowns.map((tok) =>
        lookupDictionaryWord(tok, { fetchImpl }).then((res) => ({ tok, res }))
      ),
    ]);

    languageToolStatus = ltResult.status;

    for (const match of ltResult.matches) {
      const offset = Number(match?.offset);
      const length = Number(match?.length);
      const end = Number.isInteger(offset) && Number.isInteger(length) ? offset + length : -1;
      const ruleId = String(match?.rule?.id || "LANGUAGETOOL");
      const catId = String(match?.rule?.category?.id || "");
      const { category, bnPrefix } = categoryToBanglaLabel(catId, ruleId);

      // Avoid duplicate edits on spans already covered cleanly by custom grammar/rule validator
      const overlapsLocal = combinedEdits.some((e) => spansOverlap(e.start, e.end, offset, end));
      const suggestion = String(match?.replacements?.[0]?.value || "").trim();
      const original =
        Number.isInteger(offset) && offset >= 0 && end <= normalized.length
          ? normalized.slice(offset, end)
          : "";

      // Skip redundant uppercase/whitespace rules already emitted by JS rule validator
      if (
        (ruleId === "UPPERCASE_SENTENCE_START" || ruleId === "WHITESPACE_RULE") &&
        combinedIssues.some((i) => i.ruleId === "CAPITALIZE_START" || i.ruleId === "MULTIPLE_SPACES")
      ) {
        continue;
      }

      if (overlapsLocal) continue;

      const msg = String(match?.shortMessage || match?.message || "Grammar or spelling suggestion.");
      const bnMsg = suggestion
        ? `${bnPrefix}: "${original}" এর পরিবর্তে "${suggestion}" ব্যবহার করা ভালো।`
        : `${bnPrefix}: ${msg}`;

      combinedIssues.push({
        source: "languagetool",
        ruleId,
        category,
        title: String(match?.shortMessage || category),
        message: msg,
        messageBn: bnMsg,
        original,
        suggestion,
        start: offset >= 0 ? offset : undefined,
        end: end >= 0 ? end : undefined,
        severity: category === "Spelling" || category === "Grammar" ? "error" : "warning",
      });

      if (suggestion && offset >= 0 && end > offset && end <= normalized.length) {
        combinedEdits.push({ start: offset, end, replacement: suggestion });
      }
    }

    const ltSpellingWords = new Set(
      combinedIssues
        .filter((i) => i.source === "languagetool" && i.category === "Spelling" && i.original)
        .map((i) => i.original.toLowerCase())
    );

    if (targetDictRes?.status === "active") {
      dictionaryStatus = "active";
      dictionaryInfo = targetDictRes.info;
    }

    for (const item of wordDictResults) {
      if (item.res?.status === "active") {
        dictionaryStatus = "active";
        if (!item.res.exists && !ltSpellingWords.has(item.tok.toLowerCase())) {
          combinedIssues.push({
            source: "dictionary_api",
            ruleId: "UNKNOWN_OR_MISSPELLED_WORD",
            category: "Dictionary",
            title: `Check spelling of "${item.tok}"`,
            message: `"${item.tok}" was not found in the English dictionary. Check spelling.`,
            messageBn: `"${item.tok}" শব্দটি ইংরেজি অভিধানে পাওয়া যায়নি — বানানটি যাচাই করুন।`,
            original: item.tok,
            suggestion: "",
            severity: "warning",
          });
        }
      }
    }
  }

  const correctedSentence = applyPostSentenceFormatting(
    applySpanEdits(normalized, combinedEdits),
    {
      capitalizeStart: ruleEval.capitalizeStart,
      endPunctuation: ruleEval.endPunctuation,
    }
  );
  const errorCount = combinedIssues.filter((i) => i.severity === "error").length;
  const warningCount = combinedIssues.filter((i) => i.severity !== "error").length;

  let score = 100;
  if (!ruleEval.containsWord && targetWord) score -= 40;
  if (!ruleEval.isValidBasic) score -= 25;
  score -= errorCount * 12;
  score -= warningCount * 6;
  score = Math.max(0, Math.min(100, score));

  const isCorrect =
    ruleEval.containsWord &&
    ruleEval.isValidBasic &&
    combinedIssues.length === 0;

  let feedbackBn = "";
  if (isCorrect) {
    feedbackBn = `দারুণ হয়েছে! "${targetWord}" ব্যবহার করে লেখা আপনার বাক্যটি ব্যাকরণ, বানান ও গঠন অনুযায়ী সঠিক।`;
  } else {
    const topTips = combinedIssues
      .slice(0, 3)
      .map((i, idx) => `${idx + 1}. ${i.messageBn || i.message}`)
      .join(" ");
    feedbackBn = `সংশোধনের পরামর্শ: ${topTips}`;
  }

  return {
    usesAi: false,
    aiConfigured: true, // keep field compatible without triggering "AI not configured" notice
    checkerMode: "rule_and_tool",
    score,
    isValidBasic: ruleEval.isValidBasic,
    containsWord: ruleEval.containsWord,
    isCorrect,
    correctedSentence:
      correctedSentence && correctedSentence !== normalized ? correctedSentence : normalized,
    feedbackBn,
    issues: combinedIssues.map(({ start, end, ...rest }) => rest),
    toolsUsed: {
      ruleValidator: "active",
      customGrammar: "active",
      languageTool: languageToolStatus,
      dictionaryApi: dictionaryStatus,
    },
    dictionaryInfo,
  };
}

/**
 * Evaluates a student's vocabulary sentence using the configured backend AI provider
 * (`AiConfig` + `generateText` + `vocab_sentence` quota & usage logging),
 * augmented with local target-word validation.
 */
export async function evaluateSentenceWithAi({
  userId = "system",
  isPremium = false,
  wordObj,
  sentence,
  deps = {},
}) {
  const cleanSentence = String(sentence || "").trim();
  if (!cleanSentence) {
    throw new AppError(400, "SENTENCE_REQUIRED", "Please write an English sentence first.");
  }

  const getEffectiveAiConfigFn =
    deps.getEffectiveAiConfig ||
    (await import("../modules/ai/aiConfig.service.js")).getEffectiveAiConfig;
  const isConfiguredFn = deps.isAiProviderConfigured || isAiProviderConfigured;

  const config = await getEffectiveAiConfigFn();
  const provider = config?.provider || "gemini";

  if (!isConfiguredFn(provider, process.env)) {
    const missingEnv = getProviderPrimaryEnvVar(provider);
    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      `AI sentence check needs ${missingEnv} in backend environment variables (active provider: ${provider}).`
    );
  }

  const generateTextFn =
    deps.generateText || (await import("./aiProvider.js")).generateText;

  const targetWord = String(wordObj?.word || "").trim();
  const targetMeaning = String(wordObj?.meaning || "").trim();
  const localRule = validateSentenceWithRules({
    targetWord,
    targetMeaning,
    sentence: cleanSentence,
  });

  const system = buildVocabSentenceSystemPrompt(config, {
    word: targetWord,
    meaning: targetMeaning,
    partOfSpeech: wordObj?.partOfSpeech || "",
    level: wordObj?.level || "",
  });

  const maxTokens = Math.min(800, Math.max(500, Number(config?.maxOutputTokens || 500)));
  const temperature = Math.min(0.35, Math.max(0, Number(config?.temperature ?? 0.2)));

  const raw = await generateTextFn({
    system,
    messages: [{ role: "user", content: cleanSentence }],
    json: true,
    maxTokens,
    temperature,
    feature: "vocab_sentence",
    userId: userId || "system",
    isPremium: Boolean(isPremium),
  });

  const parsed = parseAiJsonObject(raw);
  if (!parsed || typeof parsed !== "object") {
    throw new AppError(
      502,
      "AI_UNAVAILABLE",
      "The AI teacher could not evaluate the sentence right now. Please try again."
    );
  }

  const rawContainsWord =
    typeof parsed.containsWord === "boolean" ? parsed.containsWord : localRule.containsWord;
  const containsWord = Boolean(localRule.containsWord || (rawContainsWord && !targetWord));

  const aiCorrected =
    typeof parsed.correctedSentence === "string"
      ? decodeUnicodeEscapes(parsed.correctedSentence).trim()
      : "";
  const correctedSentence = aiCorrected || localRule.correctedSentence || cleanSentence;

  const parsedIssues = Array.isArray(parsed.issues)
    ? parsed.issues
        .filter((it) => it && typeof it === "object")
        .map((it) => {
          const category = String(it.category || "Grammar").trim() || "Grammar";
          const title = decodeUnicodeEscapes(it.title || category).trim();
          const message = decodeUnicodeEscapes(it.message || "").trim();
          const messageBn = decodeUnicodeEscapes(it.messageBn || message).trim();
          const original = decodeUnicodeEscapes(it.original || "").trim();
          const suggestion = decodeUnicodeEscapes(it.suggestion || "").trim();
          const severity = it.severity === "warning" ? "warning" : "error";
          return {
            source: "ai",
            ruleId: `AI_${category.toUpperCase().replace(/[^A-Z0-9]+/g, "_")}`,
            category,
            title,
            message,
            messageBn,
            original,
            suggestion,
            severity,
          };
        })
        .filter((it) => it.messageBn || it.message || it.suggestion)
    : [];

  if (!containsWord && targetWord && !parsedIssues.some((i) => i.category === "Word Usage")) {
    parsedIssues.unshift({
      source: "ai",
      ruleId: "AI_MISSING_TARGET_WORD",
      category: "Word Usage",
      title: `Use "${targetWord}" in your sentence`,
      message: `Please include the target word "${targetWord}" meaningfully in your sentence.`,
      messageBn: `বাক্যটিতে মূল শব্দ "${targetWord}" ব্যবহার করুন।`,
      original: cleanSentence,
      suggestion: targetWord,
      severity: "error",
    });
  }

  const meaningfullyChanged =
    correctedSentence.toLowerCase().replace(/[.!?]+$/, "").trim() !==
    cleanSentence.toLowerCase().replace(/[.!?]+$/, "").trim();

  let isCorrect = parsed.isCorrect === true && containsWord && parsedIssues.length === 0;
  if (meaningfullyChanged && parsed.isCorrect === false) {
    isCorrect = false;
  }

  const numScore = Number(parsed.score);
  let score = Number.isFinite(numScore)
    ? Math.max(0, Math.min(100, Math.round(numScore)))
    : isCorrect
      ? 100
      : 60;

  if (!containsWord && targetWord) {
    score = Math.min(score, 55);
    isCorrect = false;
  } else if (isCorrect) {
    score = 100;
  } else {
    score = Math.min(score, 92);
  }

  const rawFeedbackBn =
    typeof parsed.feedbackBn === "string" ? decodeUnicodeEscapes(parsed.feedbackBn).trim() : "";
  const feedbackBn =
    rawFeedbackBn ||
    (isCorrect
      ? `দারুণ হয়েছে! "${targetWord}" ব্যবহার করে লেখা আপনার বাক্যটি ব্যাকরণ ও অর্থ অনুযায়ী সঠিক।`
      : parsedIssues
          .slice(0, 3)
          .map((i, idx) => `${idx + 1}. ${i.messageBn || i.message}`)
          .join(" ") || `বাক্যটি সংশোধন প্রয়োজন।`);

  if (!isCorrect && parsedIssues.length === 0) {
    parsedIssues.push({
      source: "ai",
      ruleId: "AI_GRAMMAR",
      category: "Grammar",
      title: "Sentence improvement",
      message: "Grammar or sentence structure needs correction.",
      messageBn: feedbackBn,
      original: cleanSentence,
      suggestion: correctedSentence,
      severity: "error",
    });
  }

  return {
    usesAi: true,
    aiConfigured: true,
    checkerMode: "ai",
    aiProvider: provider,
    aiModel: config?.model || "",
    score,
    isValidBasic: localRule.isValidBasic,
    containsWord,
    isCorrect,
    correctedSentence:
      correctedSentence && correctedSentence !== cleanSentence ? correctedSentence : cleanSentence,
    feedbackBn,
    issues: parsedIssues,
    toolsUsed: {
      aiTeacher: "active",
      ruleValidator: "active",
      customGrammar: "active",
      languageTool: "skipped",
      dictionaryApi: "skipped",
    },
    dictionaryInfo: null,
  };
}
