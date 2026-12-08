import React, { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  Award,
  BookOpen,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Flame,
  GraduationCap,
  Mic,
  Puzzle,
  Sparkles,
  Video,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StudentAvatar,
} from "../components/common/UiPrimitives";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/apiClient";
import { queryKeys } from "../lib/queryClient";
import { StudentDashboardData } from "../types/api";

type SectionFilter = "all" | "progress" | "activity" | "courses";

function mapBackendRoute(route?: string): string {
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

export function ProgressPage() {
  const navigate = useNavigate();
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";
  const [filter, setFilter] = useState<SectionFilter>("all");
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [reportExpanded, setReportExpanded] = useState(true);

  const {
    data,
    isLoading,
    error,
    refetch,
  } = useQuery({
    queryKey: queryKeys.studentDashboard(uid),
    queryFn: ({ signal }) =>
      apiRequest<StudentDashboardData>("/api/v1/student/dashboard", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    staleTime: 120_000,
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
        {(
          [
            { id: "all", label: "All Overview" },
            { id: "progress", label: "Progress & Weekly" },
            { id: "activity", label: "Activity Log" },
            { id: "courses", label: "Courses & Purchases" },
          ] as const
        ).map((chip) => (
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
                    onClick={() => navigate(mapBackendRoute(mod.route))}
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
              onClick={() => navigate("/courses")}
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
                  onClick={() => navigate("/courses")}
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
                  onClick={() => navigate(mapBackendRoute(act.route))}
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
