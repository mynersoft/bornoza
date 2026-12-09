"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ChevronRight,
  History,
  Loader2,
  Sparkles,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { BORNOZA_DISTRICTS, GAMES_ROUTE_BASE } from "@/lib/games/constants";
import { queryKeys } from "@/lib/queryClient";
import { GameResultView } from "./GameResultView";

function formatDateTime(value) {
  if (!value) return "Completed";
  try {
    return new Date(value).toLocaleString("en-GB", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return "Completed";
  }
}

export function GameHistoryPage() {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";

  const [gameTypeFilter, setGameTypeFilter] = useState("");
  const [page, setPage] = useState(1);
  const [selectedResult, setSelectedResult] = useState(null);
  const [loadingSessionId, setLoadingSessionId] = useState(null);
  const [detailError, setDetailError] = useState(null);

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesHistory(uid, gameTypeFilter || "all", page),
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams();
      qs.set("page", String(page));
      qs.set("limit", "15");
      if (gameTypeFilter) qs.set("gameType", gameTypeFilter);
      return apiRequest(`/api/games/history?${qs.toString()}`, { signal });
    },
    enabled: Boolean(firebaseUser?.uid),
  });

  const handleOpenSession = async (sessionId) => {
    setLoadingSessionId(sessionId);
    setDetailError(null);
    try {
      const detail = await apiRequest(`/api/games/session/${sessionId}`);
      setSelectedResult(detail);
    } catch (err) {
      setDetailError(err?.message || "Could not load session details.");
    } finally {
      setLoadingSessionId(null);
    }
  };

  if (selectedResult) {
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => setSelectedResult(null)}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-extrabold text-slate-700 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          Back to Match History
        </button>
        <GameResultView
          result={selectedResult}
          questions={selectedResult.feedback || []}
          onBackToCity={() => router.push(GAMES_ROUTE_BASE)}
        />
      </div>
    );
  }

  const items = data?.items || [];
  const pagination = data?.pagination || { page: 1, totalPages: 1 };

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
          <p className="text-xs font-extrabold uppercase tracking-wider text-blue-600 dark:text-blue-400">
            Bornoza City • Completed Rounds
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Game History
          </h1>
        </div>
      </div>

      {/* Game Type Filter Pills */}
      <div className="flex flex-wrap gap-1.5 rounded-3xl border border-slate-200 bg-white p-3.5 dark:border-slate-800 dark:bg-[#131C31]">
        <button
          type="button"
          onClick={() => {
            setGameTypeFilter("");
            setPage(1);
          }}
          className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition ${
            gameTypeFilter === ""
              ? "bg-[#0E6B3B] text-white"
              : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
          }`}
        >
          All Districts
        </button>
        {BORNOZA_DISTRICTS.map((d) => (
          <button
            key={d.gameType}
            type="button"
            onClick={() => {
              setGameTypeFilter(d.gameType);
              setPage(1);
            }}
            className={`min-h-[38px] rounded-full px-3.5 text-xs font-bold transition ${
              gameTypeFilter === d.gameType
                ? "bg-[#0E6B3B] text-white"
                : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            {d.name}
          </button>
        ))}
      </div>

      {detailError && (
        <StatusBanner tone="error" message={detailError} onDismiss={() => setDetailError(null)} />
      )}

      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error.message || "Could not load game history."} onRetry={refetch} />
      ) : items.length === 0 ? (
        <div className="flex flex-col items-center justify-center rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#131C31]">
          <History className="h-10 w-10 text-slate-400" />
          <h2 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
            No Completed Rounds Yet
          </h2>
          <p className="mt-1 max-w-sm text-xs text-slate-500 dark:text-slate-400">
            Finish a game in any Bornoza City district to review your XP breakdown, Bangla meanings, and explanations here.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {items.map((session) => {
            const loadingThis = loadingSessionId === session.sessionId;
            return (
              <button
                key={session.sessionId}
                type="button"
                disabled={Boolean(loadingSessionId)}
                onClick={() => handleOpenSession(session.sessionId)}
                className="flex w-full items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 text-left shadow-xs transition hover:border-[#0E6B3B] disabled:opacity-70 dark:border-slate-800 dark:bg-[#131C31]"
              >
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/70 dark:text-emerald-300">
                      {session.districtName}
                    </span>
                    <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 dark:bg-blue-950/70 dark:text-blue-300">
                      {session.cefrLevel || "ALL"}
                    </span>
                    {session.mode !== "standard" && (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold capitalize text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                        {session.mode.replace("_", " ")}
                      </span>
                    )}
                  </div>
                  <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {session.gameName}
                  </p>
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    {session.correctAnswers}/{session.totalQuestions} correct ({session.accuracyPercent}%) •{" "}
                    {formatDateTime(session.completedAt)}
                  </p>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  <span className="inline-flex items-center gap-1 rounded-2xl bg-emerald-50 px-3 py-1.5 font-display text-sm font-extrabold text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300">
                    <Sparkles className="h-3.5 w-3.5" />
                    +{Number(session.score || 0).toLocaleString()} XP
                  </span>
                  {loadingThis ? (
                    <Loader2 className="h-5 w-5 animate-spin text-[#0E6B3B]" />
                  ) : (
                    <ChevronRight className="h-5 w-5 text-slate-400" />
                  )}
                </div>
              </button>
            );
          })}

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
