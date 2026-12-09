"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookMarked,
  CheckCircle2,
  Clock,
  Loader2,
  Play,
  RefreshCw,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { BORNOZA_DISTRICTS, GAMES_ROUTE_BASE } from "@/lib/games/constants";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { GamePlayShell } from "./GamePlayShell";
import { GameResultView } from "./GameResultView";

function formatShortDate(dateValue) {
  if (!dateValue) return "Scheduled";
  try {
    return new Date(dateValue).toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
    });
  } catch {
    return "Scheduled";
  }
}

export function MistakeReviewPage() {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";

  const [dueOnly, setDueOnly] = useState(false);
  const [gameTypeFilter, setGameTypeFilter] = useState("");
  const [page, setPage] = useState(1);

  const [activeSession, setActiveSession] = useState(null);
  const [completedResult, setCompletedResult] = useState(null);
  const [sessionQuestions, setSessionQuestions] = useState([]);
  const [starting, setStarting] = useState(false);
  const [errorMsg, setErrorMsg] = useState(null);

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesMistakes(uid, gameTypeFilter || "all", dueOnly, page),
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams();
      qs.set("dueOnly", String(dueOnly));
      qs.set("page", String(page));
      qs.set("limit", "15");
      if (gameTypeFilter) qs.set("gameType", gameTypeFilter);
      return apiRequest(`/api/games/mistakes?${qs.toString()}`, { signal });
    },
    enabled: Boolean(firebaseUser?.uid),
  });

  const items = data?.items || [];
  const dueCount = Number(data?.dueCount || 0);
  const totalUnresolved = Number(data?.totalUnresolved || 0);
  const pagination = data?.pagination || { page: 1, totalPages: 1 };

  const handleStartReview = async () => {
    setStarting(true);
    setErrorMsg(null);
    setCompletedResult(null);
    try {
      const body = { mode: "mistake_review", count: 8 };
      if (gameTypeFilter) body.gameType = gameTypeFilter;
      const started = await apiRequest("/api/games/session/start", {
        method: "POST",
        body,
      });
      setSessionQuestions(started.questions || []);
      setActiveSession(started);
    } catch (err) {
      setErrorMsg(err?.message || "Could not start mistake review round.");
    } finally {
      setStarting(false);
    }
  };

  if (completedResult) {
    return (
      <GameResultView
        result={completedResult}
        questions={sessionQuestions}
        onPlayAgain={totalUnresolved > 0 ? handleStartReview : undefined}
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
          void queryClient.invalidateQueries({ queryKey: ["user", uid, "games"] });
        }}
      />
    );
  }

  return (
    <div className="mx-auto max-w-3xl space-y-5">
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
          <p className="text-xs font-extrabold uppercase tracking-wider text-rose-600 dark:text-rose-400">
            Spaced-Repetition Queue (1d → 3d → 7d)
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Mistake Bank
          </h1>
        </div>
      </div>

      {/* Summary & Action Card */}
      <section className="rounded-[26px] border border-slate-200 bg-white p-5 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <BookMarked className="h-6 w-6" />
            </div>
            <div>
              <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                {dueCount} due now • {totalUnresolved} total unresolved
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Answer a saved mistake correctly 2 times across spaced intervals to graduate it.
              </p>
            </div>
          </div>

          <button
            type="button"
            disabled={starting || totalUnresolved === 0}
            onClick={handleStartReview}
            className="inline-flex min-h-[48px] items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-sm font-extrabold text-white transition hover:bg-[#0B552F] disabled:opacity-45"
          >
            {starting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Loading Review...
              </>
            ) : (
              <>
                <Play className="h-4 w-4" />
                Start Review Round
              </>
            )}
          </button>
        </div>

        {/* Filters */}
        <div className="mt-4 space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
          <div className="flex gap-2">
            <button
              type="button"
              onClick={() => {
                setDueOnly(false);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-extrabold transition ${
                !dueOnly
                  ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              All Unresolved ({totalUnresolved})
            </button>
            <button
              type="button"
              onClick={() => {
                setDueOnly(true);
                setPage(1);
              }}
              className={`min-h-[40px] rounded-xl px-4 text-xs font-extrabold transition ${
                dueOnly
                  ? "bg-rose-600 text-white"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              Due Now ({dueCount})
            </button>
          </div>

          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => {
                setGameTypeFilter("");
                setPage(1);
              }}
              className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition ${
                gameTypeFilter === ""
                  ? "bg-[#0E6B3B] text-white"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              All Games
            </button>
            {BORNOZA_DISTRICTS.map((d) => (
              <button
                key={d.gameType}
                type="button"
                onClick={() => {
                  setGameTypeFilter(d.gameType);
                  setPage(1);
                }}
                className={`min-h-[36px] rounded-full px-3 text-xs font-bold transition ${
                  gameTypeFilter === d.gameType
                    ? "bg-[#0E6B3B] text-white"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                {d.name}
              </button>
            ))}
          </div>
        </div>
      </section>

      {errorMsg && (
        <StatusBanner tone="error" message={errorMsg} onDismiss={() => setErrorMsg(null)} />
      )}

      {/* Mistake List */}
      {isLoading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error.message || "Could not load mistake queue."} onRetry={refetch} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-emerald-200 bg-emerald-50/70 p-8 text-center dark:border-emerald-900/50 dark:bg-emerald-950/25">
          <CheckCircle2 className="h-10 w-10 text-emerald-600 dark:text-emerald-400" />
          <h2 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {dueOnly ? "No Mistakes Due Right Now" : "Mistake Bank is Clean!"}
          </h2>
          <p className="mt-1 max-w-sm text-xs text-slate-600 dark:text-slate-300">
            Wrong answers from your Bornoza City rounds automatically appear here so you can practice them until mastered.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((item) => (
            <article
              key={item.mistakeId}
              className="rounded-3xl border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#131C31]"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-extrabold text-slate-700 dark:bg-slate-800 dark:text-slate-200">
                    {item.gameName}
                  </span>
                  <span className="rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-extrabold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                    {item.cefrLevel || "B1"}
                  </span>
                  {item.topic && (
                    <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300">
                      {item.topic}
                    </span>
                  )}
                </div>

                {item.isDue ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-extrabold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                    <RefreshCw className="h-3 w-3" />
                    Due Now
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    <Clock className="h-3 w-3" />
                    Next: {formatShortDate(item.nextReviewAt)}
                  </span>
                )}
              </div>

              <p className="mt-2.5 text-sm font-bold text-slate-900 dark:text-white">
                {item.questionPreview}
              </p>

              <p className="mt-2 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                Missed {item.wrongCount}x • Streak reviews passed: {item.reviewCount}/2
              </p>
            </article>
          ))}

          {pagination.totalPages > 1 && (
            <div className="flex items-center justify-between pt-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
                className="min-h-[44px] rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 disabled:opacity-40 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
              >
                Previous
              </button>
              <span className="text-xs font-bold text-slate-500">
                Page {page} of {pagination.totalPages}
              </span>
              <button
                type="button"
                disabled={page >= pagination.totalPages}
                onClick={() => setPage((p) => p + 1)}
                className="min-h-[44px] rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 disabled:opacity-40 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
