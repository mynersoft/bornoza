"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowRight,
  BookOpen,
  Crown,
  FileText,
  GraduationCap,
  Headphones,
  Laptop,
  Loader2,
  LogIn,
  PenSquare,
  Puzzle,
  ShieldCheck,
  Shuffle,
  UserCircle2,
  Video,
} from "lucide-react";
import { InlineLoadingBar } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys } from "@/lib/queryClient";

const EXPLORE_SEO_LINKS = [
  { href: "/courses", label: "Courses" },
  { href: "/courses/60-day-spoken-english-mastery", label: "Spoken English Foundation" },
  { href: "/courses/ielts-speaking-and-band-7-vocabulary", label: "IELTS Speaking" },
  { href: "/courses/job-interview-and-office-english", label: "Job Interview English" },
  { href: "/vocabulary-builder", label: "Vocabulary Builder" },
  { href: "/sentence-patterns", label: "Sentence Patterns" },
  { href: "/listening", label: "Listening Practice" },
  { href: "/reading-practice", label: "Reading Practice" },
  { href: "/english-learning-bangladesh", label: "English Learning Bangladesh" },
];

export function HomePage() {
  const { firebaseUser } = useAuth();
  const isGuest = !firebaseUser;
  const uid = firebaseUser?.uid || "anon";
  const [navigatingTo, setNavigatingTo] = useState(null);

  useEffect(() => {
    if (!navigatingTo) return undefined;
    const t = window.setTimeout(() => setNavigatingTo(null), 8000);
    return () => window.clearTimeout(t);
  }, [navigatingTo]);

  const markNavigating = (path, label) => {
    setNavigatingTo({ path, label });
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

  const [showDashboardLoader, setShowDashboardLoader] = useState(false);

  useEffect(() => {
    if (!dashboardLoading) {
      setShowDashboardLoader(false);
      return undefined;
    }
    const timer = window.setTimeout(() => setShowDashboardLoader(true), 60_000);
    return () => window.clearTimeout(timer);
  }, [dashboardLoading]);

  const isTarget = (path) => navigatingTo?.path === path;

  return (
    <div className="space-y-6">
      <h1 className="sr-only">
        Bornoza — Spoken English, Vocabulary, Sentence Patterns, Reading, Listening &amp; Courses
      </h1>

      {navigatingTo ? (
        <InlineLoadingBar label={navigatingTo.label || "Opening page..."} />
      ) : dashboardLoading && showDashboardLoader ? (
        <InlineLoadingBar label="Loading your daily progress..." />
      ) : null}

      {/* Primary Hero Cards Grid (Spoken English & Vocabulary Mastery) */}
      <section className="grid gap-5 lg:grid-cols-2">
        {/* 1. Spoken English Hero Card (#312E81 -> #5B21B6) */}
        <Link
          href="/patterns"
          prefetch={false}
          onClick={() => markNavigating("/patterns", "Loading spoken patterns...")}
          className="group relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#312E81] via-[#4338CA] to-[#5B21B6] p-6 text-left text-white shadow-lg shadow-indigo-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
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
        </Link>

        {/* 2. Vocabulary Mastery Hero Card (#064E3B -> #15803D) */}
        <Link
          href="/vocabulary"
          prefetch={false}
          onClick={() => markNavigating("/vocabulary", "Loading vocabulary hub...")}
          className="group relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#15803D] p-6 text-left text-white shadow-lg shadow-emerald-950/20 transition hover:-translate-y-0.5 hover:shadow-xl"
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
                Learn daily words with Bangla meanings, spaced-repetition flashcards, quizzes &amp; sentence checker.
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
        </Link>
      </section>

      {/* Secondary Modules Grid (Reading, Courses, Live Video Calls) */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {/* 3. Reading Practice */}
        <Link
          href="/reading"
          prefetch={false}
          onClick={() => markNavigating("/reading", "Loading reading passages...")}
          className="group flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-5 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-white/20 p-2.5">
                <FileText className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                {isGuest ? "Free Practice" : `${dashboard?.stats?.readingPassagesCompleted ?? 0} Read`}
              </span>
            </div>
            <h3 className="mt-4 font-display text-lg font-extrabold">Reading Practice</h3>
            <p className="mt-1 text-xs leading-relaxed text-teal-50/90">
              Listen &amp; read passages, tap any word for instant Bangla lookup, and practice Read Aloud.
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
        </Link>

        {/* 4. Structured Courses */}
        <Link
          href="/courses"
          prefetch={false}
          onClick={() => markNavigating("/courses", "Fetching courses from database...")}
          className="group flex flex-col justify-between rounded-[26px] bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-5 text-left text-white shadow-md transition hover:-translate-y-0.5 hover:shadow-lg"
        >
          <div>
            <div className="flex items-center justify-between">
              <span className="rounded-xl bg-white/20 p-2.5">
                <GraduationCap className="h-5 w-5" />
              </span>
              <span className="rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-bold">
                {isGuest ? "All Levels" : `${dashboard?.stats?.purchasedCoursesCount ?? 0} Enrolled`}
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
        </Link>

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
            <h3 className="mt-4 font-display text-lg font-extrabold">Bornoza Talk</h3>
            <p className="mt-1 text-xs leading-relaxed text-emerald-50/90">
              Connect face-to-face with online free students or join speaking rooms.
            </p>
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <Link
              href="/random-video-call"
              prefetch={false}
              onClick={() => markNavigating("/random-video-call", "Opening Random Video Call...")}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#25D366] px-3.5 py-2 text-xs font-extrabold text-[#0B141A] shadow-sm transition hover:bg-emerald-300"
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
            </Link>
            <Link
              href="/bornoza-talk"
              prefetch={false}
              onClick={() => markNavigating("/bornoza-talk", "Opening Bornoza Talk...")}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3.5 py-2 text-xs font-extrabold text-white transition hover:bg-white/25"
            >
              {isTarget("/bornoza-talk") ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Loading...
                </>
              ) : (
                <>
                  All Rooms <ArrowRight className="h-3.5 w-3.5" />
                </>
              )}
            </Link>
          </div>
        </div>
      </section>

      {/* Listening Practice Banner */}
      <section>
        <Link
          href="/listening"
          prefetch={false}
          onClick={() => markNavigating("/listening", "Loading listening videos...")}
          className="group flex w-full items-center justify-between gap-4 rounded-3xl border border-rose-200/80 bg-gradient-to-r from-rose-50 to-orange-50 p-5 text-left transition hover:border-rose-300 dark:border-rose-900/40 dark:from-rose-950/30 dark:to-orange-950/20"
        >
          <div className="flex items-center gap-4">
            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-[#BE123C] to-[#EA580C] text-white shadow-md shadow-rose-500/20">
              <Headphones className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  Listening Practice
                </h3>
                <span className="rounded-full bg-rose-600 px-2 py-0.5 text-[10px] font-bold text-white">
                  YouTube Videos
                </span>
              </div>
              <p className="mt-0.5 text-xs text-slate-600 dark:text-slate-300">
                Watch curated YouTube English lessons with Bangla notes &amp; transcripts
              </p>
            </div>
          </div>
          {isTarget("/listening") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-rose-700 dark:text-rose-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-rose-700 transition-transform group-hover:translate-x-1 dark:text-rose-400" />
          )}
        </Link>
      </section>

      {/* Community Practice Banner */}
      <section>
        <Link
          href="/community"
          prefetch={false}
          onClick={() => markNavigating("/community", "Opening Student Community...")}
          className="group flex w-full items-center justify-between gap-4 rounded-3xl border border-emerald-200/80 bg-gradient-to-r from-emerald-50 to-teal-50 p-5 text-left transition hover:border-emerald-300 dark:border-emerald-900/40 dark:from-emerald-950/30 dark:to-teal-950/20"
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
                Write English posts, earn XP &amp; encourage fellow students
              </p>
            </div>
          </div>
          {isTarget("/community") ? (
            <Loader2 className="h-5 w-5 shrink-0 animate-spin text-[#0E6B3B] dark:text-emerald-400" />
          ) : (
            <ArrowRight className="h-5 w-5 shrink-0 text-[#0E6B3B] transition-transform group-hover:translate-x-1 dark:text-emerald-400" />
          )}
        </Link>
      </section>

      {/* Account & Settings Quick Tiles */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
        <h3 className="font-display text-sm font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          Account &amp; Preferences
        </h3>
        <div className="mt-3 grid gap-3 sm:grid-cols-3">
          {(isGuest
            ? [
                {
                  to: "/profile",
                  title: "Profile & Progress",
                  sub: "Sign in to track daily progress",
                  icon: UserCircle2,
                },
                {
                  to: "/subscription",
                  title: "Subscription Plans",
                  sub: "Trial, monthly, 6-month & yearly",
                  icon: Crown,
                },
                {
                  to: "/login?next=/",
                  title: "Sign In / Create Account",
                  sub: "Sync learning across devices",
                  icon: LogIn,
                },
              ]
            : [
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
              ]
          ).map(({ to, title, sub, icon: Icon }) => (
            <Link
              key={to}
              href={to}
              prefetch={false}
              onClick={() => markNavigating(to, `Opening ${title}...`)}
              className="flex items-center gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-left transition hover:border-emerald-300 hover:bg-emerald-50/40 dark:border-slate-800 dark:bg-slate-900/60 dark:hover:border-emerald-700"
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
            </Link>
          ))}
        </div>
      </section>

      {/* Subtle crawlable internal links for learning tracks & guides */}
      <nav
        aria-label="Explore Bornoza learning tracks"
        className="flex flex-wrap items-center gap-x-4 gap-y-2 px-1 pt-1 text-xs font-medium text-slate-500 dark:text-slate-400"
      >
        {EXPLORE_SEO_LINKS.map((item) => (
          <Link
            key={item.href}
            href={item.href}
            prefetch={false}
            className="transition hover:text-[#0E6B3B] hover:underline dark:hover:text-emerald-400"
          >
            {item.label}
          </Link>
        ))}
      </nav>
    </div>
  );
}
