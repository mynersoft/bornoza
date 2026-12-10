"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Mic,
  MicOff,
  Play,
  Puzzle,
  Search,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  CelebrationModal,
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { useDailySync } from "@/components/providers/DailySyncProvider";
import { apiRequest } from "@/lib/apiClient";
import { queuePatternProgress } from "@/lib/dailySyncQueue";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import {
  compareSpokenToExpected,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
} from "@/lib/speech";

const PATTERN_CEFR_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];

export function PatternsPage() {
  const { firebaseUser } = useAuth();
  const { syncSettings } = useDailySync();
  const uid = firebaseUser?.uid || "anon";

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [tempLevelFilter, setTempLevelFilter] = useState(null);

  // Detail & Speaking Drill
  const [selectedPatternId, setSelectedPatternId] = useState(null);
  const [practiceMode, setPracticeMode] = useState(false);
  const [drillIndex, setDrillIndex] = useState(0);
  const [isListening, setIsListening] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const [matchResult, setMatchResult] = useState(null);
  const [recognizerRef, setRecognizerRef] = useState(null);
  const recognizerAbortRef = useRef(null);

  const [completedIds, setCompletedIds] = useState(() => new Set());
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    recognizerAbortRef.current = recognizerRef;
  }, [recognizerRef]);

  useEffect(() => {
    return () => {
      recognizerAbortRef.current?.abort();
    };
  }, []);

  const cefrQuery = useQuery({
    queryKey: queryKeys.studentCefr(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/cefr", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const profilePatternsLevel = cefrQuery.data?.patternsLevel || "A1";
  const levelFilter = tempLevelFilter || profilePatternsLevel;

  const patternsQuery = useQuery({
    queryKey: queryKeys.patternsList(uid),
    queryFn: async ({ signal }) => {
      const list = await apiRequest("/api/v1/patterns", {
        directJson: true,
        signal,
      });
      return Array.isArray(list) ? list : [];
    },
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const patterns = patternsQuery.data ?? [];
  const loading = patternsQuery.isLoading || (cefrQuery.isLoading && !cefrQuery.data);
  const error = patternsQuery.isError
    ? patternsQuery.error instanceof Error
      ? patternsQuery.error.message
      : "Could not load sentence patterns."
    : null;

  const patternDetailQuery = useQuery({
    queryKey: queryKeys.patternDetail(uid, selectedPatternId || ""),
    queryFn: ({ signal }) =>
      apiRequest(`/api/v1/patterns/${selectedPatternId}`, {
        directJson: true,
        signal,
      }),
    enabled: Boolean(firebaseUser?.uid && selectedPatternId),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const selectedPattern = selectedPatternId ? patternDetailQuery.data ?? null : null;
  const detailLoading = Boolean(selectedPatternId && patternDetailQuery.isLoading);

  useEffect(() => {
    if (patternDetailQuery.isError) {
      setBanner(
        patternDetailQuery.error instanceof Error
          ? patternDetailQuery.error.message
          : "Could not load pattern details."
      );
      setSelectedPatternId(null);
    }
  }, [patternDetailQuery.isError, patternDetailQuery.error]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(patterns.map((p) => p.categoryName).filter(Boolean)));
    return ["All", ...unique];
  }, [patterns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patterns.filter((p) => {
      const catOk = category === "All" || p.categoryName === category;
      const lvlOk = levelFilter === "ALL" || (p.level || "A1") === levelFilter;
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.meaning.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return catOk && lvlOk && qOk;
    });
  }, [patterns, search, category, levelFilter]);

  const navigationPatterns = useMemo(
    () => (filtered.some((p) => p.id === selectedPatternId) ? filtered : patterns),
    [filtered, patterns, selectedPatternId]
  );

  const currentPatternIndex = selectedPatternId
    ? navigationPatterns.findIndex((p) => p.id === selectedPatternId)
    : -1;
  const prevPattern =
    currentPatternIndex > 0 ? navigationPatterns[currentPatternIndex - 1] : null;
  const nextPattern =
    currentPatternIndex >= 0 && currentPatternIndex < navigationPatterns.length - 1
      ? navigationPatterns[currentPatternIndex + 1]
      : null;

  const openPattern = (id) => {
    recognizerRef?.abort();
    setIsListening(false);
    setPracticeMode(false);
    setSpokenText("");
    setMatchResult(null);
    setDrillIndex(0);
    setSelectedPatternId(id);
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const markCompleted = async (patternId) => {
    setCompletedIds((prev) => new Set(prev).add(patternId));
    setCelebrationOpen(true);

    if (syncSettings.mode !== "realtime") {
      queuePatternProgress(uid, patternId, true);
      return;
    }

    try {
      await apiRequest(`/api/v1/patterns/${patternId}/progress`, {
        method: "POST",
        body: { completed: true },
        directJson: true,
      });
      await apiRequest("/api/v1/student/activity", {
        method: "POST",
        body: { type: "pattern", patternId, durationSeconds: 90 },
      }).catch(() => {});
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.patternsList(uid) });
    } catch (err) {
      setBanner(err instanceof Error ? err.message : "Failed to save progress.");
    }
  };

  const toggleMicForExample = (expected) => {
    if (isListening && recognizerRef) {
      recognizerRef.stop();
      setIsListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setBanner("Voice recognition is not supported in this browser. Try Chrome or Edge.");
      return;
    }
    setSpokenText("");
    setMatchResult(null);
    const rec = createSpeechRecognizer({
      lang: "en-US",
      interimResults: true,
      onTranscript: (text, isFinal) => {
        setSpokenText(text);
        if (text.trim()) {
          setMatchResult(compareSpokenToExpected(expected, text));
        }
        if (isFinal) {
          setIsListening(false);
        }
      },
      onError: () => setIsListening(false),
      onEnd: () => setIsListening(false),
    });
    if (rec) {
      setRecognizerRef(rec);
      setIsListening(true);
      rec.start();
    }
  };

  if (selectedPatternId) {
    if (detailLoading && !selectedPattern) {
      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => {
              recognizerRef?.abort();
              setIsListening(false);
              setSelectedPatternId(null);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Patterns
          </button>
          <LoadingSkeleton rows={4} />
        </div>
      );
    }
  }

  if (selectedPattern) {
    const currentExample = selectedPattern.examples[drillIndex];
    const isCompleted = completedIds.has(selectedPattern.id);

    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            recognizerRef?.abort();
            setIsListening(false);
            setSelectedPatternId(null);
          }}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Patterns
        </button>

        {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

        {/* Indigo-Violet Hero Header */}
        <div className="rounded-3xl bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#5B21B6] p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                {selectedPattern.categoryName} • {selectedPattern.level || "A1"} • #{selectedPattern.order}
              </span>
              <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
                {selectedPattern.title}
              </h1>
              <p className="mt-1.5 text-base font-semibold text-indigo-100">
                {selectedPattern.meaning}
              </p>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setPracticeMode((v) => !v);
                  setDrillIndex(0);
                  setSpokenText("");
                  setMatchResult(null);
                }}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-4 py-2.5 text-xs font-extrabold text-[#312E81] shadow-sm transition hover:bg-indigo-50"
              >
                <Play className="h-4 w-4" />
                {practiceMode ? "Show All Examples" : "Interactive Speaking Drill"}
              </button>
              <button
                type="button"
                onClick={() => markCompleted(selectedPattern.id)}
                className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition ${
                  isCompleted
                    ? "bg-emerald-500 text-white"
                    : "bg-white/20 text-white hover:bg-white/30"
                }`}
              >
                <CheckCircle2 className="h-4 w-4" />
                {isCompleted ? "Completed" : "Mark Complete"}
              </button>
            </div>
          </div>
          {selectedPattern.explanation && (
            <div className="mt-4 rounded-2xl bg-white/10 p-4 text-sm leading-relaxed text-indigo-50">
              <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-200">
                Grammar & Usage Note
              </p>
              <p className="mt-1">{selectedPattern.explanation}</p>
            </div>
          )}
        </div>

        {practiceMode && currentExample ? (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                Speaking Drill {drillIndex + 1} of {selectedPattern.examples.length}
              </span>
              <div className="flex gap-1.5">
                <button
                  type="button"
                  disabled={drillIndex === 0}
                  onClick={() => {
                    setDrillIndex((i) => Math.max(0, i - 1));
                    setSpokenText("");
                    setMatchResult(null);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={drillIndex >= selectedPattern.examples.length - 1}
                  onClick={() => {
                    setDrillIndex((i) => i + 1);
                    setSpokenText("");
                    setMatchResult(null);
                  }}
                  className="rounded-xl bg-[#312E81] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Next Sentence
                </button>
              </div>
            </div>

            <div className="mt-6 rounded-2xl bg-slate-50 p-6 text-center dark:bg-slate-900">
              <p className="font-display text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                {currentExample.en}
              </p>
              <p className="mt-2 text-sm font-medium text-slate-600 dark:text-slate-300">
                {currentExample.bn}
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                <button
                  type="button"
                  onClick={() => speakText(currentExample.en)}
                  className="inline-flex items-center gap-2 rounded-2xl border border-indigo-200 bg-white px-5 py-3 text-sm font-bold text-indigo-700 transition hover:bg-indigo-50 dark:border-indigo-900 dark:bg-slate-800 dark:text-indigo-300"
                >
                  <Volume2 className="h-4 w-4" />
                  Listen
                </button>
                <button
                  type="button"
                  onClick={() => toggleMicForExample(currentExample.en)}
                  className={`inline-flex items-center gap-2 rounded-2xl px-6 py-3 text-sm font-bold text-white shadow-md transition ${
                    isListening
                      ? "animate-pulse bg-rose-600 hover:bg-rose-700"
                      : "bg-[#0E6B3B] hover:bg-[#0B552F]"
                  }`}
                >
                  {isListening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {isListening ? "Stop Recording" : "Speak Now"}
                </button>
              </div>

              {spokenText && (
                <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 text-left dark:border-slate-700 dark:bg-slate-800/70">
                  <p className="text-xs font-bold uppercase text-slate-400">You Said</p>
                  <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                    "{spokenText}"
                  </p>
                  {matchResult && (
                    <div className="mt-3">
                      <span
                        className={`inline-flex rounded-full px-3 py-1 text-xs font-extrabold ${
                          matchResult.matchPercent >= 80
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        Accuracy: {matchResult.matchPercent}%
                      </span>
                      <div className="mt-2 flex flex-wrap gap-1.5">
                        {matchResult.expectedTokens.map((tok, i) => (
                          <span
                            key={i}
                            className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                              tok.status === "matched"
                                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                                : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                            }`}
                          >
                            {tok.text}
                          </span>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Example Sentences ({selectedPattern.examples.length})
            </h3>
            {selectedPattern.examples.map((ex, idx) => (
              <div
                key={ex.id || idx}
                className="flex items-center justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-[#131C31]"
              >
                <div>
                  <p className="text-sm font-bold text-slate-900 dark:text-white">
                    {idx + 1}. {ex.en}
                  </p>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">{ex.bn}</p>
                </div>
                <button
                  type="button"
                  onClick={() => speakText(ex.en)}
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-50 text-indigo-700 transition hover:bg-indigo-100 dark:bg-indigo-950/60 dark:text-indigo-300"
                  aria-label="Listen to example"
                >
                  <Volume2 className="h-4 w-4" />
                </button>
              </div>
            ))}

            {navigationPatterns.length > 0 && (
              <div className="mt-4 flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-slate-800 dark:bg-[#131C31] sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400 dark:text-slate-500">
                    {nextPattern
                      ? `Up Next • Pattern ${currentPatternIndex + 2} of ${navigationPatterns.length}`
                      : `Pattern ${currentPatternIndex + 1} of ${navigationPatterns.length}`}
                  </p>
                  <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                    {nextPattern ? nextPattern.title : "You reached the last pattern in this list."}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2 sm:justify-end">
                  {prevPattern && (
                    <button
                      type="button"
                      onClick={() => openPattern(prevPattern.id)}
                      className="inline-flex items-center justify-center gap-2 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-bold text-slate-700 transition hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <ArrowLeft className="h-4 w-4" />
                      Previous
                    </button>
                  )}
                  {nextPattern ? (
                    <button
                      type="button"
                      onClick={() => openPattern(nextPattern.id)}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#312E81] to-[#5B21B6] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 sm:flex-none"
                    >
                      Next Pattern
                      <ArrowRight className="h-4 w-4" />
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        recognizerRef?.abort();
                        setIsListening(false);
                        setSelectedPatternId(null);
                      }}
                      className="inline-flex flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#312E81] to-[#5B21B6] px-5 py-3 text-xs font-extrabold text-white shadow-sm transition hover:opacity-95 sm:flex-none"
                    >
                      <Puzzle className="h-4 w-4" />
                      All Patterns
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        <CelebrationModal
          open={celebrationOpen}
          title="Pattern Mastered!"
          subtitle={`Great job practicing "${selectedPattern.title}". Your progress has been saved.`}
          onClose={() => setCelebrationOpen(false)}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#5B21B6] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Puzzle className="h-3.5 w-3.5" /> Spoken English Sentence Patterns
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Speak Naturally with Patterns
          </h1>
          <p className="mt-1 text-sm text-indigo-100/90">
            Learn real-life English structures with Bangla meanings and voice drills.
          </p>
        </div>
        <div className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur-xs">
          <p className="font-display text-2xl font-extrabold">{patterns.length}</p>
          <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-100">
            Patterns
          </p>
        </div>
      </div>

      {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

      {/* Search, Level & Category Dropdown Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sentence patterns or Bangla meaning..."
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#131C31] dark:text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0">
            <select
              value={levelFilter}
              onChange={(e) =>
                setTempLevelFilter(
                  e.target.value === profilePatternsLevel ? null : e.target.value
                )
              }
              aria-label="Filter patterns by CEFR level"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100 sm:w-auto"
            >
              {PATTERN_CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl === "ALL" ? "Level: ALL" : `Level: ${lvl}`}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter patterns by category"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-indigo-500 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100 sm:w-auto"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "All" ? "All Categories" : cat}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {levelFilter !== profilePatternsLevel
            ? `Temporary filter: ${levelFilter} (Profile default remains ${profilePatternsLevel})`
            : `Profile CEFR: ${profilePatternsLevel} · Switching level here is temporary (permanent changes save in Profile)`}
        </p>
      </div>

      {loading || detailLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={() => void patternsQuery.refetch()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#131C31]">
          <p className="text-sm font-semibold text-slate-500">
            No patterns matched your filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pat) => {
            const done = completedIds.has(pat.id);
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => openPattern(pat.id)}
                className="group flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 text-left shadow-xs transition hover:-translate-y-0.5 hover:border-indigo-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31] dark:hover:border-indigo-700"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
                        {pat.categoryName}
                      </span>
                      <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                        {pat.level || "A1"}
                      </span>
                    </div>
                    {done && (
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-600">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Done
                      </span>
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-base font-extrabold text-slate-900 group-hover:text-indigo-700 dark:text-white dark:group-hover:text-indigo-300">
                    {pat.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-600 dark:text-slate-400">
                    {pat.meaning}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold text-slate-500 dark:border-slate-800">
                  <span>{pat.sentenceCount} examples</span>
                  <span className="inline-flex items-center gap-1 text-indigo-600 dark:text-indigo-400">
                    <Sparkles className="h-3.5 w-3.5" /> Practice
                  </span>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
