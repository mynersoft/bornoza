import {
  canonicalCsvHeaderKey,
  parseCsvBoolean,
  parseCsvInteger,
  parseCsvWithAliases,
} from "./csvUtils.js";
import { normalizeCefrLevel } from "./levelProgressUtils.js";

const PATTERN_CSV_HEADER_ALIASES = {
  title: "title",
  pattern: "title",
  patterntitle: "title",
  english: "title",
  structure: "title",
  meaning: "meaning",
  bangla: "meaning",
  bengali: "meaning",
  banglameaning: "meaning",
  bengalimeaning: "meaning",
  category: "categoryName",
  categoryname: "categoryName",
  topic: "categoryName",
  level: "level",
  cefr: "level",
  cefrlevel: "level",
  explanation: "explanation",
  description: "explanation",
  details: "explanation",
  grammar: "explanation",
  note: "explanation",
  ispremium: "isPremium",
  premium: "isPremium",
  order: "order",
  sortorder: "order",
  examples: "examples",
  sentences: "examples",
};

function canonicalPatternCsvHeader(rawHeader = "") {
  const trimmed = String(rawHeader || "").replace(/^\uFEFF/, "").trim();
  const key = canonicalCsvHeaderKey(trimmed);
  if (PATTERN_CSV_HEADER_ALIASES[key]) return PATTERN_CSV_HEADER_ALIASES[key];

  // Numbered or single example columns: exampleEn, exampleBn, example1En, example_1_en, ex1en, sentence1en, etc.
  const numberedMatch = key.match(/^(?:example|ex|sentence)(\d*)(en|english|bn|bangla|bengali)$/);
  if (numberedMatch) {
    const idx = numberedMatch[1] || "1";
    const lang = numberedMatch[2].startsWith("en") ? "En" : "Bn";
    return `example${idx}${lang}`;
  }

  return trimmed;
}

export function parsePatternCsv(csvText) {
  return parseCsvWithAliases(csvText, canonicalPatternCsvHeader);
}

function parsePatternExamples(input = {}) {
  const examples = [];

  if (Array.isArray(input.examples)) {
    for (const item of input.examples) {
      const en = String(item?.en || "").trim();
      const bn = String(item?.bn || "").trim();
      if (en && bn) examples.push({ en, bn });
    }
  } else if (typeof input.examples === "string" && input.examples.trim()) {
    const raw = input.examples.trim();
    if (raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          for (const item of parsed) {
            const en = String(item?.en || "").trim();
            const bn = String(item?.bn || "").trim();
            if (en && bn) examples.push({ en, bn });
          }
        }
      } catch {
        // Fallback below if not valid JSON
      }
    }
    if (examples.length === 0) {
      const chunks = raw.split(/\s*;;\s*|\n+/).map((s) => s.trim()).filter(Boolean);
      for (const chunk of chunks) {
        const sepIdx = chunk.indexOf("|");
        if (sepIdx > 0) {
          const en = chunk.slice(0, sepIdx).trim();
          const bn = chunk.slice(sepIdx + 1).trim();
          if (en && bn) examples.push({ en, bn });
        }
      }
    }
  }

  // Also collect example1En/example1Bn .. example20En/example20Bn
  const indices = new Set();
  for (const key of Object.keys(input)) {
    const m = key.match(/^example(\d+)(En|Bn)$/);
    if (m) indices.add(Number(m[1]));
  }
  const sortedIndices = Array.from(indices).sort((a, b) => a - b);
  for (const idx of sortedIndices) {
    const en = String(input[`example${idx}En`] || "").trim();
    const bn = String(input[`example${idx}Bn`] || "").trim();
    if (en && bn) {
      examples.push({ en, bn });
    }
  }

  return examples;
}

export const PATTERN_CSV_MAX_BYTES = 2_500_000;
export const PATTERN_CSV_MAX_ROWS = 500;

export function normalizePatternTitleKey(title = "") {
  return String(title || "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function normalizePatternCsvPayload(input = {}, options = {}) {
  const defaultCategoryName = String(options?.defaultCategoryName || "").trim() || "All";
  const defaultLevel = normalizeCefrLevel(options?.defaultLevel, "A1");
  const defaultIsPremium =
    typeof options?.defaultIsPremium === "boolean" ? options.defaultIsPremium : false;

  const title = String(input.title || "").trim();
  const meaning = String(input.meaning || "").trim();
  const categoryName = String(input.categoryName || "").trim() || defaultCategoryName;
  const level = normalizeCefrLevel(input.level, defaultLevel);
  const explanation = String(input.explanation || "").trim();
  const isPremium = parseCsvBoolean(input.isPremium, defaultIsPremium);
  const order = parseCsvInteger(input.order, 0);
  const examples = parsePatternExamples(input);

  return {
    title,
    meaning,
    categoryName,
    level,
    explanation,
    isPremium,
    order,
    examples,
  };
}
