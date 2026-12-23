"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Crown,
  Layers,
  Lightbulb,
  Lock,
  Puzzle,
  Search,
  Volume2,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import {
  ClickableWordsText,
  WordLookupModal,
  useWordLookup,
} from "@/components/common/WordLookupModal";
import { useAuth } from "@/components/providers/AuthContext";
import { useDailySync } from "@/components/providers/DailySyncProvider";
import { ApiError, apiRequest } from "@/lib/apiClient";
import { queuePatternProgress } from "@/lib/dailySyncQueue";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { buildPatternSeoPath } from "@/lib/seoSlugs";
import { speakText } from "@/lib/speech";

const PATTERN_CEFR_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
const COMPLETED_STORAGE_KEY_PREFIX = "bornoza_completed_patterns_";

function readCompletedFromStorage(uid) {
  if (typeof window === "undefined" || !uid) return new Set();
  try {
    const raw = window.localStorage.getItem(`${COMPLETED_STORAGE_KEY_PREFIX}${uid}`);
    const parsed = raw ? JSON.parse(raw) : [];
    return new Set(Array.isArray(parsed) ? parsed.map(String) : []);
  } catch {
    return new Set();
  }
}

function writeCompletedToStorage(uid, set) {
  if (typeof window === "undefined" || !uid) return;
  try {
    window.localStorage.setItem(
      `${COMPLETED_STORAGE_KEY_PREFIX}${uid}`,
      JSON.stringify(Array.from(set))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function PatternsPage() {
  const router = useRouter();
  const { firebaseUser, backendUser, isAdmin } = useAuth();
  const { syncSettings } = useDailySync();
  const uid = firebaseUser?.uid || "guest";
  const hasPremiumAccess = Boolean(isAdmin || backendUser?.hasActiveSubscription);
  const {
    lookupWord,
    lookupLoading,
    savingWord: savingLookupWord,
    saveFeedback: lookupSaveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid });

  const [search, setSearch] = useState("");
  const [category, setCategory] = useState("All");
  const [tempLevelFilter, setTempLevelFilter] = useState(null);

  const [selectedPatternId, setSelectedPatternId] = useState(null);
  const [completedIds, setCompletedIds] = useState(() =>
    firebaseUser?.uid ? readCompletedFromStorage(firebaseUser.uid) : new Set()
  );
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    setCompletedIds(firebaseUser?.uid ? readCompletedFromStorage(firebaseUser.uid) : new Set());
  }, [firebaseUser?.uid]);

  const cefrQuery = useQuery({
    queryKey: queryKeys.studentCefr(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/cefr", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const profilePatternsLevel = firebaseUser?.uid
    ? cefrQuery.data?.patternsLevel || "A1"
    : "ALL";
  const levelFilter = tempLevelFilter || profilePatternsLevel;
  const isReadOnlyPatternMode = Boolean(
    !firebaseUser?.uid ||
      (tempLevelFilter && tempLevelFilter !== profilePatternsLevel) ||
      category !== "All"
  );

  const patternsQuery = useQuery({
    queryKey: queryKeys.patternsList(`${uid}_${hasPremiumAccess ? "pro" : "free"}`),
    queryFn: async ({ signal }) => {
      const list = await apiRequest("/api/v1/patterns", {
        directJson: true,
        skipAuth: !firebaseUser?.uid,
        signal,
      });
      return Array.isArray(list) ? list : [];
    },
    enabled: true,
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const patterns = patternsQuery.data ?? [];
  const loading = patternsQuery.isLoading || (Boolean(firebaseUser?.uid) && cefrQuery.isLoading && !cefrQuery.data);
  const error = patternsQuery.isError
    ? patternsQuery.error instanceof Error
      ? patternsQuery.error.message
      : "Could not load sentence patterns."
    : null;

  const listPattern = useMemo(
    () => (selectedPatternId ? patterns.find((p) => p.id === selectedPatternId) ?? null : null),
    [patterns, selectedPatternId]
  );
  const listPatternHasFullDetail = Boolean(
    listPattern && !listPattern.locked && Array.isArray(listPattern.examples)
  );

  const patternDetailQuery = useQuery({
    queryKey: queryKeys.patternDetail(uid, selectedPatternId || ""),
    queryFn: ({ signal }) =>
      apiRequest(`/api/v1/patterns/${selectedPatternId}`, {
        directJson: true,
        skipAuth: !firebaseUser?.uid,
        signal,
      }),
    enabled: Boolean(selectedPatternId && !listPatternHasFullDetail),
    retry: false,
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const selectedPattern = listPatternHasFullDetail
    ? listPattern
    : selectedPatternId
      ? patternDetailQuery.data ?? null
      : null;
  const detailLoading = Boolean(
    selectedPatternId && !listPatternHasFullDetail && patternDetailQuery.isLoading
  );

  useEffect(() => {
    if (!listPatternHasFullDetail && patternDetailQuery.isError) {
      const err = patternDetailQuery.error;
      if (err instanceof ApiError && (err.status === 401 || err.code === "LOGIN_REQUIRED")) {
        setSelectedPatternId(null);
        router.push("/login?next=/patterns");
        return;
      }
      if (err instanceof ApiError && (err.status === 402 || err.code === "SUBSCRIPTION_REQUIRED")) {
        setSelectedPatternId(null);
        router.push("/subscription?reason=premium&from=/patterns");
        return;
      }
      setBanner(
        err instanceof Error ? err.message : "Could not load pattern details."
      );
      setSelectedPatternId(null);
    }
  }, [listPatternHasFullDetail, patternDetailQuery.isError, patternDetailQuery.error, router]);

  const categories = useMemo(() => {
    const unique = Array.from(new Set(patterns.map((p) => p.categoryName).filter(Boolean)));
    return ["All", ...unique];
  }, [patterns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patterns.filter((p) => {
      const catOk = category === "All" || p.categoryName === category;
      const lvlOk = levelFilter === "ALL" || (p.level || "A1") === levelFilter;
      const qOk =
        !q ||
        p.title.toLowerCase().includes(q) ||
        p.meaning.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q);
      return catOk && lvlOk && qOk;
    });
  }, [patterns, search, category, levelFilter]);

  const navigationPatterns = useMemo(
    () => (filtered.some((p) => p.id === selectedPatternId) ? filtered : patterns),
    [filtered, patterns, selectedPatternId]
  );

  const currentPatternIndex = selectedPatternId
    ? navigationPatterns.findIndex((p) => p.id === selectedPatternId)
    : -1;
  const prevPattern =
    currentPatternIndex > 0 ? navigationPatterns[currentPatternIndex - 1] : null;
  const nextPattern =
    currentPatternIndex >= 0 && currentPatternIndex < navigationPatterns.length - 1
      ? navigationPatterns[currentPatternIndex + 1]
      : null;

  // Prefetch adjacent patterns only if cached list items don't already include full examples
  useEffect(() => {
    if (!firebaseUser?.uid || !selectedPatternId) return;
    [nextPattern, prevPattern].forEach((pat) => {
      if (!pat || Array.isArray(pat.examples)) return;
      void queryClient.prefetchQuery({
        queryKey: queryKeys.patternDetail(uid, pat.id),
        queryFn: ({ signal }) =>
          apiRequest(`/api/v1/patterns/${pat.id}`, { directJson: true, signal }),
        ...SESSION_CACHE_QUERY_OPTIONS,
      });
    });
  }, [firebaseUser?.uid, uid, selectedPatternId, nextPattern, prevPattern]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const currentPat = selectedPatternId
      ? patterns.find((p) => p.id === selectedPatternId) || null
      : null;
    if (currentPat) {
      const targetPath = buildPatternSeoPath(currentPat);
      if (targetPath !== "/patterns" && window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    } else if (!selectedPatternId && window.location.pathname.startsWith("/patterns/")) {
      window.history.replaceState(null, "", "/patterns");
    }
  }, [selectedPatternId, patterns]);

  const openPattern = useCallback(
    (id) => {
      const target = patterns.find((p) => p.id === id);
      if (target && (target.locked || (target.isPremium && !hasPremiumAccess))) {
        if (!firebaseUser?.uid) {
          router.push("/login?next=/patterns");
        } else {
          router.push("/subscription?reason=premium&from=/patterns");
        }
        return;
      }
      setSelectedPatternId(id);
      if (typeof window !== "undefined") {
        window.scrollTo({ top: 0, behavior: "smooth" });
      }
    },
    [patterns, hasPremiumAccess, firebaseUser?.uid, router]
  );

  const persistPatternDone = useCallback(
    (patternId) => {
      if (!patternId || !firebaseUser?.uid) return;
      setCompletedIds((prev) => {
        if (prev.has(patternId)) return prev;
        const next = new Set(prev);
        next.add(patternId);
        writeCompletedToStorage(firebaseUser.uid, next);
        return next;
      });

      if (syncSettings.mode !== "realtime") {
        queuePatternProgress(uid, patternId, true);
        return;
      }

      void apiRequest(`/api/v1/patterns/${patternId}/progress`, {
        method: "POST",
        body: { completed: true },
        directJson: true,
      })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
        })
        .catch(() => {
          queuePatternProgress(uid, patternId, true);
        });
    },
    [uid, syncSettings.mode]
  );

  const handleNextPattern = useCallback(() => {
    if (!selectedPattern || !nextPattern) return;
    const currentId = selectedPattern.id;
    const targetId = nextPattern.id;
    openPattern(targetId);
    if (!isReadOnlyPatternMode) {
      persistPatternDone(currentId);
    }
  }, [selectedPattern, nextPattern, openPattern, persistPatternDone, isReadOnlyPatternMode]);

  const handleFinishLastPattern = useCallback(() => {
    if (!isReadOnlyPatternMode && selectedPattern?.id) {
      persistPatternDone(selectedPattern.id);
    }
    setSelectedPatternId(null);
  }, [selectedPattern, persistPatternDone, isReadOnlyPatternMode]);

  if (selectedPatternId && detailLoading && !selectedPattern) {
    return (
      <div className="mx-auto max-w-2xl space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedPatternId(null)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-700 transition hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Back to Patterns"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Pattern Explanation
          </h1>
        </div>
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  if (selectedPattern) {
    const examples = Array.isArray(selectedPattern.examples) ? selectedPattern.examples : [];

    return (
      <div className="mx-auto max-w-2xl space-y-5 pb-6">
        {/* Top Bar matching Pattern Explanation */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => setSelectedPatternId(null)}
            className="inline-flex h-11 w-11 items-center justify-center rounded-full text-slate-800 transition hover:bg-slate-100 dark:text-slate-100 dark:hover:bg-slate-800"
            aria-label="Back to Patterns"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
          <h1 className="font-display text-xl font-bold text-slate-900 dark:text-white">
            Pattern Explanation
          </h1>
          {isReadOnlyPatternMode && (
            <span className="ml-auto rounded-full border border-amber-300 bg-amber-50 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:border-amber-700/70 dark:bg-amber-950/40 dark:text-amber-200">
              Read-only
            </span>
          )}
        </div>

        {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

        {/* Centered Hero Explanation Card */}
        <div className="rounded-3xl border border-slate-200 bg-white p-6 text-center shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-7">
          <div className="mx-auto flex h-12 w-12 items-center justify-center text-[#0E6B3B] dark:text-[#34D399]">
            <Lightbulb className="h-11 w-11 fill-current" />
          </div>

          <div className="mt-2.5">
            <span className="inline-flex rounded-full bg-[#E0F2FE] px-3 py-1 text-xs font-bold text-[#0369A1] dark:bg-[#132E3B] dark:text-[#38BDF8]">
              Level {selectedPattern.level || "A1"}
            </span>
          </div>

          <div className="mt-3 flex flex-wrap items-center justify-center gap-1.5">
            <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white sm:text-3xl">
              {selectedPattern.title}
            </h2>
            <button
              type="button"
              onClick={() => speakText(selectedPattern.title)}
              className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#0E6B3B] transition hover:bg-emerald-50 dark:text-[#34D399] dark:hover:bg-emerald-950/40"
              aria-label="Listen to pattern title"
            >
              <Volume2 className="h-6 w-6" />
            </button>
          </div>

          {selectedPattern.meaning && (
            <p className="mt-2 text-lg font-medium text-slate-600 dark:text-slate-300">
              {selectedPattern.meaning}
            </p>
          )}

          {selectedPattern.explanation && (
            <p className="mt-4 text-sm leading-relaxed text-slate-800 dark:text-slate-100 sm:text-base">
              {selectedPattern.explanation}
            </p>
          )}
        </div>

        {/* Example Sentences Section */}
        <div className="space-y-3.5">
          <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Example Sentences ({examples.length})
          </h3>

          {examples.length === 0 ? (
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No example sentences have been added for this pattern yet.
            </p>
          ) : (
            <div className="space-y-3.5">
              {examples.map((ex, idx) => (
                <div
                  key={ex.id || idx}
                  className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-5"
                >
                  <p className="text-xs font-bold text-[#0E6B3B] dark:text-[#34D399]">
                    Example {idx + 1}
                  </p>
                  <div className="mt-2 flex items-center justify-between gap-3">
                    <p className="text-base font-bold text-slate-900 dark:text-white sm:text-lg">
                      <ClickableWordsText text={ex.en} onWordClick={handleWordClick} />
                    </p>
                    <button
                      type="button"
                      onClick={() => speakText(ex.en)}
                      className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-[#0E6B3B] transition hover:bg-emerald-50 dark:text-[#34D399] dark:hover:bg-emerald-950/40"
                      aria-label="Listen to English sentence"
                    >
                      <Volume2 className="h-5 w-5" />
                    </button>
                  </div>
                  {ex.bn && (
                    <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">{ex.bn}</p>
                  )}
                </div>
              ))}
            </div>
          )}

          {/* Pattern Navigation Card */}
          {navigationPatterns.length > 0 && (
            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-2xs dark:border-[#23304A] dark:bg-[#131C31] sm:p-5">
              <div className="min-w-0">
                <p className="text-[11px] font-bold uppercase tracking-wider text-[#0E6B3B] dark:text-[#34D399]">
                  {nextPattern && currentPatternIndex >= 0
                    ? `UP NEXT · PATTERN ${currentPatternIndex + 2} OF ${navigationPatterns.length}`
                    : currentPatternIndex >= 0
                      ? `PATTERN ${currentPatternIndex + 1} OF ${navigationPatterns.length}`
                      : "PATTERN NAVIGATION"}
                </p>
                <p className="mt-1 truncate text-base font-semibold text-slate-900 dark:text-white">
                  {nextPattern ? nextPattern.title : "You reached the last pattern in this list."}
                </p>
                {nextPattern?.meaning && (
                  <p className="mt-0.5 truncate text-sm text-slate-600 dark:text-slate-400">
                    {nextPattern.meaning}
                  </p>
                )}
                {isReadOnlyPatternMode && (
                  <p className="mt-1 text-xs font-medium text-amber-700 dark:text-amber-300">
                    Reading by selected level/category — Next Pattern will not mark as completed.
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center gap-3">
                {prevPattern && (
                  <button
                    type="button"
                    onClick={() => openPattern(prevPattern.id)}
                    className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-transparent px-4 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800/60"
                  >
                    <ArrowLeft className="h-4 w-4 shrink-0" />
                    <span>Previous</span>
                  </button>
                )}
                {nextPattern ? (
                  <button
                    type="button"
                    onClick={handleNextPattern}
                    className="inline-flex min-h-[48px] flex-[1.25] items-center justify-center gap-2 whitespace-nowrap rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white shadow-sm transition hover:bg-[#0B552F]"
                  >
                    <span>Next Pattern</span>
                    <ArrowRight className="h-4 w-4 shrink-0" />
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={handleFinishLastPattern}
                    className="inline-flex min-h-[48px] flex-[1.25] items-center justify-center gap-2 whitespace-nowrap rounded-2xl border border-slate-300 bg-transparent px-5 py-2.5 text-sm font-semibold text-slate-800 transition hover:bg-slate-50 dark:border-slate-600 dark:text-slate-100 dark:hover:bg-slate-800/60"
                  >
                    <Layers className="h-4 w-4 shrink-0" />
                    <span>All Patterns</span>
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Bottom Bangla Tip */}
          <p className="pt-1 text-sm leading-relaxed text-[#0E6B3B] dark:text-[#34D399]">
            মনে রাখুন: এই Pattern দিয়ে নিজের জীবনের বাক্য তৈরি করে অনুশীলন করুন।
          </p>
        </div>

        <WordLookupModal
          lookupWord={lookupWord}
          lookupLoading={lookupLoading}
          savingWord={savingLookupWord}
          saveFeedback={lookupSaveFeedback}
          onClose={closeLookup}
          onSaveToBookmark={handleSaveWordToBookmark}
        />
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Default Brand Emerald Hero Banner */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#0E6B3B] to-[#0A522D] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <Puzzle className="h-3.5 w-3.5" /> Spoken English Sentence Patterns
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Speak Naturally with Patterns
          </h1>
          <p className="mt-1 text-sm text-emerald-100/90">
            বাক্য গঠনের প্যাটার্ন ({filtered.length}) — প্রতিদিন অনুশীলন করুন।
          </p>
        </div>
        <div className="rounded-2xl bg-white/15 px-4 py-3 text-center backdrop-blur-xs">
          <p className="font-display text-2xl font-extrabold">{patterns.length}</p>
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-100">
            Patterns
          </p>
        </div>
      </div>

      {banner && <StatusBanner tone="warning" message={banner} onDismiss={() => setBanner(null)} />}

      {/* Search, Level & Category Dropdown Filters */}
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search sentence patterns or Bangla meaning..."
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#0E6B3B] dark:border-[#23304A] dark:bg-[#131C31] dark:text-white dark:focus:border-[#34D399]"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:shrink-0">
            <select
              value={levelFilter}
              onChange={(e) =>
                setTempLevelFilter(
                  e.target.value === profilePatternsLevel ? null : e.target.value
                )
              }
              aria-label="Filter patterns by CEFR level"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-[#23304A] dark:bg-[#131C31] dark:text-slate-100 dark:focus:border-[#34D399] sm:w-auto"
            >
              {PATTERN_CEFR_LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl === "ALL" ? "Level: ALL" : `Level: ${lvl}`}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              aria-label="Filter patterns by category"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0E6B3B] dark:border-[#23304A] dark:bg-[#131C31] dark:text-slate-100 dark:focus:border-[#34D399] sm:w-auto"
            >
              {categories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat === "All" ? "All Categories" : cat}
                </option>
              ))}
            </select>
          </div>
        </div>
        <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
          {isReadOnlyPatternMode
            ? `Read-only filter: ${levelFilter}${category !== "All" ? ` · ${category}` : ""} (Won't mark completed · Profile default remains ${profilePatternsLevel})`
            : `Profile CEFR: ${profilePatternsLevel} · Switching level or category here is read-only`}
        </p>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={() => void patternsQuery.refetch()} />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-[#23304A] dark:bg-[#131C31]">
          <p className="text-sm font-semibold text-slate-500 dark:text-slate-400">
            No patterns matched your filter.
          </p>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {filtered.map((pat) => {
            const done = completedIds.has(pat.id);
            const isLocked = Boolean(pat.locked || (pat.isPremium && !hasPremiumAccess));
            return (
              <button
                key={pat.id}
                type="button"
                onClick={() => openPattern(pat.id)}
                className={`group flex flex-col justify-between rounded-3xl border p-5 text-left shadow-2xs transition hover:-translate-y-0.5 hover:shadow-md ${
                  isLocked
                    ? "border-amber-200/80 bg-amber-50/30 hover:border-amber-400/70 dark:border-amber-800/50 dark:bg-amber-950/15"
                    : "border-slate-200 bg-white hover:border-[#0E6B3B]/40 dark:border-[#23304A] dark:bg-[#131C31] dark:hover:border-[#34D399]/50"
                }`}
              >
                <div>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="rounded-full bg-[#E0F2FE] px-2.5 py-0.5 text-[11px] font-bold text-[#0369A1] dark:bg-[#132E3B] dark:text-[#38BDF8]">
                        {pat.level || "A1"}
                      </span>
                      {pat.categoryName && pat.categoryName.toLowerCase() !== "all" && (
                        <span className="rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-[#34D399]">
                          {pat.categoryName}
                        </span>
                      )}
                      {pat.isPremium && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-200">
                          {isLocked ? (
                            <Lock className="h-3 w-3" aria-hidden="true" />
                          ) : (
                            <Crown className="h-3 w-3" aria-hidden="true" />
                          )}
                          Premium
                        </span>
                      )}
                    </div>
                    {done && (
                      <CheckCircle2
                        className="h-4 w-4 text-[#0E6B3B] dark:text-[#34D399]"
                        aria-label="Completed"
                      />
                    )}
                  </div>
                  <h3 className="mt-3 font-display text-lg font-extrabold text-slate-900 group-hover:text-[#0E6B3B] dark:text-white dark:group-hover:text-[#34D399]">
                    {pat.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400">
                    {pat.meaning}
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs font-medium text-slate-500 dark:border-slate-800 dark:text-slate-400">
                  <span className="inline-flex items-center gap-1.5">
                    <Layers className="h-4 w-4 shrink-0" />
                    <span>{pat.sentenceCount}টি Example</span>
                  </span>
                  {isLocked && (
                    <span className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                      {firebaseUser?.uid ? "Subscribe to unlock →" : "Sign in to unlock →"}
                    </span>
                  )}
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}
