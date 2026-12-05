export function isTtsSupported() {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking() {
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(text, options = {}) {
  if (!isTtsSupported() || !String(text || "").trim()) {
    options.onError?.();
    return;
  }
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(String(text).trim());
  const requestedLang = options.lang || "en-US";
  const voices = window.speechSynthesis.getVoices();
  const preferredVoice =
    voices.find((v) => v.lang.toLowerCase() === requestedLang.toLowerCase()) ||
    voices.find((v) => v.lang.toLowerCase().startsWith("en-")) ||
    null;

  if (preferredVoice) {
    utterance.voice = preferredVoice;
  }
  utterance.lang = requestedLang === "en-BD" ? "en-IN" : requestedLang;
  utterance.rate = Math.min(2.0, Math.max(0.5, options.rate ?? 0.95));

  utterance.onstart = () => options.onStart?.();
  utterance.onend = () => options.onEnd?.();
  utterance.onerror = () => options.onError?.();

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
