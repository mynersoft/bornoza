"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  CalendarCheck2,
  CheckCircle2,
  Flame,
  Loader2,
  Play,
  Shield,
  Sparkles,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { GAMES_ROUTE_BASE, GAME_XP_RULES } from "@/lib/games/constants";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { GamePlayShell } from "./GamePlayShell";
import { GameResultView } from "./GameResultView";

export function DailyChallengePage() {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";

  const [activeSession, setActiveSession] = useState(null);
  const [completedResult, setCompletedResult] = useState(null);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const {
    data: daily,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesDailyChallenge(uid),
    queryFn: ({ signal }) => apiRequest("/api/games/daily-challenge", { signal }),
    enabled: Boolean(firebaseUser?.uid),
  });

  const { data: catalog } = useQuery({
    queryKey: queryKeys.gamesCatalog(uid, "ALL"),
    queryFn: ({ signal }) => apiRequest("/api/games/catalog", { signal }),
    enabled: Boolean(firebaseUser?.uid),
  });

  const stats = catalog?.stats || {};

  const handleStartDaily = async () => {
    if (!daily?.gameType) return;
    setStarting(true);
    setErrorMsg(null);
    setCompletedResult(null);
    try {
      const started = await apiRequest("/api/games/session/start", {
        method: "POST",
        body: {
          gameType: daily.gameType,
          difficulty: daily.difficulty || "medium",
          mode: "daily_challenge",
          count: daily.questionCount || 5,
        },
      });
      setSessionQuestions(started.questions || []);
      setActiveSession(started);
    } catch (err) {
      setErrorMsg(err?.message || "Could not start today's Daily Challenge.");
    } finally {
      setStarting(false);
    }
  };

  if (completedResult) {
    return (
      <GameResultView
        result={completedResult}
        questions={sessionQuestions}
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
          void queryClient.invalidateQueries({ queryKey: queryKeys.gamesDailyChallenge(uid) });
          void queryClient.invalidateQueries({ queryKey: ["user", uid, "games"] });
        }}
      />
    );
  }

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
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Bornoza City • Featured Event
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Daily Challenge
          </h1>
        </div>
      </div>

      {isLoading ? (
        <LoadingSkeleton rows={2} />
      ) : error ? (
        <ErrorCard message={error.message || "Failed to load Daily Challenge."} onRetry={refetch} />
      ) : (
        <div className="space-y-4">
          {errorMsg && (
            <StatusBanner
              tone="error"
              message={errorMsg}
              onDismiss={() => setErrorMsg(null)}
            />
          )}

          {/* Streak & Freeze Status Strip */}
          <div className="grid grid-cols-2 gap-3">
            <div className="flex items-center gap-3 rounded-3xl border border-amber-200/80 bg-amber-50/75 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white">
                <Flame className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Daily Streak
                </p>
                <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {stats.currentStreak || 0} days
                </p>
              </div>
            </div>

            <div className="flex items-center gap-3 rounded-3xl border border-cyan-200/80 bg-cyan-50/75 p-4 dark:border-cyan-900/50 dark:bg-cyan-950/30">
              <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-cyan-600 text-white">
                <Shield className="h-5 w-5" />
              </div>
              <div>
                <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
                  Streak Freezes
                </p>
                <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  {stats.streakFreezes ?? GAME_XP_RULES.DEFAULT_STREAK_FREEZES} ready
                </p>
              </div>
            </div>
          </div>

          {/* Main Challenge Card */}
          <section className="overflow-hidden rounded-[28px] border border-amber-200 bg-white shadow-sm dark:border-amber-900/50 dark:bg-[#131C31]">
            <div className="bg-gradient-to-br from-amber-500 via-orange-600 to-rose-600 p-6 text-white">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 rounded-full bg-white/20 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider">
                  <CalendarCheck2 className="h-3.5 w-3.5" />
                  {daily?.dateKey || "Today"}
                </span>
                <span className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-xs font-extrabold text-orange-700">
                  <Sparkles className="h-3.5 w-3.5" />
                  +{daily?.bonusXP || GAME_XP_RULES.DAILY_CHALLENGE_XP} Bonus XP
                </span>
              </div>

              <h2 className="mt-4 font-display text-2xl font-extrabold">
                {daily?.title || "Bornoza Daily Challenge"}
              </h2>
              <p className="mt-1.5 text-sm text-amber-50">
                {daily?.description || "Complete today's featured district round for +500 bonus XP."}
              </p>
            </div>

            <div className="space-y-4 p-6">
              <div className="grid grid-cols-3 gap-2 text-center">
                <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    District
                  </p>
                  <p className="mt-0.5 truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {daily?.districtName || "City Hub"}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Game
                  </p>
                  <p className="mt-0.5 truncate text-xs font-extrabold text-slate-900 dark:text-white">
                    {daily?.gameName || daily?.gameType || "Challenge"}
                  </p>
                </div>
                <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900/70">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Questions
                  </p>
                  <p className="mt-0.5 text-xs font-extrabold text-slate-900 dark:text-white">
                    {daily?.questionCount || 5} • {daily?.difficulty || "medium"}
                  </p>
                </div>
              </div>

              {daily?.completedToday ? (
                <div className="flex flex-col items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50/80 p-5 text-center dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <CheckCircle2 className="h-8 w-8 text-emerald-600 dark:text-emerald-400" />
                  <p className="font-display text-base font-extrabold text-emerald-900 dark:text-emerald-200">
                    Daily Challenge Completed Today!
                  </p>
                  <p className="text-xs text-emerald-800/80 dark:text-emerald-300/80">
                    You already claimed today&apos;s +{daily?.bonusXP || GAME_XP_RULES.DAILY_CHALLENGE_XP} XP bonus. Come back tomorrow (Dhaka time) for a new district challenge.
                  </p>
                  <button
                    type="button"
                    onClick={() => router.push(GAMES_ROUTE_BASE)}
                    className="mt-2 inline-flex min-h-[48px] items-center justify-center rounded-2xl bg-[#0E6B3B] px-5 text-xs font-extrabold text-white hover:bg-[#0B552F]"
                  >
                    Explore Other Districts
                  </button>
                </div>
              ) : !daily?.available ? (
                <StatusBanner
                  tone="warning"
                  message="No active questions are seeded for today's challenge yet."
                />
              ) : (
                <button
                  type="button"
                  disabled={starting}
                  onClick={handleStartDaily}
                  className="inline-flex min-h-[52px] w-full items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#0E6B3B] to-[#15803D] px-6 text-sm font-extrabold text-white shadow-sm transition hover:opacity-95 disabled:opacity-50"
                >
                  {starting ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      Launching Daily Challenge...
                    </>
                  ) : (
                    <>
                      <Play className="h-4 w-4" />
                      Play Daily Challenge (+{daily?.bonusXP || GAME_XP_RULES.DAILY_CHALLENGE_XP} XP)
                    </>
                  )}
                </button>
              )}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
