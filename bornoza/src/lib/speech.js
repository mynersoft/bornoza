import { apiRequest } from "./apiClient.js";

const SERVER_TTS_CACHE = new Map();
let activeAudioEl = null;

export function isTtsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking() {
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
  if (activeAudioEl) {
    try {
      activeAudioEl.pause();
      activeAudioEl.currentTime = 0;
    } catch {
      // ignore
    }
    activeAudioEl = null;
  }
}

async function playServerTtsFallback(cleanText, options = {}) {
  const requestedLang = options.lang === "en-BD" ? "en-IN" : options.lang || "en-US";
  const rate = Math.min(2.0, Math.max(0.5, options.rate ?? 0.95));
  const cacheKey = `${requestedLang}|${rate.toFixed(2)}|${cleanText}`;

  try {
    let audioUrl = SERVER_TTS_CACHE.get(cacheKey);
    if (!audioUrl) {
      const res = await apiRequest("/api/tts", {
        method: "POST",
        body: {
          text: cleanText.slice(0, 1800),
          languageCode: requestedLang,
          speakingRate: rate,
        },
      });
      audioUrl = res?.audioUrl || "";
      if (audioUrl) {
        if (SERVER_TTS_CACHE.size >= 60) {
          const oldest = SERVER_TTS_CACHE.keys().next().value;
          if (oldest) SERVER_TTS_CACHE.delete(oldest);
        }
        SERVER_TTS_CACHE.set(cacheKey, audioUrl);
      }
    }
    if (!audioUrl || typeof Audio === "undefined") {
      options.onError?.();
      return;
    }
    const audio = new Audio(audioUrl);
    activeAudioEl = audio;
    audio.onplay = () => options.onStart?.();
    audio.onended = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      options.onEnd?.();
    };
    audio.onerror = () => {
      if (activeAudioEl === audio) activeAudioEl = null;
      options.onError?.();
    };
    await audio.play();
  } catch {
    options.onError?.();
  }
}

export function speakText(text, options = {}) {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    options.onError?.();
    return;
  }
  stopSpeaking();

  const voices = isTtsSupported() ? window.speechSynthesis.getVoices() : [];
  const requestedLang = options.lang || "en-US";
  const preferredVoice =
    voices.find((v) => v.lang.toLowerCase() === requestedLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en-")) ||
    null;

  if (!isTtsSupported() || (voices.length > 0 && !preferredVoice && options.preferNeural)) {
    if (options.allowServerFallback !== false) {
      void playServerTtsFallback(cleanText, options);
      return;
    }
    options.onError?.();
    return;
  }

  const utterance = new SpeechSynthesisUtterance(cleanText);
  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }
  utterance.lang = requestedLang === "en-BD" ? "en-IN" : requestedLang;
  utterance.rate = Math.min(2.0, Math.max(0.5, options.rate ?? 0.95));

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => {
    if (options.allowServerFallback !== false) {
      void playServerTtsFallback(cleanText, options);
    } else {
      options.onError?.();
    }
  };

  window.speechSynthesis.speak(utterance);
}

function getRecognitionCtor() {
  if (typeof window === "undefined") return null;
  return window.SpeechRecognition || window.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported() {
  return getRecognitionCtor() !== null;
}

export function createSpeechRecognizer(options) {
  const Ctor = getRecognitionCtor();
  if (!Ctor) return null;

  const rec = new Ctor();
  rec.lang = options.lang === "en-BD" ? "en-IN" : options.lang || "en-US";
  rec.continuous = options.continuous ?? false;
  rec.interimResults = options.interimResults ?? true;
  rec.maxAlternatives = 1;

  rec.onresult = (event) => {
    let combined = "";
    let hasFinal = false;
    for (let i = 0; i < event.results.length; i++) {
      const result = event.results[i];
      combined += (combined ? " " : "") + (result[0]?.transcript || "");
      if (result.isFinal) hasFinal = true;
    }
    options.onTranscript(combined.trim(), hasFinal);
  };

  rec.onerror = (event) => {
    options.onError?.(event.error || "speech_error");
  };

  rec.onend = () => {
    options.onEnd?.();
  };

  return rec;
}

export function compareSpokenToExpected(expectedText, spokenText) {
  const normalize = (w) =>
    w
      .toLowerCase()
      .replace(/[^a-z0-9']/g, "")
      .replace(/^'+|'+$/g, "");

  const expectedRaw = String(expectedText || "").trim().split(/\s+/).filter(Boolean);
  const spokenNorm = String(spokenText || "")
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);

  const spokenCounts = new Map();
  for (const w of spokenNorm) {
    spokenCounts.set(w, (spokenCounts.get(w) || 0) + 1);
  }

  let matchedCount = 0;
  const missingWords = [];
  const expectedTokens = expectedRaw.map((raw) => {
    const norm = normalize(raw);
    if (!norm) return { text: raw, status: "matched" };
    const count = spokenCounts.get(norm) || 0;
    if (count > 0) {
      spokenCounts.set(norm, count - 1);
      matchedCount += 1;
      return { text: raw, status: "matched" };
    }
    missingWords.push(raw);
    return { text: raw, status: "missing" };
  });

  const extraWords = [];
  spokenCounts.forEach((remaining, word) => {
    for (let i = 0; i < remaining; i++) extraWords.push(word);
  });

  const totalExpected = Math.max(1, expectedRaw.length);
  const matchPercent = Math.round((matchedCount / totalExpected) * 100);

  return {
    matchPercent,
    matchedCount,
    missingWords,
    extraWords,
    mismatchedCount: 0,
    expectedTokens,
  };
}
