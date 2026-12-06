"use client";

import React, { useEffect, useRef, useState } from "react";
import { Info, Mic, Send, Square, Volume2 } from "lucide-react";
import { apiRequest } from "@/lib/apiClient";
import { createSpeechRecognizer, isSpeechRecognitionSupported, speakText } from "@/lib/speech";
import {
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
} from "./VocabUi";

function ScoreBarRow({ label, score }) {
  const safeScore = Math.max(0, Math.min(100, score));
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between text-xs">
        <span className="text-[#6B7280] dark:text-[#A7BDB0]">{label}</span>
        <span className="font-bold text-[#0E6B3B] dark:text-[#52B788]">{safeScore}/100</span>
      </div>
      <div className="h-1.5 w-full overflow-hidden rounded-[3px] bg-[#E5E7EB] dark:bg-[#263B2E]">
        <div
          className="h-full rounded-[3px] bg-[#0E6B3B] transition-all dark:bg-[#52B788]"
          style={{ width: `${safeScore}%` }}
        />
      </div>
    </div>
  );
}

export function VocabSpeakingPanel({
  targetWords,
  onBack,
  onRetryLoadWords,
  onSessionSaved,
}) {
  const [sessions, setSessions] = useState([]);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [banner, setBanner] = useState(null);

  const [loadFailed, setLoadFailed] = useState(false);

  const recognizerRef = useRef(null);
  const speechSupported = isSpeechRecognitionSupported();

  const loadSessions = async () => {
    setLoading(true);
    setLoadFailed(false);
    try {
      const res = await apiRequest("/api/vocabulary/speaking?limit=15");
      setAiConfigured(res.aiConfigured !== false);
      setSessions(res.sessions || []);
    } catch (err) {
      setLoadFailed(true);
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load speaking practice sessions.",
      });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSessions();
    return () => {
      recognizerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!listening) return undefined;
    const timer = window.setInterval(() => {
      setDurationSec((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [listening]);

  const toggleMic = () => {
    if (listening && recognizerRef.current) {
      recognizerRef.current.stop();
      setListening(false);
      return;
    }
    if (!speechSupported) {
      setBanner({
        tone: "info",
        text: "Voice mic is supported in Chrome & Edge. You can still type your English sentences below.",
      });
      return;
    }
    setBanner(null);
    const baseText = transcript.trim();
    const rec = createSpeechRecognizer({
      lang: "en-US",
      continuous: true,
      interimResults: true,
      onTranscript: (spoken) => {
        setTranscript(baseText ? `${baseText} ${spoken}` : spoken);
      },
      onError: (errCode) => {
        setListening(false);
        const msg =
          errCode === "not-allowed" || errCode === "service-not-allowed"
            ? "Microphone permission was denied. Please allow mic access or type below."
            : errCode === "no-speech"
              ? "No speech detected. Please speak clearly and try again."
              : errCode === "audio-capture"
                ? "No microphone detected on this device."
                : "Speech recognition failed. You can type your sentences below.";
        setBanner({ tone: "error", text: msg });
      },
      onEnd: () => setListening(false),
    });
    if (rec) {
      recognizerRef.current = rec;
      setListening(true);
      rec.start();
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (transcript.trim().length < 3 || submitting || !aiConfigured) return;
    if (listening && recognizerRef.current) {
      recognizerRef.current.stop();
      setListening(false);
    }
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await apiRequest("/api/vocabulary/speaking", {
        method: "POST",
        body: {
          transcript: transcript.trim(),
          duration: Math.max(10, durationSec || Math.round(transcript.trim().split(/\s+/).length * 2)),
          vocabularyIds: targetWords.map((w) => w.id),
        },
      });
      if (res.session) {
        setSessions((prev) => [res.session, ...prev]);
        setTranscript("");
        setDurationSec(0);
        setBanner({
          tone: "success",
          text: `Speaking evaluated and saved! Grammar ${res.session.grammarScore}% · Vocab ${res.session.vocabularyScore}% · Fluency ${res.session.fluencyScore}%`,
        });
        onSessionSaved?.();
      }
    } catch (err) {
      if (err?.code === "AI_NOT_CONFIGURED" || err?.code === "AI_DISABLED" || err?.code === "AI_FEATURE_DISABLED") {
        setAiConfigured(false);
      }
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not evaluate speaking.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-3.5 pb-4">
      <VocabTopBar
        title="Speaking Practice"
        subtitle="Use today's words in speech"
        onBack={onBack}
      />

      {loading ? (
        <VocabLoadingSkeleton lines={3} />
      ) : (
        <div className="space-y-3.5">
          {!aiConfigured && (
            <div className="flex items-center gap-2.5 rounded-[16px] border border-[#D97706]/45 bg-[#FEF3C7] p-3.5 text-xs text-[#111827] dark:border-[#F3B44B]/45 dark:bg-[#3E2B0D] dark:text-[#F0F7F2]">
              <Info className="h-5 w-5 shrink-0 text-[#D97706] dark:text-[#F3B44B]" />
              <span>
                AI feedback is currently not configured on the server. Record or transcribe your
                practice below; scoring requires server AI configuration.
              </span>
            </div>
          )}

          {banner && (
            <div className="space-y-2">
              <VocabFeedbackBanner
                message={banner.text}
                isError={banner.tone === "error"}
                onDismiss={() => setBanner(null)}
              />
              {loadFailed && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={loadSessions}
                    className="rounded-[12px] border border-[#0E6B3B] px-3.5 py-1.5 text-xs font-bold text-[#0E6B3B] hover:bg-[#D1FAE5]/40 dark:border-[#52B788] dark:text-[#52B788]"
                  >
                    Retry Loading Sessions
                  </button>
                </div>
              )}
            </div>
          )}

          <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
            <p className="text-xs font-bold text-[#0E6B3B] dark:text-[#52B788]">
              Challenge Prompt
            </p>
            <p className="text-sm text-[#111827] dark:text-[#F0F7F2]">
              Speak 2–3 English sentences about your day using at least two of today's words:
            </p>

            {targetWords.length === 0 ? (
              onRetryLoadWords ? (
                <button
                  type="button"
                  onClick={onRetryLoadWords}
                  className="rounded-[12px] border border-[#E5E7EB] px-4 py-2 text-xs font-semibold text-[#0E6B3B] dark:border-[#263B2E] dark:text-[#52B788]"
                >
                  Load Today's Words
                </button>
              ) : null
            ) : (
              <div className="flex flex-wrap gap-2">
                {targetWords.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => speakText(w.word)}
                    className="inline-flex items-center gap-1.5 rounded-[10px] border border-[#E5E7EB] bg-[#F8FAF9] px-3 py-1.5 text-xs font-medium text-[#111827] transition hover:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#0D1510] dark:text-[#F0F7F2]"
                  >
                    <Volume2 className="h-3.5 w-3.5 text-[#0E6B3B] dark:text-[#52B788]" />
                    <span>
                      {w.word} ({w.meaning})
                    </span>
                  </button>
                ))}
              </div>
            )}

            {!speechSupported ? (
              <p className="text-xs text-[#D97706] dark:text-[#F3B44B]">
                On-device speech recognition is unavailable in this browser. Please type your spoken
                sentences below.
              </p>
            ) : (
              <button
                type="button"
                onClick={toggleMic}
                className={`inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] text-sm font-bold text-white transition ${
                  listening
                    ? "bg-[#DC2626] dark:bg-[#FCA5A5] dark:text-[#072214]"
                    : "bg-[#0E6B3B] hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
                }`}
              >
                {listening ? (
                  <>
                    <Square className="h-4 w-4 fill-current" />
                    <span>Stop Recording ({durationSec}s)</span>
                  </>
                ) : (
                  <>
                    <Mic className="h-5 w-5" />
                    <span>Start Speaking</span>
                  </>
                )}
              </button>
            )}
          </div>

          <form onSubmit={handleSubmit} className="space-y-2.5">
            <textarea
              rows={3}
              value={transcript}
              onChange={(e) => setTranscript(e.target.value)}
              placeholder="Your Transcript"
              className="w-full rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 text-sm text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2] dark:focus:border-[#52B788]"
            />
            <button
              type="submit"
              disabled={submitting || transcript.trim().length < 3 || !aiConfigured}
              className="inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#D97706] text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-50 dark:bg-[#F3B44B] dark:text-[#072214]"
            >
              <Send className="h-[18px] w-[18px]" />
              <span>
                {submitting
                  ? "Evaluating..."
                  : aiConfigured
                    ? "Evaluate Speaking"
                    : "AI Feedback Not Configured"}
              </span>
            </button>
          </form>

          {sessions.length > 0 && (
            <div className="space-y-2.5 pt-1">
              <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Recent Speaking Sessions
              </h2>
              {sessions.map((s) => (
                <div
                  key={s.id}
                  className="space-y-2 rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]"
                >
                  <p className="text-sm font-semibold text-[#111827] dark:text-[#F0F7F2]">
                    "{s.transcript}"
                  </p>
                  <ScoreBarRow label="Grammar" score={s.grammarScore} />
                  <ScoreBarRow label="Vocabulary" score={s.vocabularyScore} />
                  <ScoreBarRow label="Fluency" score={s.fluencyScore} />
                  {s.feedback && (
                    <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">{s.feedback}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
