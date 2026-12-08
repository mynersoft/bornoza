// Web Speech API helpers for Pronunciation (TTS) and Voice Recognition (STT)

export function isTtsSupported(): boolean {
  return typeof window !== "undefined" && "speechSynthesis" in window;
}

export function stopSpeaking(): void {
  if (isTtsSupported()) {
    window.speechSynthesis.cancel();
  }
}

export function speakText(
  text: string,
  options: {
    lang?: string;
    rate?: number;
    onStart?: () => void;
    onEnd?: () => void;
    onError?: () => void;
  } = {}
): void {
  if (!isTtsSupported() || !text.trim()) {
    options.onError?.();
    return;
  }
  window.speechSynthesis.cancel();

  const utterance = new SpeechSynthesisUtterance(text.trim());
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

interface SpeechRecognitionCtor {
  new (): SpeechRecognitionInstance;
}

export interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionResultEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

interface SpeechRecognitionResultEvent {
  results: {
    length: number;
    [index: number]: {
      isFinal: boolean;
      0: { transcript: string };
    };
  };
}

function getRecognitionCtor(): SpeechRecognitionCtor | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as {
    SpeechRecognition?: SpeechRecognitionCtor;
    webkitSpeechRecognition?: SpeechRecognitionCtor;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getRecognitionCtor() !== null;
}

export function createSpeechRecognizer(options: {
  lang?: string;
  continuous?: boolean;
  interimResults?: boolean;
  onTranscript: (text: string, isFinal: boolean) => void;
  onError?: (reason: string) => void;
  onEnd?: () => void;
}): SpeechRecognitionInstance | null {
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

export interface WordComparisonToken {
  text: string;
  status: "matched" | "missing" | "extra" | "mismatched";
}

export function compareSpokenToExpected(
  expectedText: string,
  spokenText: string
): {
  matchPercent: number;
  matchedCount: number;
  missingWords: string[];
  extraWords: string[];
  mismatchedCount: number;
  expectedTokens: WordComparisonToken[];
} {
  const normalize = (w: string) =>
    w
      .toLowerCase()
      .replace(/[^a-z0-9']/g, "")
      .replace(/^'+|'+$/g, "");

  const expectedRaw = expectedText.trim().split(/\s+/).filter(Boolean);
  const spokenNorm = spokenText
    .trim()
    .split(/\s+/)
    .map(normalize)
    .filter(Boolean);

  const spokenCounts = new Map<string, number>();
  for (const w of spokenNorm) {
    spokenCounts.set(w, (spokenCounts.get(w) || 0) + 1);
  }

  let matchedCount = 0;
  const missingWords: string[] = [];
  const expectedTokens: WordComparisonToken[] = expectedRaw.map((raw) => {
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

  const extraWords: string[] = [];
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
