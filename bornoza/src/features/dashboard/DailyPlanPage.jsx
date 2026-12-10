"use client";

import React, { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  Clock,
  Eye,
  Flame,
  Gauge,
  Headphones,
  Loader2,
  Mic,
  MicOff,
  Play,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Square,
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
import { apiRequest } from "@/lib/apiClient";
import {
  computeFluencyMetrics,
  evaluateDictationAttempt,
} from "@/lib/fourStrandsUtils";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import {
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
  speakText,
  stopSpeaking,
} from "@/lib/speech";

const STRAND_TABS = [
  { id: "strand1", shortLabel: "1. Recall & Fixes", label: "Active Recall & Mistakes", minutes: 5, icon: BookOpen },
  { id: "strand2", shortLabel: "2. Input & Dictation", label: "Audio & Dictation", minutes: 5, icon: Headphones },
  { id: "strand3", shortLabel: "3. Fluency 4/3/2", label: "Shadowing & 4/3/2", minutes: 5, icon: Gauge },
  { id: "strand4", shortLabel: "4. Output Talk", label: "Speaking Output", minutes: 5, icon: Mic },
];

const SPRINT_ROUNDS = [
  { id: "round1", label: "Round 1 • 60s", seconds: 60 },
  { id: "round2", label: "Round 2 • 45s", seconds: 45 },
  { id: "round3", label: "Round 3 • 30s", seconds: 30 },
];

export function DailyPlanPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [activeTab, setActiveTab] = useState("strand1");
  const [banner, setBanner] = useState(null);
  const [savingStrand, setSavingStrand] = useState(null);

  // Placement Diagnostic Modal
  const [placementOpen, setPlacementOpen] = useState(false);
  const [placementAnswers, setPlacementAnswers] = useState({});
  const [submittingPlacement, setSubmittingPlacement] = useState(false);
  const [placementResult, setPlacementResult] = useState(null);

  // Strand 1: Active Recall + Mistake Queue
  const [recallInputs, setRecallInputs] = useState({});
  const [recallRevealed, setRecallRevealed] = useState({});
  const [mistakeRevealed, setMistakeRevealed] = useState({});
  const [reviewingMistakeId, setReviewingMistakeId] = useState(null);

  // Strand 2: Audio-First Input + Dictation
  const [shownBnSentenceIds, setShownBnSentenceIds] = useState({});
  const [dictationInput, setDictationInput] = useState("");
  const [dictationResult, setDictationResult] = useState(null);
  const [playingPassage, setPlayingPassage] = useState(false);

  // Strand 3: Shadowing + 4/3/2 Timed Fluency
  const [shadowRate, setShadowRate] = useState(1.0);
  const [shadowPlayingIdx, setShadowPlayingIdx] = useState(-1);
  const [sprintSecondsTotal, setSprintSecondsTotal] = useState(45);
  const [sprintRemaining, setSprintRemaining] = useState(45);
  const [sprintRunning, setSprintRunning] = useState(false);
  const [retellText, setRetellText] = useState("");
  const [micListening, setMicListening] = useState(false);
  const recognizerRef = useRef(null);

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
      recognizerRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    if (!sprintRunning) return undefined;
    if (sprintRemaining <= 0) {
      setSprintRunning(false);
      if (micListening) {
        recognizerRef.current?.stop();
        setMicListening(false);
      }
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setSprintRemaining((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [sprintRunning, sprintRemaining, micListening]);

  const plan = planQuery.data ?? null;
  const placement = placementQuery.data ?? null;
  const completedStrands = plan?.todayProgress?.completedStrands || [];

  const fluencyMetrics = useMemo(() => {
    const elapsed = Math.max(10, sprintSecondsTotal - sprintRemaining || sprintSecondsTotal);
    return computeFluencyMetrics(retellText, elapsed);
  }, [retellText, sprintSecondsTotal, sprintRemaining]);

  const speakingHref = useMemo(() => {
    if (!plan?.strand4) return "/speaking";
    const params = new URLSearchParams();
    if (plan.strand4.topic) params.set("topic", plan.strand4.topic);
    if (Array.isArray(plan.strand4.targetWords) && plan.strand4.targetWords.length > 0) {
      params.set("words", plan.strand4.targetWords.join(","));
    }
    if (plan.strand4.targetPattern) params.set("pattern", plan.strand4.targetPattern);
    const qs = params.toString();
    return qs ? `/speaking?${qs}` : "/speaking";
  }, [plan]);

  const refreshPlanData = () => {
    void planQuery.refetch();
    void placementQuery.refetch();
  };

  const handleCompleteStrand = async (strandId, extra = {}) => {
    if (savingStrand) return;
    setSavingStrand(strandId);
    setBanner(null);
    try {
      const res = await apiRequest("/api/v1/student/daily-plan", {
        method: "POST",
        body: {
          strandId,
          minutesAdded: 5,
          ...extra,
        },
      });
      await queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) });
      await queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      setBanner({
        tone: "success",
        text: res.routineJustCompleted
          ? "Amazing! You completed all 4 strands of today's 20-minute routine!"
          : `Saved progress (${res.completedCount}/4 strands complete today).`,
      });
      const currentIdx = STRAND_TABS.findIndex((t) => t.id === strandId);
      if (currentIdx >= 0 && currentIdx + 1 < STRAND_TABS.length) {
        setActiveTab(STRAND_TABS[currentIdx + 1].id);
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save strand progress.",
      });
    } finally {
      setSavingStrand(null);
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

  const handleReviewMistake = async (mistakeId, wasCorrect) => {
    if (reviewingMistakeId) return;
    setReviewingMistakeId(mistakeId);
    try {
      await apiRequest("/api/v1/student/mistakes", {
        method: "POST",
        body: { mistakeId, wasCorrect },
      });
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) }),
        queryClient.invalidateQueries({ queryKey: queryKeys.speakingMistakes(uid) }),
      ]);
      setBanner({
        tone: "success",
        text: wasCorrect
          ? "Mistake reviewed — scheduled for longer-term spacing!"
          : "Marked for another review tomorrow.",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update mistake review.",
      });
    } finally {
      setReviewingMistakeId(null);
    }
  };

  const playStrand2Chain = (sentences, idx = 0) => {
    if (!sentences || idx >= sentences.length) {
      setPlayingPassage(false);
      return;
    }
    setPlayingPassage(true);
    speakText(sentences[idx].en, {
      rate: 0.92,
      onEnd: () => {
        if (idx + 1 < sentences.length) {
          playStrand2Chain(sentences, idx + 1);
        } else {
          setPlayingPassage(false);
        }
      },
      onError: () => setPlayingPassage(false),
    });
  };

  const handleCheckDictation = () => {
    const target = plan?.strand2?.passage?.dictationTarget || "";
    if (!target) return;
    const res = evaluateDictationAttempt(target, dictationInput);
    setDictationResult(res);
  };

  const playShadowSentence = (sentences, idx, chain = false) => {
    if (!sentences || idx >= sentences.length || idx < 0) {
      setShadowPlayingIdx(-1);
      return;
    }
    setShadowPlayingIdx(idx);
    speakText(sentences[idx].en, {
      rate: shadowRate,
      onEnd: () => {
        if (chain && idx + 1 < sentences.length) {
          playShadowSentence(sentences, idx + 1, true);
        } else {
          setShadowPlayingIdx(-1);
        }
      },
      onError: () => setShadowPlayingIdx(-1),
    });
  };

  const selectSprintRound = (seconds) => {
    setSprintRunning(false);
    setSprintSecondsTotal(seconds);
    setSprintRemaining(seconds);
  };

  const toggleSprintTimerAndMic = () => {
    if (sprintRunning) {
      setSprintRunning(false);
      if (micListening) {
        recognizerRef.current?.stop();
        setMicListening(false);
      }
      return;
    }
    if (sprintRemaining === 0) {
      setSprintRemaining(sprintSecondsTotal);
    }
    setSprintRunning(true);
    if (isSpeechRecognitionSupported()) {
      const rec = createSpeechRecognizer({
        lang: "en-US",
        continuous: true,
        interimResults: true,
        onTranscript: (text) => setRetellText(text),
        onError: () => setMicListening(false),
        onEnd: () => setMicListening(false),
      });
      if (rec) {
        recognizerRef.current = rec;
        setMicListening(true);
        rec.start();
      }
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
            : "Could not load your daily 4-strand plan."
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
      {/* Header Summary Hero */}
      <section className="rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#1D4ED8] p-6 text-white shadow-lg">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
                <Sparkles className="h-3.5 w-3.5" />
                Paul Nation&apos;s Four Strands • 20 Min/Day
              </span>
              {plan?.placement?.cefrLevel && <CefrBadge level={plan.placement.cefrLevel} />}
            </div>
            <h1 className="mt-2.5 font-display text-2xl font-extrabold sm:text-3xl">
              Your Daily Balanced Routine
            </h1>
            <p className="mt-1 text-sm text-emerald-100/90">
              Equal balance of Vocabulary Recall, Comprehensible Input, Fluency Speed, and Active Output.
            </p>
            {plan?.cefrLevels && (
              <div className="mt-3 flex flex-wrap items-center gap-1.5 text-[11px] font-bold">
                <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                  Vocab: {plan.cefrLevels.vocabulary}
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                  Patterns: {plan.cefrLevels.patterns}
                </span>
                <span className="rounded-full bg-white/15 px-2.5 py-0.5">
                  Reading: {plan.cefrLevels.reading}
                </span>
                <Link
                  href="/profile"
                  className="rounded-full bg-white/25 px-2.5 py-0.5 underline-offset-2 hover:bg-white/35 hover:underline"
                >
                  Edit CEFR in Profile
                </Link>
              </div>
            )}
          </div>

          <div className="flex flex-col items-start gap-2 sm:items-end">
            <button
              type="button"
              onClick={handleOpenPlacement}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-white px-4 py-2 text-xs font-extrabold text-[#064E3B] shadow-sm transition hover:bg-emerald-50"
            >
              <Target className="h-4 w-4" />
              {plan?.placement?.completed ? "Retake 3-Min Level Check" : "Take 3-Min Level Check"}
            </button>
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-100">
              <Flame className="h-3.5 w-3.5 text-amber-300" />
              {plan?.todayProgress?.totalRoutinesCompleted || 0} full routines completed
            </span>
          </div>
        </div>

        {/* 4-Strand Progress Bar */}
        <div className="mt-5 rounded-2xl bg-black/20 p-4 backdrop-blur-xs">
          <div className="flex items-center justify-between text-xs font-bold">
            <span>
              Today&apos;s Progress: {plan?.todayProgress?.completedCount || 0} of 4 Strands
            </span>
            <span>{plan?.todayProgress?.percentComplete || 0}%</span>
          </div>
          <div className="mt-2 h-2.5 w-full overflow-hidden rounded-full bg-white/20">
            <div
              className="h-full rounded-full bg-gradient-to-r from-amber-300 via-emerald-300 to-cyan-300 transition-all duration-300"
              style={{ width: `${plan?.todayProgress?.percentComplete || 0}%` }}
            />
          </div>
        </div>
      </section>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {/* Strand Switcher */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {STRAND_TABS.map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          const isDone = completedStrands.includes(tab.id);
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                stopSpeaking();
                setPlayingPassage(false);
                setShadowPlayingIdx(-1);
                setActiveTab(tab.id);
              }}
              className={`flex min-h-[56px] flex-col justify-between rounded-2xl border p-3.5 text-left transition ${
                isActive
                  ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#064E3B] shadow-xs dark:border-emerald-500 dark:bg-[#133A29] dark:text-emerald-200"
                  : "border-slate-200 bg-white text-slate-700 hover:border-emerald-300 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <Icon className="h-4 w-4 shrink-0" />
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                ) : (
                  <span className="text-[10px] font-bold opacity-70">{tab.minutes}m</span>
                )}
              </div>
              <span className="mt-2 text-xs font-extrabold">{tab.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* STRAND 1: ACTIVE RECALL, PATTERN & MISTAKE FIXES */}
      {activeTab === "strand1" && plan && (
        <section className="space-y-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {plan.strand1.title}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  See the Bangla meaning and recall the English word before revealing it.
                </p>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                <Clock className="h-3.5 w-3.5" /> ~5 min
              </span>
            </div>

            {plan.strand1.words.length === 0 ? (
              <p className="mt-4 rounded-2xl bg-slate-50 p-4 text-sm text-slate-500 dark:bg-slate-900">
                No vocabulary cards available yet — explore the Vocabulary Hub to add words!
              </p>
            ) : (
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {plan.strand1.words.map((w) => {
                  const typed = (recallInputs[w.id] || "").trim().toLowerCase();
                  const expected = w.word.trim().toLowerCase();
                  const isCorrect = typed.length > 0 && typed === expected;
                  const isOpen = Boolean(recallRevealed[w.id]) || isCorrect;

                  return (
                    <div
                      key={w.id}
                      className={`rounded-2xl border p-4 transition ${
                        isCorrect
                          ? "border-emerald-300 bg-emerald-50/70 dark:border-emerald-800 dark:bg-emerald-950/30"
                          : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            {w.isDueReview ? "Due SRS Review" : "Level Match"} • {w.partOfSpeech}
                          </span>
                          <p className="mt-1 font-display text-base font-extrabold text-slate-900 dark:text-white">
                            {w.meaning}
                          </p>
                        </div>
                        <CefrBadge level={w.level} />
                      </div>

                      <div className="mt-3 flex gap-2">
                        <input
                          type="text"
                          value={recallInputs[w.id] || ""}
                          onChange={(e) =>
                            setRecallInputs((prev) => ({ ...prev, [w.id]: e.target.value }))
                          }
                          placeholder="Type English word..."
                          className="min-h-[44px] min-w-0 flex-1 rounded-xl border border-slate-200 bg-white px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            setRecallRevealed((prev) => ({ ...prev, [w.id]: !prev[w.id] }))
                          }
                          className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          {isOpen ? "Hide" : "Reveal"}
                        </button>
                      </div>

                      {isOpen && (
                        <div className="mt-3 rounded-xl bg-white/90 p-3 text-xs dark:bg-slate-800/80">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-display text-sm font-extrabold text-[#0E6B3B] dark:text-emerald-300">
                              {w.word} {isCorrect && "✓"}
                            </span>
                            <button
                              type="button"
                              onClick={() => speakText(w.word)}
                              className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950 dark:text-emerald-300"
                              aria-label={`Pronounce ${w.word}`}
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                          {w.exampleEn && (
                            <p className="mt-1.5 font-medium text-slate-700 dark:text-slate-200">
                              &ldquo;{w.exampleEn}&rdquo;
                            </p>
                          )}
                          {w.exampleBn && (
                            <p className="mt-0.5 text-slate-500 dark:text-slate-400">
                              {w.exampleBn}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Pattern Highlight */}
          {plan.strand1.pattern && (
            <div className="rounded-3xl border border-indigo-200 bg-indigo-50/60 p-5 dark:border-indigo-900/60 dark:bg-indigo-950/25">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                    Today&apos;s Core Spoken Pattern
                  </span>
                  <h3 className="mt-1 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                    {plan.strand1.pattern.title}
                  </h3>
                  <p className="text-sm font-semibold text-indigo-900/80 dark:text-indigo-200">
                    {plan.strand1.pattern.meaning}
                  </p>
                </div>
                <CefrBadge level={plan.strand1.pattern.level} />
              </div>
              {plan.strand1.pattern.examples?.length > 0 && (
                <div className="mt-3 space-y-2">
                  {plan.strand1.pattern.examples.map((ex, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between gap-3 rounded-2xl bg-white/90 px-3.5 py-2.5 dark:bg-slate-900/70"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                          {ex.en}
                        </p>
                        {ex.bn && (
                          <p className="text-xs text-slate-500 dark:text-slate-400">{ex.bn}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => speakText(ex.en)}
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                        aria-label="Listen to pattern example"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Mistake Recycling Queue */}
          <div className="rounded-3xl border border-amber-200 bg-amber-50/70 p-5 dark:border-amber-900/50 dark:bg-amber-950/20">
            <div className="flex items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-extrabold text-amber-950 dark:text-amber-200">
                  Speaking Mistakes to Fix ({plan.strand1.dueMistakes.length})
                </h3>
                <p className="text-xs text-amber-900/75 dark:text-amber-300/80">
                  Mistakes caught by your AI Coach return here at 1-day and 3-day spacing.
                </p>
              </div>
              <Link
                href="/speaking"
                className="text-xs font-bold text-amber-900 underline dark:text-amber-300"
              >
                Open Studio
              </Link>
            </div>

            {plan.strand1.dueMistakes.length === 0 ? (
              <p className="mt-3 rounded-2xl bg-white/80 p-3.5 text-xs font-semibold text-slate-600 dark:bg-slate-900/60 dark:text-slate-300">
                No due speaking mistakes today — great accuracy! Speak with the AI Partner to keep building fluency.
              </p>
            ) : (
              <div className="mt-3 space-y-2.5">
                {plan.strand1.dueMistakes.map((m) => {
                  const revealed = Boolean(mistakeRevealed[m.id]);
                  return (
                    <div
                      key={m.id}
                      className="rounded-2xl border border-amber-200/80 bg-white p-4 dark:border-amber-900/40 dark:bg-slate-900/80"
                    >
                      <p className="text-xs font-bold uppercase text-rose-600 dark:text-rose-400">
                        You said ({m.topic}):
                      </p>
                      <p className="mt-1 text-sm font-semibold text-slate-800 dark:text-slate-100">
                        &ldquo;{m.original}&rdquo;
                      </p>

                      {!revealed ? (
                        <button
                          type="button"
                          onClick={() =>
                            setMistakeRevealed((prev) => ({ ...prev, [m.id]: true }))
                          }
                          className="mt-3 inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-amber-100 px-3.5 text-xs font-bold text-amber-900 dark:bg-amber-950 dark:text-amber-200"
                        >
                          <Eye className="h-3.5 w-3.5" /> Try fixing first, then reveal correction
                        </button>
                      ) : (
                        <div className="mt-3 space-y-2 rounded-xl bg-emerald-50/70 p-3 text-xs dark:bg-emerald-950/30">
                          <div className="flex items-center justify-between gap-2">
                            <p className="font-bold text-emerald-800 dark:text-emerald-300">
                              ✓ {m.corrected}
                            </p>
                            <button
                              type="button"
                              onClick={() => speakText(m.corrected, { rate: 0.88 })}
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-white text-emerald-700 shadow-2xs dark:bg-slate-800 dark:text-emerald-300"
                              aria-label="Hear corrected sentence"
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                          {m.explanationBn && (
                            <p className="text-slate-700 dark:text-slate-300">{m.explanationBn}</p>
                          )}
                          <div className="flex flex-wrap gap-2 pt-1">
                            <button
                              type="button"
                              disabled={reviewingMistakeId === m.id}
                              onClick={() => handleReviewMistake(m.id, true)}
                              className="min-h-[40px] rounded-xl bg-[#0E6B3B] px-3.5 text-xs font-bold text-white disabled:opacity-50"
                            >
                              Got It (Space 3d+)
                            </button>
                            <button
                              type="button"
                              disabled={reviewingMistakeId === m.id}
                              onClick={() => handleReviewMistake(m.id, false)}
                              className="min-h-[40px] rounded-xl border border-amber-300 bg-white px-3.5 text-xs font-bold text-amber-900 dark:border-amber-800 dark:bg-slate-800 dark:text-amber-200"
                            >
                              Review Again Tomorrow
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

          <button
            type="button"
            disabled={savingStrand === "strand1"}
            onClick={() => handleCompleteStrand("strand1")}
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            {savingStrand === "strand1" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {completedStrands.includes("strand1")
              ? "Strand 1 Completed • Continue to Strand 2"
              : "Complete Strand 1 & Continue"}
          </button>
        </section>
      )}

      {/* STRAND 2: MEANING-FOCUSED INPUT & DICTATION */}
      {activeTab === "strand2" && plan && (
        <section className="space-y-5">
          {plan.strand2.passage ? (
            <>
              <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <CefrBadge level={plan.strand2.passage.level} />
                      <span className="text-xs font-bold text-teal-700 dark:text-teal-300">
                        Audio-First Comprehension
                      </span>
                    </div>
                    <h2 className="mt-1.5 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      {plan.strand2.passage.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      if (playingPassage) {
                        stopSpeaking();
                        setPlayingPassage(false);
                      } else {
                        playStrand2Chain(plan.strand2.passage.sentences, 0);
                      }
                    }}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-xs font-extrabold text-white"
                  >
                    {playingPassage ? <Square className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                    {playingPassage ? "Stop Audio" : "Listen to Passage"}
                  </button>
                </div>

                <div className="mt-4 space-y-2.5">
                  {plan.strand2.passage.sentences.map((s, idx) => {
                    const key = s.sentenceId || String(idx);
                    const bnOpen = Boolean(shownBnSentenceIds[key]);
                    return (
                      <div
                        key={key}
                        className="rounded-2xl border border-slate-200 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <p className="flex-1 text-sm leading-relaxed text-slate-800 dark:text-slate-100">
                            {s.en}
                          </p>
                          <div className="flex shrink-0 items-center gap-1.5">
                            {s.bn && (
                              <button
                                type="button"
                                onClick={() =>
                                  setShownBnSentenceIds((prev) => ({
                                    ...prev,
                                    [key]: !prev[key],
                                  }))
                                }
                                className={`h-9 rounded-full border px-2.5 text-xs font-extrabold ${
                                  bnOpen
                                    ? "border-[#0F766E] bg-[#0F766E] text-white"
                                    : "border-teal-200 bg-white text-teal-800 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-200"
                                }`}
                              >
                                BN
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => speakText(s.en, { rate: 0.92 })}
                              className="flex h-9 w-9 items-center justify-center rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                              aria-label={`Play sentence ${idx + 1}`}
                            >
                              <Volume2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                        {bnOpen && s.bn && (
                          <p className="mt-2 rounded-xl bg-teal-50 px-3 py-2 text-xs text-teal-900 dark:bg-teal-950/40 dark:text-teal-200">
                            {s.bn}
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Dictation Drill */}
              {plan.strand2.passage.dictationTarget && (
                <div className="rounded-3xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-900/60 dark:bg-teal-950/25">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 className="font-display text-base font-extrabold text-teal-950 dark:text-teal-200">
                        Dictation Ear Check
                      </h3>
                      <p className="text-xs text-teal-900/75 dark:text-teal-300/80">
                        Listen carefully without looking and type the exact sentence you hear.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        speakText(plan.strand2.passage.dictationTarget, { rate: 0.85 })
                      }
                      className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-xs font-extrabold text-white"
                    >
                      <Volume2 className="h-4 w-4" /> Play Target Sentence (0.85x)
                    </button>
                  </div>

                  <div className="mt-3 flex flex-col gap-2.5 sm:flex-row">
                    <input
                      type="text"
                      value={dictationInput}
                      onChange={(e) => setDictationInput(e.target.value)}
                      placeholder="Type the exact sentence you heard..."
                      className="min-h-[46px] flex-1 rounded-2xl border border-teal-200 bg-white px-4 text-sm text-slate-900 outline-none focus:border-[#0F766E] dark:border-teal-800 dark:bg-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={!dictationInput.trim()}
                      onClick={handleCheckDictation}
                      className="min-h-[46px] rounded-2xl bg-slate-900 px-5 text-xs font-extrabold text-white disabled:opacity-40 dark:bg-emerald-600"
                    >
                      Check Dictation
                    </button>
                  </div>

                  {dictationResult && (
                    <div className="mt-4 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-900">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                          Word Accuracy ({dictationResult.matchedCount}/{dictationResult.totalWords})
                        </span>
                        <span
                          className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                            dictationResult.passed
                              ? "bg-emerald-100 text-emerald-800"
                              : "bg-amber-100 text-amber-800"
                          }`}
                        >
                          {dictationResult.accuracyPercent}%
                        </span>
                      </div>
                      <div className="mt-2.5 flex flex-wrap gap-1.5">
                        {dictationResult.tokens.map((tok, i) => (
                          <span
                            key={i}
                            className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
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
            </>
          ) : (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
              Open Reading Practice to browse all passages at your level.
            </div>
          )}

          <button
            type="button"
            disabled={savingStrand === "strand2"}
            onClick={() =>
              handleCompleteStrand("strand2", {
                dictationCount: dictationResult?.passed ? 1 : 0,
              })
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0D9488] disabled:opacity-60"
          >
            {savingStrand === "strand2" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {completedStrands.includes("strand2")
              ? "Strand 2 Completed • Continue to Strand 3"
              : "Complete Strand 2 & Continue"}
          </button>
        </section>
      )}

      {/* STRAND 3: FLUENCY DEVELOPMENT (SHADOWING + 4/3/2 SPRINT) */}
      {activeTab === "strand3" && plan && (
        <section className="space-y-5">
          <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Shadowing Drill: {plan.strand3.passageTitle}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  Shadow along out loud at 0.85x, then push up to 1.15x natural speed.
                </p>
              </div>
              <div className="flex items-center gap-1.5 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {[0.85, 1.0, 1.15].map((rate) => (
                  <button
                    key={rate}
                    type="button"
                    onClick={() => setShadowRate(rate)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                      shadowRate === rate
                        ? "bg-white text-[#0E6B3B] shadow-2xs dark:bg-slate-800 dark:text-emerald-300"
                        : "text-slate-500"
                    }`}
                  >
                    {rate}x
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 space-y-2.5">
              {plan.strand3.sentences.map((s, idx) => (
                <div
                  key={s.sentenceId || idx}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                    shadowPlayingIdx === idx
                      ? "border-indigo-400 bg-indigo-50 dark:border-indigo-700 dark:bg-indigo-950/40"
                      : "border-slate-200 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-900/60"
                  }`}
                >
                  <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">{s.en}</p>
                  <button
                    type="button"
                    onClick={() => playShadowSentence(plan.strand3.sentences, idx, true)}
                    className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300"
                    aria-label="Shadow from this sentence"
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* 4/3/2 Timed Fluency Retelling */}
          <div className="rounded-3xl border border-indigo-200 bg-indigo-50/70 p-5 dark:border-indigo-900/60 dark:bg-indigo-950/25">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
                  Paul Nation&apos;s 4/3/2 Fluency Technique
                </span>
                <h3 className="mt-1 font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Timed Retelling Sprint
                </h3>
                <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                  {plan.strand3.retellPrompt}
                </p>
              </div>
              <div className="rounded-2xl bg-white px-4 py-2 text-center shadow-2xs dark:bg-slate-900">
                <span className="font-display text-2xl font-extrabold text-indigo-700 dark:text-indigo-300">
                  {sprintRemaining}s
                </span>
              </div>
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              {SPRINT_ROUNDS.map((r) => (
                <button
                  key={r.id}
                  type="button"
                  onClick={() => selectSprintRound(r.seconds)}
                  className={`min-h-[40px] rounded-xl px-3.5 text-xs font-extrabold transition ${
                    sprintSecondsTotal === r.seconds
                      ? "bg-indigo-700 text-white"
                      : "border border-indigo-200 bg-white text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
                  }`}
                >
                  {r.label}
                </button>
              ))}
            </div>

            <div className="mt-3 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={toggleSprintTimerAndMic}
                className={`inline-flex min-h-[46px] items-center gap-2 rounded-2xl px-5 text-xs font-extrabold text-white shadow-sm ${
                  sprintRunning ? "animate-pulse bg-rose-600" : "bg-indigo-700 hover:bg-indigo-800"
                }`}
              >
                {sprintRunning ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {sprintRunning ? "Stop Sprint" : "Start Sprint (Timer + Mic)"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setSprintRunning(false);
                  setSprintRemaining(sprintSecondsTotal);
                  setRetellText("");
                }}
                className="inline-flex min-h-[46px] items-center gap-1.5 rounded-2xl border border-indigo-200 bg-white px-4 text-xs font-bold text-indigo-900 dark:border-indigo-800 dark:bg-slate-900 dark:text-indigo-200"
              >
                <RotateCcw className="h-3.5 w-3.5" /> Reset
              </button>
            </div>

            <textarea
              rows={3}
              value={retellText}
              onChange={(e) => setRetellText(e.target.value)}
              placeholder="Your spoken transcript appears here — or type quickly for 30–60s without pausing..."
              className="mt-3 w-full rounded-2xl border border-indigo-200 bg-white p-3.5 text-sm text-slate-900 outline-none focus:border-indigo-600 dark:border-indigo-800 dark:bg-slate-900 dark:text-white"
            />

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-2xl bg-white/90 px-4 py-2.5 text-xs font-bold dark:bg-slate-900/70">
              <span className="text-slate-600 dark:text-slate-300">
                Words: {fluencyMetrics.wordCount} • Speed: {fluencyMetrics.wpm} WPM
              </span>
              <span className="rounded-full bg-indigo-100 px-3 py-0.5 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300">
                {fluencyMetrics.band}
              </span>
            </div>
          </div>

          <button
            type="button"
            disabled={savingStrand === "strand3"}
            onClick={() =>
              handleCompleteStrand("strand3", {
                wpm: fluencyMetrics.wpm,
              })
            }
            className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#312E81] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-indigo-800 disabled:opacity-60"
          >
            {savingStrand === "strand3" ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <CheckCircle2 className="h-4 w-4" />
            )}
            {completedStrands.includes("strand3")
              ? "Strand 3 Completed • Continue to Strand 4"
              : "Complete Strand 3 & Continue"}
          </button>
        </section>
      )}

      {/* STRAND 4: TARGETED MEANING-FOCUSED OUTPUT */}
      {activeTab === "strand4" && plan && (
        <section className="space-y-5">
          <div className="rounded-3xl border border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50 p-6 dark:border-orange-900/50 dark:from-orange-950/30 dark:to-amber-950/20">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-orange-500/15 px-3 py-1 text-[11px] font-extrabold text-orange-800 dark:text-orange-300">
              <Mic className="h-3.5 w-3.5" /> Forced Active Output • ~5 min
            </span>
            <h2 className="mt-2 font-display text-xl font-extrabold text-slate-900 dark:text-white">
              {plan.strand4.title}
            </h2>
            <p className="mt-1 text-sm text-slate-700 dark:text-slate-200">
              {plan.strand4.speakingPrompt}
            </p>

            {plan.strand4.targetWords.length > 0 && (
              <div className="mt-4">
                <p className="text-xs font-bold uppercase tracking-wider text-orange-800 dark:text-orange-300">
                  Target Words to Use Today
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {plan.strand4.targetWords.map((w) => (
                    <span
                      key={w}
                      className="rounded-full border border-orange-200 bg-white px-3.5 py-1 text-xs font-extrabold text-slate-800 dark:border-orange-900/60 dark:bg-slate-900 dark:text-slate-100"
                    >
                      {w}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {plan.strand4.targetPattern && (
              <div className="mt-3 rounded-2xl border border-orange-200/80 bg-white/80 p-3 text-xs dark:border-orange-900/50 dark:bg-slate-900/70">
                <span className="font-bold text-orange-700 dark:text-orange-300">
                  Target Pattern:
                </span>{" "}
                <span className="font-extrabold text-slate-900 dark:text-white">
                  {plan.strand4.targetPattern}
                </span>
              </div>
            )}

            <div className="mt-5 flex flex-col gap-3 sm:flex-row">
              <Link
                href={speakingHref}
                className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-orange-500 to-amber-500 px-5 text-sm font-extrabold text-white shadow-sm transition hover:brightness-95"
              >
                Launch Guided AI Speaking
                <ArrowRight className="h-4 w-4" />
              </Link>
              <button
                type="button"
                disabled={savingStrand === "strand4"}
                onClick={() => handleCompleteStrand("strand4")}
                className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0B552F] disabled:opacity-60"
              >
                {savingStrand === "strand4" ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="h-4 w-4" />
                )}
                {completedStrands.includes("strand4")
                  ? "Strand 4 Completed!"
                  : "Mark Strand 4 Complete"}
              </button>
            </div>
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
              Start Personalized Plan ({placementResult.cefrLevel})
            </button>
          </div>
        ) : (
          <div className="space-y-4">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Answer 6 quick questions to calibrate your daily vocabulary, reading level, and speaking coach.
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
                "Save My Level & Personalize Plan"
              )}
            </button>
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
