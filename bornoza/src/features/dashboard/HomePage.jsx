"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BarChart3,
  BookOpen,
  FileText,
  Flame,
  GraduationCap,
  Laptop,
  Loader2,
  MessageSquare,
  Mic,
  Puzzle,
  ShieldCheck,
  Shuffle,
  Sparkles,
  UserCircle2,
  Video,
} from "lucide-react";
import { InlineLoadingBar } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryClient";

export function HomePage() {
  const { backendUser, profileDoc, firebaseUser } = useAuth();
  const router = useRouter();
  const uid = firebaseUser?.uid || "anon";
  const [navigatingTo, setNavigatingTo] = useState(null);

  useEffect(() => {
    if (!navigatingTo) return undefined;
    const t = window.setTimeout(() => setNavigatingTo(null), 8000);
    return () => window.clearTimeout(t);
  }, [navigatingTo]);

  const navigateTo = (path, label) => {
    if (navigatingTo) return;
    setNavigatingTo({ path, label });
    router.push(path);
  };

  const { data: dashboard, isLoading: dashboardLoading } = useQuery({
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

  const displayName =
    dashboard?.user?.name ||
    backendUser?.name ||
    profileDoc?.displayName ||
    firebaseUser?.displayName ||
    "Learner";
  const firstName = displayName.split(/\s+/)[0] || "Learner";
  const currentDay = profileDoc?.currentDay || 1;
  const dailyGoal = dashboard?.user?.dailyGoalMinutes || profileDoc?.dailyGoalMinutes || 20;
  const todayMinutes = dashboard?.stats?.todayActiveMinutes ?? 0;
  const goalPct = Math.min(
    100,
    dashboard?.stats?.todayGoalProgressPercent ?? Math.round((todayMinutes / Math.max(1, dailyGoal)) * 100)
  );

  const isNavPending = Boolean(navigatingTo);
  const isTarget = (path) => navigatingTo?.path === path;

  return (
    <div className="space-y-6">
      {navigatingTo ? (
        <InlineLoadingBar label={navigatingTo.label || "Opening page..."} />
      ) : dashboardLoading ? (
        <InlineLoadingBar label="Loading your daily progress..." />
      ) : null}

      {/* Greeting Header matching DashboardScreen.kt */}
      <section className="flex flex-col justify-between gap-4 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-xs dark:border-slate-800 dark:bg-[#131C31] sm:flex-row sm:items-center">
        <div>
          <div className="inline-flex items-center gap-2 rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]">
            <Sparkles className="h-3.5 w-3.5" />
            Day {currentDay} of 60 • {dashboard?.user?.learningLevel || profileDoc?.learningLevel || "Beginner"}
          </div>
          <h1 className="mt-2.5 font-display text-2xl font-extrabold tracking-tight text-slate-900 dark:text-white sm:text-3xl">
            Welcome back, {firstName}
          </h1>
          <p className="mt-1 text-sm text-slate-500 dark:text-slate-400">
            Daily Goal: {todayMinutes}/{dailyGoal} mins ({goalPct}% complete)
          </p>
          <div className="mt-3 h-2 w-full max-w-xs overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#0E6B3B] to-[#10B981] transition-all duration-500"
              style={{ width: `${Math.max(4, goalPct)}%` }}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="flex items-center gap-2 rounded-2xl bg-orange-50 px-4 py-2.5 dark:bg-orange-950/40">
            <Flame className="h-5 w-5 text-orange-500" />
            <div>
              <p className="text-[11px] font-bold uppercase text-orange-600/80 dark:text-orange-300">
                Streak
              </p>
              <p className="font-display text-lg font-extrabold leading-none text-orange-600 dark:text-orange-300">
                {dashboard?.stats?.streakDays ?? profileDoc?.streakDays ?? 1} Days
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={isNavPending}
            onClick={() => navigateTo("/progress", "Loading activity & progress...")}
            className="inline-flex items-center gap-2 rounded-2xl bg-slate-900 px-4 py-3 text-xs font-bold text-white transition hover:bg-slate-800 disabled:opacity-70 dark:bg-emerald-600 dark:hover:bg-emerald-500"
          >
            {isTarget("/progress") ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <BarChart3 className="h-4 w-4" />
            )}
            {isTarget("/progress") ? "Opening..." : "All Activity"}
          </button>
        </div>
      </section>

      {/* Primary Hero Cards Grid (Spoken English & Vocabulary Mastery) */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* 1. Spoken English Hero Card (#312E81 -> #5B21B6) */}
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/patterns", "Loading spoken patterns...")}
          className="group relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#5B21B6] p-6 text-left text-white shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-85"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-indigo-100">
                <Puzzle className="h-3.5 w-3.5" />
                Core Fluency Track
              </span>
              <h2 className="mt-3 font-display text-2xl font-extrabold">
                Spoken English Patterns
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-indigo-100/90">
                Master essential daily sentence patterns with Bangla explanations, audio drills, and voice feedback.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#312E81] transition group-hover:bg-indigo-50">
                {isTarget("/patterns") ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading Patterns...
                  </>
                ) : (
                  <>
                    Practice Patterns
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </div>
            </div>

            {/* Waveform Decorative Graphic matching Android Canvas */}
            <div className="hidden h-28 w-24 shrink-0 items-center justify-center gap-1.5 rounded-2xl bg-white/10 p-3 backdrop-blur-xs sm:flex">
              {[38, 72, 54, 92, 64, 80, 44].map((h, i) => (
                <div
                  key={i}
                  className="w-1.5 rounded-full bg-indigo-200/85 transition-all duration-300 group-hover:bg-white"
                  style={{ height: `${h}%` }}
                />
              ))}
            </div>
          </div>
        </button>

        {/* 2. Vocabulary Mastery Hero Card (#064E3B -> #15803D) */}
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/vocabulary", "Loading vocabulary hub...")}
          className="group relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#15803D] p-6 text-left text-white shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:shadow-xl disabled:opacity-85"
        >
          <div className="flex items-start justify-between gap-4">
            <div className="flex-1">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-emerald-100">
                <BookOpen className="h-3.5 w-3.5" />
                {dashboard?.stats
                  ? `${dashboard.stats.dueReviews ?? 0} Due Reviews • ${dashboard.stats.vocabularyLearned ?? 0} Learned`
                  : "Smart SRS Flashcards"}
              </span>
              <h2 className="mt-3 font-display text-2xl font-extrabold">
                Vocabulary Mastery
              </h2>
              <p className="mt-1.5 text-sm leading-relaxed text-emerald-100/90">
                Learn daily words with Bangla meanings, spaced-repetition flashcards, quizzes & AI sentence checker.
              </p>
              <div className="mt-5 inline-flex items-center gap-2 rounded-full bg-white px-4 py-2 text-xs font-extrabold text-[#064E3B] transition group-hover:bg-emerald-50">
                {isTarget("/vocabulary") ? (
                  <>
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    Loading Vocabulary...
                  </>
                ) : (
                  <>
                    Open Vocabulary Hub
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                  </>
                )}
              </div>
            </div>

            {/* Stacked Flashcard Decorative Graphic */}
            <div className="relative hidden h-28 w-24 shrink-0 items-center justify-center sm:flex">
              <div className="absolute h-20 w-16 rotate-6 rounded-xl border border-white/25 bg-white/15" />
              <div className="relative flex h-20 w-16 -rotate-3 flex-col items-center justify-center rounded-xl bg-white/95 p-2 text-[#064E3B] shadow-md transition group-hover:rotate-0">
                <span className="font-display text-xs font-extrabold">Aa</span>
                <span className="mt-1 text-[9px] font-bold opacity-70">বাংলা</span>
              </div>
            </div>
          </div>
        </button>
      </section>

      {/* Secondary Modules Grid (Reading, Courses, AI Speaking, Student Chat, Live Video Calls) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 3. Reading Practice */}
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/reading", "Loading reading passages...")}
          className="group flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-5 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-85"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-white/20 p-2.5">
                <FileText className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                {dashboard?.stats?.readingPassagesCompleted ?? 0} Read
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-extrabold">Reading Practice</h3>
            <p className="mt-1 text-xs leading-relaxed text-teal-50/90">
              Listen & read passages, tap any word for instant Bangla lookup, and practice Read Aloud.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-teal-50">
            {isTarget("/reading") ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading Reading...
              </>
            ) : (
              <>
                Start Reading <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </div>
        </button>

        {/* 4. Structured Courses */}
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/courses", "Fetching courses from database...")}
          className="group flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-5 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg disabled:opacity-85"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-white/20 p-2.5">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                {dashboard?.stats?.purchasedCoursesCount ?? 0} Enrolled
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-extrabold">Structured Courses</h3>
            <p className="mt-1 text-xs leading-relaxed text-blue-50/90">
              Step-by-step video, PDF notes, audio lessons, and guided modules with progress tracking.
            </p>
          </div>
          <div className="mt-4 inline-flex items-center gap-1.5 text-xs font-extrabold text-blue-50">
            {isTarget("/courses") ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Loading Courses...
              </>
            ) : (
              <>
                Explore Courses <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
              </>
            )}
          </div>
        </button>

        {/* 5. Live Video Practice Calls + Random Match */}
        <div className="flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#075E54] via-[#0B552F] to-[#128C7E] p-5 text-left text-white shadow-md sm:col-span-2 lg:col-span-1">
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-white/20 p-2.5">
                <Video className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-[#25D366]/25 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                WhatsApp-Style Live
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-extrabold">Live Video Practice</h3>
            <p className="mt-1 text-xs leading-relaxed text-emerald-50/90">
              Connect face-to-face with online free students or join speaking rooms.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isNavPending}
              onClick={() => navigateTo("/random-video-call", "Opening Random Video Call...")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 py-2 text-xs font-extrabold text-[#0B141A] shadow-sm transition hover:bg-emerald-300 disabled:opacity-75"
            >
              {isTarget("/random-video-call") ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Opening...
                </>
              ) : (
                <>
                  <Shuffle className="h-3.5 w-3.5" />
                  Random Call
                </>
              )}
            </button>
            <button
              type="button"
              disabled={isNavPending}
              onClick={() => navigateTo("/calls", "Opening video practice lobby...")}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-white/25 disabled:opacity-75"
            >
              {isTarget("/calls") ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading...
                </>
              ) : (
                <>
                  All Rooms <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </button>
          </div>
        </div>
      </section>

      {/* 2-Column Quick Practice Strip: AI Speaking Partner + Student English Chat */}
      <section className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/speaking", "Loading AI Speaking Partner...")}
          className="group flex items-center justify-between gap-4 rounded-3xl border border-orange-200/80 bg-gradient-to-r from-amber-50 to-orange-50 p-5 text-left transition hover:border-orange-300 disabled:opacity-80 dark:border-orange-900/40 dark:from-orange-950/30 dark:to-amber-950/20"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-orange-500 to-amber-500 text-white shadow-md shadow-orange-500/20">
              <Mic className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                AI Speaking Partner
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Talk freely by voice or text & get instant Bangla grammar feedback
              </p>
            </div>
          </div>
          {isTarget("/speaking") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-orange-600 dark:text-orange-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-orange-600 transition-transform group-hover:translate-x-1 dark:text-orange-400" />
          )}
        </button>

        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/chat", "Loading study rooms...")}
          className="group flex items-center justify-between gap-4 rounded-3xl border border-cyan-200/80 bg-gradient-to-r from-cyan-50 to-sky-50 p-5 text-left transition hover:border-cyan-300 disabled:opacity-80 dark:border-cyan-900/40 dark:from-cyan-950/30 dark:to-sky-950/20"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-cyan-600 to-blue-600 text-white shadow-md shadow-cyan-500/20">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Student English Chat
                </h3>
                {(dashboard?.stats?.activeChatRooms ?? 0) > 0 && (
                  <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                    {dashboard?.stats?.activeChatRooms} Active
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Join study rooms, AI-correct peer messages & scan handwriting OCR
              </p>
            </div>
          </div>
          {isTarget("/chat") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-cyan-700 dark:text-cyan-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-cyan-700 transition-transform group-hover:translate-x-1 dark:text-cyan-400" />
          )}
        </button>
      </section>

      {/* Account & Settings Quick Tiles */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
        <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Account & Preferences
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {[
            {
              to: "/profile",
              title: "Profile & Daily Goal",
              sub: "Avatar, level & Bangla notes",
              icon: UserCircle2,
            },
            {
              to: "/sessions",
              title: "Devices & Sessions",
              sub: "Manage active logins",
              icon: Laptop,
            },
            {
              to: "/security",
              title: "Security & Password",
              sub: "Password & account safety",
              icon: ShieldCheck,
            },
          ].map(({ to, title, sub, icon: Icon }) => (
            <button
              key={to}
              type="button"
              disabled={isNavPending}
              onClick={() => navigateTo(to, `Opening ${title}...`)}
              className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 disabled:opacity-80 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-emerald-700"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-800 dark:text-emerald-400">
                {isTarget(to) ? (
                  <Loader2 className="h-5 w-5 animate-spin" />
                ) : (
                  <Icon className="h-5 w-5" />
                )}
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                  {isTarget(to) ? "Opening..." : title}
                </p>
                <p className="truncate text-xs text-slate-500 dark:text-slate-400">{sub}</p>
              </div>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
