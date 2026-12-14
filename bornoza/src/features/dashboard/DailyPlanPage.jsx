"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Loader2,
  Pause,
  Play,
  Puzzle,
  RotateCcw,
  Sparkles,
  Target,
  Volume2,
  XCircle,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { VocabVerbFormsLine } from "@/components/vocabulary/VocabUi";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { speakText, stopSpeaking } from "@/lib/speech";

const TOTAL_GOAL_SECONDS = 10 * 60;

function formatTimer(seconds) {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function DailyPlanPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [activePart, setActivePart] = useState("strand1"); // strand1 = Vocab Revision, strand2 = Pattern Revision
  const [banner, setBanner] = useState(null);
  const [savingStrand, setSavingStrand] = useState(null);

  // Live 10-minute session timer
  const [timerRemaining, setTimerRemaining] = useState(TOTAL_GOAL_SECONDS);
  const [timerRunning, setTimerRunning] = useState(false);

  // Vocabulary Revision state
  const [vocabIndex, setVocabIndex] = useState(0);
  const [recallInputs, setRecallInputs] = useState({});
  const [recallRevealed, setRecallRevealed] = useState({});
  const [revisedWordIds, setRevisedWordIds] = useState({});

  // Pattern Revision state
  const [patternIndex, setPatternIndex] = useState(0);
  const [practicedPatternIds, setPracticedPatternIds] = useState({});

  // Placement Diagnostic Modal
  const [placementOpen, setPlacementOpen] = useState(false);
  const [placementAnswers, setPlacementAnswers] = useState({});
  const [submittingPlacement, setSubmittingPlacement] = useState(false);
  const [placementResult, setPlacementResult] = useState(null);

  const planQuery = useQuery({
    queryKey: queryKeys.studentDailyPlan(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/daily-plan", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const placementQuery = useQuery({
    queryKey: queryKeys.studentPlacement(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/placement", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  useEffect(() => {
    if (!timerRunning) return undefined;
    if (timerRemaining <= 0) {
      setTimerRunning(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setTimerRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [timerRunning, timerRemaining]);

  const plan = planQuery.data ?? null;
  const placement = placementQuery.data ?? null;
  const completedStrands = plan?.todayProgress?.completedStrands || [];
  const vocabDone = completedStrands.includes("strand1");
  const patternDone = completedStrands.includes("strand2");
  const goalDoneCount = (vocabDone ? 1 : 0) + (patternDone ? 1 : 0);
  const goalPercent = Math.round((goalDoneCount / 2) * 100);

  const vocabWords = useMemo(() => plan?.strand1?.words || [], [plan]);
  const revisionPatterns = useMemo(() => {
    if (Array.isArray(plan?.revisionPatterns) && plan.revisionPatterns.length > 0) {
      return plan.revisionPatterns;
    }
    return plan?.strand1?.pattern ? [plan.strand1.pattern] : [];
  }, [plan]);

  useEffect(() => {
    if (vocabIndex >= vocabWords.length && vocabWords.length > 0) {
      setVocabIndex(0);
    }
  }, [vocabWords.length, vocabIndex]);

  useEffect(() => {
    if (patternIndex >= revisionPatterns.length && revisionPatterns.length > 0) {
      setPatternIndex(0);
    }
  }, [revisionPatterns.length, patternIndex]);

  const currentWord = vocabWords[vocabIndex] || null;
  const currentPattern = revisionPatterns[patternIndex] || null;
  const revisedVocabCount = vocabWords.filter((w) => revisedWordIds[w.id]).length;
  const practicedPatternsCount = revisionPatterns.filter((p) => practicedPatternIds[p.id]).length;

  const vocabCefr = plan?.cefrLevels?.vocabulary || plan?.placement?.cefrLevel || "A1";
  const patternsCefr = plan?.cefrLevels?.patterns || plan?.placement?.cefrLevel || "A1";

  const timerProgressFraction = (TOTAL_GOAL_SECONDS - timerRemaining) / TOTAL_GOAL_SECONDS;
  const ringRadius = 42;
  const ringCircumference = 2 * Math.PI * ringRadius;
  const ringOffset = ringCircumference * (1 - Math.max(0.04, goalDoneCount === 2 ? 1 : timerProgressFraction));

  const refreshPlanData = () => {
    void planQuery.refetch();
    void placementQuery.refetch();
  };

  const handleCompletePart = async (strandId) => {
    if (savingStrand) return;
    setSavingStrand(strandId);
    setBanner(null);
    try {
      const res = await apiRequest("/api/v1/student/daily-plan", {
        method: "POST",
        body: {
          strandId,
          minutesAdded: 5,
        },
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      setBanner({
        tone: "success",
        text: res.routineJustCompleted
          ? "Amazing! Today's 10 min Goal is complete!"
          : strandId === "strand1"
            ? "Vocabulary Revision saved (5/10 min). Up next: Pattern Revision!"
            : "Pattern Revision saved (1/2 blocks complete).",
      });
      if (strandId === "strand1") {
        setActivePart("strand2");
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save revision progress.",
      });
    } finally {
      setSavingStrand(null);
    }
  };

  const handleMarkWordGotIt = (wordId) => {
    setRevisedWordIds((prev) => ({ ...prev, [wordId]: true }));
    setRecallRevealed((prev) => ({ ...prev, [wordId]: true }));
    if (vocabIndex + 1 < vocabWords.length) {
      setVocabIndex((prev) => prev + 1);
    }
  };

  const handleMarkPatternPracticed = (patternId) => {
    setPracticedPatternIds((prev) => ({ ...prev, [patternId]: true }));
    if (patternIndex + 1 < revisionPatterns.length) {
      setPatternIndex((prev) => prev + 1);
    }
  };

  const handleOpenPlacement = () => {
    setPlacementResult(null);
    setPlacementAnswers({});
    setPlacementOpen(true);
  };

  const handleSubmitPlacement = async () => {
    const questions = placement?.questions || [];
    if (!questions.length || submittingPlacement) return;
    const answers = questions.map((q) => ({
      questionId: q.id,
      selectedId: placementAnswers[q.id] || "",
    }));
    setSubmittingPlacement(true);
    try {
      const res = await apiRequest("/api/v1/student/placement", {
        method: "POST",
        body: { answers },
      });
      setPlacementResult(res);
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.studentCefr(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentPlacement(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabSettings(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) }),
        queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.readingDashboard(uid) }),
        queryClient.invalidateQueries({ queryKey: ["user", uid, "reading", "passages"] }),
        queryClient.invalidateQueries({ queryKey: queryKeys.patternsList(uid) }),
      ]);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save placement level.",
      });
    } finally {
      setSubmittingPlacement(false);
    }
  };

  if (planQuery.isLoading && !plan) {
    return (
      <div className="space-y-5">
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (planQuery.isError && !plan) {
    return (
      <ErrorCard
        message={
          planQuery.error instanceof Error
            ? planQuery.error.message
            : "Could not load your 10 min Goal revision session."
        }
        onRetry={refreshPlanData}
      />
    );
  }

  const allPlacementAnswered =
    (placement?.questions || []).length > 0 &&
    placement.questions.every((q) => Boolean(placementAnswers[q.id]));

  return (
    <div className="space-y-6">
      {/* UNIQUE 10 MIN GOAL COCKPIT HERO */}
      <section className="relative overflow-hidden rounded-[30px] border border-emerald-400/20 bg-gradient-to-br from-[#06281E] via-[#0B4F3A] to-[#172554] p-6 text-white shadow-xl shadow-emerald-950/20">
        <div className="pointer-events-none absolute -right-16 -top-16 h-56 w-56 rounded-full bg-emerald-400/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-20 left-10 h-48 w-48 rounded-full bg-cyan-400/15 blur-3xl" />

        <div className="relative flex flex-col justify-between gap-6 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-[#064E3B] shadow-xs">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                10 min Goal
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-emerald-100">
                Vocab CEFR: {vocabCefr}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-1 text-[11px] font-bold text-cyan-100">
                Patterns CEFR: {patternsCefr}
              </span>
              <Link
                href="/profile"
                className="rounded-full border border-white/25 bg-white/10 px-2.5 py-1 text-[11px] font-bold text-white transition hover:bg-white/20"
              >
                Edit CEFR
              </Link>
            </div>

            <h1 className="mt-3 font-display text-2xl font-extrabold tracking-tight sm:text-3xl">
              Pattern &amp; Vocabulary Revision Studio
            </h1>
            <p className="mt-1.5 max-w-2xl text-sm text-emerald-100/90">
              Focused 10-minute CEFR-matched revision: 5 minutes of Vocabulary Active Recall + 5 minutes of Spoken Pattern Blueprints.
            </p>

            <div className="mt-4 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={handleOpenPlacement}
                className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-white/25 bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-white/25"
              >
                <Target className="h-3.5 w-3.5 text-amber-300" />
                {plan?.placement?.completed ? "Retake 3-Min Level Check" : "3-Min CEFR Level Check"}
              </button>
              <span className="inline-flex items-center gap-1.5 text-xs font-bold text-amber-200">
                <Flame className="h-4 w-4 text-amber-300" />
                {plan?.todayProgress?.totalRoutinesCompleted || 0} daily goals completed
              </span>
            </div>
          </div>

          {/* Circular 10:00 Live Timer Cockpit */}
          <div className="flex shrink-0 items-center gap-4 self-start rounded-3xl border border-white/15 bg-black/25 p-4 backdrop-blur-md lg:self-center">
            <div className="relative flex h-24 w-24 items-center justify-center">
              <svg className="h-24 w-24 -rotate-90" viewBox="0 0 100 100" aria-hidden="true">
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="rgba(255,255,255,0.16)"
                  strokeWidth="7"
                />
                <circle
                  cx="50"
                  cy="50"
                  r={ringRadius}
                  fill="none"
                  stroke="url(#goalRingGrad)"
                  strokeWidth="7"
                  strokeLinecap="round"
                  strokeDasharray={ringCircumference}
                  strokeDashoffset={ringOffset}
                  className="transition-all duration-500"
                />
                <defs>
                  <linearGradient id="goalRingGrad" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#6EE7B7" />
                    <stop offset="100%" stopColor="#38BDF8" />
                  </linearGradient>
                </defs>
              </svg>
              <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                <span className="font-mono text-base font-extrabold tracking-tight text-white">
                  {formatTimer(timerRemaining)}
                </span>
                <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-200">
                  {goalDoneCount}/2 Done
                </span>
              </div>
            </div>

            <div className="space-y-2">
              <p className="text-xs font-extrabold uppercase tracking-wider text-emerald-200">
                Session Timer
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setTimerRunning((r) => !r)}
                  className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-extrabold text-[#064E3B] shadow-xs transition hover:bg-emerald-50"
                >
                  {timerRunning ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                  {timerRunning ? "Pause" : timerRemaining < TOTAL_GOAL_SECONDS ? "Resume" : "Start 10m"}
                </button>
                <button
                  type="button"
                  aria-label="Reset 10 minute timer"
                  onClick={() => {
                    setTimerRunning(false);
                    setTimerRemaining(TOTAL_GOAL_SECONDS);
                  }}
                  className="inline-flex min-h-[38px] items-center justify-center rounded-xl border border-white/20 bg-white/10 px-2.5 text-white transition hover:bg-white/20"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                </button>
              </div>
              <p className="text-[11px] font-semibold text-white/75">
                {goalDoneCount * 5} / 10 min saved today ({goalPercent}%)
              </p>
            </div>
          </div>
        </div>

        {/* 10 min Goal Dual Progress Bar */}
        <div className="relative mt-5 grid grid-cols-2 gap-2.5">
          {[
            { id: "strand1", label: "1. Vocabulary Revision (5m)", done: vocabDone },
            { id: "strand2", label: "2. Pattern Revision (5m)", done: patternDone },
          ].map((seg) => (
            <div key={seg.id} className="rounded-2xl bg-black/20 p-2.5">
              <div className="flex items-center justify-between text-[11px] font-bold">
                <span className="truncate">{seg.label}</span>
                {seg.done ? (
                  <span className="inline-flex items-center gap-1 text-emerald-300">
                    <CheckCircle2 className="h-3.5 w-3.5" /> Done
                  </span>
                ) : (
                  <span className="text-white/60">Pending</span>
                )}
              </div>
              <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/15">
                <div
                  className={`h-full rounded-full transition-all duration-300 ${
                    seg.done ? "w-full bg-gradient-to-r from-emerald-300 to-cyan-300" : "w-0"
                  }`}
                />
              </div>
            </div>
          ))}
        </div>
      </section>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* 2-PART REVISION SWITCHER */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            setActivePart("strand1");
          }}
          className={`flex min-h-[68px] items-center justify-between gap-3 rounded-3xl border p-4 text-left transition ${
            activePart === "strand1"
              ? "border-[#0E6B3B] bg-gradient-to-r from-[#ECFDF5] to-white text-[#064E3B] shadow-sm dark:border-emerald-500 dark:from-[#0C2920] dark:to-[#131C31] dark:text-emerald-200"
              : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
              <BookOpen className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold">1. Vocabulary Revision</span>
                <CefrBadge level={vocabCefr} />
              </div>
              <p className="mt-0.5 text-xs opacity-75">
                {vocabWords.length} CEFR words • {revisedVocabCount}/{vocabWords.length} revised
              </p>
            </div>
          </div>
          {vocabDone ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              5 min
            </span>
          )}
        </button>

        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            setActivePart("strand2");
          }}
          className={`flex min-h-[68px] items-center justify-between gap-3 rounded-3xl border p-4 text-left transition ${
            activePart === "strand2"
              ? "border-indigo-600 bg-gradient-to-r from-[#EEF2FF] to-white text-indigo-950 shadow-sm dark:border-indigo-400 dark:from-[#1B1F44] dark:to-[#131C31] dark:text-indigo-200"
              : "border-slate-200 bg-white text-slate-700 hover:border-indigo-300 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-indigo-100 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
              <Puzzle className="h-5 w-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-sm font-extrabold">2. Pattern Revision</span>
                <CefrBadge level={patternsCefr} />
              </div>
              <p className="mt-0.5 text-xs opacity-75">
                {revisionPatterns.length} CEFR patterns • {practicedPatternsCount}/{revisionPatterns.length} practiced
              </p>
            </div>
          </div>
          {patternDone ? (
            <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
          ) : (
            <span className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-extrabold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
              5 min
            </span>
          )}
        </button>
      </div>

      {/* PART 1: VOCABULARY REVISION DECK */}
      {activePart === "strand1" && plan && (
        <section className="space-y-5">
          <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#131C31] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    CEFR {vocabCefr} Vocabulary Revision Deck
                  </h2>
                  <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                    {revisedVocabCount}/{vocabWords.length} Revised
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Recall the English word from the Bangla cue, flip to verify pronunciation &amp; example, then mark Got It.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Clock className="h-3.5 w-3.5" /> 5 min block
              </span>
            </div>

            {vocabWords.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900">
                No vocabulary cards available for this CEFR level yet — explore Vocabulary to add words.
              </p>
            ) : (
              <>
                {/* Word Index Strip */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {vocabWords.map((w, idx) => {
                    const isCurrent = idx === vocabIndex;
                    const isRevised = Boolean(revisedWordIds[w.id]);
                    return (
                      <button
                        key={w.id}
                        type="button"
                        onClick={() => setVocabIndex(idx)}
                        className={`min-h-[36px] min-w-[36px] rounded-xl border px-2.5 text-xs font-extrabold transition ${
                          isCurrent
                            ? "border-[#0E6B3B] bg-[#0E6B3B] text-white shadow-xs"
                            : isRevised
                              ? "border-emerald-300 bg-emerald-50 text-[#064E3B] dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                              : "border-slate-200 bg-slate-50 text-slate-600 hover:border-emerald-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                        }`}
                      >
                        {isRevised && !isCurrent ? "✓ " : ""}
                        {idx + 1}
                      </button>
                    );
                  })}
                </div>

                {/* Spotlight Flashcard */}
                {currentWord && (() => {
                  const typed = (recallInputs[currentWord.id] || "").trim().toLowerCase();
                  const expected = currentWord.word.trim().toLowerCase();
                  const isCorrect = typed.length > 0 && typed === expected;
                  const isOpen = Boolean(recallRevealed[currentWord.id]) || isCorrect;
                  const isRevised = Boolean(revisedWordIds[currentWord.id]);

                  return (
                    <div className="mt-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-br from-slate-50 via-white to-emerald-50/40 p-5 dark:border-emerald-900/50 dark:from-[#0F172A] dark:via-[#131C31] dark:to-[#0C2920]/40 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CefrBadge level={currentWord.level || vocabCefr} />
                          <span className="rounded-full bg-slate-200/80 px-2.5 py-0.5 text-[11px] font-bold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                            {currentWord.partOfSpeech || "word"}
                          </span>
                          <span className="rounded-full bg-amber-100 px-2.5 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                            {currentWord.isDueReview
                              ? "Due SRS"
                              : currentWord.isPreviouslyLearned
                                ? "Learned Revision"
                                : "CEFR Focus"}
                          </span>
                        </div>
                        <span className="text-xs font-bold text-slate-400">
                          Card {vocabIndex + 1} of {vocabWords.length}
                        </span>
                      </div>

                      <div className="mt-4">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                          Bangla Meaning
                        </p>
                        <h3 className="mt-1 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                          {currentWord.meaning}
                        </h3>
                      </div>

                      <div className="mt-4 flex flex-col gap-2 sm:flex-row">
                        <input
                          type="text"
                          value={recallInputs[currentWord.id] || ""}
                          onChange={(e) =>
                            setRecallInputs((prev) => ({
                              ...prev,
                              [currentWord.id]: e.target.value,
                            }))
                          }
                          placeholder="Recall English word (optional)..."
                          className="min-h-[46px] flex-1 rounded-2xl border border-slate-200 bg-white px-4 text-sm font-semibold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRecallRevealed((prev) => ({
                              ...prev,
                              [currentWord.id]: !prev[currentWord.id],
                            }))
                          }
                          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-700 transition hover:border-emerald-400 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {isOpen ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                          {isOpen ? "Hide Word" : "Reveal Word"}
                        </button>
                      </div>

                      {isOpen && (
                        <div className="mt-4 rounded-2xl border border-emerald-200 bg-white p-4 shadow-xs dark:border-emerald-900/50 dark:bg-slate-900/90">
                          <div className="flex flex-wrap items-center justify-between gap-3">
                            <div>
                              <p className="font-display text-xl font-extrabold text-[#064E3B] dark:text-emerald-300">
                                {currentWord.word}
                              </p>
                              {currentWord.pronunciation && (
                                <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                  /{currentWord.pronunciation}/
                                </p>
                              )}
                              <VocabVerbFormsLine word={currentWord} compact />
                            </div>
                            <button
                              type="button"
                              aria-label={`Listen to ${currentWord.word}`}
                              onClick={() => speakText(currentWord.word)}
                              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-2xl bg-emerald-100 px-3.5 py-2 text-xs font-extrabold text-[#064E3B] transition hover:bg-emerald-200 dark:bg-emerald-950 dark:text-emerald-300"
                            >
                              <Volume2 className="h-4 w-4" /> Listen
                            </button>
                          </div>
                          {currentWord.exampleEn && (
                            <div className="mt-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/70">
                              <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                “{currentWord.exampleEn}”
                              </p>
                              {currentWord.exampleBn && (
                                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                                  {currentWord.exampleBn}
                                </p>
                              )}
                            </div>
                          )}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={vocabIndex === 0}
                            onClick={() => setVocabIndex((i) => Math.max(0, i - 1))}
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" /> Prev
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setVocabIndex((i) => (i + 1) % vocabWords.length)
                            }
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            Skip <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleMarkWordGotIt(currentWord.id)}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition ${
                            isRevised
                              ? "bg-emerald-100 text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-[#0E6B3B] text-white shadow-xs hover:bg-[#0B552F]"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {isRevised ? "Revised ✓ (Next)" : "Got It — Next Word"}
                        </button>
                      </div>
                    </div>
                  );
                })()}

                {/* Quick Glance Grid for all CEFR Words */}
                <div className="mt-5">
                  <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                    All Words in This Revision ({vocabCefr})
                  </p>
                  <div className="grid gap-2 sm:grid-cols-2">
                    {vocabWords.map((w, idx) => {
                      const isRevised = Boolean(revisedWordIds[w.id]);
                      const revealed = Boolean(recallRevealed[w.id]) || isRevised;
                      return (
                        <div
                          key={w.id}
                          onClick={() => setVocabIndex(idx)}
                          className={`flex cursor-pointer items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                            idx === vocabIndex
                              ? "border-[#0E6B3B] bg-emerald-50/60 dark:border-emerald-500 dark:bg-emerald-950/30"
                              : "border-slate-200 bg-slate-50/70 hover:border-emerald-300 dark:border-slate-800 dark:bg-slate-900/50"
                          }`}
                        >
                          <div className="min-w-0 flex-1">
                            <p className="truncate text-xs font-bold text-slate-500 dark:text-slate-400">
                              {w.meaning}
                            </p>
                            <p className="truncate text-sm font-extrabold text-slate-900 dark:text-white">
                              {revealed ? w.word : "Tap to reveal or jump"}
                            </p>
                          </div>
                          <button
                            type="button"
                            aria-label={`Speak ${w.word}`}
                            onClick={(e) => {
                              e.stopPropagation();
                              setRecallRevealed((prev) => ({ ...prev, [w.id]: true }));
                              speakText(w.word);
                            }}
                            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-800 dark:text-emerald-300"
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </>
            )}

            <button
              type="button"
              disabled={savingStrand === "strand1"}
              onClick={() => handleCompletePart("strand1")}
              className="mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0B552F] disabled:opacity-60"
            >
              {savingStrand === "strand1" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {vocabDone
                ? "Vocabulary Revision Completed — Go to Pattern Revision"
                : "Complete Vocabulary Revision (5m)"}
            </button>
          </div>
        </section>
      )}

      {/* PART 2: PATTERN REVISION STUDIO */}
      {activePart === "strand2" && plan && (
        <section className="space-y-5">
          <div className="rounded-[28px] border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#131C31] sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    CEFR {patternsCefr} Pattern Revision Blueprints
                  </h2>
                  <span className="rounded-full bg-indigo-50 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                    {practicedPatternsCount}/{revisionPatterns.length} Practiced
                  </span>
                </div>
                <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                  Review each spoken sentence structure, listen to natural examples, and say your own sentence aloud.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                <Layers className="h-3.5 w-3.5" /> 5 min block
              </span>
            </div>

            {revisionPatterns.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900">
                No spoken patterns found for your CEFR level yet — visit Spoken Patterns to explore all patterns.
              </p>
            ) : (
              <>
                {/* Pattern Selector Pills */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {revisionPatterns.map((pat, idx) => {
                    const isCurrent = idx === patternIndex;
                    const isPracticed = Boolean(practicedPatternIds[pat.id]);
                    return (
                      <button
                        key={pat.id}
                        type="button"
                        onClick={() => setPatternIndex(idx)}
                        className={`inline-flex min-h-[38px] items-center gap-1.5 rounded-2xl border px-3 py-1.5 text-xs font-bold transition ${
                          isCurrent
                            ? "border-indigo-600 bg-indigo-600 text-white shadow-xs"
                            : isPracticed
                              ? "border-emerald-300 bg-emerald-50 text-[#064E3B] dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        }`}
                      >
                        {isPracticed && <CheckCircle2 className="h-3.5 w-3.5" />}
                        <span>P{idx + 1}:</span>
                        <span className="max-w-[160px] truncate">{pat.title}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Spotlight Pattern Blueprint Card */}
                {currentPattern && (() => {
                  const isPracticed = Boolean(practicedPatternIds[currentPattern.id]);
                  return (
                    <div className="mt-4 rounded-3xl border border-indigo-200/80 bg-gradient-to-br from-indigo-50/70 via-white to-cyan-50/40 p-5 dark:border-indigo-900/50 dark:from-[#1B1F44]/60 dark:via-[#131C31] dark:to-[#0F2438]/60 sm:p-6">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <CefrBadge level={currentPattern.level || patternsCefr} />
                          <span className="rounded-full bg-indigo-100 px-2.5 py-0.5 text-[11px] font-bold text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                            Pattern {patternIndex + 1} of {revisionPatterns.length}
                          </span>
                          {currentPattern.isCompletedRevision && (
                            <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-extrabold text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300">
                              Learned Revision
                            </span>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => speakText(currentPattern.title)}
                          className="inline-flex min-h-[38px] items-center gap-1.5 rounded-xl bg-white px-3 py-1.5 text-xs font-extrabold text-indigo-700 shadow-xs transition hover:bg-indigo-50 dark:bg-slate-800 dark:text-indigo-300"
                        >
                          <Volume2 className="h-4 w-4" /> Pronounce
                        </button>
                      </div>

                      <div className="mt-4 rounded-2xl border border-indigo-200/70 bg-white px-4 py-3.5 dark:border-indigo-900/40 dark:bg-slate-900">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
                          Sentence Formula
                        </p>
                        <h3 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white sm:text-2xl">
                          {currentPattern.title}
                        </h3>
                        <p className="mt-1 text-sm font-semibold text-indigo-700 dark:text-indigo-300">
                          {currentPattern.meaning}
                        </p>
                      </div>

                      {currentPattern.explanation && (
                        <p className="mt-3 rounded-2xl bg-white/80 px-4 py-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                          {currentPattern.explanation}
                        </p>
                      )}

                      {Array.isArray(currentPattern.examples) && currentPattern.examples.length > 0 && (
                        <div className="mt-4 space-y-2">
                          <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Tap any example to listen &amp; repeat
                          </p>
                          {currentPattern.examples.map((ex, exIdx) => (
                            <button
                              key={`${currentPattern.id}-ex-${exIdx}`}
                              type="button"
                              onClick={() => speakText(ex.en)}
                              className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-3.5 text-left transition hover:border-indigo-400 dark:border-slate-700 dark:bg-slate-900"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                  {ex.en}
                                </p>
                                {ex.bn && (
                                  <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                                    {ex.bn}
                                  </p>
                                )}
                              </div>
                              <span className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950 dark:text-indigo-300">
                                <Volume2 className="h-4 w-4" />
                              </span>
                            </button>
                          ))}
                        </div>
                      )}

                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            disabled={patternIndex === 0}
                            onClick={() => setPatternIndex((i) => Math.max(0, i - 1))}
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 disabled:opacity-40 dark:border-slate-700 dark:text-slate-300"
                          >
                            <ArrowLeft className="h-3.5 w-3.5" /> Prev
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setPatternIndex((i) => (i + 1) % revisionPatterns.length)
                            }
                            className="inline-flex min-h-[42px] items-center gap-1 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                          >
                            Next <ArrowRight className="h-3.5 w-3.5" />
                          </button>
                        </div>

                        <button
                          type="button"
                          onClick={() => handleMarkPatternPracticed(currentPattern.id)}
                          className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl px-4 text-xs font-extrabold transition ${
                            isPracticed
                              ? "bg-emerald-100 text-[#064E3B] dark:bg-emerald-950/70 dark:text-emerald-300"
                              : "bg-indigo-600 text-white shadow-xs hover:bg-indigo-700"
                          }`}
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          {isPracticed ? "Practiced ✓ (Next)" : "Mark Practiced & Next"}
                        </button>
                      </div>
                    </div>
                  );
                })()}
              </>
            )}

            <button
              type="button"
              disabled={savingStrand === "strand2"}
              onClick={() => handleCompletePart("strand2")}
              className="mt-5 flex min-h-[50px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0E6B3B] to-[#1D4ED8] px-5 text-sm font-extrabold text-white shadow-sm transition hover:brightness-105 disabled:opacity-60"
            >
              {savingStrand === "strand2" ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {patternDone
                ? "10 min Goal — Pattern Revision Complete!"
                : "Complete Pattern Revision (5m)"}
            </button>
          </div>
        </section>
      )}

      {/* 3-MINUTE CEFR PLACEMENT MODAL */}
      <ModalWrapper
        open={placementOpen}
        onClose={() => setPlacementOpen(false)}
        title="3-Minute CEFR Level Diagnostic (A1–C1)"
        maxWidth="max-w-2xl"
      >
        {placementResult ? (
          <div className="space-y-4">
            <div className="rounded-3xl bg-gradient-to-br from-[#064E3B] to-[#1D4ED8] p-6 text-center text-white">
              <Award className="mx-auto h-10 w-10 text-amber-300" />
              <p className="mt-2 text-xs font-bold uppercase tracking-wider text-emerald-100">
                Your Diagnosed CEFR Level
              </p>
              <h3 className="mt-1 font-display text-4xl font-extrabold">
                {placementResult.cefrLevel}
              </h3>
              <p className="mt-1 text-xs font-semibold text-emerald-100">
                Weighted Score: {placementResult.scorePercent}% ({placementResult.correctCount}/
                {placementResult.totalCount} correct)
              </p>
              <p className="mt-3 rounded-2xl bg-white/15 p-3 text-xs leading-relaxed text-white">
                {placementResult.summaryBn}
              </p>
            </div>

            <div className="space-y-2">
              {placementResult.breakdown?.map((item) => (
                <div
                  key={item.questionId}
                  className="flex items-center justify-between rounded-2xl border border-slate-200 px-3.5 py-2.5 text-xs dark:border-slate-700"
                >
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    {item.level} • {item.skill}
                  </span>
                  {item.isCorrect ? (
                    <span className="inline-flex items-center gap-1 font-extrabold text-emerald-600">
                      <CheckCircle2 className="h-4 w-4" /> Correct
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 font-extrabold text-rose-600">
                      <XCircle className="h-4 w-4" /> Review
                    </span>
                  )}
                </div>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setPlacementOpen(false)}
              className="min-h-[48px] w-full rounded-2xl bg-[#0E6B3B] text-sm font-extrabold text-white"
            >
              Start 10 min Goal ({placementResult.cefrLevel})
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Answer 6 quick questions to calibrate your daily vocabulary and spoken pattern revision CEFR levels.
            </p>
            {(placement?.questions || []).map((q, qIdx) => (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/60"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                    Q{qIdx + 1} • {q.skill}
                  </span>
                  <CefrBadge level={q.level} />
                </div>
                <p className="mt-1.5 text-sm font-bold text-slate-900 dark:text-white">
                  {q.prompt}
                </p>
                <div className="mt-2.5 space-y-2">
                  {q.options.map((opt) => {
                    const selected = placementAnswers[q.id] === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          setPlacementAnswers((prev) => ({ ...prev, [q.id]: opt.id }))
                        }
                        className={`flex min-h-[44px] w-full items-center rounded-xl border px-3.5 py-2 text-left text-xs font-semibold transition ${
                          selected
                            ? "border-[#0E6B3B] bg-emerald-50 text-[#064E3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                            : "border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        }`}
                      >
                        {opt.text}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            <button
              type="button"
              disabled={!allPlacementAnswered || submittingPlacement}
              onClick={handleSubmitPlacement}
              className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] text-sm font-extrabold text-white disabled:opacity-45"
            >
              {submittingPlacement ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Calculating Your CEFR Level...
                </>
              ) : (
                "Save My Level & Personalize 10 min Goal"
              )}
            </button>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
