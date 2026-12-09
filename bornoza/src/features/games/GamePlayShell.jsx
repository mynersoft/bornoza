"use client";

import React, { useEffect, useMemo, useState } from "react";
import dynamic from "next/dynamic";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Clock,
  Lightbulb,
  Loader2,
  Sparkles,
  Volume2,
  VolumeX,
} from "lucide-react";
import { apiRequest } from "@/lib/apiClient";
import { GAME_XP_RULES } from "@/lib/games/constants";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { useAuth } from "@/components/providers/AuthContext";
import { LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useGameSound } from "./useGameSound";

const WordHeistGame = dynamic(
  () => import("./games/WordHeistGame").then((m) => m.WordHeistGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);
const CaseFilesGame = dynamic(
  () => import("./games/CaseFilesGame").then((m) => m.CaseFilesGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);
const AwkwardMomentsGame = dynamic(
  () => import("./games/AwkwardMomentsGame").then((m) => m.AwkwardMomentsGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);
const IdiomEscapeGame = dynamic(
  () => import("./games/IdiomEscapeGame").then((m) => m.IdiomEscapeGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);
const SentenceBattleGame = dynamic(
  () => import("./games/SentenceBattleGame").then((m) => m.SentenceBattleGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);
const StoryRelayGame = dynamic(
  () => import("./games/StoryRelayGame").then((m) => m.StoryRelayGame),
  { loading: () => <LoadingSkeleton rows={2} /> }
);

function renderGamePlaceholder(gameType) {
  return (
    <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
      Unsupported game type: <strong>{gameType}</strong>
    </div>
  );
}

function hasAnswerValue(gameType, value, secondaryValue) {
  if (gameType === "word_heist") return typeof value === "string" && value.trim().length > 0;
  if (gameType === "case_files") {
    return (
      Array.isArray(value) &&
      value.length > 0 &&
      value.every((f) => f.wrong && String(f.correction || "").trim().length > 0)
    );
  }
  if (gameType === "story_relay") {
    return typeof value === "string" && value.trim().length > 0 && Boolean(secondaryValue);
  }
  return Boolean(value && (typeof value !== "string" || value.trim().length > 0));
}

export function GamePlayShell({ session, onExit, onCompleted }) {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";
  const { muted, toggleMute, playTap, playSuccess, playError, playComplete } = useGameSound();

  const questions = useMemo(
    () => (Array.isArray(session?.questions) ? session.questions : []),
    [session]
  );
  const totalQuestions = questions.length;
  const secondsPerQuestion = Number(session?.secondsPerQuestion) || 40;

  const [currentIndex, setCurrentIndex] = useState(0);
  const [answersMap, setAnswersMap] = useState({});
  const [secondaryMap, setSecondaryMap] = useState({});
  const [hintsUsedMap, setHintsUsedMap] = useState({});
  const [elapsedMap, setElapsedMap] = useState({});
  const [secondsLeft, setSecondsLeft] = useState(secondsPerQuestion);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState(null);

  const currentQuestion = questions[currentIndex] || null;
  const qid = currentQuestion?.id || "";
  const currentValue = answersMap[qid];
  const currentSecondary = secondaryMap[qid];
  const currentHintShown = Boolean(hintsUsedMap[qid]);

  // Reset per-question timer when advancing
  useEffect(() => {
    setSecondsLeft(secondsPerQuestion);
  }, [currentIndex, secondsPerQuestion]);

  useEffect(() => {
    if (!currentQuestion || sheetOpen || submitting) return undefined;
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [currentQuestion, sheetOpen, submitting]);

  // Auto-open lock sheet if timer expires on current question
  useEffect(() => {
    if (secondsLeft === 0 && !sheetOpen && currentQuestion && !submitting) {
      playError();
      setElapsedMap((prev) => ({ ...prev, [qid]: secondsPerQuestion }));
      setSheetOpen(true);
    }
  }, [secondsLeft, sheetOpen, currentQuestion, submitting, playError, qid, secondsPerQuestion]);

  const hintCount = Object.values(hintsUsedMap).filter(Boolean).length;
  const answeredCount = Object.keys(elapsedMap).length;
  const estimatedXP = Math.max(
    0,
    answeredCount * GAME_XP_RULES.CORRECT_BASE_XP - hintCount * GAME_XP_RULES.HINT_XP_PENALTY
  );

  const timerPercent = Math.max(0, Math.min(100, (secondsLeft / secondsPerQuestion) * 100));
  const timerColorClass =
    timerPercent > 55
      ? "bg-emerald-500"
      : timerPercent > 25
        ? "bg-amber-500"
        : "bg-rose-500";

  const handleUseHint = () => {
    if (!currentQuestion || currentHintShown || sheetOpen) return;
    playTap();
    setHintsUsedMap((prev) => ({ ...prev, [qid]: true }));
  };

  const handleLockAnswer = () => {
    if (!currentQuestion || sheetOpen) return;
    const spent = Math.max(1, secondsPerQuestion - secondsLeft);
    setElapsedMap((prev) => ({ ...prev, [qid]: spent }));
    playSuccess();
    setSheetOpen(true);
  };

  const handleAdvanceOrSubmit = async () => {
    if (currentIndex < totalQuestions - 1) {
      playTap();
      setSheetOpen(false);
      setCurrentIndex((prev) => prev + 1);
      return;
    }

    // Final batched submission to server (only network call during play)
    setSubmitting(true);
    setSubmitError(null);
    try {
      const payloadAnswers = questions.map((q) => {
        const id = q.id;
        return {
          questionId: id,
          answer: answersMap[id] ?? null,
          secondaryAnswer: secondaryMap[id] ?? null,
          elapsedSeconds: elapsedMap[id] ?? Math.max(1, secondsPerQuestion - secondsLeft),
          hintUsed: Boolean(hintsUsedMap[id]),
        };
      });

      const result = await apiRequest("/api/games/session/submit", {
        method: "POST",
        body: {
          sessionId: session.sessionId,
          answers: payloadAnswers,
        },
      });

      playComplete();
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "games"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      onCompleted?.(result, questions);
    } catch (err) {
      playError();
      setSubmitError(err?.message || "Failed to submit round. Please retry.");
      setSubmitting(false);
    }
  };

  if (!currentQuestion) {
    return null;
  }

  const canLock = hasAnswerValue(currentQuestion.gameType, currentValue, currentSecondary);
  const isLast = currentIndex >= totalQuestions - 1;

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {/* Top Bar */}
      <header className="flex items-center justify-between gap-2 rounded-2xl border border-slate-200 bg-white px-3 py-2.5 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
        <button
          type="button"
          onClick={onExit}
          aria-label="Exit game"
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>

        <div className="min-w-0 flex-1 text-center">
          <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
            {session.gameName || session.gameType}
          </p>
          <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
            Progress {currentIndex + 1}/{totalQuestions} • CEFR {currentQuestion.cefrLevel || "B1"}
          </p>
        </div>

        <div className="flex items-center gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" />
            ~{estimatedXP} XP
          </span>
          <button
            type="button"
            onClick={toggleMute}
            aria-label={muted ? "Unmute sound effects" : "Mute sound effects"}
            className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {/* Timer Bar (Green -> Amber -> Red) */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="inline-flex items-center gap-1 text-slate-500 dark:text-slate-400">
            <Clock className="h-3.5 w-3.5" />
            Question Timer
          </span>
          <span
            className={
              secondsLeft <= 8
                ? "text-rose-600 dark:text-rose-400"
                : "text-slate-700 dark:text-slate-200"
            }
          >
            {secondsLeft}s
          </span>
        </div>
        <div
          role="progressbar"
          aria-valuenow={secondsLeft}
          aria-valuemin={0}
          aria-valuemax={secondsPerQuestion}
          className="h-2.5 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800"
        >
          <div
            className={`h-full rounded-full transition-all duration-500 ${timerColorClass}`}
            style={{ width: `${timerPercent}%` }}
          />
        </div>
      </div>

      {submitError && (
        <StatusBanner
          tone="error"
          message={submitError}
          onDismiss={() => setSubmitError(null)}
        />
      )}

      {/* Main Question Card */}
      <div className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-800 dark:bg-[#131C31] sm:p-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
              {currentQuestion.cefrLevel || "B1"}
            </span>
            <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
              {currentQuestion.difficulty || "medium"}
            </span>
            {currentQuestion.topic && (
              <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300">
                {currentQuestion.topic}
              </span>
            )}
          </div>
          <span className="text-xs font-extrabold text-amber-600 dark:text-amber-400">
            +{GAME_XP_RULES.CORRECT_BASE_XP} XP / Fast +{GAME_XP_RULES.FAST_CORRECT_BONUS_XP}
          </span>
        </div>

        {/* Dynamic Per-Game UI */}
        {currentQuestion.gameType === "word_heist" && (
          <WordHeistGame
            question={currentQuestion}
            value={currentValue}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
          />
        )}
        {currentQuestion.gameType === "case_files" && (
          <CaseFilesGame
            question={currentQuestion}
            value={currentValue}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
          />
        )}
        {currentQuestion.gameType === "awkward_moments" && (
          <AwkwardMomentsGame
            question={currentQuestion}
            value={currentValue}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
          />
        )}
        {currentQuestion.gameType === "idiom_escape" && (
          <IdiomEscapeGame
            question={currentQuestion}
            value={currentValue}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
          />
        )}
        {currentQuestion.gameType === "sentence_battle" && (
          <SentenceBattleGame
            question={currentQuestion}
            value={currentValue}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
          />
        )}
        {currentQuestion.gameType === "story_relay" && (
          <StoryRelayGame
            question={currentQuestion}
            value={currentValue}
            secondaryValue={currentSecondary}
            disabled={sheetOpen || submitting}
            onTap={playTap}
            onChange={(val) => setAnswersMap((prev) => ({ ...prev, [qid]: val }))}
            onSecondaryChange={(val) =>
              setSecondaryMap((prev) => ({ ...prev, [qid]: val }))
            }
          />
        )}
        {![
          "word_heist",
          "case_files",
          "awkward_moments",
          "idiom_escape",
          "sentence_battle",
          "story_relay",
        ].includes(currentQuestion.gameType) && renderGamePlaceholder(currentQuestion.gameType)}

        {/* Hint Box */}
        {currentHintShown && currentQuestion.hint && (
          <div className="mt-4 flex items-start gap-2 rounded-2xl border border-amber-200 bg-amber-50/80 p-3.5 text-xs font-medium text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
            <Lightbulb className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
            <div>
              <span className="font-bold">Hint (-{GAME_XP_RULES.HINT_XP_PENALTY} XP): </span>
              {currentQuestion.hint}
            </div>
          </div>
        )}
      </div>

      {/* Bottom Hint + Submit Controls (min 48px) */}
      {!sheetOpen && (
        <div className="flex gap-3">
          <button
            type="button"
            disabled={currentHintShown || !currentQuestion.hint || submitting}
            onClick={handleUseHint}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-5 text-sm font-bold text-amber-900 transition hover:bg-amber-100 disabled:opacity-45 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200"
          >
            <Lightbulb className="h-4 w-4" />
            {currentHintShown ? "Hint Used" : `Hint (-${GAME_XP_RULES.HINT_XP_PENALTY} XP)`}
          </button>

          <button
            type="button"
            disabled={!canLock || submitting}
            onClick={handleLockAnswer}
            className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-6 text-sm font-extrabold text-white transition hover:bg-[#0B552F] disabled:opacity-45"
          >
            {isLast ? "Lock Final Answer" : "Submit Answer"}
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Slide-Up Feedback Sheet after locking answer */}
      {sheetOpen && (
        <div
          role="region"
          aria-live="polite"
          className="rounded-3xl border-2 border-[#0E6B3B]/40 bg-white p-5 shadow-lg transition-transform dark:border-emerald-500/40 dark:bg-[#131C31]"
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-6 w-6 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
              <div>
                <h4 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {secondsLeft === 0 ? "Time's Up — Answer Recorded" : "Answer Locked!"}
                </h4>
                <p className="text-xs text-slate-600 dark:text-slate-300">
                  {isLast
                    ? "Submit your round now for official server XP, Bangla meanings, and explanations."
                    : "Continue to the next question. Full explanations & Bangla meanings unlock at round end."}
                </p>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={submitting}
            onClick={handleAdvanceOrSubmit}
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-sm font-extrabold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Grading Round &amp; Updating XP...
              </>
            ) : isLast ? (
              <>
                Finish &amp; Reveal Explanations
                <Sparkles className="h-4 w-4" />
              </>
            ) : (
              <>
                Next Question ({currentIndex + 2}/{totalQuestions})
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>
      )}
    </div>
  );
}
