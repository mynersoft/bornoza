"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Info,
  Loader2,
  Lock,
  Play,
  Sparkles,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import {
  DISTRICT_BY_GAME_TYPE,
  GAME_CEFR_FILTER_OPTIONS,
  GAME_SESSION_DIFFICULTIES,
  GAMES_ROUTE_BASE,
} from "@/lib/games/constants";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { GamePlayShell } from "./GamePlayShell";
import { GameResultView } from "./GameResultView";

const INSTRUCTIONS_BY_GAME = {
  word_heist: [
    "Tap the scrambled letter tiles or type the correct B1-B2 English word.",
    "Answer within 8 seconds for +50 fast bonus XP!",
    "Hints deduct 30 XP; full Bangla meanings appear after round submission.",
  ],
  case_files: [
    "Read the humorous police crime report carefully.",
    "Tap the incorrect words inside the report and type their grammar fixes.",
    "Covers tenses, articles, prepositions, conditionals, and subject-verb agreement.",
  ],
  idiom_escape: [
    "Solve 5 idiom clues in the room to escape.",
    "Pick the true figurative meaning instead of the literal trap.",
  ],
  awkward_moments: [
    "Read the real-life situation and pick the most natural reply.",
    "After submitting, check your Politeness Meter and Naturalness Meter.",
  ],
  sentence_battle: [
    "Arrange the word tiles into a grammatically correct sentence.",
    "Funny but grammatically valid sentences earn +50 bonus XP!",
  ],
  story_relay: [
    "Write one sentence using the 5 prompt words, then pick the best continuation.",
    "Evaluated with transparent rule-based checks (word count, required words, punctuation).",
  ],
};

export function GameDistrictPage({ gameType }) {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";

  const districtFallback = DISTRICT_BY_GAME_TYPE[gameType];
  const [difficulty, setDifficulty] = useState("medium");
  const [cefrLevel, setCefrLevel] = useState(null);
  const [activeSession, setActiveSession] = useState(null);
  const [completedResult, setCompletedResult] = useState(null);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const {
    data: catalog,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesCatalog(uid, cefrLevel || "ALL"),
    queryFn: ({ signal }) =>
      apiRequest(
        `/api/games/catalog${cefrLevel ? `?cefrLevel=${cefrLevel}` : ""}`,
        { signal }
      ),
    enabled: Boolean(firebaseUser?.uid),
  });

  if (!districtFallback) {
    return (
      <ErrorCard
        message="Unknown Bornoza City district."
        onRetry={() => router.push(GAMES_ROUTE_BASE)}
      />
    );
  }

  const district =
    catalog?.districts?.find((d) => d.gameType === gameType) || districtFallback;
  const effectiveCefr = cefrLevel || catalog?.activeCefrFilter || "ALL";
  const instructions = INSTRUCTIONS_BY_GAME[gameType] || [];

  const handleCefrChange = async (nextCefr) => {
    setCefrLevel(nextCefr);
    try {
      await apiRequest("/api/games/preferences", {
        method: "PATCH",
        body: { preferredCefrLevel: nextCefr },
      });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "games", "catalog"] });
    } catch {
      // Non-fatal preference save failure; session start still sends cefrLevel
    }
  };

  const handleStartRound = async () => {
    setStarting(true);
    setErrorMsg(null);
    setCompletedResult(null);
    try {
      const started = await apiRequest("/api/games/session/start", {
        method: "POST",
        body: {
          gameType,
          difficulty,
          cefrLevel: effectiveCefr,
          mode: "standard",
        },
      });
      setSessionQuestions(started.questions || []);
      setActiveSession(started);
    } catch (err) {
      setErrorMsg(err?.message || "Unable to start game session.");
    } finally {
      setStarting(false);
    }
  };

  if (completedResult) {
    return (
      <GameResultView
        result={completedResult}
        questions={sessionQuestions}
        onPlayAgain={() => {
          setCompletedResult(null);
          setActiveSession(null);
          void handleStartRound();
        }}
        onBackToCity={() => router.push(GAMES_ROUTE_BASE)}
      />
    );
  }

  if (activeSession) {
    return (
      <GamePlayShell
        session={activeSession}
        onExit={() => setActiveSession(null)}
        onCompleted={(res, qs) => {
          setActiveSession(null);
          setSessionQuestions(qs);
          setCompletedResult(res);
        }}
      />
    );
  }

  const isUnlocked = district.isUnlocked !== false;

  return (
    <div className="mx-auto max-w-2xl space-y-5">
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={() => router.push(GAMES_ROUTE_BASE)}
          aria-label="Back to Bornoza City"
          className="flex h-12 w-12 items-center justify-center rounded-2xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
        >
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <p className="text-xs font-extrabold uppercase tracking-wider text-[#0E6B3B] dark:text-emerald-300">
            {district.districtName}
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {district.name}
          </h1>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : error ? (
        <ErrorCard message={error.message} onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <StatusBanner
              tone="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {/* Instructions Card */}
          <div className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Info className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
              How to Play
            </div>
            <p className="mt-2 text-sm text-slate-700 dark:text-slate-200">{district.tagline}</p>
            <ul className="mt-3 list-disc space-y-1.5 pl-5 text-xs text-slate-600 dark:text-slate-300">
              {instructions.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          </div>

          {/* CEFR + Difficulty Select */}
          <div className="space-y-4 rounded-[26px] border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                CEFR Level
              </p>
              <div className="grid grid-cols-3 gap-2">
                {GAME_CEFR_FILTER_OPTIONS.map((lvl) => (
                  <button
                    key={lvl}
                    type="button"
                    onClick={() => handleCefrChange(lvl)}
                    className={`min-h-[48px] rounded-2xl border-2 text-xs font-extrabold transition ${
                      effectiveCefr === lvl
                        ? "border-[#0E6B3B] bg-emerald-50 text-[#0E6B3B] dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {lvl === "ALL" ? "All (B1-B2)" : lvl}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Difficulty
              </p>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                {GAME_SESSION_DIFFICULTIES.map((diff) => (
                  <button
                    key={diff}
                    type="button"
                    onClick={() => setDifficulty(diff)}
                    className={`min-h-[48px] rounded-2xl border-2 text-xs font-extrabold capitalize transition ${
                      difficulty === diff
                        ? "border-[#0E6B3B] bg-emerald-50 text-[#0E6B3B] dark:border-emerald-400 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-slate-200 bg-slate-50 text-slate-700 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300"
                    }`}
                  >
                    {diff}
                  </button>
                ))}
              </div>
            </div>

            {!isUnlocked ? (
              <div className="flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-xs font-bold text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200">
                <Lock className="h-5 w-5 shrink-0" />
                <span>
                  This district unlocks at {district.unlockXP} total XP (you need{" "}
                  {district.xpRemainingToUnlock} more XP in open districts).
                </span>
              </div>
            ) : (
              <button
                type="button"
                disabled={starting || (district.totalQuestionCount ?? 1) === 0}
                onClick={handleStartRound}
                className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-6 text-sm font-extrabold text-white shadow-sm transition hover:bg-[#0B552F] disabled:opacity-50"
              >
                {starting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Preparing Round...
                  </>
                ) : (
                  <>
                    <Play className="h-4 w-4" />
                    Start Round ({district.questionsPerRound || 6} Questions)
                    <Sparkles className="h-4 w-4" />
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
