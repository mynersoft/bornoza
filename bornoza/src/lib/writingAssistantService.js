import { AppError } from "./errors.js";
import {
  getBanglaExplanationForMatch,
  normalizeWritingLanguage,
} from "./communityUtils.js";
import {
  analyzeTextMeaningWithAi,
  detectLocalMeaningIssues,
  mergeWritingMatches,
} from "./meaningChecker.js";

export { getBanglaExplanationForMatch };

const DEFAULT_LT_URL = "https://api.languagetool.org/v2/check";
const MAX_CHECK_TEXT_CHARS = 20_000;
const REQUEST_TIMEOUT_MS = 10_000;

// Short-lived in-memory cache so repeated identical requests do not hit upstream API unnecessarily
const CHECK_CACHE = new Map();
const CHECK_CACHE_TTL_MS = 60_000;
const CHECK_CACHE_MAX_ITEMS = 120;

function readCache(cacheKey) {
  const entry = CHECK_CACHE.get(cacheKey);
  if (!entry) return null;
  if (Date.now() - entry.ts > CHECK_CACHE_TTL_MS) {
    CHECK_CACHE.delete(cacheKey);
    return null;
  }
  return entry.value;
}

function writeCache(cacheKey, value) {
  if (CHECK_CACHE.size >= CHECK_CACHE_MAX_ITEMS) {
    const firstKey = CHECK_CACHE.keys().next().value;
    if (firstKey) CHECK_CACHE.delete(firstKey);
  }
  CHECK_CACHE.set(cacheKey, { value, ts: Date.now() });
}

function sanitizeLanguageToolMatch(match) {
  const offset = Number(match?.offset);
  const length = Number(match?.length);
  if (!Number.isInteger(offset) || offset < 0 || !Number.isInteger(length) || length <= 0) {
    return null;
  }

  return {
    message: typeof match?.message === "string" ? match.message : "Possible writing issue.",
    shortMessage: typeof match?.shortMessage === "string" ? match.shortMessage : "",
    offset,
    length,
    replacements: Array.isArray(match?.replacements)
      ? match.replacements
          .slice(0, 8)
          .map((r) => ({ value: typeof r?.value === "string" ? r.value : "" }))
          .filter((r) => r.value)
      : [],
    rule: {
      id: typeof match?.rule?.id === "string" ? match.rule.id : "",
      issueType: typeof match?.rule?.issueType === "string" ? match.rule.issueType : "",
      category: {
        id: typeof match?.rule?.category?.id === "string" ? match.rule.category.id : "",
        name: typeof match?.rule?.category?.name === "string" ? match.rule.category.name : "",
      },
    },
    explanationBn: getBanglaExplanationForMatch(match),
  };
}

export function getWritingCheckerConfig(env = process.env) {
  const apiUrl = String(env.LANGUAGETOOL_API_URL || DEFAULT_LT_URL).trim() || DEFAULT_LT_URL;
  const apiKey = String(env.LANGUAGETOOL_API_KEY || "").trim();
  const username = String(env.LANGUAGETOOL_USERNAME || "").trim();
  return { apiUrl, apiKey, username };
}

export async function checkWritingGrammar({
  text,
  language = "en-US",
  maxChars = MAX_CHECK_TEXT_CHARS,
  userId = "system",
  isPremium = false,
  includeAiMeaning = true,
  fetchImpl = globalThis.fetch,
  meaningDeps = {},
}) {
  if (typeof text !== "string") {
    throw new AppError(400, "VALIDATION_ERROR", "Text must be a string.");
  }

  const normalizedText = text.replace(/\r\n?/g, "\n");
  if (!normalizedText.trim()) {
    throw new AppError(400, "VALIDATION_ERROR", "Please enter some English text first.");
  }

  const safeMax = Math.max(100, Math.min(MAX_CHECK_TEXT_CHARS, Number(maxChars) || MAX_CHECK_TEXT_CHARS));
  if (normalizedText.length > safeMax) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Maximum text length is ${safeMax.toLocaleString()} characters.`
    );
  }

  const safeLanguage = normalizeWritingLanguage(language);
  const cacheKey = `${safeLanguage}:${includeAiMeaning ? "ai" : "lt"}:${normalizedText}`;
  const cached = readCache(cacheKey);
  if (cached) {
    return { ...cached, cached: true };
  }

  const { apiUrl, apiKey, username } = getWritingCheckerConfig(process.env);
  const body = new URLSearchParams();
  body.append("text", normalizedText);
  body.append("language", safeLanguage);
  body.append("level", "default");
  if (username) body.append("username", username);
  if (apiKey) body.append("apiKey", apiKey);

  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS) : null;

  const localMeaningMatches = detectLocalMeaningIssues(normalizedText);

  const aiMeaningPromise = includeAiMeaning
    ? analyzeTextMeaningWithAi({
        text: normalizedText,
        language: safeLanguage,
        userId,
        isPremium,
        deps: meaningDeps,
      })
    : Promise.resolve([]);

  try {
    const [ltResponse, aiMeaningMatches] = await Promise.all([
      fetchImpl(apiUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          Accept: "application/json",
        },
        body: body.toString(),
        ...(controller ? { signal: controller.signal } : {}),
      }),
      aiMeaningPromise,
    ]);

    if (ltResponse.status === 429) {
      throw new AppError(
        429,
        "WRITING_CHECKER_RATE_LIMITED",
        "Writing checker service is busy right now. Please try again in a moment."
      );
    }

    if (!ltResponse.ok) {
      throw new AppError(
        502,
        "WRITING_CHECKER_UNAVAILABLE",
        "Unable to check writing right now. Please try again."
      );
    }

    const data = await ltResponse.json();
    const languageToolMatches = Array.isArray(data?.matches)
      ? data.matches.map(sanitizeLanguageToolMatch).filter(Boolean)
      : [];

    const matches = mergeWritingMatches({
      languageToolMatches,
      localMeaningMatches,
      aiMeaningMatches,
    });

    const result = {
      language: safeLanguage,
      matches,
      checkedAt: new Date().toISOString(),
    };
    writeCache(cacheKey, result);
    return { ...result, cached: false };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.name === "AbortError") {
      throw new AppError(
        504,
        "WRITING_CHECKER_TIMEOUT",
        "Writing check took too long. Please try again."
      );
    }
    throw new AppError(
      502,
      "WRITING_CHECKER_UNAVAILABLE",
      "Unable to reach writing checker service."
    );
  } finally {
    if (timer) clearTimeout(timer);
  }
}
