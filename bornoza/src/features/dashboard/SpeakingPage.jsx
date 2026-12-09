"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  AudioLines,
  Bot,
  CheckCircle2,
  Eye,
  History,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Square,
  Target,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { findUsedTargetWords } from "@/lib/fourStrandsUtils";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
} from "@/lib/speech";

const TOPICS = [
  "Daily Conversation",
  "Job Interview",
  "Travel & Airport",
  "Office Meeting",
  "Restaurant & Ordering",
  "Shopping",
  "Academic Study",
];

const LEVELS = [
  { id: "beginner", label: "Beginner" },
  { id: "intermediate", label: "Intermediate" },
  { id: "advanced", label: "Advanced" },
];

const WAVE_BARS = [
  { heightClass: "h-2.5", delay: "0ms" },
  { heightClass: "h-4", delay: "110ms" },
  { heightClass: "h-6", delay: "220ms" },
  { heightClass: "h-3.5", delay: "330ms" },
  { heightClass: "h-5", delay: "160ms" },
  { heightClass: "h-3", delay: "260ms" },
];

export function SpeakingPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [level, setLevel] = useState("beginner");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [targetWords, setTargetWords] = useState([]);
  const [targetPattern, setTargetPattern] = useState("");
  const [mistakesOpen, setMistakesOpen] = useState(false);
  const [revealedMistakes, setRevealedMistakes] = useState({});
  const [reviewingMistakeId, setReviewingMistakeId] = useState(null);

  const [autoSpeak, setAutoSpeak] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
  const [aiSpeaking, setAiSpeaking] = useState(false);
  const [error, setError] = useState(null);
  const [notice, setNotice] = useState(null);
  const [failedMessage, setFailedMessage] = useState(null);

  const [messages, setMessages] = useState([
    {
      id: "welcome",
      role: "assistant",
      content:
        "Hello! I am your AI English Speaking Partner. Pick a topic and say or type anything in English — I will reply naturally and gently correct your grammar with Bangla explanations.",
    },
  ]);

  const recognizerRef = useRef(null);
  const bottomRef = useRef(null);
  const levelInitializedRef = useRef(false);

  const { data: placementData } = useQuery({
    queryKey: queryKeys.studentPlacement(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/placement", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const mistakesQuery = useQuery({
    queryKey: queryKeys.speakingMistakes(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/mistakes?limit=15", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (placementData?.learningLevel && !levelInitializedRef.current) {
      levelInitializedRef.current = true;
      if (LEVELS.some((l) => l.id === placementData.learningLevel)) {
        setLevel(placementData.learningLevel);
      }
    }
  }, [placementData]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const params = new URLSearchParams(window.location.search);
    const paramTopic = params.get("topic");
    const paramWords = params.get("words");
    const paramPattern = params.get("pattern");
    if (paramTopic && TOPICS.includes(paramTopic)) {
      setTopic(paramTopic);
    }
    if (paramWords) {
      const list = paramWords
        .split(",")
        .map((w) => w.trim())
        .filter(Boolean)
        .slice(0, 8);
      if (list.length > 0) setTargetWords(list);
    }
    if (paramPattern) {
      setTargetPattern(paramPattern.trim().slice(0, 160));
    }
  }, []);

  const usedTargetWords = useMemo(() => {
    if (targetWords.length === 0) return [];
    const combinedUserSpeech = messages
      .filter((m) => m.role === "user" && !m.failed)
      .map((m) => m.content)
      .join(" ");
    return findUsedTargetWords(combinedUserSpeech, targetWords);
  }, [messages, targetWords]);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      recognizerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const playVoice = (text, rate = 0.95) => {
    if (!text) return;
    speakText(text, {
      rate,
      onStart: () => setAiSpeaking(true),
      onEnd: () => setAiSpeaking(false),
      onError: () => setAiSpeaking(false),
    });
  };

  const stopVoice = () => {
    stopSpeaking();
    setAiSpeaking(false);
  };

  const handleSend = async (customText, { isRetry = false } = {}) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;

    const hadError = Boolean(error);
    setError(null);
    setNotice(null);
    setFailedMessage(null);
    stopVoice();
    if (!customText && !isRetry) setInput("");

    let priorMessages = messages;
    if (isRetry) {
      let failedIdx = -1;
      for (let i = messages.length - 1; i >= 0; i -= 1) {
        if (messages[i].failed && messages[i].role === "user") {
          failedIdx = i;
          break;
        }
      }
      priorMessages = failedIdx >= 0 ? messages.slice(0, failedIdx) : messages;
    }

    const historyPayload = priorMessages
      .filter((m) => m.id !== "welcome" && !m.failed)
      .slice(-10)
      .map((m) => ({ role: m.role, content: m.content }));

    let nextHistory;
    if (isRetry) {
      nextHistory = messages.map((m) => (m.failed ? { ...m, failed: false } : m));
    } else {
      const userTurn = {
        id: `u_${Date.now()}`,
        role: "user",
        content: text,
      };
      nextHistory = [...messages, userTurn];
    }
    setMessages(nextHistory);
    setSending(true);

    try {
      const res = await apiRequest("/api/v1/ai/speaking/turn", {
        method: "POST",
        body: {
          message: text,
          level,
          topic,
          targetWords,
          targetPattern,
          history: historyPayload,
        },
      });

      const assistantTurn = {
        id: `a_${Date.now()}`,
        role: "assistant",
        content: res.reply,
        correction: res.correction,
      };
      setMessages((prev) => [...prev, assistantTurn]);
      if (res.correction?.hasMistake) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.speakingMistakes(uid) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) });
      }
      if (hadError || isRetry) {
        setNotice("AI Speaking Partner responded!");
      }

      if (autoSpeak && res.reply) {
        playVoice(res.reply);
      }

      apiRequest("/api/v1/student/activity", {
        method: "POST",
        body: { type: "speaking", durationSeconds: 45 },
      }).catch(() => {});
    } catch (err) {
      setFailedMessage(text);
      setMessages((prev) =>
        prev.map((m, idx) =>
          idx === prev.length - 1 && m.role === "user" ? { ...m, failed: true } : m
        )
      );
      setError(err instanceof Error ? err.message : "Could not reach AI Speaking Partner.");
    } finally {
      setSending(false);
    }
  };

  const cancelListening = () => {
    recognizerRef.current?.abort();
    setListening(false);
  };

  const toggleMic = () => {
    if (listening && recognizerRef.current) {
      recognizerRef.current.stop();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setError("Speech recognition requires Chrome or Edge browser.");
      return;
    }

    stopVoice();
    setError(null);
    const rec = createSpeechRecognizer({
      lang: "en-US",
      interimResults: true,
      onTranscript: (text, isFinal) => {
        setInput(text);
        if (isFinal && text.trim()) {
          setListening(false);
          handleSend(text);
        }
      },
      onError: (errCode) => {
        setListening(false);
        const msg =
          errCode === "not-allowed" || errCode === "service-not-allowed"
            ? "Microphone permission was denied. Please allow mic access or type below."
            : errCode === "no-speech"
              ? "No speech detected. Try speaking clearly closer to the mic."
              : errCode === "audio-capture"
                ? "No microphone was found on this device."
                : "Voice recognition failed. Please try again or type your sentence.";
        setError(msg);
      },
      onEnd: () => setListening(false),
    });
    if (rec) {
      recognizerRef.current = rec;
      setListening(true);
      rec.start();
    }
  };

  const resetSession = () => {
    cancelListening();
    stopVoice();
    setError(null);
    setFailedMessage(null);
    setNotice(`Started a fresh "${topic}" (${level}) practice session.`);
    setMessages([
      {
        id: "welcome",
        role: "assistant",
        content: `New session started for "${topic}" (${level}). Go ahead and say your first sentence!`,
      },
    ]);
  };

  const quickStarters = [
    "Hello! Let's practice",
    `Ask me a question about ${topic}`,
    "Help me speak fluently",
  ];

  const isWaveActive = listening || aiSpeaking || sending;
  const statusLabel = listening
    ? "Listening to you..."
    : sending
      ? "AI Teacher thinking..."
      : aiSpeaking
        ? "AI Teacher speaking"
        : "Voice Partner Ready";

  const statusToneClass = listening
    ? "border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-300"
    : sending
      ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/50 dark:text-amber-300"
      : aiSpeaking
        ? "border-emerald-200 bg-emerald-50 text-[#0E6B3B] dark:border-emerald-900/60 dark:bg-emerald-950/50 dark:text-emerald-300"
        : "border-slate-200 bg-slate-50 text-slate-600 dark:border-slate-700 dark:bg-slate-800/80 dark:text-slate-300";

  return (
    <div className="flex min-h-[calc(100dvh-10.5rem)] flex-col gap-3 overflow-x-hidden lg:h-[calc(100dvh-7.5rem)]">
      {/* Voice Studio Stage Header */}
      <div className="shrink-0 rounded-3xl border border-slate-200/90 bg-gradient-to-br from-orange-50/90 via-white to-emerald-50/70 p-4 shadow-xs dark:border-slate-800 dark:from-[#172136] dark:via-[#131C31] dark:to-[#0F2421]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex min-w-0 items-center gap-3">
            <div className="relative flex h-12 w-12 shrink-0 items-center justify-center">
              <span
                className={`absolute inset-0 rounded-2xl transition ${
                  listening
                    ? "animate-ping bg-rose-500/35"
                    : aiSpeaking
                      ? "animate-pulse bg-emerald-500/35"
                      : sending
                        ? "animate-pulse bg-amber-500/30"
                        : "bg-orange-500/15"
                }`}
              />
              <div
                className={`relative flex h-11 w-11 items-center justify-center rounded-2xl text-white shadow-md transition ${
                  listening
                    ? "bg-gradient-to-br from-rose-500 to-orange-500"
                    : aiSpeaking
                      ? "bg-gradient-to-br from-emerald-500 to-teal-600"
                      : "bg-gradient-to-br from-orange-500 to-amber-500"
                }`}
              >
                {isWaveActive ? (
                  <AudioLines className="h-5 w-5" />
                ) : (
                  <Bot className="h-5 w-5" />
                )}
              </div>
            </div>

            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-base font-extrabold text-slate-900 dark:text-white sm:text-lg">
                  AI Speaking Studio
                </h1>
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${statusToneClass}`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      listening
                        ? "animate-pulse bg-rose-500"
                        : sending
                          ? "animate-pulse bg-amber-500"
                          : aiSpeaking
                            ? "animate-pulse bg-emerald-500"
                            : "bg-emerald-500"
                    }`}
                  />
                  {statusLabel}
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs text-slate-500 dark:text-slate-400">
                Real-time English voice practice with Bangla grammar tips
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="hidden items-end gap-1 rounded-full bg-slate-100/90 px-2.5 py-1.5 dark:bg-slate-800/80 sm:flex">
              {WAVE_BARS.map((bar, idx) => (
                <span
                  key={idx}
                  style={{ animationDelay: bar.delay }}
                  className={`w-1 rounded-full transition-all ${
                    isWaveActive
                      ? `${bar.heightClass} animate-pulse ${
                          listening
                            ? "bg-rose-500"
                            : aiSpeaking
                              ? "bg-emerald-500"
                              : "bg-amber-500"
                        }`
                      : "h-2 bg-slate-300 dark:bg-slate-600"
                  }`}
                />
              ))}
            </div>

            {aiSpeaking && (
              <button
                type="button"
                onClick={stopVoice}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-600 px-3 py-1.5 text-xs font-bold text-white shadow-xs transition hover:bg-rose-700"
              >
                <Square className="h-3 w-3 fill-current" />
                Stop Voice
              </button>
            )}

            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopVoice();
                setAutoSpeak((v) => !v);
              }}
              className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                autoSpeak
                  ? "bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
              }`}
            >
              {autoSpeak ? <Volume2 className="h-3.5 w-3.5" /> : <VolumeX className="h-3.5 w-3.5" />}
              Auto-Voice
            </button>

            <button
              type="button"
              onClick={() => setMistakesOpen((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-bold transition ${
                mistakesOpen
                  ? "border-amber-400 bg-amber-100 text-amber-900 dark:border-amber-700 dark:bg-amber-950/60 dark:text-amber-200"
                  : "border-slate-200 bg-white/80 text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
              }`}
            >
              <History className="h-3.5 w-3.5" />
              Mistakes ({mistakesQuery.data?.dueCount ?? 0})
            </button>

            <button
              type="button"
              onClick={resetSession}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/80 px-3 py-1.5 text-xs font-bold text-slate-600 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800/70 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Topic
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="flex w-fit shrink-0 rounded-xl bg-slate-100/90 p-1 dark:bg-slate-900">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  level === l.id
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-500 hover:text-slate-700 dark:hover:text-slate-300"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex min-w-0 flex-1 gap-1.5 overflow-x-auto pb-0.5">
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  topic === t
                    ? "bg-orange-500 text-white shadow-2xs"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="shrink-0 space-y-2">
          <StatusBanner
            tone="error"
            message={error}
            onDismiss={() => {
              setError(null);
              setFailedMessage(null);
            }}
          />
          {failedMessage && (
            <div className="flex justify-end">
              <button
                type="button"
                disabled={sending}
                onClick={() => handleSend(failedMessage, { isRetry: true })}
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white transition hover:bg-rose-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Last Message
              </button>
            </div>
          )}
        </div>
      )}
      {!error && notice && (
        <div className="shrink-0">
          <StatusBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />
        </div>
      )}

      {/* Guided Target Words & Pattern Strip */}
      {(targetWords.length > 0 || targetPattern) && (
        <div className="shrink-0 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 px-4 py-3 dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-extrabold text-[#064E3B] dark:text-emerald-300">
              <Target className="h-3.5 w-3.5" />
              Guided Output Challenge ({usedTargetWords.length}/{targetWords.length} words used)
            </span>
            {targetPattern && (
              <span className="rounded-full bg-white px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-slate-900 dark:text-indigo-300">
                Pattern: {targetPattern}
              </span>
            )}
          </div>
          {targetWords.length > 0 && (
            <div className="mt-2 flex flex-wrap gap-1.5">
              {targetWords.map((w) => {
                const isUsed = usedTargetWords.includes(w);
                return (
                  <span
                    key={w}
                    className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold transition ${
                      isUsed
                        ? "bg-[#0E6B3B] text-white"
                        : "border border-emerald-200 bg-white text-slate-700 dark:border-emerald-800 dark:bg-slate-900 dark:text-slate-200"
                    }`}
                  >
                    {isUsed && <CheckCircle2 className="h-3 w-3" />}
                    {w}
                  </span>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Mistake Review Queue Drawer */}
      {mistakesOpen && (
        <div className="shrink-0 space-y-2.5 rounded-3xl border border-amber-200 bg-amber-50/80 p-4 dark:border-amber-900/50 dark:bg-amber-950/25">
          <div className="flex items-center justify-between">
            <p className="font-display text-sm font-extrabold text-amber-950 dark:text-amber-200">
              Your AI-Caught Grammar Fixes ({mistakesQuery.data?.items?.length ?? 0})
            </p>
            <button
              type="button"
              onClick={() => setMistakesOpen(false)}
              className="text-xs font-bold text-amber-900 underline dark:text-amber-300"
            >
              Close
            </button>
          </div>

          {!mistakesQuery.data?.items?.length ? (
            <p className="rounded-2xl bg-white/80 p-3 text-xs text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
              No active speaking mistakes saved right now. Keep chatting in English!
            </p>
          ) : (
            <div className="grid max-h-64 gap-2 overflow-y-auto sm:grid-cols-2">
              {mistakesQuery.data.items.map((m) => {
                const revealed = Boolean(revealedMistakes[m.id]);
                return (
                  <div
                    key={m.id}
                    className="rounded-2xl border border-amber-200/80 bg-white p-3 text-xs dark:border-amber-900/40 dark:bg-slate-900/80"
                  >
                    <p className="font-bold text-rose-600 dark:text-rose-400">
                      Original: &ldquo;{m.original}&rdquo;
                    </p>
                    {!revealed ? (
                      <button
                        type="button"
                        onClick={() =>
                          setRevealedMistakes((prev) => ({ ...prev, [m.id]: true }))
                        }
                        className="mt-2 inline-flex items-center gap-1 rounded-lg bg-amber-100 px-2.5 py-1 font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                      >
                        <Eye className="h-3.5 w-3.5" /> Reveal Fix
                      </button>
                    ) : (
                      <div className="mt-2 space-y-1.5">
                        <p className="font-bold text-emerald-700 dark:text-emerald-300">
                          ✓ {m.corrected}
                        </p>
                        {m.explanationBn && (
                          <p className="text-slate-600 dark:text-slate-300">{m.explanationBn}</p>
                        )}
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          <button
                            type="button"
                            disabled={reviewingMistakeId === m.id}
                            onClick={async () => {
                              setReviewingMistakeId(m.id);
                              try {
                                await apiRequest("/api/v1/student/mistakes", {
                                  method: "POST",
                                  body: { mistakeId: m.id, wasCorrect: true },
                                });
                                void queryClient.invalidateQueries({ queryKey: queryKeys.speakingMistakes(uid) });
                                void queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) });
                              } finally {
                                setReviewingMistakeId(null);
                              }
                            }}
                            className="rounded-lg bg-[#0E6B3B] px-2.5 py-1 font-bold text-white disabled:opacity-50"
                          >
                            Got It
                          </button>
                          <button
                            type="button"
                            disabled={reviewingMistakeId === m.id}
                            onClick={async () => {
                              setReviewingMistakeId(m.id);
                              try {
                                await apiRequest("/api/v1/student/mistakes", {
                                  method: "POST",
                                  body: { mistakeId: m.id, wasCorrect: false },
                                });
                                void queryClient.invalidateQueries({ queryKey: queryKeys.speakingMistakes(uid) });
                              } finally {
                                setReviewingMistakeId(null);
                              }
                            }}
                            className="rounded-lg border border-amber-300 px-2.5 py-1 font-bold text-amber-900 dark:border-amber-700 dark:text-amber-200"
                          >
                            Review Again
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Open Breathable Conversation Stage */}
      <div className="min-h-[260px] flex-1 space-y-4 overflow-y-auto rounded-3xl border border-slate-200/80 bg-white/95 p-4 shadow-xs dark:border-slate-800 dark:bg-[#131C31]/95 sm:p-6">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            {m.correction && (m.correction.corrected || m.correction.explanationBn) && (
              <div className="mb-2 max-w-xl rounded-2xl border border-amber-200 bg-amber-50/95 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
                <div className="flex items-center gap-1.5 font-extrabold text-amber-800 dark:text-amber-300">
                  {m.correction.hasMistake === false ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                      Great Sentence!
                    </>
                  ) : (
                    <>
                      <Sparkles className="h-4 w-4 text-amber-600" />
                      Grammar Coach Tip
                    </>
                  )}
                </div>
                {m.correction.original && m.correction.corrected && m.correction.hasMistake !== false && (
                  <div className="mt-2 space-y-1">
                    <p className="text-rose-700 line-through dark:text-rose-300">
                      {m.correction.original}
                    </p>
                    <p className="font-bold text-emerald-700 dark:text-emerald-300">
                      ✓ {m.correction.corrected}
                    </p>
                  </div>
                )}
                {m.correction.explanationBn && (
                  <p className="mt-1.5 leading-relaxed text-slate-700 dark:text-slate-200">
                    {m.correction.explanationBn}
                  </p>
                )}
                {m.correction.corrected && (
                  <button
                    type="button"
                    onClick={() => playVoice(m.correction.corrected, 0.8)}
                    className="mt-2 inline-flex items-center gap-1 rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-bold text-emerald-700 transition hover:bg-white dark:bg-slate-900/60 dark:text-emerald-300"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Hear Corrected Sentence
                  </button>
                )}
              </div>
            )}

            <div
              className={`group relative max-w-xl rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-2xs ${
                m.role === "user"
                  ? "rounded-br-sm bg-gradient-to-br from-[#0E6B3B] to-[#0B552F] text-white"
                  : "rounded-bl-sm bg-slate-100 text-slate-800 dark:bg-slate-800/90 dark:text-slate-100"
              } ${m.failed ? "ring-2 ring-rose-500/70" : ""}`}
            >
              <p>{m.content}</p>
              {m.role === "assistant" && (
                <div className="mt-2 flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => playVoice(m.content, 0.95)}
                    className="inline-flex items-center gap-1 text-[11px] font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Listen
                  </button>
                  <button
                    type="button"
                    onClick={() => playVoice(m.content, 0.78)}
                    className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-500 hover:text-slate-700 hover:underline dark:text-slate-400 dark:hover:text-slate-200"
                  >
                    <AudioLines className="h-3.5 w-3.5" /> Slow
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}

        {messages.length <= 1 && !sending && (
          <div className="rounded-2xl border border-dashed border-orange-200/90 bg-orange-50/50 p-3.5 dark:border-orange-900/40 dark:bg-orange-950/15">
            <p className="mb-2 flex items-center gap-1.5 text-xs font-bold text-orange-700 dark:text-orange-300">
              <Sparkles className="h-3.5 w-3.5" /> Quick Conversation Starters
            </p>
            <div className="flex flex-wrap gap-2">
              {quickStarters.map((starter) => (
                <button
                  key={starter}
                  type="button"
                  onClick={() => handleSend(starter)}
                  className="rounded-full border border-orange-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition hover:border-orange-400 hover:bg-orange-50 dark:border-orange-900/50 dark:bg-slate-900/70 dark:text-slate-200 dark:hover:border-orange-500"
                >
                  {starter}
                </button>
              ))}
            </div>
          </div>
        )}

        {sending && (
          <div className="flex items-center gap-2 rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs font-semibold text-slate-500 dark:bg-slate-800/50 dark:text-slate-400">
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500 [animation-delay:120ms]" />
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500 [animation-delay:240ms]" />
            AI Tutor is thinking...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Live Listening Waveform Bar + Composer Pill */}
      <div className="shrink-0 space-y-2">
        {listening && (
          <div className="flex items-center justify-between gap-3 rounded-2xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:border-rose-900/60 dark:bg-rose-950/50 dark:text-rose-200">
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex items-end gap-0.5">
                {WAVE_BARS.slice(0, 5).map((bar, idx) => (
                  <span
                    key={idx}
                    style={{ animationDelay: bar.delay }}
                    className={`w-1 animate-pulse rounded-full bg-rose-500 ${bar.heightClass}`}
                  />
                ))}
              </div>
              <span className="truncate">Listening (English US) — speak clearly</span>
            </div>
            <button
              type="button"
              onClick={cancelListening}
              className="shrink-0 rounded-lg bg-white/80 px-2.5 py-1 text-[11px] font-bold text-rose-700 hover:bg-white dark:bg-slate-900/70 dark:text-rose-300"
            >
              Cancel
            </button>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleSend();
          }}
          className="flex w-full items-center gap-2 overflow-hidden rounded-3xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-[#131C31]"
        >
          <button
            type="button"
            onClick={toggleMic}
            className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm transition ${
              listening
                ? "animate-pulse bg-rose-600 ring-4 ring-rose-500/25 hover:bg-rose-700"
                : "bg-gradient-to-br from-orange-500 to-amber-500 hover:from-orange-600 hover:to-amber-600"
            }`}
            aria-label={listening ? "Stop voice input" : "Start voice input"}
          >
            {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
          </button>

          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={listening ? "Listening in English..." : "Tap mic to speak or type..."}
            className="min-w-0 flex-1 bg-transparent px-2 text-sm text-slate-900 outline-none placeholder:text-slate-400 dark:text-white dark:placeholder:text-slate-500"
          />

          <button
            type="submit"
            disabled={!input.trim() || sending}
            aria-label="Send message"
            className="flex h-11 shrink-0 items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-3.5 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-40 sm:px-5"
          >
            <Send className="h-4 w-4" />
            <span className="hidden sm:inline">Send</span>
          </button>
        </form>
      </div>
    </div>
  );
}
