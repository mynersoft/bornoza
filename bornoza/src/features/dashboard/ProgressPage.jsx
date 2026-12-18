"use client";

import React, { useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowUpRight,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronRight,
  FileText,
  Flame,
  GraduationCap,
  Headphones,
  Puzzle,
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

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

const TALK_CARD = {
  label: "Bornoza Talk",
  route: "/bornoza-talk",
};

const SKILL_META = [
  {
    key: "vocabulary",
    shortLabel: "Vocabulary",
    unit: "words",
    route: "/vocabulary",
    icon: BookOpen,
    stroke: "stroke-[#0E6B3B] dark:stroke-emerald-400",
    bar: "bg-[#0E6B3B] dark:bg-emerald-400",
    text: "text-[#0E6B3B] dark:text-emerald-300",
    activeTile:
      "border-[#0E6B3B]/60 bg-emerald-50/75 dark:border-emerald-400/55 dark:bg-emerald-950/30",
    dot: "bg-[#0E6B3B] dark:bg-emerald-400",
  },
  {
    key: "patterns",
    shortLabel: "Patterns",
    unit: "patterns",
    route: "/patterns",
    icon: Puzzle,
    stroke: "stroke-violet-600 dark:stroke-violet-400",
    bar: "bg-violet-600 dark:bg-violet-400",
    text: "text-violet-700 dark:text-violet-300",
    activeTile:
      "border-violet-500/60 bg-violet-50/75 dark:border-violet-400/55 dark:bg-violet-950/30",
    dot: "bg-violet-600 dark:bg-violet-400",
  },
  {
    key: "reading",
    shortLabel: "Reading",
    unit: "passages",
    route: "/reading",
    icon: FileText,
    stroke: "stroke-teal-700 dark:stroke-teal-400",
    bar: "bg-teal-700 dark:bg-teal-400",
    text: "text-teal-700 dark:text-teal-300",
    activeTile:
      "border-teal-600/60 bg-teal-50/75 dark:border-teal-400/55 dark:bg-teal-950/30",
    dot: "bg-teal-700 dark:bg-teal-400",
  },
  {
    key: "listening",
    shortLabel: "Listening",
    unit: "videos",
    route: "/listening",
    icon: Headphones,
    stroke: "stroke-rose-600 dark:stroke-rose-400",
    bar: "bg-rose-600 dark:bg-rose-400",
    text: "text-rose-700 dark:text-rose-300",
    activeTile:
      "border-rose-500/60 bg-rose-50/75 dark:border-rose-400/55 dark:bg-rose-950/30",
    dot: "bg-rose-600 dark:bg-rose-400",
  },
];

function formatConnectedDuration(totalSeconds) {
  const safe = Math.max(0, Math.floor(Number(totalSeconds) || 0));
  if (safe === 0) return "0 min";
  if (safe < 60) return `${safe} sec`;
  const mins = Math.floor(safe / 60);
  if (mins < 60) return `${mins} min`;
  const hours = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hours}h ${rem}m` : `${hours}h`;
}

function normalizeSkillLevels(mod) {
  const byLevel = new Map();
  for (const item of Array.isArray(mod?.levels) ? mod.levels : []) {
    const code = String(item?.level || "").toUpperCase();
    if (CEFR_LEVELS.includes(code)) {
      const total = Math.max(0, Number(item.total) || 0);
      const completed = Math.max(0, Number(item.completed) || 0);
      const percent = Math.max(
        0,
        Math.min(100, Number(item.percent ?? (total > 0 ? Math.round((completed / total) * 100) : 0)) || 0)
      );
      byLevel.set(code, { level: code, total, completed, percent });
    }
  }
  return CEFR_LEVELS.map(
    (level) => byLevel.get(level) || { level, total: 0, completed: 0, percent: 0 }
  );
}

function resolveActiveLevel(mod) {
  const levels = normalizeSkillLevels(mod);
  const explicit = String(mod?.activeLevel || "").toUpperCase();
  if (explicit) {
    const matched = levels.find((l) => l.level === explicit && (l.total > 0 || l.completed > 0));
    if (matched) return matched;
  }
  for (let i = levels.length - 1; i >= 0; i -= 1) {
    if (levels[i].completed > 0) return levels[i];
  }
  return levels.find((l) => l.total > 0) || levels[0];
}

function MiniProgressRing({ percent, strokeClass, icon: Icon, iconClass }) {
  const size = 36;
  const strokeWidth = 3;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, Number(percent) || 0));
  const offset = circumference * (1 - clamped / 100);

  return (
    <div className="relative flex h-9 w-9 shrink-0 items-center justify-center">
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          strokeWidth={strokeWidth}
          className="stroke-slate-200 dark:stroke-slate-800"
        />
        {clamped > 0 && (
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={offset}
            className={`${strokeClass} transition-[stroke-dashoffset] duration-500 ease-out`}
          />
        )}
      </svg>
      <Icon className={`absolute h-3.5 w-3.5 ${iconClass}`} aria-hidden="true" />
    </div>
  );
}

export function ProgressPage() {
  const router = useRouter();
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";
  const [filter, setFilter] = useState("all");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [selectedSkill, setSelectedSkill] = useState("vocabulary");

  const { data, isLoading, error, refetch } = useQuery({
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

  if (isLoading && !data) return <LoadingSkeleton rows={4} />;
  if (error || !data) {
    return (
      <ErrorCard
        message={
          error instanceof Error ? error.message : "Could not load student progress."
        }
        onRetry={() => refetch()}
      />
    );
  }

  const user = data.user || {};
  const stats = data.stats || {};
  const showProgress = filter === "all" || filter === "progress";
  const showCourses = filter === "all" || filter === "courses";

  const levelModules = data.levelProgress?.modules || {};
  const overallPercent = Math.max(
    0,
    Math.min(100, Number(data.levelProgress?.overallRank?.averagePercent) || 0)
  );
  const selectedMeta =
    SKILL_META.find((item) => item.key === selectedSkill) || SKILL_META[0];
  const selectedMod = levelModules[selectedMeta.key] || {};
  const selectedLevels = normalizeSkillLevels(selectedMod);
  const selectedActive = resolveActiveLevel(selectedMod);
  const selectedCompleted = selectedLevels.reduce((sum, l) => sum + l.completed, 0);
  const selectedTotal = selectedLevels.reduce((sum, l) => sum + l.total, 0);

  const talkSessions = Math.max(0, Math.floor(Number(stats.videoCallSessions) || 0));
  const talkSeconds =
    stats.videoCallSeconds != null
      ? Math.max(0, Math.floor(Number(stats.videoCallSeconds) || 0))
      : Math.max(0, Math.floor((Number(stats.videoCallMinutes) || 0) * 60));

  const weeklyActivity = Array.isArray(data.weeklyActivity) ? data.weeklyActivity : [];
  const purchasedCourses = Array.isArray(data.purchasedCourses) ? data.purchasedCourses : [];
  const calendar = data.streakCalendar || {
    monthLabel: "",
    daysInMonth: 30,
    firstDayOfWeek: 1,
    todayDay: 1,
    activeDaysOfMonth: [],
    longestStreak: 0,
    totalActiveDays: 0,
  };

  return (
    <div className="space-y-4">
      {/* Compact Profile Strip */}
      <section className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-emerald-200/70 bg-gradient-to-r from-[#ECFDF5] via-[#E2FAEE] to-white px-4 py-3.5 dark:border-emerald-900/50 dark:from-[#0C2B1E] dark:via-[#102424] dark:to-[#131C31] sm:px-5">
        <div className="flex min-w-0 items-center gap-3">
          <StudentAvatar
            name={user.name || "Learner"}
            photoUrl={user.photoUrl}
            size="md"
            online
          />
          <div className="min-w-0">
            <h1 className="truncate font-display text-lg font-extrabold leading-tight text-slate-900 dark:text-white">
              {user.name || "Learner"}
            </h1>
            <p className="truncate text-xs font-semibold text-slate-600 dark:text-slate-300">
              {user.planLabel || "Free"} · {user.learningLevel || "Beginner"}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => setCalendarOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl border border-emerald-200/80 bg-white/90 px-3 py-2 text-xs font-bold text-slate-800 transition hover:bg-white dark:border-slate-700/80 dark:bg-slate-900/70 dark:text-slate-100 dark:hover:bg-slate-900"
        >
          <Flame className="h-4 w-4 text-orange-500" aria-hidden="true" />
          <span className="tabular-nums">{stats.streakDays || 0}d streak</span>
          <Calendar className="h-3.5 w-3.5 text-[#0E6B3B] dark:text-emerald-300" aria-hidden="true" />
        </button>
      </section>

      {/* Filter Chips */}
      <div className="flex gap-2 overflow-x-auto pb-0.5">
        {[
          { id: "all", label: "All" },
          { id: "progress", label: "Progress" },
          { id: "courses", label: "Courses" },
        ].map((chip) => (
          <button
            key={chip.id}
            type="button"
            onClick={() => setFilter(chip.id)}
            className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
              filter === chip.id
                ? "bg-[#0E6B3B] text-white dark:bg-emerald-500 dark:text-slate-950"
                : "border border-slate-200 bg-white text-slate-600 hover:text-slate-900 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300 dark:hover:text-white"
            }`}
          >
            {chip.label}
          </button>
        ))}
      </div>

      {showProgress && (
        <>
          {/* Unified Compact Skill Progress Card */}
          <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#23304A] dark:bg-[#131C31] sm:p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Skill Progress
                </h2>
                <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-bold tabular-nums text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                  Overall · {overallPercent}%
                </span>
              </div>
              <button
                type="button"
                onClick={() => router.push(selectedMeta.route)}
                className={`inline-flex items-center gap-1 text-xs font-bold transition hover:underline ${selectedMeta.text}`}
              >
                Practice {selectedMeta.shortLabel}
                <ArrowUpRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* 4 Tappable Skill Tiles */}
            <div className="mt-3.5 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {SKILL_META.map((meta) => {
                const mod = levelModules[meta.key] || {};
                const activeLvl = resolveActiveLevel(mod);
                const isSelected = selectedMeta.key === meta.key;
                return (
                  <button
                    key={meta.key}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedSkill(meta.key)}
                    className={`group rounded-2xl border p-3 text-left transition ${
                      isSelected
                        ? meta.activeTile
                        : "border-slate-200/80 bg-slate-50/60 hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/45 dark:hover:border-slate-700"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <MiniProgressRing
                        percent={activeLvl.percent}
                        strokeClass={meta.stroke}
                        icon={meta.icon}
                        iconClass={meta.text}
                      />
                      <span className="font-display text-lg font-extrabold tracking-tight tabular-nums text-slate-900 dark:text-white">
                        {activeLvl.percent}%
                      </span>
                    </div>
                    <p className="mt-2 truncate text-xs font-bold text-slate-900 dark:text-slate-100">
                      {activeLvl.level} {meta.shortLabel}
                    </p>
                    <p className="mt-0.5 text-[11px] font-medium tabular-nums text-slate-500 dark:text-slate-400">
                      {activeLvl.completed}/{activeLvl.total} {meta.unit}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Slim A1-C2 Level Breakdown */}
            <div className="mt-4 border-t border-slate-100 pt-3.5 dark:border-slate-800/90">
              <div className="mb-2.5 flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                <span>{selectedMeta.shortLabel} levels (A1–C2)</span>
                <span className="tabular-nums">
                  {selectedCompleted}/{selectedTotal} {selectedMeta.unit}
                </span>
              </div>
              <div className="grid gap-y-2 sm:grid-cols-2 sm:gap-x-6">
                {selectedLevels.map((lvl) => {
                  const isActiveRow = lvl.level === selectedActive.level;
                  const isEmpty = lvl.total === 0;
                  return (
                    <div
                      key={lvl.level}
                      className={`flex items-center gap-2.5 ${isEmpty ? "opacity-45" : ""}`}
                    >
                      <div className="flex w-[108px] shrink-0 items-center gap-1.5">
                        <span
                          className={`h-1.5 w-1.5 shrink-0 rounded-full ${
                            isActiveRow ? selectedMeta.dot : "bg-transparent"
                          }`}
                          aria-hidden="true"
                        />
                        <span
                          className={`truncate text-xs ${
                            isActiveRow
                              ? "font-bold text-slate-900 dark:text-white"
                              : "font-medium text-slate-600 dark:text-slate-300"
                          }`}
                        >
                          {lvl.level} {selectedMeta.shortLabel}
                        </span>
                      </div>

                      <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                        {lvl.percent > 0 && (
                          <div
                            className={`h-full rounded-full transition-[width] duration-500 ease-out ${selectedMeta.bar}`}
                            style={{ width: `${lvl.percent}%` }}
                          />
                        )}
                      </div>

                      <span className="w-9 shrink-0 text-right text-xs font-bold tabular-nums text-slate-900 dark:text-white">
                        {lvl.percent}%
                      </span>
                      <span className="w-11 shrink-0 text-right text-[11px] tabular-nums text-slate-400 dark:text-slate-500">
                        {isEmpty ? "—" : `${lvl.completed}/${lvl.total}`}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>

          {/* Compact Bornoza Talk Connected-Time Strip */}
          <button
            type="button"
            onClick={() => router.push(TALK_CARD.route)}
            className="flex w-full flex-col gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3.5 text-left transition hover:border-indigo-300 dark:border-[#23304A] dark:bg-[#131C31] dark:hover:border-indigo-500/50 sm:flex-row sm:items-center sm:justify-between sm:px-5"
          >
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/60 dark:text-indigo-300">
                <Video className="h-5 w-5" aria-hidden="true" />
              </div>
              <div>
                <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {TALK_CARD.label}
                </p>
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  Connected time only · excludes loading
                </p>
              </div>
            </div>

            <div className="flex items-center justify-between gap-4 border-t border-slate-100 pt-2.5 dark:border-slate-800 sm:justify-end sm:border-t-0 sm:pt-0">
              <div className="flex items-center gap-4">
                <div>
                  <p className="font-display text-base font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
                    {talkSessions}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    {talkSessions === 1 ? "time talked" : "times talked"}
                  </p>
                </div>
                <div className="h-7 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
                <div>
                  <p className="font-display text-base font-extrabold leading-none tabular-nums text-slate-900 dark:text-white">
                    {formatConnectedDuration(talkSeconds)}
                  </p>
                  <p className="mt-1 text-[11px] font-medium text-slate-500 dark:text-slate-400">
                    connected
                  </p>
                </div>
              </div>
              <ChevronRight className="h-4 w-4 shrink-0 text-slate-400" aria-hidden="true" />
            </div>
          </button>

          {/* Compact Weekly Activity */}
          {weeklyActivity.length > 0 && (
            <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#23304A] dark:bg-[#131C31] sm:p-5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  Weekly Activity
                </h2>
                <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                  {data.weekRangeLabel}
                </span>
              </div>
              <div className="mt-3 grid grid-cols-7 gap-1.5 text-center sm:gap-2">
                {weeklyActivity.map((day) => {
                  const activeCount = [
                    day.patternsActive,
                    day.vocabularyActive,
                    day.readingActive,
                    day.listeningActive,
                    day.videoCallActive,
                    day.practiceActive,
                  ].filter(Boolean).length;
                  return (
                    <div
                      key={day.date}
                      className={`rounded-xl border py-2 ${
                        day.isToday
                          ? "border-[#0E6B3B]/50 bg-emerald-50/70 dark:border-emerald-500/50 dark:bg-emerald-950/30"
                          : "border-slate-100 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/45"
                      }`}
                    >
                      <p className="text-[10px] font-bold uppercase text-slate-400">
                        {day.dayShort}
                      </p>
                      <p className="mt-0.5 font-display text-xs font-extrabold tabular-nums text-slate-900 dark:text-white">
                        {day.dayNumber}
                      </p>
                      <div className="mt-1.5 flex justify-center gap-0.5">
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
          )}
        </>
      )}

      {/* Courses & Enrollments */}
      {showCourses && (
        <section className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-[#23304A] dark:bg-[#131C31] sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              My Courses
            </h2>
            <button
              type="button"
              onClick={() => router.push("/courses")}
              className="text-xs font-bold text-[#0E6B3B] hover:underline dark:text-emerald-300"
            >
              Browse Catalog →
            </button>
          </div>
          {purchasedCourses.length === 0 ? (
            <p className="mt-2.5 text-xs text-slate-500 dark:text-slate-400">
              No enrolled courses yet. Explore courses in the catalog.
            </p>
          ) : (
            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {purchasedCourses.map((pc) => (
                <button
                  key={pc.courseId}
                  type="button"
                  onClick={() => router.push("/courses")}
                  className="flex items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/80 px-3.5 py-3 text-left transition hover:border-slate-300 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-slate-700"
                >
                  <div className="min-w-0">
                    <p className="truncate font-display text-xs font-extrabold text-slate-900 dark:text-white">
                      {pc.title}
                    </p>
                    <p className="mt-0.5 text-[11px] tabular-nums text-slate-500 dark:text-slate-400">
                      {pc.completedLessons}/{pc.totalLessons} lessons · {pc.completionPercent}%
                    </p>
                  </div>
                  <GraduationCap className="h-4 w-4 shrink-0 text-[#0E6B3B] dark:text-emerald-400" aria-hidden="true" />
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
        title={calendar.monthLabel || "Streak Calendar"}
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex justify-between rounded-xl bg-orange-50 p-3 text-xs font-bold text-orange-800 dark:bg-orange-950/40 dark:text-orange-200">
            <span className="tabular-nums">Longest Streak: {calendar.longestStreak || 0}d</span>
            <span className="tabular-nums">Active Days: {calendar.totalActiveDays || 0}</span>
          </div>
          <div className="grid grid-cols-7 gap-1.5 text-center text-xs">
            {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
              <div key={i} className="py-1 font-bold text-slate-400">
                {d}
              </div>
            ))}
            {Array.from({ length: Math.max(0, (calendar.firstDayOfWeek || 1) - 1) }).map(
              (_, i) => (
                <div key={`empty_${i}`} />
              )
            )}
            {Array.from({ length: calendar.daysInMonth || 0 }).map((_, idx) => {
              const dayNum = idx + 1;
              const isActive = (calendar.activeDaysOfMonth || []).includes(dayNum);
              const isToday = dayNum === calendar.todayDay;
              return (
                <div
                  key={dayNum}
                  className={`flex h-9 items-center justify-center rounded-xl text-xs font-bold tabular-nums ${
                    isActive
                      ? "bg-[#0E6B3B] text-white dark:bg-emerald-500 dark:text-slate-950"
                      : isToday
                        ? "border-2 border-orange-500 text-orange-600 dark:text-orange-300"
                        : "bg-slate-50 text-slate-600 dark:bg-slate-900 dark:text-slate-400"
                  }`}
                >
                  {isActive ? <CheckCircle2 className="h-4 w-4" aria-hidden="true" /> : dayNum}
                </div>
              );
            })}
          </div>
        </div>
      </ModalWrapper>
    </div>
  );
}
