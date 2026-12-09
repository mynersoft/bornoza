"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  Crown,
  Flame,
  Shield,
  Trophy,
  Users,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { GAMES_ROUTE_BASE, GAME_XP_RULES, LEAGUE_TIERS } from "@/lib/games/constants";
import { queryKeys } from "@/lib/queryClient";

const TIER_META = {
  bronze: {
    label: "Bronze",
    hint: "< 3,000 XP",
    badge: "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300",
  },
  silver: {
    label: "Silver",
    hint: "3,000+ XP",
    badge: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
  },
  gold: {
    label: "Gold",
    hint: "10,000+ XP",
    badge: "bg-yellow-100 text-yellow-800 dark:bg-yellow-950/70 dark:text-yellow-300",
  },
};

export function LeaderboardPage() {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";

  const [scope, setScope] = useState("weekly");
  const [selectedTier, setSelectedTier] = useState("");
  const [page, setPage] = useState(1);

  const { data: catalog } = useQuery({
    queryKey: queryKeys.gamesCatalog(uid, "ALL"),
    queryFn: ({ signal }) => apiRequest("/api/games/catalog", { signal }),
    enabled: Boolean(firebaseUser?.uid),
  });

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesLeaderboard(uid, scope, selectedTier || "my", page),
    queryFn: ({ signal }) => {
      const qs = new URLSearchParams();
      qs.set("scope", scope);
      qs.set("page", String(page));
      qs.set("limit", "30");
      if (scope === "weekly" && selectedTier) {
        qs.set("tier", selectedTier);
      }
      return apiRequest(`/api/games/leaderboard?${qs.toString()}`, { signal });
    },
    enabled: Boolean(firebaseUser?.uid),
  });

  const stats = catalog?.stats || {};
  const ownRank = data?.ownRank || null;
  const items = data?.items || [];
  const activeTier = selectedTier || data?.tier || ownRank?.leagueTier || "bronze";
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
          <p className="text-xs font-extrabold uppercase tracking-wider text-amber-600 dark:text-amber-400">
            Bornoza City • Competitive Leagues
          </p>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Weekly Leagues &amp; Leaderboard
          </h1>
        </div>
      </div>

      {/* Streaks & Freeze Protection Card */}
      <section className="grid gap-3 sm:grid-cols-2">
        <div className="flex items-center gap-3 rounded-3xl border border-amber-200 bg-amber-50/75 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-300">
              Current &amp; Best Streak
            </p>
            <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {stats.currentStreak || 0}d streak • Best {stats.longestStreak || 0}d
            </p>
          </div>
        </div>

        <div className="flex items-center gap-3 rounded-3xl border border-cyan-200 bg-cyan-50/75 p-4 dark:border-cyan-900/50 dark:bg-cyan-950/30">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-cyan-600 text-white">
            <Shield className="h-6 w-6" />
          </div>
          <div>
            <p className="text-[11px] font-bold uppercase tracking-wider text-cyan-700 dark:text-cyan-300">
              Streak Freeze Shield
            </p>
            <p className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              {stats.streakFreezes ?? GAME_XP_RULES.DEFAULT_STREAK_FREEZES} available
            </p>
            <p className="text-[11px] text-cyan-900/75 dark:text-cyan-200/80">
              Automatically protects your streak if you miss 1 day.
            </p>
          </div>
        </div>
      </section>

      {/* Scope & Tier Controls */}
      <section className="space-y-3 rounded-[26px] border border-slate-200 bg-white p-4 shadow-xs dark:border-slate-800 dark:bg-[#131C31]">
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => {
              setScope("weekly");
              setPage(1);
            }}
            className={`min-h-[44px] rounded-2xl text-xs font-extrabold transition ${
              scope === "weekly"
                ? "bg-[#0E6B3B] text-white"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            Weekly League (30 Learners)
          </button>
          <button
            type="button"
            onClick={() => {
              setScope("all_time");
              setPage(1);
            }}
            className={`min-h-[44px] rounded-2xl text-xs font-extrabold transition ${
              scope === "all_time"
                ? "bg-[#0E6B3B] text-white"
                : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            All-Time City XP
          </button>
        </div>

        {scope === "weekly" && (
          <div className="grid grid-cols-3 gap-2">
            {LEAGUE_TIERS.map((tierKey) => {
              const meta = TIER_META[tierKey];
              const isActive = activeTier === tierKey;
              return (
                <button
                  key={tierKey}
                  type="button"
                  onClick={() => {
                    setSelectedTier(tierKey);
                    setPage(1);
                  }}
                  className={`flex min-h-[52px] flex-col items-center justify-center rounded-2xl border-2 px-2 py-1.5 transition ${
                    isActive
                      ? "border-[#0E6B3B] bg-emerald-50 dark:border-emerald-400 dark:bg-emerald-950/40"
                      : "border-slate-200 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <span className="font-display text-xs font-extrabold text-slate-900 dark:text-white">
                    {meta.label}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-500 dark:text-slate-400">
                    {meta.hint}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </section>

      {/* Own Rank Banner */}
      {ownRank && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-3xl bg-gradient-to-r from-[#0F172A] to-[#0E6B3B] p-4 text-white shadow-sm">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 font-display text-lg font-extrabold">
              #{ownRank.rank}
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-emerald-200">
                Your Standing {scope === "weekly" && ownRank.groupId ? `• ${ownRank.groupId}` : ""}
              </p>
              <p className="font-display text-base font-extrabold capitalize">
                {ownRank.leagueTier} League • {Number(ownRank.xp || 0).toLocaleString()} XP
              </p>
            </div>
          </div>
          {data?.weekKey && scope === "weekly" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
              <Users className="h-3.5 w-3.5" />
              {data.weekKey}
            </span>
          )}
        </div>
      )}

      {/* Standings List */}
      {isLoading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error.message || "Could not load leaderboard."} onRetry={refetch} />
      ) : items.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-400">
          No players placed in this league group yet this week. Play a round to enter the standings!
        </div>
      ) : (
        <div className="space-y-2.5">
          {items.map((row) => {
            const tierStyle = TIER_META[row.leagueTier || "bronze"]?.badge || TIER_META.bronze.badge;
            return (
              <div
                key={`${row.rank}-${row.displayName}-${row.isSelf ? "self" : "peer"}`}
                className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 transition ${
                  row.isSelf
                    ? "border-[#0E6B3B] bg-emerald-50/70 dark:border-emerald-400 dark:bg-emerald-950/35"
                    : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                }`}
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl font-display text-sm font-extrabold ${
                      row.rank === 1
                        ? "bg-yellow-400 text-slate-950"
                        : row.rank === 2
                          ? "bg-slate-300 text-slate-900"
                          : row.rank === 3
                            ? "bg-amber-600 text-white"
                            : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-200"
                    }`}
                  >
                    {row.rank === 1 ? <Crown className="h-4 w-4" /> : `#${row.rank}`}
                  </div>

                  <StudentAvatar name={row.displayName} photoUrl={row.photoUrl} size="sm" />

                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {row.displayName}
                        {row.isSelf && " (You)"}
                      </p>
                      {row.learningLevel && <CefrBadge level={row.learningLevel} />}
                    </div>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px]">
                      <span className={`rounded-full px-2 py-0.5 font-bold capitalize ${tierStyle}`}>
                        {row.leagueTier || "bronze"}
                      </span>
                      {typeof row.currentStreak === "number" && (
                        <span className="font-semibold text-slate-500 dark:text-slate-400">
                          {row.currentStreak}d streak
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                <div className="shrink-0 text-right">
                  <p className="inline-flex items-center gap-1 font-display text-sm font-extrabold text-[#0E6B3B] dark:text-emerald-300">
                    <Trophy className="h-3.5 w-3.5 text-amber-500" />
                    {Number(row.xp || 0).toLocaleString()} XP
                  </p>
                </div>
              </div>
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
