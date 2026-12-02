import {
  canonicalCsvHeaderKey,
  parseCsvBoolean,
  parseCsvInteger,
  parseCsvWithAliases,
} from "./csvUtils.js";
import {
  READING_CEFR_LEVELS,
  alignSentenceTranslations,
  slugifyReadingText,
  splitTextIntoSentences,
} from "./readingUtils.js";

const READING_CSV_HEADER_ALIASES = {
  title: "title",
  passagetitle: "title",
  heading: "title",
  slug: "slug",
  level: "level",
  cefr: "level",
  cefrlevel: "level",
  category: "category",
  categoryname: "category",
  topic: "category",
  categoryid: "categoryId",
  englishtext: "englishText",
  english: "englishText",
  passage: "englishText",
  text: "englishText",
  content: "englishText",
  body: "englishText",
  bengalitranslation: "bengaliTranslation",
  banglatranslation: "bengaliTranslation",
  bangla: "bengaliTranslation",
  bengali: "bengaliTranslation",
  translation: "bengaliTranslation",
  estimatedminutes: "estimatedMinutes",
  minutes: "estimatedMinutes",
  duration: "estimatedMinutes",
  readingtime: "estimatedMinutes",
  ispublished: "isPublished",
  published: "isPublished",
  status: "isPublished",
  sortorder: "sortOrder",
  order: "sortOrder",
  vocabulary: "vocabulary",
  vocab: "vocabulary",
  keywords: "vocabulary",
  questions: "questions",
  quiz: "questions",
};

function canonicalReadingCsvHeader(rawHeader = "") {
  const trimmed = String(rawHeader || "").replace(/^\uFEFF/, "").trim();
  const key = canonicalCsvHeaderKey(trimmed);
  return READING_CSV_HEADER_ALIASES[key] || trimmed;
}

export function parseReadingCsv(csvText) {
  return parseCsvWithAliases(csvText, canonicalReadingCsvHeader);
}

function parseReadingVocabularyField(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((v) => {
        const word = String(v?.word || "").trim();
        if (!word) return null;
        return {
          word: word.slice(0, 100),
          meaningBn: String(v?.meaningBn || "").trim().slice(0, 220),
          pronunciation: String(v?.pronunciation || "").trim().slice(0, 120),
          partOfSpeech: String(v?.partOfSpeech || "").trim().slice(0, 40),
          example: String(v?.example || "").trim().slice(0, 300),
        };
      })
      .filter(Boolean);
  }

  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parseReadingVocabularyField(parsed);
    } catch {
      // fallback to delimited format
    }
  }

  // Format: "word:meaningBn|partOfSpeech|example ;; word2:meaningBn2"
  return text
    .split(/\s*;;\s*|\s*;\s*/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const colonIdx = entry.indexOf(":");
      if (colonIdx <= 0) return null;
      const word = entry.slice(0, colonIdx).trim().slice(0, 100);
      const rest = entry.slice(colonIdx + 1).split("|").map((p) => p.trim());
      if (!word) return null;
      return {
        word,
        meaningBn: (rest[0] || "").slice(0, 220),
        partOfSpeech: (rest[1] || "").slice(0, 40),
        pronunciation: "",
        example: (rest[2] || "").slice(0, 300),
      };
    })
    .filter(Boolean);
}

function parseReadingQuestionsField(raw) {
  if (Array.isArray(raw)) {
    return raw
      .map((q, idx) => {
        const type = ["mcq", "true_false", "short_answer"].includes(q?.type) ? q.type : "mcq";
        const prompt = String(q?.prompt || "").trim().slice(0, 500);
        const correctAnswer = String(q?.correctAnswer || "").trim().slice(0, 300);
        if (!prompt || !correctAnswer) return null;
        const options =
          type === "true_false"
            ? ["True", "False"]
            : Array.isArray(q?.options)
            ? q.options.map((o) => String(o || "").trim()).filter(Boolean)
            : [];
        return {
          questionId: String(q?.questionId || `q_${idx + 1}`).trim(),
          type,
          prompt,
          options,
          correctAnswer,
          explanationBn: String(q?.explanationBn || "").trim().slice(0, 600),
        };
      })
      .filter(Boolean);
  }

  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parseReadingQuestionsField(parsed);
    } catch {
      // fallback to pipe-delimited format
    }
  }

  // Compact format: "mcq|Prompt|Opt1;Opt2;Opt3|Correct|ExplanationBn ;; true_false|Prompt||True|Exp"
  return text
    .split(/\s*;;\s*/)
    .map((chunk, idx) => {
      const parts = chunk.split("|").map((p) => p.trim());
      if (parts.length < 4) return null;
      const rawType = parts[0].toLowerCase();
      const type = ["mcq", "true_false", "short_answer"].includes(rawType) ? rawType : "mcq";
      const prompt = (parts[1] || "").slice(0, 500);
      const options =
        type === "true_false"
          ? ["True", "False"]
          : (parts[2] || "")
              .split(";")
              .map((o) => o.trim())
              .filter(Boolean);
      const correctAnswer = (parts[3] || "").slice(0, 300);
      const explanationBn = (parts[4] || "").slice(0, 600);
      if (!prompt || !correctAnswer) return null;
      return {
        questionId: `q_${idx + 1}`,
        type,
        prompt,
        options,
        correctAnswer,
        explanationBn,
      };
    })
    .filter(Boolean);
}

export const READING_CSV_MAX_BYTES = 2_500_000;
export const READING_CSV_MAX_ROWS = 300;

export function normalizeReadingCsvPayload(input = {}, options = {}) {
  const defaultIsPublished =
    typeof options.defaultIsPublished === "boolean" ? options.defaultIsPublished : true;
  const title = String(input.title || "").trim().slice(0, 160);
  const englishText = String(input.englishText || "").trim();
  const levelRaw = String(input.level || "A1").trim().toUpperCase() || "A1";
  const level = READING_CEFR_LEVELS.includes(levelRaw) ? levelRaw : null;

  const bengaliTranslation = String(input.bengaliTranslation || "").trim();
  const wordEstimate = englishText ? Math.ceil(englishText.split(/\s+/).length / 100) : 3;
  const rawMinutes = parseCsvInteger(input.estimatedMinutes, wordEstimate);
  const estimatedMinutes = Math.max(1, Math.min(60, rawMinutes || 3));

  const sentences = alignSentenceTranslations(
    splitTextIntoSentences(englishText),
    bengaliTranslation
  );

  return {
    title,
    slug: slugifyReadingText(input.slug || title),
    level,
    categoryId: input.categoryId ? String(input.categoryId).trim() : "",
    category: input.category ? String(input.category).trim() : "",
    englishText,
    bengaliTranslation,
    estimatedMinutes,
    sentences,
    vocabulary: parseReadingVocabularyField(input.vocabulary),
    questions: parseReadingQuestionsField(input.questions),
    isPublished: parseCsvBoolean(input.isPublished, defaultIsPublished),
    sortOrder: parseCsvInteger(input.sortOrder, 0),
  };
}
