"use client";

import React, { useMemo, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useParams } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Clock,
  Crown,
  GraduationCap,
  Loader2,
  Lock,
  Mail,
  MapPin,
  MessageSquare,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Volume2,
} from "lucide-react";
import { AdBanner } from "@/components/ads/AdBanner";
import { CefrBadge, InlineLoadingBar, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { STARTER_COURSES, STARTER_READING_PASSAGES } from "@/data/starterContent";
import { apiRequest } from "@/lib/apiClient";
import { queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { buildLessonSeoPath } from "@/lib/seoSlugs";
import { speakText } from "@/lib/speech";
import { PublicFooter, PublicHeader } from "./PublicSeoPages";

function usePublicCatalog(initialCatalog = null) {
  return useQuery({
    queryKey: queryKeys.publicCatalog(),
    queryFn: ({ signal }) =>
      apiRequest("/api/v1/public/catalog", { skipAuth: true, signal }),
    ...(initialCatalog ? { initialData: initialCatalog } : {}),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });
}

export function PublicCoursesCatalogPage({ initialCatalog = null }) {
  const { firebaseUser } = useAuth();
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const {
    data: catalogData,
    isLoading: catalogLoading,
    isFetching: catalogFetching,
    refetch: refetchCatalog,
  } = usePublicCatalog(initialCatalog);

  const liveCourses = useMemo(() => {
    if (!Array.isArray(catalogData?.courses) || catalogData.courses.length === 0) return [];
    return catalogData.courses.map((c) => ({
      ...c,
      thumbnailUrl: c.thumbnailUrl || "/images/courses/course-spoken-60.svg",
    }));
  }, [catalogData]);

  const allCatalogCourses = useMemo(() => {
    const map = new Map();
    for (const c of STARTER_COURSES) map.set(c.slug, c);
    for (const c of liveCourses) map.set(c.slug, c);
    return Array.from(map.values());
  }, [liveCourses]);

  const courseCategories = useMemo(
    () => Array.from(new Set(allCatalogCourses.map((c) => c.category).filter(Boolean))),
    [allCatalogCourses]
  );

  const courses = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allCatalogCourses.filter((c) => {
      if (levelFilter !== "ALL" && c.level.toLowerCase() !== levelFilter.toLowerCase()) return false;
      if (categoryFilter !== "ALL" && c.category !== categoryFilter) return false;
      if (!q) return true;
      return (
        c.title.toLowerCase().includes(q) ||
        c.subtitle.toLowerCase().includes(q) ||
        c.category.toLowerCase().includes(q)
      );
    });
  }, [allCatalogCourses, search, levelFilter, categoryFilter]);

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3 py-1 text-[11px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              <GraduationCap className="h-3.5 w-3.5" /> STRUCTURED ENGLISH TRACKS
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
              Bornoza Courses &amp; 60-Day Syllabi
            </h1>
            <p className="mt-2 max-w-2xl text-sm text-slate-600 dark:text-slate-400">
              Guided spoken English, IELTS Band 7+ vocabulary, and career communication tracks built for Bangladeshi and global learners.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={catalogFetching}
              onClick={() => void refetchCatalog()}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${catalogFetching ? "animate-spin" : ""}`} />
              {catalogFetching ? "Syncing..." : "Refresh"}
            </button>
            <Link
              href={firebaseUser ? "/courses" : "/register"}
              prefetch={false}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B552F]"
            >
              {firebaseUser ? "Open Student Courses" : "Enroll Free"}
              <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </div>

        {(catalogLoading || catalogFetching) && (
          <InlineLoadingBar
            label="Fetching latest courses from database..."
            className="mt-5"
          />
        )}

        <div className="mt-6 flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search courses (Spoken, IELTS, Career)..."
            className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] sm:max-w-xs"
          />
          <div
            className={`grid gap-2.5 sm:flex sm:items-center ${
              courseCategories.length > 0 ? "grid-cols-2" : "grid-cols-1"
            }`}
          >
            <select
              value={levelFilter}
              onChange={(e) => setLevelFilter(e.target.value)}
              aria-label="Filter public courses by level"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100 sm:w-auto"
            >
              {["ALL", "Beginner", "Intermediate", "Advanced"].map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl === "ALL" ? "Level: ALL" : `Level: ${lvl}`}
                </option>
              ))}
            </select>
            {courseCategories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value)}
                aria-label="Filter public courses by category"
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100 sm:w-auto"
              >
                <option value="ALL">All Categories</option>
                {courseCategories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>

        <div className="mt-8 grid gap-6 md:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <article
              key={c.slug}
              className="flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-2xs transition hover:border-emerald-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
            >
              <div className="relative aspect-[16/9] overflow-hidden bg-emerald-50 dark:bg-slate-900">
                <Image
                  src={c.thumbnailUrl || "/images/courses/course-spoken-60.svg"}
                  alt={c.title}
                  fill
                  sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                  className="object-cover"
                />
              </div>
              <div className="flex flex-1 flex-col justify-between p-6">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs font-bold">
                    <CefrBadge level={c.level} />
                    <span className={c.isPremium ? "text-amber-600 dark:text-amber-300" : "text-[#0E6B3B] dark:text-emerald-400"}>
                      {c.isPremium ? `৳${c.price} BDT` : "Free"}
                    </span>
                  </div>
                  <h2 className="mt-3 font-display text-xl font-extrabold text-slate-900 dark:text-white">
                    {c.title}
                  </h2>
                  <p className="mt-1.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {c.subtitle || c.description}
                  </p>
                </div>

                <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500">
                    <span>{c.durationDays} Days Track</span>
                    <span>{c.totalLessons} Lessons</span>
                  </div>
                  <Link
                    href={`/courses/${c.slug}`}
                    prefetch={false}
                    className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-2xl bg-[#E6F4EC] py-2.5 text-xs font-extrabold text-[#0E6B3B] transition hover:bg-emerald-100 dark:bg-emerald-950/50 dark:text-emerald-300"
                  >
                    View Syllabus <ArrowRight className="h-3.5 w-3.5" />
                  </Link>
                </div>
              </div>
            </article>
          ))}
        </div>

        <div className="mt-8">
          <AdBanner />
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicCourseDetailPage({
  slug: propSlug,
  initialCatalog = null,
  initialCourseDetail = null,
}) {
  const params = useParams();
  const slug = propSlug || params?.slug;
  const { firebaseUser } = useAuth();
  const { data: catalogData, isFetching: catalogFetching } = usePublicCatalog(initialCatalog);

  const course = useMemo(() => {
    const starterMatch = STARTER_COURSES.find((c) => c.slug === slug) || null;
    const baseCourse = initialCourseDetail || starterMatch || STARTER_COURSES[0];
    const matched = catalogData?.courses?.find((c) => c.slug === slug);
    if (!matched) return baseCourse;
    return {
      ...baseCourse,
      ...matched,
      modules: Array.isArray(baseCourse?.modules) ? baseCourse.modules : [],
      thumbnailUrl:
        matched.thumbnailUrl ||
        baseCourse.thumbnailUrl ||
        "/images/courses/course-spoken-60.svg",
    };
  }, [slug, catalogData, initialCourseDetail]);

  const modulesToRender = Array.isArray(course?.modules) ? course.modules : [];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/courses"
            prefetch={false}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> Back to All Courses
          </Link>
          {catalogFetching && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 dark:text-blue-400">
              <Loader2 className="h-3.5 w-3.5 animate-spin" /> Syncing syllabus...
            </span>
          )}
        </div>

        <div className="mt-5 overflow-hidden rounded-3xl border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#131C31]">
          <div className="grid gap-6 p-6 sm:p-8 lg:grid-cols-12">
            <div className="space-y-4 lg:col-span-7">
              <div className="flex flex-wrap items-center gap-2">
                <CefrBadge level={course.level} />
                <span className="rounded-full bg-slate-100 px-3 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                  {course.category}
                </span>
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-slate-500">
                  <Clock className="h-3.5 w-3.5" /> {course.durationDays} Days • {course.totalLessons} Lessons
                </span>
              </div>
              <h1 className="font-display text-2xl font-extrabold sm:text-3xl">{course.title}</h1>
              <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                {course.description || course.subtitle}
              </p>
              <div className="flex flex-wrap items-center gap-3 pt-2">
                <Link
                  href={firebaseUser ? "/courses" : "/register"}
                  prefetch={false}
                  className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-3 text-xs font-extrabold text-white hover:bg-[#0B552F]"
                >
                  {course.isPremium ? `Enroll Now · ৳${course.price}` : "Start Free Course"}
                  <ArrowRight className="h-4 w-4" />
                </Link>
                <Link
                  href="/pricing"
                  prefetch={false}
                  className="rounded-2xl border border-slate-200 px-4 py-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
                >
                  Compare Pro Plans
                </Link>
              </div>
            </div>
            <div className="relative aspect-[16/9] overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 lg:col-span-5 lg:aspect-auto lg:min-h-[240px]">
              <Image
                src={course.thumbnailUrl || "/images/courses/course-spoken-60.svg"}
                alt={course.title}
                fill
                sizes="(max-width: 1024px) 100vw, 40vw"
                className="object-cover"
              />
            </div>
          </div>
        </div>

        <section className="mt-8 space-y-4">
          <h2 className="font-display text-xl font-extrabold">Syllabus &amp; Sample Preview</h2>
          {modulesToRender.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 text-sm text-slate-600 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300">
              Published lessons for this course will appear here soon.
            </div>
          ) : (
            modulesToRender.map((mod) => (
              <div
                key={mod.id}
                className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]"
              >
                <h3 className="font-display text-base font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                  Module {mod.order}: {mod.title}
                </h3>
                <div className="mt-4 space-y-3">
                  {(mod.lessons || []).map((les) => (
                    <div
                      key={les.id}
                      className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/50"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <Link
                            href={buildLessonSeoPath(course, les)}
                            prefetch={false}
                            className="font-display text-sm font-extrabold hover:text-[#0E6B3B] hover:underline dark:hover:text-emerald-400"
                          >
                            {les.title}
                          </Link>
                          <p className="text-xs text-slate-500">{les.subtitle}</p>
                        </div>
                        <span className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          {les.isPremium ? <Lock className="h-3 w-3 text-amber-500" /> : <CheckCircle2 className="h-3 w-3 text-emerald-500" />}
                          {les.estimatedDurationMinutes} min
                        </span>
                      </div>
                      {(les.content || []).map((blk) => (
                        <div key={blk.id} className="mt-3 rounded-xl bg-white p-3 text-xs dark:bg-slate-950/50">
                          <p className="font-bold text-slate-700 dark:text-slate-200">{blk.title}</p>
                          <p className="mt-1 text-slate-600 dark:text-slate-400">{blk.text}</p>
                        </div>
                      ))}
                    </div>
                  ))}
                </div>
              </div>
            ))
          )}
        </section>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicReadingPage() {
  const { firebaseUser } = useAuth();
  const [passages] = useState(STARTER_READING_PASSAGES);
  const [selectedId, setSelectedId] = useState(STARTER_READING_PASSAGES[0].id);
  const [showBangla, setShowBangla] = useState(true);

  const active = useMemo(
    () => passages.find((p) => p.id === selectedId) || passages[0],
    [passages, selectedId]
  );

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3 py-1 text-[11px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              <BookOpen className="h-3.5 w-3.5" /> CEFR INTERACTIVE READING
            </span>
            <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
              Interactive English Reading Practice
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Listen sentence by sentence and toggle Bangla translations before joining full CEFR tracks.
            </p>
          </div>
          <Link
            href={firebaseUser ? "/reading" : "/register"}
            prefetch={false}
            className="rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            {firebaseUser ? "Open Full Reading Library" : "Unlock Full Reading Track"}
          </Link>
        </div>

        <div className="mt-6 flex flex-wrap gap-2">
          {passages.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => setSelectedId(p.id)}
              className={`rounded-2xl px-4 py-2 text-xs font-bold transition ${
                active.id === p.id
                  ? "bg-[#0E6B3B] text-white"
                  : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-200"
              }`}
            >
              {p.level} · {p.title}
            </button>
          ))}
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-8">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CefrBadge level={active.level} />
                    <span className="text-xs font-semibold text-slate-500">
                      {active.estimatedMinutes} min read
                    </span>
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-extrabold">{active.title}</h2>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => speakText(active.englishText)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white"
                  >
                    <Volume2 className="h-3.5 w-3.5" /> Read Aloud
                  </button>
                  <button
                    type="button"
                    onClick={() => setShowBangla((v) => !v)}
                    className="rounded-full border border-slate-200 px-3.5 py-2 text-xs font-bold dark:border-slate-700"
                  >
                    {showBangla ? "Hide বাংলা" : "Show বাংলা"}
                  </button>
                </div>
              </div>

              <div className="mt-5 space-y-3">
                {active.sentences.map((s) => (
                  <div
                    key={s.sentenceId}
                    className="rounded-2xl border border-slate-100 bg-slate-50/70 p-4 dark:border-slate-800 dark:bg-slate-900/40"
                  >
                    <div className="flex items-start justify-between gap-3">
                      <p className="text-sm font-semibold leading-relaxed text-slate-900 dark:text-white">
                        {s.en}
                      </p>
                      <button
                        type="button"
                        onClick={() => speakText(s.en)}
                        className="shrink-0 rounded-full bg-emerald-100 p-2 text-[#0E6B3B] hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                        aria-label="Listen to sentence"
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    {showBangla && (
                      <p className="mt-2 text-xs font-medium text-[#0E6B3B] dark:text-emerald-300">
                        {s.bn}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <aside className="space-y-4 lg:col-span-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <h3 className="font-display text-lg font-extrabold">Key Vocabulary</h3>
              <div className="mt-4 space-y-3">
                {active.vocabulary.map((v) => (
                  <div
                    key={v.word}
                    className="rounded-2xl border border-slate-100 bg-slate-50 p-3.5 dark:border-slate-800 dark:bg-slate-900/50"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-display text-sm font-extrabold">{v.word}</span>
                      <button
                        type="button"
                        onClick={() => speakText(v.word)}
                        className="text-[#0E6B3B] dark:text-emerald-400"
                        aria-label={`Pronounce ${v.word}`}
                      >
                        <Volume2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-xs font-bold text-[#0E6B3B] dark:text-emerald-300">{v.meaningBn}</p>
                    <p className="mt-1 text-[11px] text-slate-500">{v.example}</p>
                  </div>
                ))}
              </div>
            </div>
          </aside>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicPricingPage() {
  const { firebaseUser } = useAuth();
  const { data: plansData, isLoading: plansLoading } = useQuery({
    queryKey: ["public-subscription-plans", Boolean(firebaseUser?.uid)],
    queryFn: ({ signal }) =>
      apiRequest("/api/v1/subscriptions/plans", {
        skipAuth: !firebaseUser?.uid,
        signal,
      }),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const livePlans = Array.isArray(plansData?.plans) ? plansData.plans : [];

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6">
        <div className="mx-auto max-w-2xl text-center">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3.5 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
            <Sparkles className="h-3.5 w-3.5" /> LIVE BDT SUBSCRIPTION PLANS
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
            Start Free, Upgrade When You Are Ready
          </h1>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
            Try Bornoza Premium with a 1-week paid trial or pick a 1 month, 6 month, or 1 year plan via SSLCOMMERZ (bKash, Nagad, Rocket &amp; Cards).
          </p>
        </div>

        <div className="mx-auto mt-6 flex max-w-3xl flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white px-5 py-4 text-xs dark:border-slate-800 dark:bg-[#131C31]">
          <div>
            <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
              Free Starter Access — ৳0 forever
            </p>
            <p className="text-slate-500">
              Browse free vocabulary, free spoken patterns, reading samples, and Bornoza Talk.
            </p>
          </div>
          <Link
            href="/patterns"
            prefetch={false}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-2xl border border-slate-200 px-4 py-2 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
          >
            Explore Free Lessons <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        {plansLoading && livePlans.length === 0 ? (
          <InlineLoadingBar label="Loading latest subscription fees..." className="mt-8" />
        ) : (
          <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
            {livePlans.map((plan) => (
              <div
                key={plan.id}
                className={`flex flex-col justify-between rounded-3xl border p-6 transition ${
                  plan.highlighted
                    ? "border-[#0E6B3B] bg-white shadow-xl shadow-emerald-950/10 dark:border-emerald-500 dark:bg-[#131C31]"
                    : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-lg font-extrabold">{plan.label}</h2>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-extrabold ${
                        plan.highlighted
                          ? "bg-[#0E6B3B] text-white"
                          : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>
                  <div className="mt-4 flex items-baseline gap-1.5 tabular-nums">
                    <span className="font-display text-3xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                      ৳{Number(plan.priceBdt || 0).toLocaleString()}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      / {plan.shortLabel}
                    </span>
                  </div>
                  <p className="mt-3 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {plan.description}
                  </p>
                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    {(plan.features || []).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <Link
                  href="/subscription"
                  prefetch={false}
                  className={`mt-6 inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl py-2.5 text-xs font-extrabold transition ${
                    plan.highlighted
                      ? "bg-[#0E6B3B] text-white hover:bg-[#0B552F]"
                      : "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                  }`}
                >
                  <Crown className="h-3.5 w-3.5" />
                  {plan.isTrial ? "Try 1 Week" : "Choose Plan"}
                  <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            ))}
          </div>
        )}

        <div className="mt-8">
          <AdBanner />
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicAboutPage() {
  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-5xl space-y-8 px-4 py-12 sm:px-6">
        <div className="rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#131C31]">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
            <MapPin className="h-3.5 w-3.5" /> OUR MISSION
          </span>
          <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
            Helping Bengali &amp; Global Learners Think and Speak in English
          </h1>
          <p className="mt-4 text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Bornoza bridges the gap between knowing grammar rules on paper and speaking confidently in job interviews, university classrooms, IELTS exams, and global remote teams. Every feature—from Bangla-guided lessons and SM-2 flashcards to listening practice and low-bandwidth peer practice calls—synchronizes seamlessly between Website and Android.
          </p>
        </div>

        <div className="grid gap-5 sm:grid-cols-3">
          {[
            {
              title: "Bangla Clarity",
              desc: "Listening study notes, pattern guides, and reading definitions always give clear Bengali context.",
            },
            {
              title: "Science-Backed Memory",
              desc: "SM-2 spaced repetition ensures you review each vocabulary word right before you forget it.",
            },
            {
              title: "Unified Web & Android",
              desc: "Learn on desktop or mobile with synchronized streaks, courses, chat rooms, and calls.",
            },
          ].map((card) => (
            <div
              key={card.title}
              className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]"
            >
              <h2 className="font-display text-lg font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                {card.title}
              </h2>
              <p className="mt-2 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                {card.desc}
              </p>
            </div>
          ))}
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicContactPage() {
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [topic, setTopic] = useState("Course & Payment Help");
  const [message, setMessage] = useState("");
  const [status, setStatus] = useState(null);

  const handleSubmit = (e) => {
    e.preventDefault();
    if (!name.trim() || !email.trim() || !message.trim()) {
      setStatus({ tone: "error", text: "Please fill in your name, email, and message." });
      return;
    }
    const mailtoUrl = `mailto:support@bornoza.com?subject=${encodeURIComponent(
      `[Bornoza] ${topic} - ${name.trim()}`
    )}&body=${encodeURIComponent(`From: ${name.trim()} (${email.trim()})\n\n${message.trim()}`)}`;
    window.location.href = mailtoUrl;
    setStatus({
      tone: "success",
      text: "Your email composer has been opened with your inquiry to support@bornoza.com.",
    });
  };

  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-5xl px-4 py-12 sm:px-6">
        <div className="grid gap-8 lg:grid-cols-12">
          <div className="space-y-5 lg:col-span-5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
              <MessageSquare className="h-3.5 w-3.5" /> CONTACT BORNOZA
            </span>
            <h1 className="font-display text-3xl font-extrabold">Get in Touch with Support</h1>
            <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              Questions about 60-day courses, SSLCOMMERZ payments, Android sync, or institutional partnerships? Reach out anytime.
            </p>
            <div className="rounded-3xl border border-slate-200 bg-white p-5 text-xs dark:border-slate-800 dark:bg-[#131C31]">
              <p className="flex items-center gap-2 font-bold text-slate-800 dark:text-slate-100">
                <Mail className="h-4 w-4 text-[#0E6B3B]" /> support@bornoza.com
              </p>
              <p className="mt-2 text-slate-500">Dhaka, Bangladesh • Serving learners globally</p>
            </div>
          </div>

          <form
            onSubmit={handleSubmit}
            className="space-y-4 rounded-3xl border border-slate-200 bg-white p-6 shadow-sm dark:border-slate-800 dark:bg-[#131C31] sm:p-8 lg:col-span-7"
          >
            {status && (
              <StatusBanner
                tone={status.tone}
                message={status.text}
                onDismiss={() => setStatus(null)}
              />
            )}
            <div className="grid gap-4 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs font-bold">Your Name</label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                  placeholder="Tariq Rahman"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Email Address</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                  placeholder="you@example.com"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Topic</label>
              <select
                value={topic}
                onChange={(e) => setTopic(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
              >
                <option>Course &amp; Payment Help</option>
                <option>Account &amp; Sync Support</option>
                <option>Bornoza Talk &amp; Listening</option>
                <option>Partnership &amp; Institutional Access</option>
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold">Message</label>
              <textarea
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-4 py-2.5 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                placeholder="Tell us how we can help..."
              />
            </div>
            <button
              type="submit"
              className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3 text-xs font-extrabold text-white hover:bg-[#0B552F]"
            >
              <Send className="h-4 w-4" /> Send Message
            </button>
          </form>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicPrivacyPage() {
  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#131C31]">
          <div className="flex items-center gap-2 text-xs font-extrabold text-[#0E6B3B] dark:text-emerald-400">
            <ShieldCheck className="h-4 w-4" /> PRIVACY POLICY
          </div>
          <h1 className="font-display text-3xl font-extrabold">Bornoza Privacy Policy</h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            Bornoza stores only the information required to authenticate your account via Firebase Authentication, synchronize your vocabulary, reading, pattern, and course progress across Web and Android, and process optional course purchases securely through SSLCOMMERZ.
          </p>
          <section className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Data Security &amp; Account Deletion
            </h2>
            <p>
              We never store plaintext passwords or third-party card credentials. You can review your active sessions or permanently delete your account anytime from Security settings or by emailing support@bornoza.com.
            </p>
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}

export function PublicTermsPage() {
  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <main className="mx-auto max-w-4xl px-4 py-12 sm:px-6">
        <div className="space-y-6 rounded-3xl border border-slate-200 bg-white p-8 dark:border-slate-800 dark:bg-[#131C31]">
          <h1 className="font-display text-3xl font-extrabold">Terms of Service</h1>
          <p className="text-sm leading-relaxed text-slate-600 dark:text-slate-300">
            By using Bornoza on the web or Android, you agree to participate respectfully in student chat rooms and peer voice/video practice calls, avoid automated scraping or abuse of platform APIs, and keep your account credentials secure.
          </p>
          <section className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Subscriptions &amp; Course Purchases
            </h2>
            <p>
              Free modules remain accessible without charge. Paid course enrollments unlock immediately after verified SSLCOMMERZ confirmation or authorized administrator grant.
            </p>
          </section>
        </div>
      </main>
      <PublicFooter />
    </div>
  );
}
