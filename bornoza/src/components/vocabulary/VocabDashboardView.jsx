"use client";

import React from "react";
import {
  Award,
  Bookmark,
  ChevronRight,
  Flame,
  HelpCircle,
  Layers,
  LayoutGrid,
  Mic,
  PenLine,
  Play,
  RotateCcw,
  Search,
  Settings,
  SlidersHorizontal,
  Sparkles,
  Volume2,
  X,
} from "lucide-react";
import { formatSyncTimeLabel } from "@/lib/dailySyncUtils";
import { speakText } from "@/lib/speech";
import {
  isVocabWordFavorite,
  isVocabWordMasteredOrKnown,
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
  VocabVerbFormsLine,
} from "./VocabUi";

const VOCAB_CEFR_OPTIONS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];

export function VocabDashboardView({
  dash,
  categories = [],
  profileLevel = "A1",
  activeLevel = "A1",
  onSelectTempLevel,
  onSelectCategory,
  searchQuery = "",
  debouncedSearchQuery = "",
  searchWords = [],
  searchTotal = 0,
  searchLoading = false,
  searchError = null,
  onSearchQueryChange,
  onClearSearch,
  onRetrySearch,
  onOpenSearchBrowser,
  onOpenSearchResultDeck,
  onToggleBookmark,
  loading,
  error,
  banner,
  syncStatus,
  onDismissBanner,
  onRetry,
  onContinueLearning,
  onStartReview,
  onOpenFlashcards,
  onOpenQuiz,
  onOpenSentenceBuilding,
  onOpenCategories,
  onOpenBookmarks,
  onOpenSettings,
}) {
  const categoryOptions = React.useMemo(() => {
    const src = categories.length > 0 ? categories : dash?.categories || [];
    const list = [];
    for (const cat of src) {
      list.push(cat);
      for (const sub of cat.subcategories || []) {
        list.push({ ...sub, name: `${cat.name} · ${sub.name}` });
      }
    }
    return list;
  }, [categories, dash?.categories]);

  const trimmedSearch = searchQuery.trim();
  const isSearchActive = trimmedSearch.length > 0;
  const isDebouncing = isSearchActive && debouncedSearchQuery !== trimmedSearch;

  return (
    <div className="space-y-4">
      <VocabTopBar
        title="Vocabulary Mastery"
        subtitle="Flashcards, Quizzes & Smart Review"
        actions={
          <>
            {onOpenSearchBrowser && (
              <button
                type="button"
                onClick={() => onOpenSearchBrowser(trimmedSearch)}
                className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                aria-label="Search vocabulary"
              >
                <Search className="h-5 w-5" />
              </button>
            )}
            <button
              type="button"
              onClick={onOpenBookmarks}
              className="relative flex h-11 w-11 items-center justify-center rounded-2xl text-[#D97706] transition hover:bg-[#FEF3C7]/70 dark:text-[#F3B44B] dark:hover:bg-[#3E2B0D]/60"
              aria-label="Bookmarked words"
            >
              <Bookmark className="h-5 w-5 fill-current" />
              {Number(dash?.bookmarksCount || 0) > 0 && (
                <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-[20px] items-center justify-center rounded-full bg-[#0E6B3B] px-1 text-[10px] font-bold text-white dark:bg-[#52B788] dark:text-[#072214]">
                  {dash.bookmarksCount > 99 ? "99+" : dash.bookmarksCount}
                </span>
              )}
            </button>
            <button
              type="button"
              onClick={onOpenSettings}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#111827] transition hover:bg-black/5 dark:text-[#F0F7F2] dark:hover:bg-white/10"
              aria-label="Vocabulary settings"
            >
              <Settings className="h-5 w-5" />
            </button>
          </>
        }
      />

      {onSearchQueryChange && (
        <div className="space-y-2.5">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (onOpenSearchBrowser) onOpenSearchBrowser(trimmedSearch);
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#A7BDB0]" />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => onSearchQueryChange(e.target.value)}
                placeholder="Search English word, Bangla meaning, or verb form..."
                aria-label="Search vocabulary words"
                className="h-12 w-full rounded-[16px] border border-[#E5E7EB] bg-white pl-10 pr-10 text-sm text-[#111827] outline-none transition focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2] dark:focus:border-[#52B788]"
              />
              {isSearchActive && (
                <button
                  type="button"
                  onClick={() => (onClearSearch ? onClearSearch() : onSearchQueryChange(""))}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-[#6B7280] transition hover:bg-black/5 dark:text-[#A7BDB0] dark:hover:bg-white/10"
                  aria-label="Clear vocabulary search"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
            </div>
            {onOpenSearchBrowser && (
              <button
                type="button"
                onClick={() => onOpenSearchBrowser(trimmedSearch)}
                className="inline-flex h-12 shrink-0 items-center justify-center gap-1.5 rounded-[16px] border border-[#E5E7EB] bg-white px-3.5 text-xs font-bold text-[#111827] transition hover:border-[#0E6B3B]/50 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2] dark:hover:border-[#52B788]/50"
                aria-label="Browse all vocabulary with filters"
              >
                <SlidersHorizontal className="h-4 w-4 text-[#0E6B3B] dark:text-[#52B788]" />
                <span className="hidden sm:inline">Filter</span>
              </button>
            )}
          </form>

          {isSearchActive && (
            <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-3.5 shadow-xs dark:border-[#263B2E] dark:bg-[#15221A]">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#111827] dark:text-[#F0F7F2]">
                  {isDebouncing || searchLoading
                    ? `Searching for "${trimmedSearch}"...`
                    : `${searchTotal} matching word(s) across all levels`}
                </p>
                {onOpenSearchBrowser && (
                  <button
                    type="button"
                    onClick={() => onOpenSearchBrowser(trimmedSearch)}
                    className="text-xs font-bold text-[#0E6B3B] hover:underline dark:text-[#52B788]"
                  >
                    Open full browser →
                  </button>
                )}
              </div>

              {isDebouncing || searchLoading ? (
                <VocabLoadingSkeleton lines={2} />
              ) : searchError ? (
                <VocabErrorState message={searchError} onRetry={onRetrySearch} />
              ) : searchWords.length === 0 ? (
                <VocabEmptyState
                  title={`No words matched "${trimmedSearch}"`}
                  subtitle="Try searching an English word, Bangla meaning, synonym, or verb form (V1/V2/V3)."
                  icon={Search}
                  actionLabel="Clear Search"
                  onAction={() => (onClearSearch ? onClearSearch() : onSearchQueryChange(""))}
                />
              ) : (
                <div className="space-y-2">
                  {searchWords.map((word, index) => {
                    const known = isVocabWordMasteredOrKnown(word);
                    const fav = isVocabWordFavorite(word);
                    return (
                      <div
                        key={word.id}
                        className="flex items-center justify-between gap-2.5 rounded-[14px] border border-[#E5E7EB] bg-[#F8FAF9] p-3 transition hover:border-[#0E6B3B]/40 dark:border-[#263B2E] dark:bg-[#0D1510]"
                      >
                        <button
                          type="button"
                          onClick={() => onOpenSearchResultDeck?.(searchWords, index)}
                          className="min-w-0 flex-1 text-left"
                        >
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                              {word.word}
                            </span>
                            <span className="rounded-[8px] bg-[#D1FAE5] px-1.5 py-0.5 text-[11px] font-semibold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                              {word.level}
                            </span>
                            {word.partOfSpeech && (
                              <span className="rounded-[8px] bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-medium text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
                                {word.partOfSpeech}
                              </span>
                            )}
                            {known && (
                              <span className="rounded-[8px] bg-[#0E6B3B] px-1.5 py-0.5 text-[11px] font-bold text-white dark:bg-[#52B788] dark:text-[#072214]">
                                Known
                              </span>
                            )}
                          </div>
                          <VocabVerbFormsLine word={word} compact />
                          <p className="mt-0.5 truncate text-sm text-[#6B7280] dark:text-[#A7BDB0]">
                            {word.meaning}
                          </p>
                        </button>

                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            onClick={() => speakText(word.word)}
                            className="flex h-9 w-9 items-center justify-center rounded-xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                            aria-label={`Listen ${word.word}`}
                          >
                            <Volume2 className="h-4 w-4" />
                          </button>
                          {onToggleBookmark && (
                            <button
                              type="button"
                              onClick={() => onToggleBookmark(word)}
                              className="flex h-9 w-9 items-center justify-center rounded-xl text-[#D97706] transition hover:bg-[#FEF3C7]/70 dark:text-[#F3B44B] dark:hover:bg-[#3E2B0D]/60"
                              aria-label={fav ? `Remove ${word.word} bookmark` : `Bookmark ${word.word}`}
                            >
                              <Bookmark className={`h-4 w-4 ${fav ? "fill-current" : ""}`} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => onOpenSearchResultDeck?.(searchWords, index)}
                            className="flex h-9 w-8 items-center justify-center rounded-xl text-[#6B7280] dark:text-[#A7BDB0]"
                            aria-label={`Open ${word.word}`}
                          >
                            <ChevronRight className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    );
                  })}

                  {searchTotal > searchWords.length && onOpenSearchBrowser && (
                    <button
                      type="button"
                      onClick={() => onOpenSearchBrowser(trimmedSearch)}
                      className="flex min-h-[44px] w-full items-center justify-center rounded-[12px] border border-[#0E6B3B]/35 bg-[#D1FAE5]/45 px-4 py-2 text-xs font-bold text-[#0E6B3B] transition hover:bg-[#D1FAE5]/75 dark:border-[#52B788]/35 dark:bg-[#163D28]/50 dark:text-[#52B788]"
                    >
                      View all {searchTotal} matching words
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {banner && (
        <VocabFeedbackBanner
          message={banner.text}
          isError={banner.tone === "error"}
          onDismiss={onDismissBanner}
        />
      )}

      {syncStatus && syncStatus.pendingCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[16px] border border-[#FDE68A] bg-[#FEF3C7]/45 px-3.5 py-2.5 text-xs text-[#92400E] dark:border-[#5C4115] dark:bg-[#3E2B0D]/40 dark:text-[#F3B44B]">
          <span>
            {syncStatus.pendingCount} daily word update(s) cached ·{" "}
            {syncStatus.mode === "scheduled"
              ? `Auto-saves at ${formatSyncTimeLabel(syncStatus.syncTime)}`
              : "Tap Sync Now to back up"}
          </span>
          <button
            type="button"
            disabled={syncStatus.syncing}
            onClick={syncStatus.onSyncNow}
            className="rounded-lg bg-[#0E6B3B] px-3 py-1 font-bold text-white disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
          >
            {syncStatus.syncing ? "Syncing..." : "Sync Now"}
          </button>
        </div>
      )}

      {loading ? (
        <VocabLoadingSkeleton lines={5} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : (
        dash && (
          <div className="space-y-4">
            <div className="rounded-[24px] bg-gradient-to-br from-[#0E6B3B] to-[#2D7A4F] p-5 text-white shadow-md">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-[22px] font-bold leading-snug text-white">
                    Hello, {dash.greetingName}
                  </h2>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1 rounded-[14px] bg-[#D97706] px-2.5 py-1.5 text-xs font-bold text-white shadow-xs">
                  <Flame className="h-4 w-4 fill-current" />
                  <span>{dash.streak}d Streak</span>
                </div>
              </div>

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={onContinueLearning}
                  className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-white px-3.5 py-2.5 text-sm font-bold text-[#0E6B3B] shadow-xs transition hover:bg-emerald-50"
                >
                  <Play className="h-[18px] w-[18px] fill-current" />
                  <span className="truncate">
                    {dash.isGoalCompleted ? "Today's Words" : "Continue Learning"}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onStartReview}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-1.5 rounded-[14px] border border-white/70 px-3.5 py-2.5 text-sm font-semibold text-white transition hover:bg-white/10"
                >
                  <RotateCcw className="h-4 w-4" />
                  <span>Review</span>
                </button>
              </div>
            </div>

            {onSelectTempLevel && (
              <div className="space-y-1.5">
                <div
                  className={`grid gap-2.5 ${
                    categoryOptions.length > 0 && onSelectCategory ? "grid-cols-2" : "grid-cols-1"
                  }`}
                >
                  <select
                    value={activeLevel}
                    onChange={(e) => onSelectTempLevel(e.target.value)}
                    aria-label="Filter vocabulary CEFR level"
                    className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
                  >
                    {VOCAB_CEFR_OPTIONS.map((lvl) => (
                      <option key={lvl} value={lvl}>
                        Level: {lvl}
                      </option>
                    ))}
                  </select>
                  {categoryOptions.length > 0 && onSelectCategory && (
                    <select
                      value=""
                      onChange={(e) => {
                        const chosen = categoryOptions.find((c) => c.id === e.target.value);
                        if (chosen) onSelectCategory(chosen);
                      }}
                      aria-label="Browse vocabulary category"
                      className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
                    >
                      <option value="">All Categories</option>
                      {categoryOptions.map((cat) => (
                        <option key={cat.id} value={cat.id}>
                          {cat.name}
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  {activeLevel !== profileLevel
                    ? `Temporary level: ${activeLevel} (Profile Vocabulary CEFR stays ${profileLevel})`
                    : `Profile Vocabulary CEFR: ${profileLevel} · Switching level here is temporary (permanent changes save in Profile)`}
                </p>
              </div>
            )}

            <div>
              <h2 className="mb-2.5 font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Practice & Skills
              </h2>
              <div className="grid grid-cols-2 gap-2.5">
                {[
                  {
                    title: "Flashcards",
                    subtitle: "Flip & memorize",
                    icon: Layers,
                    tone: "green",
                    onClick: onOpenFlashcards,
                  },
                  {
                    title: "Quiz Arena",
                    subtitle: "MCQ, match & listen",
                    icon: HelpCircle,
                    tone: "gold",
                    onClick: onOpenQuiz,
                  },
                  {
                    title: "Sentence Build",
                    subtitle: "Write with words",
                    icon: PenLine,
                    tone: "green",
                    onClick: onOpenSentenceBuilding,
                  },
                  {
                    title: "All Categories",
                    subtitle: "Browse categories & words",
                    icon: LayoutGrid,
                    tone: "gold",
                    onClick: onOpenCategories,
                  },
                ].map(({ title, subtitle, icon: Icon, tone, onClick }) => (
                  <button
                    key={title}
                    type="button"
                    onClick={onClick}
                    className="flex min-h-[48px] flex-col items-start gap-1.5 rounded-[18px] border border-[#E5E7EB] bg-white p-3.5 text-left transition hover:border-[#0E6B3B]/40 hover:shadow-xs dark:border-[#263B2E] dark:bg-[#15221A] dark:hover:border-[#52B788]/50"
                  >
                    <span
                      className={`flex h-[38px] w-[38px] items-center justify-center rounded-[10px] ${
                        tone === "green"
                          ? "bg-[#0E6B3B]/15 text-[#0E6B3B] dark:bg-[#52B788]/15 dark:text-[#52B788]"
                          : "bg-[#D97706]/15 text-[#D97706] dark:bg-[#F3B44B]/15 dark:text-[#F3B44B]"
                      }`}
                    >
                      <Icon className="h-5 w-5" />
                    </span>
                    <span className="line-clamp-1 font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
                      {title}
                    </span>
                    <span className="line-clamp-1 text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                      {subtitle}
                    </span>
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              onClick={onOpenBookmarks}
              className="flex min-h-[60px] w-full items-center justify-between gap-3 rounded-[18px] border border-[#FDE68A] bg-[#FEF3C7]/45 p-4 text-left transition hover:border-[#D97706]/60 dark:border-[#5C4115] dark:bg-[#3E2B0D]/35"
            >
              <div className="flex min-w-0 items-center gap-3">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] bg-[#D97706]/15 text-[#D97706] dark:bg-[#F3B44B]/15 dark:text-[#F3B44B]">
                  <Bookmark className="h-5 w-5 fill-current" />
                </span>
                <div className="min-w-0">
                  <p className="font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
                    Bookmarked Words
                  </p>
                  <p className="truncate text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                    {Number(dash.bookmarksCount || 0) > 0
                      ? `${dash.bookmarksCount} word(s) saved in database · Tap to view or remove`
                      : "Save important words from cards to review anytime"}
                  </p>
                </div>
              </div>
              <ChevronRight className="h-5 w-5 shrink-0 text-[#D97706] dark:text-[#F3B44B]" />
            </button>

            <div className="space-y-2.5">
              <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Recent Activity
              </h2>
              {!dash.recentActivity || dash.recentActivity.length === 0 ? (
                <VocabEmptyState
                  title="Start your first word session"
                  subtitle={`Complete today's ${dash.dailyGoal} words or take a quick quiz to see your activity here.`}
                  icon={Sparkles}
                />
              ) : (
                <div className="space-y-2.5">
                  {dash.recentActivity.map((act, idx) => {
                    const isQuiz = act.type === "quiz";
                    return (
                      <div
                        key={`${act.type}-${idx}`}
                        className="flex items-center gap-3 rounded-[14px] border border-[#E5E7EB] bg-white p-3.5 dark:border-[#263B2E] dark:bg-[#15221A]"
                      >
                        <span
                          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
                            isQuiz
                              ? "bg-[#FEF3C7] text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]"
                              : "bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]"
                          }`}
                        >
                          {isQuiz ? (
                            <Award className="h-[18px] w-[18px]" />
                          ) : (
                            <Mic className="h-[18px] w-[18px]" />
                          )}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate font-display text-sm font-semibold text-[#111827] dark:text-[#F0F7F2]">
                            {act.title}
                          </p>
                          <p className="truncate text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                            {act.subtitle}
                          </p>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )
      )}
    </div>
  );
}
