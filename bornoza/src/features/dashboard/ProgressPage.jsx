"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Crown,
  Flame,
  GraduationCap,
  Medal,
  Mic,
  Puzzle,
  Sparkles,
  Trophy,
  Video,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StudentAvatar,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryClient";

function mapBackendRoute(route) {
  if (!route) return "/";
  if (route.includes("vocab")) return "/vocabulary";
  if (route.includes("pattern") || route.includes("sentence")) return "/patterns";
  if (route.includes("speak")) return "/speaking";
  if (route.includes("read")) return "/reading";
  if (route.includes("course")) return "/courses";
  if (route.includes("chat")) return "/chat";
  if (route.includes("call")) return "/calls";
  return "/";
}

function getTierStyles(tier) {
  switch (String(tier || "starter").toLowerCase()) {
    case "diamond":
      return {
        card: "border-cyan-200 bg-gradient-to-br from-cyan-50 via-sky-50 to-indigo-50 dark:border-cyan-800/60 dark:from-cyan-950/60 dark:via-sky-950/50 dark:to-indigo-950/60",
        badge: "bg-cyan-100 text-cyan-800 dark:bg-cyan-900/70 dark:text-cyan-200",
        bar: "bg-gradient-to-r from-cyan-500 to-indigo-500",
        icon: "text-cyan-600 dark:text-cyan-300",
      };
    case "platinum":
      return {
        card: "border-slate-300 bg-gradient-to-br from-slate-50 via-indigo-50/50 to-slate-100 dark:border-slate-600 dark:from-slate-800/80 dark:via-indigo-950/40 dark:to-slate-900",
        badge: "bg-slate-200 text-slate-800 dark:bg-slate-700 dark:text-slate-100",
        bar: "bg-gradient-to-r from-slate-500 to-indigo-500",
        icon: "text-slate-700 dark:text-slate-200",
      };
    case "gold":
      return {
        card: "border-amber-200 bg-gradient-to-br from-amber-50 via-yellow-50 to-orange-50 dark:border-amber-800/60 dark:from-amber-950/50 dark:via-yellow-950/40 dark:to-orange-950/40",
        badge: "bg-amber-100 text-amber-800 dark:bg-amber-900/70 dark:text-amber-200",
        bar: "bg-gradient-to-r from-amber-500 to-yellow-500",
        icon: "text-amber-600 dark:text-amber-300",
      };
    case "silver":
      return {
        card: "border-slate-200 bg-gradient-to-br from-slate-50 to-zinc-100 dark:border-slate-700 dark:from-slate-800/60 dark:to-zinc-900/70",
        badge: "bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200",
        bar: "bg-gradient-to-r from-slate-400 to-slate-600",
        icon: "text-slate-500 dark:text-slate-300",
      };
    case "bronze":
      return {
        card: "border-orange-200 bg-gradient-to-br from-orange-50 to-amber-50/70 dark:border-orange-900/60 dark:from-orange-950/40 dark:to-amber-950/30",
        badge: "bg-orange-100 text-orange-800 dark:bg-orange-900/60 dark:text-orange-200",
        bar: "bg-gradient-to-r from-orange-500 to-amber-600",
        icon: "text-orange-600 dark:text-orange-300",
      };
    default:
      return {
        card: "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]",
        badge: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300",
        bar: "bg-[#0E6B3B]",
        icon: "text-emerald-600 dark:text-emerald-400",
      };
  }
}

