"use client";

import React, { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookMarked,
  CalendarCheck2,
  Flame,
  Gamepad2,
  History,
  Lock,
  Shield,
  Sparkles,
  Trophy,
  Unlock,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { GAME_CEFR_FILTER_OPTIONS, GAMES_ROUTE_BASE } from "@/lib/games/constants";
import { queryClient, queryKeys } from "@/lib/queryClient";

export function BornozaCityHub() {
  const { firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";
  const [selectedCefr, setSelectedCefr] = useState(null);
  const [savingCefr, setSavingCefr] = useState(false);
  const [banner, setBanner] = useState(null);

  const effectiveCefrQuery = selectedCefr || "ALL";
  const {
    data: catalog,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.gamesCatalog(uid, effectiveCefrQuery),
    queryFn: ({ signal }) =>
      apiRequest(
        `/api/games/catalog${selectedCefr ? `?cefrLevel=${selectedCefr}` : ""}`,
        { signal }
      ),
    enabled: Boolean(firebaseUser?.uid),
  });

  const activeCefr = selectedCefr || catalog?.activeCefrFilter || "ALL";
  const stats = catalog?.stats || {};
  const districts = catalog?.districts || [];
  const daily = catalog?.dailyChallenge || null;
  const dueMistakes = Number(catalog?.dueMistakesCount || 0);

  const handleChangeCefr = async (nextCefr) => {
    setSelectedCefr(nextCefr);
    setSavingCefr(true);
    setBanner(null);
    try {
      await apiRequest("/api/games/preferences", {
        method: "PATCH",
        body: { preferredCefrLevel: nextCefr },
      });
      await queryClient.invalidateQueries({ queryKey: ["user", uid, "games", "catalog"] });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err?.message || "Could not save CEFR preference.",
      });
    } finally {
      setSavingCefr(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Bornoza City Hero Header */}
      <section className="overflow-hidden rounded-[28px] bg-gradient-to-br from-[#0F172A] via-[#064E3B] to-[#0E6B3B] p-6 text-white shadow-lg">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-extrabold uppercase tracking-wider text-emerald-100">
              <Gamepad2 className="h-3.5 w-3.5" />
              Bornoza City • CEFR {activeCefr === "ALL" ? "B1-B2" : activeCefr}
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
              Bornoza Games
            </h1>
            <p className="mt-1 text-sm font-medium text-emerald-100">
              Play. Think. Laugh. Improve. Explore 6 city districts, earn XP, and master real English.
            </p>
          </div>

          {/* CEFR Level Switcher */}
          <div className="rounded-2xl bg-white/10 p-2.5 backdrop-blur-xs">
            <p className="mb-1.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-100">
              Select CEFR Level
            </p>
            <div className="flex gap-1.5">
              {GAME_CEFR_FILTER_OPTIONS.map((lvl) => {
                const isSelected = activeCefr === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={savingCefr}
                    onClick={() => handleChangeCefr(lvl)}
                    className={`min-h-[40px] rounded-xl px-3.5 text-xs font-extrabold transition ${
                      isSelected
                        ? "bg-white text-[#064E3B] shadow-xs"
                        : "bg-white/10 text-white hover:bg-white/20"
                    }`}
                  >
                    {lvl === "ALL" ? "All (B1-B2)" : lvl}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* City Stats Bar */}
        <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <p className="text-[11px] font-bold text-emerald-100/80">Total City XP</p>
            <p className="mt-0.5 font-display text-xl font-extrabold">
              {Number(stats.totalXP || 0).toLocaleString()}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <p className="flex items-center gap-1 text-[11px] font-bold text-amber-200">
              <Flame className="h-3.5 w-3.5" />
              Daily Streak
            </p>
            <p className="mt-0.5 font-display text-xl font-extrabold">
              {stats.currentStreak || 0}d{" "}
              <span className="inline-flex items-center gap-0.5 text-xs font-bold text-cyan-200">
                <Shield className="h-3.5 w-3.5" />
                {stats.streakFreezes ?? 1}
              </span>
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <p className="flex items-center gap-1 text-[11px] font-bold text-yellow-200">
              <Trophy className="h-3.5 w-3.5" />
              Weekly League
            </p>
            <p className="mt-0.5 font-display text-xl font-extrabold capitalize">
              {catalog?.weeklyLeague?.tier || stats.leagueTier || "bronze"}
            </p>
          </div>
          <div className="rounded-2xl bg-white/10 px-4 py-3">
            <p className="text-[11px] font-bold text-emerald-100/80">Accuracy</p>
            <p className="mt-0.5 font-display text-xl font-extrabold">
              {stats.accuracyPercent || 0}%
            </p>
          </div>
        </div>
      </section>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Daily Challenge + Retention Quick Nav */}
      <section className="grid gap-3 md:grid-cols-4">
        <Link
          href={`${GAMES_ROUTE_BASE}/daily-challenge`}
          prefetch={false}
          className="flex items-center justify-between gap-3 rounded-3xl border border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50 p-4 transition hover:-translate-y-0.5 dark:border-amber-900/50 dark:from-amber-950/35 dark:to-orange-950/25 md:col-span-2"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-amber-500 text-white">
              <CalendarCheck2 className="h-6 w-6" />
            </div>
            <div>
              <span className="inline-flex items-center gap-1 text-[10px] font-extrabold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                <Sparkles className="h-3 w-3" />
                Daily Challenge • +{daily?.bonusXP || 500} XP
              </span>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                {daily?.title || "Today's Featured District"}
              </p>
              <p className="text-xs text-slate-600 dark:text-slate-300">
                {daily?.completedToday ? "Completed today ✓" : "Play once today for bonus XP"}
              </p>
            </div>
          </div>
          <ArrowRight className="h-5 w-5 shrink-0 text-amber-700 dark:text-amber-300" />
        </Link>

        <Link
          href={`${GAMES_ROUTE_BASE}/mistakes`}
          prefetch={false}
          className="flex items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-4 transition hover:border-[#0E6B3B] dark:border-slate-800 dark:bg-[#131C31]"
        >
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              <BookMarked className="h-5 w-5" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Mistake Bank
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                {dueMistakes} due for review
              </p>
            </div>
          </div>
          <ArrowRight className="h-4 w-4 text-slate-400" />
        </Link>

        <div className="grid grid-cols-2 gap-3">
          <Link
            href={`${GAMES_ROUTE_BASE}/leaderboard`}
            prefetch={false}
            className="flex flex-col justify-center rounded-3xl border border-slate-200 bg-white p-3.5 transition hover:border-[#0E6B3B] dark:border-slate-800 dark:bg-[#131C31]"
          >
            <Trophy className="h-5 w-5 text-amber-500" />
            <p className="mt-2 font-display text-xs font-extrabold text-slate-900 dark:text-white">
              Leagues
            </p>
          </Link>
          <Link
            href={`${GAMES_ROUTE_BASE}/history`}
            prefetch={false}
            className="flex flex-col justify-center rounded-3xl border border-slate-200 bg-white p-3.5 transition hover:border-[#0E6B3B] dark:border-slate-800 dark:bg-[#131C31]"
          >
            <History className="h-5 w-5 text-blue-600 dark:text-blue-400" />
            <p className="mt-2 font-display text-xs font-extrabold text-slate-900 dark:text-white">
              History
            </p>
          </Link>
        </div>
      </section>

      {/* Bornoza City Map (6 Districts) */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Bornoza City Map — Choose a District
          </h2>
          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
            Earn XP to unlock districts
          </span>
        </div>

        {isLoading ? (
          <LoadingSkeleton rows={3} />
        ) : error ? (
          <ErrorCard message={error.message || "Failed to load Bornoza City."} onRetry={refetch} />
        ) : (
          <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
            {districts.map((district) => {
              const unlocked = Boolean(district.isUnlocked);
              return (
                <button
                  key={district.id}
                  type="button"
                  onClick={() => router.push(`${GAMES_ROUTE_BASE}/${district.gameType}`)}
                  className={`group flex flex-col justify-between rounded-[26px] border p-5 text-left transition ${
                    unlocked
                      ? "border-slate-200 bg-white shadow-xs hover:-translate-y-0.5 hover:border-[#0E6B3B] hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
                      : "border-slate-200/80 bg-slate-50/80 opacity-85 hover:opacity-100 dark:border-slate-800 dark:bg-slate-900/60"
                  }`}
                >
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className={`inline-flex items-center gap-1 rounded-full bg-gradient-to-r ${district.accentGradient} px-3 py-1 text-[11px] font-extrabold text-white`}
                      >
                        {district.districtName}
                      </span>
                      {unlocked ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300">
                          <Unlock className="h-3 w-3" />
                          Open
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          <Lock className="h-3 w-3" />
                          {district.unlockXP} XP
                        </span>
                      )}
                    </div>

                    <h3 className="mt-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      {district.name}
                    </h3>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600 dark:text-slate-300">
                      {district.tagline}
                    </p>
                    <p className="mt-2 text-[11px] font-semibold text-slate-400">
                      {district.focus} • {district.questionCount} questions ({activeCefr})
                    </p>
                  </div>

                  <div className="mt-4 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                    <div className="flex items-center justify-between text-[11px] font-bold">
                      <span className="text-slate-500 dark:text-slate-400">
                        District Mastery
                      </span>
                      <span className="text-[#0E6B3B] dark:text-emerald-300">
                        {Number(district.earnedXP || 0).toLocaleString()} / {Number(district.nextTierXP || 1000).toLocaleString()} XP
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-slate-200 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#0E6B3B] transition-all dark:bg-emerald-400"
                        style={{ width: `${district.progressPercent || 0}%` }}
                      />
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
}
