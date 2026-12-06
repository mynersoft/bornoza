"use client";

import React, { useEffect, useRef, useState } from "react";
import {
  Bot,
  CheckCircle2,
  Mic,
  MicOff,
  RotateCcw,
  Send,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { StatusBanner } from "@/components/common/UiPrimitives";
import { apiRequest } from "@/lib/apiClient";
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

export function SpeakingPage() {
  const [level, setLevel] = useState("beginner");
  const [topic, setTopic] = useState(TOPICS[0]);
  const [autoSpeak, setAutoSpeak] = useState(true);
  const [input, setInput] = useState("");
  const [sending, setSending] = useState(false);
  const [listening, setListening] = useState(false);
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

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, sending]);

  useEffect(() => {
    return () => {
      recognizerRef.current?.abort();
      stopSpeaking();
    };
  }, []);

  const handleSend = async (customText, { isRetry = false } = {}) => {
    const text = (customText ?? input).trim();
    if (!text || sending) return;

    const hadError = Boolean(error);
    setError(null);
    setNotice(null);
    setFailedMessage(null);
    if (!customText && !isRetry) setInput("");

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
      const historyPayload = nextHistory
        .filter((m) => m.id !== "welcome")
        .slice(-10)
        .map((m) => ({ role: m.role, content: m.content }));

      const res = await apiRequest("/api/v1/ai/speaking/turn", {
        method: "POST",
        body: {
          message: text,
          level,
          topic,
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
      if (hadError || isRetry) {
        setNotice("AI Speaking Partner responded!");
      }

      if (autoSpeak && res.reply) {
        speakText(res.reply);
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
    stopSpeaking();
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

  return (
    <div className="flex h-[calc(100vh-11rem)] flex-col gap-4 lg:h-[calc(100vh-7.5rem)]">
      {/* Header & Topic/Level Controls */}
      <div className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md">
              <Bot className="h-6 w-6" />
            </div>
            <div>
              <h1 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                AI Speaking Partner
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Real-time English conversation with Bangla grammar coaching
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                if (autoSpeak) stopSpeaking();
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
              onClick={resetSession}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 px-3 py-1.5 text-xs font-bold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              New Topic
            </button>
          </div>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
            {LEVELS.map((l) => (
              <button
                key={l.id}
                type="button"
                onClick={() => setLevel(l.id)}
                className={`rounded-lg px-2.5 py-1 text-xs font-bold transition ${
                  level === l.id
                    ? "bg-white text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white"
                    : "text-slate-500"
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <div className="flex flex-1 gap-1.5 overflow-x-auto pb-0.5">
            {TOPICS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setTopic(t)}
                className={`shrink-0 rounded-full px-3 py-1 text-xs font-semibold transition ${
                  topic === t
                    ? "bg-orange-500 text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </div>
      </div>

      {error && (
        <div className="space-y-2">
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
                className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-rose-700 disabled:opacity-50"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Retry Last Message
              </button>
            </div>
          )}
        </div>
      )}
      {!error && notice && (
        <StatusBanner tone="success" message={notice} onDismiss={() => setNotice(null)} />
      )}

      {/* Chat Messages Area */}
      <div className="flex-1 space-y-4 overflow-y-auto rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31] sm:p-6">
        {messages.map((m) => (
          <div
            key={m.id}
            className={`flex flex-col ${m.role === "user" ? "items-end" : "items-start"}`}
          >
            {m.correction && (m.correction.corrected || m.correction.explanationBn) && (
              <div className="mb-2 max-w-xl rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 text-xs dark:border-amber-900/50 dark:bg-amber-950/30">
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
              </div>
            )}

            <div
              className={`group relative max-w-xl rounded-2xl px-4 py-3 text-sm leading-relaxed ${
                m.role === "user"
                  ? "rounded-br-sm bg-[#0E6B3B] text-white"
                  : "rounded-bl-sm bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100"
              }`}
            >
              <p>{m.content}</p>
              {m.role === "assistant" && (
                <button
                  type="button"
                  onClick={() => speakText(m.content)}
                  className="mt-2 inline-flex items-center gap-1 text-[11px] font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                >
                  <Volume2 className="h-3.5 w-3.5" /> Listen
                </button>
              )}
            </div>
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-400">
            <span className="h-2 w-2 animate-bounce rounded-full bg-emerald-500" />
            AI Tutor is thinking...
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Input Bar */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          handleSend();
        }}
        className="flex items-center gap-2 rounded-3xl border border-slate-200 bg-white p-2 shadow-sm dark:border-slate-800 dark:bg-[#131C31]"
      >
        <button
          type="button"
          onClick={toggleMic}
          className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white transition ${
            listening
              ? "animate-pulse bg-rose-600 hover:bg-rose-700"
              : "bg-orange-500 hover:bg-orange-600"
          }`}
          aria-label={listening ? "Stop voice input" : "Start voice input"}
        >
          {listening ? <MicOff className="h-5 w-5" /> : <Mic className="h-5 w-5" />}
        </button>

        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder={listening ? "Listening..." : `Say or type in English about ${topic}...`}
          className="flex-1 bg-transparent px-2 text-sm outline-none dark:text-white"
        />

        <button
          type="submit"
          disabled={!input.trim() || sending}
          className="flex h-11 items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-40"
        >
          <Send className="h-4 w-4" />
          <span className="hidden sm:inline">Send</span>
        </button>
      </form>
    </div>
  );
}
