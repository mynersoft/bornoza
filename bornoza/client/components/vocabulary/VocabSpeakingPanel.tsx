import React, { useEffect, useRef, useState } from "react";
import { CheckCircle2, Mic, MicOff, Send, Sparkles, Volume2 } from "lucide-react";
import { apiRequest } from "../../lib/apiClient";
import { createSpeechRecognizer, isSpeechRecognitionSupported, speakText } from "../../lib/speech";
import { VocabSpeakingSession, VocabWord } from "../../types/api";
import { LoadingSkeleton, StatusBanner } from "../common/UiPrimitives";

export function VocabSpeakingPanel({
  targetWords,
  onSessionSaved,
}: {
  targetWords: VocabWord[];
  onSessionSaved?: () => void;
}) {
  const [sessions, setSessions] = useState<VocabSpeakingSession[]>([]);
  const [aiConfigured, setAiConfigured] = useState(true);
  const [loading, setLoading] = useState(true);
  const [transcript, setTranscript] = useState("");
  const [listening, setListening] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [submitting, setSubmitting] = useState(false);
  const [latestResult, setLatestResult] = useState<VocabSpeakingSession | null>(null);
  const [banner, setBanner] = useState<{ tone: "error" | "info" | "success"; text: string } | null>(
    null
  );

  const recognizerRef = useRef<{ start: () => void; stop: () => void; abort: () => void } | null>(
    null
  );

  const loadSessions = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ aiConfigured: boolean; sessions: VocabSpeakingSession[] }>(
        "/api/vocabulary/speaking?limit=15"
      );
      setAiConfigured(res.aiConfigured !== false);
      setSessions(res.sessions || []);
    } catch (err) {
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
    if (!listening) return;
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
    if (!isSpeechRecognitionSupported()) {
      setBanner({
        tone: "info",
        text: "Voice mic is supported in Chrome & Edge. You can still type your English sentences below!",
      });
      return;
    }
    const baseText = transcript.trim();
    const rec = createSpeechRecognizer({
      lang: "en-US",
      continuous: true,
      interimResults: true,
      onTranscript: (spoken) => {
        setTranscript(baseText ? `${baseText} ${spoken}` : spoken);
      },
      onError: () => setListening(false),
      onEnd: () => setListening(false),
    });
    if (rec) {
      recognizerRef.current = rec;
      setListening(true);
      rec.start();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!transcript.trim() || submitting) return;
    if (listening && recognizerRef.current) {
      recognizerRef.current.stop();
      setListening(false);
    }
    setSubmitting(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ session: VocabSpeakingSession }>("/api/vocabulary/speaking", {
        method: "POST",
        body: {
          transcript: transcript.trim(),
          duration: Math.max(10, durationSec || Math.round(transcript.trim().split(/\s+/).length * 2)),
          vocabularyIds: targetWords.map((w) => w.id),
        },
      });
      if (res.session) {
        setLatestResult(res.session);
        setSessions((prev) => [res.session, ...prev]);
        setTranscript("");
        setDurationSec(0);
        setBanner({ tone: "success", text: "Speaking evaluated and saved!" });
        onSessionSaved?.();
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not evaluate speaking.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const lowerTranscript = transcript.toLowerCase();

  return (
    <div className="mx-auto max-w-3xl space-y-5">
      {!aiConfigured && (
        <StatusBanner
          tone="info"
          message="AI speaking feedback requires a configured backend AI key. Recording & typing remain ready."
        />
      )}
      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.text}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Target Words Prompt */}
      <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Speak Using Target Words
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Speak 2–3 natural English sentences incorporating today's vocabulary words.
            </p>
          </div>
          <span className="rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
            {targetWords.filter((w) => lowerTranscript.includes(w.word.toLowerCase())).length}/
            {targetWords.length} used
          </span>
        </div>

        {targetWords.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            {targetWords.map((w) => {
              const used = lowerTranscript.includes(w.word.toLowerCase());
              return (
                <button
                  key={w.id}
                  type="button"
                  onClick={() => speakText(w.word)}
                  className={`inline-flex items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold transition ${
                    used
                      ? "border-emerald-400 bg-emerald-50 text-[#0E6B3B] dark:border-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300"
                      : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                  }`}
                >
                  {used ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" /> : <Volume2 className="h-3.5 w-3.5 text-slate-400" />}
                  <span>{w.word}</span>
                  <span className="font-normal opacity-75">({w.meaning})</span>
                </button>
              );
            })}
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleMic}
              className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold text-white transition ${
                listening ? "animate-pulse bg-rose-600" : "bg-[#0E6B3B] hover:bg-[#0B552F]"
              }`}
            >
              {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
              {listening ? `Stop Mic (${durationSec}s)` : "Start Speaking"}
            </button>
            {transcript && (
              <button
                type="button"
                onClick={() => {
                  setTranscript("");
                  setDurationSec(0);
                }}
                className="text-xs font-semibold text-slate-400 hover:text-slate-700"
              >
                Clear
              </button>
            )}
          </div>

          <textarea
            rows={4}
            value={transcript}
            onChange={(e) => setTranscript(e.target.value)}
            placeholder="Tap Start Speaking or type 2-3 English sentences using the target words above..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
          />

          <button
            type="submit"
            disabled={!transcript.trim() || submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50"
          >
            <Send className="h-4 w-4" />
            {submitting ? "Evaluating with AI Coach..." : "Evaluate My Speaking"}
          </button>
        </form>
      </div>

      {/* Latest AI Feedback Result */}
      {latestResult && (
        <div className="rounded-3xl border border-emerald-200 bg-emerald-50/70 p-5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
          <div className="flex items-center gap-2 font-display text-base font-extrabold text-[#0E6B3B] dark:text-emerald-300">
            <Sparkles className="h-5 w-5" />
            AI Evaluation Results
          </div>
          <div className="mt-3 grid grid-cols-3 gap-3 text-center">
            {[
              { label: "Grammar", val: latestResult.grammarScore },
              { label: "Vocabulary", val: latestResult.vocabularyScore },
              { label: "Fluency", val: latestResult.fluencyScore },
            ].map((s) => (
              <div
                key={s.label}
                className="rounded-2xl bg-white p-3 shadow-xs dark:bg-slate-900"
              >
                <p className="text-[11px] font-bold uppercase text-slate-400">{s.label}</p>
                <p className="mt-1 font-display text-2xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                  {s.val}%
                </p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-sm leading-relaxed text-slate-700 dark:text-slate-200">
            {latestResult.feedback}
          </p>
        </div>
      )}

      {/* Past Sessions */}
      <div className="space-y-3">
        <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
          Recent Speaking Sessions ({sessions.length})
        </h3>
        {loading ? (
          <LoadingSkeleton rows={2} />
        ) : sessions.length === 0 ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-xs text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
            Complete your first speaking practice above to see scores & coach tips here.
          </div>
        ) : (
          sessions.map((s) => (
            <div
              key={s.id}
              className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="font-bold text-slate-400">
                  {new Date(s.createdAt).toLocaleString()} • {s.duration}s
                </span>
                <div className="flex gap-1.5 font-bold">
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                    G: {s.grammarScore}%
                  </span>
                  <span className="rounded-full bg-blue-50 px-2.5 py-0.5 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300">
                    V: {s.vocabularyScore}%
                  </span>
                  <span className="rounded-full bg-purple-50 px-2.5 py-0.5 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300">
                    F: {s.fluencyScore}%
                  </span>
                </div>
              </div>
              <p className="mt-2 text-sm font-semibold text-slate-800 dark:text-slate-100">
                "{s.transcript}"
              </p>
              <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400">{s.feedback}</p>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
