"use client";

import React, { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  CheckCircle2,
  FileText,
  GraduationCap,
  Laptop,
  Loader2,
  MessageSquare,
  Mic,
  PenSquare,
  Puzzle,
  ShieldCheck,
  Shuffle,
  Sparkles,
  SpellCheck,
  Target,
  UserCircle2,
  Video,
} from "lucide-react";
import { CefrBadge, InlineLoadingBar } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";

export function HomePage() {
  const { firebaseUser } = useAuth();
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
    staleTime: 60_000,
    gcTime: Infinity,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
    refetchInterval: false,
  });

  const { data: dailyPlan } = useQuery({
    queryKey: queryKeys.studentDailyPlan(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/daily-plan", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const [showDashboardLoader, setShowDashboardLoader] = useState(false);

  useEffect(() => {
    if (!dashboardLoading) {
      setShowDashboardLoader(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setShowDashboardLoader(true), 60_000);
    return () => window.clearTimeout(timer);
  }, [dashboardLoading]);

  const isNavPending = Boolean(navigatingTo);
  const isTarget = (path) => navigatingTo?.path === path;
  const completedStrands = dailyPlan?.todayProgress?.completedStrands || [];
  const goalStrands = ["strand1", "strand2"];
  const goalDoneCount = goalStrands.filter((id) => completedStrands.includes(id)).length;
  const vocabCefr = dailyPlan?.cefrLevels?.vocabulary || dailyPlan?.placement?.cefrLevel || "A1";
  const patternsCefr = dailyPlan?.cefrLevels?.patterns || dailyPlan?.placement?.cefrLevel || "A1";
  const vocabCount = dailyPlan?.strand1?.words?.length || 0;
  const patternCount =
    dailyPlan?.revisionPatterns?.length || (dailyPlan?.strand1?.pattern ? 1 : 0);

  return (
    <div className="space-y-6">
      {navigatingTo ? (
        <InlineLoadingBar label={navigatingTo.label || "Opening page..."} />
      ) : dashboardLoading && showDashboardLoader ? (
        <InlineLoadingBar label="Loading your daily progress..." />
      ) : null}

      {/* 10 min Goal: Pattern & Vocabulary CEFR Revision Banner */}
      <section className="relative overflow-hidden rounded-[28px] border border-emerald-200/70 bg-gradient-to-br from-[#072B21] via-[#0B4A38] to-[#172554] p-5 text-white shadow-lg shadow-emerald-950/15 sm:p-6">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-emerald-400/15 blur-2xl" />
        <div className="pointer-events-none absolute -bottom-14 left-1/3 h-40 w-40 rounded-full bg-cyan-400/10 blur-2xl" />

        <div className="relative flex flex-col justify-between gap-5 lg:flex-row lg:items-center">
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-1 text-[11px] font-extrabold text-[#064E3B] shadow-xs">
                <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                10 min Goal
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-emerald-100">
                Vocab {vocabCefr}
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-100">
                Patterns {patternsCefr}
              </span>
              {dailyPlan && !dailyPlan.placement?.completed && (
                <button
                  type="button"
                  disabled={isNavPending}
                  onClick={() => navigateTo("/daily-plan", "Opening 3-Min Level Check...")}
                  className="inline-flex items-center gap-1 rounded-full border border-amber-300/60 bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-extrabold text-amber-100 transition hover:bg-amber-400/30"
                >
                  <Target className="h-3 w-3" />
                  Take 3-Min Level Check
                </button>
              )}
            </div>

            <h1 className="mt-3 font-display text-xl font-extrabold text-white sm:text-2xl">
              {goalDoneCount === 2
                ? "Today's 10 min Goal Complete!"
                : "Daily Pattern & Vocabulary Revision"}
            </h1>
            <p className="mt-1 text-xs text-emerald-100/85 sm:text-sm">
              Quick CEFR-tailored revision: {vocabCount || 8} vocabulary words + {patternCount || 6} spoken patterns in 10 focused minutes.
            </p>

            <div className="mt-3.5 flex flex-wrap gap-2">
              {[
                { id: "strand1", label: `1. Vocabulary Revision (${vocabCefr} · 5m)` },
                { id: "strand2", label: `2. Pattern Revision (${patternsCefr} · 5m)` },
              ].map((s) => {
                const done = completedStrands.includes(s.id);
                return (
                  <span
                    key={s.id}
                    className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold ${
                      done
                        ? "border-emerald-300/60 bg-emerald-400/25 text-white"
                        : "border-white/15 bg-white/10 text-emerald-50"
                    }`}
                  >
                    {done && <CheckCircle2 className="h-3.5 w-3.5 text-emerald-300" />}
                    {s.label}
                  </span>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isNavPending}
            onClick={() => navigateTo("/daily-plan", "Opening 10 min Goal...")}
            className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-white px-5 text-sm font-extrabold text-[#064E3B] shadow-md transition hover:bg-emerald-50 disabled:opacity-80"
          >
            {isTarget("/daily-plan") ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Opening 10 min Goal...
              </>
            ) : (
              <>
                {goalDoneCount === 1
                  ? "Continue 10 min Goal (1/2)"
                  : goalDoneCount === 2
                    ? "Review 10 min Goal"
                    : "Start 10 min Goal"}
                <ArrowRight className="h-4 w-4" />
              </>
            )}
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
                Smart SRS Flashcards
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

      {/* 2-Column Writing & Community Practice Strip */}
      <section className="grid gap-4 sm:grid-cols-2">
        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/community", "Opening Student Community...")}
          className="group flex items-center justify-between gap-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 text-left transition hover:border-emerald-300 disabled:opacity-80 dark:border-emerald-900/40 dark:from-emerald-950/30 dark:to-teal-950/20"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0E6B3B] to-teal-600 text-white shadow-md shadow-emerald-600/20">
              <PenSquare className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Student Community Feed
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Write English posts, check clarity & encourage fellow students
              </p>
            </div>
          </div>
          {isTarget("/community") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#0E6B3B] dark:text-emerald-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-[#0E6B3B] transition-transform group-hover:translate-x-1 dark:text-emerald-400" />
          )}
        </button>

        <button
          type="button"
          disabled={isNavPending}
          onClick={() => navigateTo("/writing-assistant", "Opening Writing Assistant...")}
          className="group flex items-center justify-between gap-4 rounded-3xl border border-indigo-200/80 bg-gradient-to-r from-indigo-50 to-violet-50 p-5 text-left transition hover:border-indigo-300 disabled:opacity-80 dark:border-indigo-900/40 dark:from-indigo-950/30 dark:to-violet-950/20"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-indigo-600 to-violet-600 text-white shadow-md shadow-indigo-500/20">
              <SpellCheck className="h-6 w-6" />
            </div>
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Writing Assistant
              </h3>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Check spelling, grammar & punctuation with Bangla explanations
              </p>
            </div>
          </div>
          {isTarget("/writing-assistant") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-indigo-700 dark:text-indigo-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-indigo-700 transition-transform group-hover:translate-x-1 dark:text-indigo-400" />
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