export function ProgressPage() {
  const router = useRouter();
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";
  const [filter, setFilter] = useState("all");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [reportExpanded, setReportExpanded] = useState(true);
  const [activeLevelModule, setActiveLevelModule] = useState("vocabulary");

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.studentDashboard(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/dashboard", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    staleTime: Infinity,
    gcTime: Infinity,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
  });

  if (isLoading && !data) return <LoadingSkeleton rows={5} />;
  if (error || !data) {
    return (
      <ErrorCard
        message={
          error instanceof Error ? error.message : "Could not load student activity dashboard."
        }
        onRetry={() => refetch()}
      />
    );
  }

  const showProgress = filter === "all" || filter === "progress";
  const showActivity = filter === "all" || filter === "activity";
  const showCourses = filter === "all" || filter === "courses";

  const levelProgress = data.levelProgress || null;
  const overallRank = levelProgress?.overallRank || null;
  const overallRankStyle = getTierStyles(overallRank?.tier);
  const levelModules = levelProgress?.modules || {};
  const moduleKeys = ["vocabulary", "reading", "patterns"];
  const selectedLevelMod =
    levelModules[activeLevelModule] || levelModules.vocabulary || levelModules.reading || levelModules.patterns || null;
  const earnedBadges = Array.isArray(levelProgress?.earnedBadges) ? levelProgress.earnedBadges : [];

  return (
    <div className="space-y-6">
      {/* Mint-Emerald Profile Hero matching StudentProfileDashboardScreen.kt */}
      <section className="flex flex-col justify-between gap-5 rounded-3xl bg-gradient-to-br from-[#ECFDF5] via-[#D1FAE5] to-[#A7F3D0] p-6 shadow-sm dark:from-[#064E3B] dark:via-[#065F46] dark:to-[#047857] sm:flex-row sm:items-center">
        <div className="flex items-center gap-4">
          <StudentAvatar
            name={data.user.name}
            photoUrl={data.user.photoUrl}
            size="xl"
            online
          />
          <div>
            <span className="rounded-full bg-white/80 px-3 py-0.5 text-[11px] font-extrabold uppercase text-[#0E6B3B] dark:bg-slate-950/40 dark:text-emerald-200">
              {data.user.planLabel} • {data.user.learningLevel}
            </span>
            <h1 className="mt-1.5 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              {data.user.name}
            </h1>
            <p className="text-xs font-medium text-emerald-950/75 dark:text-emerald-100/80">
              {data.user.email} • Daily Goal: {data.user.dailyGoalMinutes} min
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          className="inline-flex items-center gap-2.5 self-start rounded-2xl bg-white/85 px-4 py-3 text-left shadow-xs transition hover:bg-white dark:bg-slate-950/40 dark:hover:bg-slate-950/60"
        >
          <Flame className="h-6 w-6 text-orange-500" />
          <div>
            <p className="font-display text-lg font-extrabold leading-none text-slate-900 dark:text-white">
              {data.stats.streakDays} Day Streak
            </p>
            <p className="mt-1 flex items-center gap-1 text-[11px] font-bold text-[#0E6B3B] dark:text-emerald-300">
              <Calendar className="h-3 w-3" /> View Streak Calendar
            </p>
          </div>
        </button>
      </section>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {[
          { id: "all", label: "All Overview" },
          { id: "progress", label: "Progress & Weekly" },
          { id: "activity", label: "Activity Log" },
          { id: "courses", label: "Courses & Purchases" },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={`shrink-0 rounded-full px-4 py-2 text-xs font-bold transition ${
              filter === chip.id
                ? "bg-[#0E6B3B] text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {/* 6 Summary Stat Tiles */}
      {showProgress && (
        <>
          <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {[
              {
                label: "Vocab Learned",
                val: data.stats.vocabularyLearned,
                icon: BookOpen,
                cls: "text-emerald-600",
              },
              {
                label: "Patterns Done",
                val: data.stats.patternsPracticed,
                icon: Puzzle,
                cls: "text-indigo-600",
              },
              {
                label: "Speaking",
                val: `${data.stats.speakingMinutes}m`,
                icon: Mic,
                cls: "text-orange-600",
              },
              {
                label: "Reading",
                val: `${data.stats.readingPassagesCompleted} read`,
                icon: Award,
                cls: "text-teal-600",
              },
              {
                label: "Quizzes",
                val: data.stats.quizzesCompleted,
                icon: Sparkles,
                cls: "text-blue-600",
              },
              {
                label: "Video Calls",
                val: data.stats.videoCallSessions,
                icon: Video,
                cls: "text-purple-600",
              },
            ].map(({ label, val, icon: Icon, cls }) => (
              <div
                key={label}
                className="rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31]"
              >
                <Icon className={`h-5 w-5 ${cls}`} />
                <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                  {val}
                </p>
                <p className="text-[11px] font-bold text-slate-500">{label}</p>
              </div>
            ))}
          </section>

          {/* CEFR Overall Rank, Skill Designations & A1-C2 Progress */}
          {levelProgress && (
            <section className="space-y-4">
              {/* Overall Rank Hero Card */}
              {overallRank && (
                <div className={`rounded-3xl border p-5 shadow-xs ${overallRankStyle.card}`}>
                  <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-white/90 shadow-xs dark:bg-slate-900/70">
                        <Crown className={`h-6 w-6 ${overallRankStyle.icon}`} />
                      </div>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-extrabold uppercase ${overallRankStyle.badge}`}>
                            {overallRank.tierLabel} Tier
                          </span>
                          <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                            {overallRank.completedLevelsCount || 0} CEFR Level(s) 100% Completed
                          </span>
                        </div>
                        <h2 className="mt-1 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                          {overallRank.designation}
                        </h2>
                        <p className="text-xs text-slate-600 dark:text-slate-300">
                          {overallRank.totalCompletedItems || 0} of {overallRank.totalTrackedItems || 0} CEFR items completed across Vocabulary, Reading & Patterns
                        </p>
                      </div>
                    </div>

                    <div className="min-w-[170px] rounded-2xl bg-white/80 p-3 dark:bg-slate-900/60">
                      <div className="flex items-center justify-between text-xs font-bold">
                        <span className="text-slate-500 dark:text-slate-400">CEFR Average</span>
                        <span className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {overallRank.averagePercent || 0}%
                        </span>
                      </div>
                      <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                        <div
                          className={`h-full rounded-full transition-all ${overallRankStyle.bar}`}
                          style={{ width: `${overallRank.averagePercent || 0}%` }}
                        />
                      </div>
                      <p className="mt-1.5 text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                        {overallRank.nextTierLabel
                          ? `${overallRank.percentToNext}% more to unlock ${overallRank.nextTierLabel}`
                          : "Top Diamond Grandmaster Rank Unlocked!"}
                      </p>
                    </div>
                  </div>
                </div>
              )}

              {/* 3 Skill Designation Cards */}
              <div className="grid gap-3 md:grid-cols-3">
                {moduleKeys.map((key) => {
                  const mod = levelModules[key];
                  if (!mod) return null;
                  const style = getTierStyles(mod.tier);
                  const isSelected = activeLevelModule === key;
                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => setActiveLevelModule(key)}
                      className={`flex flex-col justify-between rounded-3xl border p-4 text-left transition ${style.card} ${
                        isSelected
                          ? "ring-2 ring-[#0E6B3B] dark:ring-emerald-400"
                          : "hover:opacity-95"
                      }`}
                    >
                      <div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            {mod.title}
                          </span>
                          <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase ${style.badge}`}>
                            {mod.tierLabel}
                          </span>
                        </div>
                        <p className="mt-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {mod.designation}
                        </p>
                        <p className="mt-0.5 text-[11px] font-medium text-slate-600 dark:text-slate-300">
                          {mod.completed}/{mod.total} completed
                          {key === "vocabulary" && mod.mastered > 0 ? ` · ${mod.mastered} mastered` : ""}
                        </p>
                      </div>
                      <div className="mt-3">
                        <div className="flex items-center justify-between text-xs font-bold">
                          <span className="text-slate-500 dark:text-slate-400">
                            Active: {mod.activeLevel || "A1"}
                          </span>
                          <span className="text-slate-900 dark:text-white">{mod.percent}%</span>
                        </div>
                        <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-white/80 dark:bg-slate-800">
                          <div
                            className={`h-full rounded-full ${style.bar}`}
                            style={{ width: `${mod.percent}%` }}
                          />
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* A1 - C2 Level Breakdown */}
              {selectedLevelMod && (
                <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                        CEFR Level Progress (A1–C2)
                      </h2>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Persisted level completion & designations for {selectedLevelMod.title}
                      </p>
                    </div>
                    <div className="flex gap-1.5 rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
                      {moduleKeys.map((key) => {
                        const m = levelModules[key];
                        if (!m) return null;
                        const active = activeLevelModule === key;
                        return (
                          <button
                            key={key}
                            type="button"
                            onClick={() => setActiveLevelModule(key)}
                            className={`rounded-xl px-3 py-1.5 text-xs font-bold transition ${
                              active
                                ? "bg-[#0E6B3B] text-white shadow-xs"
                                : "text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
                            }`}
                          >
                            {key === "vocabulary"
                              ? "Vocabulary"
                              : key === "reading"
                                ? "Reading"
                                : "Patterns"}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {(selectedLevelMod.levels || []).map((lvl) => {
                      const lvlStyle = getTierStyles(lvl.tier);
                      return (
                        <div
                          key={lvl.level}
                          className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-white font-display text-xs font-extrabold text-slate-900 shadow-2xs dark:bg-slate-800 dark:text-white">
                                {lvl.level}
                              </span>
                              <div>
                                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  {lvl.designation}
                                </p>
                                <p className="text-[11px] text-slate-500">
                                  {lvl.completed}/{lvl.total} done
                                  {selectedLevelMod.moduleKey === "vocabulary" && lvl.mastered > 0
                                    ? ` · ${lvl.mastered} mastered`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <span className={`rounded-full px-2 py-0.5 text-[10px] font-extrabold ${lvlStyle.badge}`}>
                              {lvl.percent}%
                            </span>
                          </div>
                          <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-slate-200/80 dark:bg-slate-800">
                            <div
                              className={`h-full rounded-full transition-all ${lvlStyle.bar}`}
                              style={{ width: `${lvl.percent}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {earnedBadges.length > 0 && (
                    <div className="mt-4 border-t border-slate-100 pt-4 dark:border-slate-800">
                      <div className="mb-2 flex items-center gap-1.5 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                        <Trophy className="h-4 w-4 text-amber-500" /> Unlocked Designations ({earnedBadges.length})
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {earnedBadges.slice(0, 8).map((badge) => {
                          const bStyle = getTierStyles(badge.tier);
                          return (
                            <span
                              key={badge.key}
                              className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-bold ${bStyle.badge}`}
                            >
                              <Medal className="h-3 w-3" />
                              {badge.title}
                            </span>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          )}

          {/* Weekly Activity Matrix */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold">Weekly Activity</h2>
              <span className="text-xs font-semibold text-slate-500">
                {data.weekRangeLabel}
              </span>
            </div>
            <div className="mt-4 grid grid-cols-7 gap-2 text-center">
              {data.weeklyActivity.map((day) => {
                const activeCount = [
                  day.patternsActive,
                  day.speakingActive,
                  day.vocabularyActive,
                  day.readingActive,
                  day.practiceActive,
                  day.videoCallActive,
                ].filter(Boolean).length;
                return (
                  <div
                    key={day.date}
                    className={`rounded-2xl border p-2.5 ${
                      day.isToday
                        ? "border-emerald-400 bg-emerald-50/70 dark:border-emerald-700 dark:bg-emerald-950/30"
                        : "border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/50"
                    }`}
                  >
                    <p className="text-[10px] font-bold uppercase text-slate-400">
                      {day.dayShort}
                    </p>
                    <p className="font-display text-sm font-extrabold">{day.dayNumber}</p>
                    <div className="mt-2 flex justify-center gap-0.5">
                      {[0, 1, 2].map((dot) => (
                        <span
                          key={dot}
                          className={`h-1.5 w-1.5 rounded-full ${
                            activeCount > dot
                              ? "bg-[#0E6B3B] dark:bg-emerald-400"
                              : "bg-slate-200 dark:bg-slate-700"
                          }`}
                        />
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          </section>

          {/* Reading Report Card */}
          <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold">Reading Report</h2>
              <span className="rounded-full bg-teal-50 px-3 py-1 text-xs font-extrabold text-teal-800 dark:bg-teal-950/60 dark:text-teal-300">
                {data.readingReport.completionPercent}% Complete
              </span>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-4">
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Passages</p>
                <p className="font-display text-lg font-extrabold">
                  {data.readingReport.completedPassages}/{data.readingReport.totalPassages}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Today</p>
                <p className="font-display text-lg font-extrabold">
                  {data.readingReport.todayMinutes}/{data.readingReport.dailyGoalMinutes}m
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Avg Quiz Score</p>
                <p className="font-display text-lg font-extrabold">
                  {data.readingReport.averageQuizScore}%
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] text-slate-500">Read Aloud Avg</p>
                <p className="font-display text-lg font-extrabold">
                  {data.readingReport.averageReadAloudScore}%
                </p>
              </div>
            </div>
          </section>

          {/* Course Module Report Accordion */}
          <section className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]">
            <button
              type="button"
              onClick={() => setReportExpanded((e) => !e)}
              className="flex w-full items-center justify-between p-5 text-left"
            >
              <div>
                <h2 className="font-display text-lg font-extrabold">
                  Overall Curriculum Report
                </h2>
                <p className="text-xs text-slate-500">
                  Overall Progress: {data.courseReport.overallPercent}%
                </p>
              </div>
              {reportExpanded ? (
                <ChevronDown className="h-5 w-5 text-slate-400" />
              ) : (
                <ChevronRight className="h-5 w-5 text-slate-400" />
              )}
            </button>
            {reportExpanded && (
              <div className="space-y-3 border-t border-slate-100 p-5 dark:border-slate-800">
                {data.courseReport.modules.map((mod) => (
                  <div
                    key={mod.key}
                    onClick={() => router.push(mapBackendRoute(mod.route))}
                    className="cursor-pointer rounded-2xl border border-slate-100 p-3.5 transition hover:border-emerald-300 dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between text-xs font-bold">
                      <span>{mod.title}</span>
                      <span className="text-[#0E6B3B] dark:text-emerald-400">{mod.percent}%</span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-slate-500">{mod.summary}</p>
                    <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                      <div
                        className="h-full rounded-full bg-[#0E6B3B]"
                        style={{ width: `${mod.percent}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </>
      )}

      {/* Courses & Purchases */}
      {showCourses && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-extrabold">My Courses & Enrollments</h2>
            <button
              type="button"
              onClick={() => router.push("/courses")}
              className="text-xs font-bold text-blue-600 hover:underline"
            >
              Browse Catalog →
            </button>
          </div>
          {data.purchasedCourses.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              No purchased premium courses yet. Explore free and guided courses in the Catalog!
            </p>
          ) : (
            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              {data.purchasedCourses.map((pc) => (
                <button
                  key={pc.courseId}
                  type="button"
                  onClick={() => router.push("/courses")}
                  className="flex items-center justify-between rounded-2xl border border-slate-100 bg-slate-50 p-4 text-left dark:border-slate-800 dark:bg-slate-900"
                >
                  <div>
                    <p className="font-display text-sm font-extrabold">{pc.title}</p>
                    <p className="text-[11px] text-slate-500">
                      {pc.completedLessons}/{pc.totalLessons} lessons • {pc.completionPercent}%
                    </p>
                  </div>
                  <GraduationCap className="h-5 w-5 text-blue-600" />
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Recent Activity Timeline */}
      {showActivity && (
        <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
          <h2 className="font-display text-lg font-extrabold">Recent Activity Timeline</h2>
          {data.recentActivities.length === 0 ? (
            <p className="mt-3 text-xs text-slate-500">
              Your recent lessons, vocabulary sessions, and reading logs will appear here.
            </p>
          ) : (
            <div className="mt-4 space-y-2.5">
              {data.recentActivities.map((act) => (
                <button
                  key={act.id}
                  type="button"
                  onClick={() => router.push(mapBackendRoute(act.route))}
                  className="flex w-full items-center justify-between gap-3 rounded-2xl border border-slate-100 p-3.5 text-left transition hover:bg-slate-50 dark:border-slate-800 dark:hover:bg-slate-800/50"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                      <Activity className="h-4 w-4" />
                    </div>
                    <div>
                      <p className="text-sm font-bold">{act.title}</p>
                      <p className="text-xs text-slate-500">
                        {act.subtitle} {act.detail ? `• ${act.detail}` : ""}
                      </p>
                    </div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(act.createdAt).toLocaleDateString()}
                  </span>
                </button>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Streak Calendar Modal */}
      <ModalWrapper
        open={calendarOpen}
        onClose={() => setCalendarOpen(false)}
        title={data.streakCalendar.monthLabel}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between rounded-2xl bg-orange-50 p-3 text-xs font-bold text-orange-800 dark:bg-orange-950/40 dark:text-orange-200">
            <span>Longest Streak: {data.streakCalendar.longestStreak}d</span>
            <span>Active Days: {data.streakCalendar.totalActiveDays}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i} className="py-1 font-bold text-slate-400">
                {d}
              </div>
            ))}
            {Array.from({ length: Math.max(0, data.streakCalendar.firstDayOfWeek - 1) }).map(
              (_, i) => (
                <div key={`empty_${i}`} />
              )
            )}
            {Array.from({ length: data.streakCalendar.daysInMonth }).map((_, idx) => {
              const dayNum = idx + 1;
              const isActive = data.streakCalendar.activeDaysOfMonth.includes(dayNum);
              const isToday = dayNum === data.streakCalendar.todayDay;
              return (
                <div
                  key={dayNum}
                  className={`flex h-9 items-center justify-center rounded-xl text-xs font-bold ${
                    isActive
                      ? "bg-[#0E6B3B] text-white"
                      : isToday
                        ? "border-2 border-orange-500 text-orange-600"
                        : "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-400"
                  }`}
                >
                  {isActive ? <CheckCircle2 className="h-4 w-4" /> : dayNum}
                </div>
              );
            })}
          </div>
        </div>
      </ModalWrapper>
    </div>
  );
}
