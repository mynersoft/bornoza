import {
  fail,
  handleRouteError,
  ok,
  readJsonBody,
  requireStudent,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 20;

const MAX_TEXT_LENGTH = 1000;
const MAX_CACHE_ENTRIES = 500;
const UPSTREAM_TIMEOUT_MS = 6000;
const BANGLA_CHAR_RE = /[\u0980-\u09FF]/;
const LATIN_CHAR_RE = /[a-zA-Z]/;

// Bounded in-memory translation cache to reduce latency and upstream calls.
const translationCache = new Map();

function readCache(key) {
  if (!translationCache.has(key)) return null;
  const val = translationCache.get(key);
  // Refresh insertion order for lightweight LRU behavior.
  translationCache.delete(key);
  translationCache.set(key, val);
  return val;
}

function writeCache(key, value) {
  if (translationCache.size >= MAX_CACHE_ENTRIES) {
    const oldestKey = translationCache.keys().next().value;
    if (oldestKey !== undefined) {
      translationCache.delete(oldestKey);
    }
  }
  translationCache.set(key, value);
}

async function fetchWithTimeout(url, timeoutMs = UPSTREAM_TIMEOUT_MS) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(url, {
      method: "GET",
      signal: controller.signal,
      headers: {
        Accept: "application/json",
        "User-Agent": "BornozaApp/1.0",
      },
      cache: "no-store",
    });
  } finally {
    clearTimeout(timer);
  }
}

async function translateViaGoogleGtx(text) {
  const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=auto&tl=bn&dt=t&q=${encodeURIComponent(text)}`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`google_gtx_${res.status}`);
  }
  const json = await res.json();
  if (!Array.isArray(json) || !Array.isArray(json[0])) {
    throw new Error("google_gtx_invalid_shape");
  }
  const translated = json[0]
    .map((segment) => (Array.isArray(segment) && typeof segment[0] === "string" ? segment[0] : ""))
    .join("")
    .trim();
  if (!translated) {
    throw new Error("google_gtx_empty");
  }
  return { translatedText: translated, provider: "google_gtx" };
}

async function translateViaMyMemory(text) {
  const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(text)}&langpair=en|bn`;
  const res = await fetchWithTimeout(url);
  if (!res.ok) {
    throw new Error(`mymemory_${res.status}`);
  }
  const json = await res.json();
  const translated = String(json?.responseData?.translatedText || "").trim();
  if (!translated) {
    throw new Error("mymemory_empty");
  }
  return { translatedText: translated, provider: "mymemory" };
}

export async function POST(req) {
  const { error } = await requireStudent(req, { limit: 60 });
  if (error) return error;

  try {
    const body = await readJsonBody(req);
    const rawText = typeof body?.text === "string" ? body.text : "";
    const text = rawText.replace(/\r\n/g, "\n").trim();

    if (!text) {
      return fail(400, "INVALID_TEXT", "Please provide a message to translate.");
    }
    if (text.length > MAX_TEXT_LENGTH) {
      return fail(400, "TEXT_TOO_LONG", `Message must be ${MAX_TEXT_LENGTH} characters or fewer.`);
    }

    // If the message is already predominantly Bangla without Latin words, short-circuit cleanly.
    if (BANGLA_CHAR_RE.test(text) && !LATIN_CHAR_RE.test(text)) {
      return ok({
        translatedText: text,
        sourceText: text,
        targetLang: "bn",
        alreadyBangla: true,
        provider: "none",
      });
    }

    const cacheKey = text.toLowerCase();
    const cached = readCache(cacheKey);
    if (cached) {
      return ok({
        translatedText: cached.translatedText,
        sourceText: text,
        targetLang: "bn",
        alreadyBangla: false,
        provider: cached.provider,
        cached: true,
      });
    }

    let result = null;
    try {
      result = await translateViaGoogleGtx(text);
    } catch {
      result = await translateViaMyMemory(text);
    }

    writeCache(cacheKey, result);

    return ok({
      translatedText: result.translatedText,
      sourceText: text,
      targetLang: "bn",
      alreadyBangla: false,
      provider: result.provider,
    });
  } catch (err) {
    return handleRouteError(
      "POST /api/chat/translate ERROR:",
      err,
      "Could not translate this message right now. Please try again."
    );
  }
}
