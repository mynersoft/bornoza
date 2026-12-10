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
  Settings,
  Sparkles,
} from "lucide-react";
import { formatSyncTimeLabel } from "@/lib/dailySyncUtils";
import {
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
} from "./VocabUi";

const VOCAB_CEFR_OPTIONS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];

export function VocabDashboardView({
  dash,
  categories = [],
  profileLevel = "A1",
  activeLevel = "A1",
  onSelectTempLevel,
  onSelectCategory,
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
  return (
    <div className="space-y-4">
      <VocabTopBar
        title="Vocabulary Mastery"
        subtitle="Flashcards, Quizzes & Smart Review"
        actions={
          <>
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
