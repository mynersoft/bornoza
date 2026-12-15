"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  Bookmark,
  BookOpen,
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Search,
  Trash2,
  Volume2,
  X,
} from "lucide-react";
import { speakText } from "@/lib/speech";
import { DataSyncSettingsCard } from "@/components/common/DataSyncSettingsCard";
import {
  isVocabWordMasteredOrKnown,
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
  VocabVerbFormsLine,
} from "./VocabUi";

const CEFR_FILTER_LEVELS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
const DAILY_GOAL_PRESETS = [5, 10, 15, 20, 30];

export function VocabCategoriesView({
  categories,
  loading,
  error,
  onBack,
  onRetry,
  onSelectCategory,
}) {
  const [expandedMap, setExpandedMap] = useState({});

  return (
    <div className="space-y-3.5">
      <VocabTopBar title="Categories" subtitle="Topics & Subtopics" onBack={onBack} />

      {loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : categories.length === 0 ? (
        <VocabEmptyState
          title="No categories yet"
          subtitle="Ask an admin to seed or add vocabulary categories."
        />
      ) : (
        <div className="space-y-3 pb-4">
          {categories.map((parent) => {
            const hasSubs = (parent.subcategories || []).length > 0;
            const expanded = expandedMap[parent.id] ?? hasSubs;
            const count = parent.totalWordCount || parent.wordCount;

            return (
              <div
                key={parent.id}
                className="rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]"
              >
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    onClick={() => onSelectCategory(parent)}
                    className="flex min-w-0 flex-1 items-center gap-3 text-left"
                  >
                    <span className="flex h-[42px] w-[42px] shrink-0 items-center justify-center rounded-[12px] bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                      <BookOpen className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                        {parent.name}
                      </p>
                      <p className="truncate text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                        {parent.description || `${count} words available`}
                      </p>
                    </div>
                  </button>

                  <span className="rounded-[10px] bg-[#D1FAE5] px-2 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                    {count}
                  </span>

                  {hasSubs && (
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedMap((prev) => ({ ...prev, [parent.id]: !expanded }))
                      }
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[#6B7280] hover:bg-black/5 dark:text-[#A7BDB0] dark:hover:bg-white/10"
                      aria-label="Toggle subcategories"
                    >
                      {expanded ? (
                        <ChevronUp className="h-5 w-5" />
                      ) : (
                        <ChevronDown className="h-5 w-5" />
                      )}
                    </button>
                  )}
                </div>

                {expanded && hasSubs && (
                  <div className="mt-2.5 space-y-2 pl-3">
                    {parent.subcategories.map((sub) => (
                      <button
                        key={sub.id}
                        type="button"
                        onClick={() => onSelectCategory(sub)}
                        className="flex min-h-[44px] w-full items-center justify-between gap-2 rounded-[12px] border border-[#E5E7EB] bg-[#F8FAF9] px-3 py-2.5 text-left transition hover:border-[#0E6B3B]/40 dark:border-[#263B2E] dark:bg-[#0D1510]"
                      >
                        <span className="truncate text-sm font-semibold text-[#111827] dark:text-[#F0F7F2]">
                          {sub.name}
                        </span>
                        <span className="flex shrink-0 items-center gap-1 text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                          <span>{sub.wordCount} words</span>
                          <ChevronRight className="h-[18px] w-[18px]" />
                        </span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export function VocabWordBrowserView({
  title,
  words,
  totalWords = null,
  page,
  totalPages,
  search,
  level,
  categories = [],
  categoryId = "",
  profileLevel = "A1",
  loading,
  error,
  onBack,
  onSearchChange,
  onLevelChange,
  onCategoryChange,
  onPageChange,
  onRetry,
  onOpenDeck,
}) {
  const flatCategories = React.useMemo(() => {
    const out = [];
    for (const cat of categories) {
      out.push(cat);
      for (const sub of cat.subcategories || []) {
        out.push({ ...sub, name: `${cat.name} · ${sub.name}` });
      }
    }
    return out;
  }, [categories]);

  const subtitle =
    typeof totalWords === "number"
      ? `${totalWords} word${totalWords === 1 ? "" : "s"} found`
      : null;

  return (
    <div className="space-y-2.5">
      <VocabTopBar title={title} subtitle={subtitle} onBack={onBack} />

      <div className="relative">
        <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280] dark:text-[#A7BDB0]" />
        <input
          type="search"
          value={search}
          onChange={(e) => onSearchChange(e.target.value)}
          placeholder="Search English word, Bangla meaning, or verb form..."
          aria-label="Search vocabulary"
          className="h-12 w-full rounded-[14px] border border-[#E5E7EB] bg-white pl-10 pr-10 text-sm text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2] dark:focus:border-[#52B788]"
        />
        {search.trim().length > 0 && (
          <button
            type="button"
            onClick={() => onSearchChange("")}
            className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-xl text-[#6B7280] transition hover:bg-black/5 dark:text-[#A7BDB0] dark:hover:bg-white/10"
            aria-label="Clear search"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      <div className="space-y-1.5">
        <div
          className={`grid gap-2.5 ${
            flatCategories.length > 0 && onCategoryChange ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <select
            value={level}
            onChange={(e) => onLevelChange(e.target.value)}
            aria-label="Filter words by CEFR level"
            className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
          >
            {CEFR_FILTER_LEVELS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Level: {lvl}
              </option>
            ))}
          </select>

          {flatCategories.length > 0 && onCategoryChange && (
            <select
              value={categoryId}
              onChange={(e) => {
                const nextId = e.target.value;
                const matched = flatCategories.find((c) => c.id === nextId);
                onCategoryChange(nextId, matched?.name || "All Words");
              }}
              aria-label="Filter words by category"
              className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
            >
              <option value="">All Categories</option>
              {flatCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          )}
        </div>
        <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A7BDB0]">
          Profile default: {profileLevel} · Switching levels here is temporary and not saved.
        </p>
      </div>

      {loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : words.length === 0 ? (
        <VocabEmptyState
          title="No matching words"
          subtitle="Try clearing your search filter or picking another CEFR level."
        />
      ) : (
        <div className="space-y-2.5 pb-4">
          {words.map((word, index) => {
            const known = isVocabWordMasteredOrKnown(word);
            return (
              <div
                key={word.id}
                className="flex min-h-[60px] w-full items-center justify-between gap-2.5 rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 transition hover:border-[#0E6B3B]/40 dark:border-[#263B2E] dark:bg-[#15221A]"
              >
                <button
                  type="button"
                  onClick={() => onOpenDeck(words, index)}
                  className="min-w-0 flex-1 text-left"
                >
                  <div className="flex flex-wrap items-center gap-2">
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
                    className="flex h-10 w-10 items-center justify-center rounded-xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                    aria-label={`Listen ${word.word}`}
                  >
                    <Volume2 className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenDeck(words, index)}
                    className="flex h-10 w-8 items-center justify-center rounded-xl text-[#6B7280] dark:text-[#A7BDB0]"
                    aria-label={`Open ${word.word}`}
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </div>
              </div>
            );
          })}

          {totalPages > 1 && (
            <div className="flex items-center justify-between py-2">
              <button
                type="button"
                disabled={page <= 1}
                onClick={() => onPageChange(Math.max(1, page - 1))}
                className="min-h-[44px] rounded-[12px] border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
              >
                Previous
              </button>
              <span className="text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                Page {page} / {totalPages}
              </span>
              <button
                type="button"
                disabled={page >= totalPages}
                onClick={() => onPageChange(Math.min(totalPages, page + 1))}
                className="min-h-[44px] rounded-[12px] border border-[#E5E7EB] bg-white px-4 py-2 text-xs font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
              >
                Next
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function VocabBookmarksView({
  words,
  loading,
  error,
  banner,
  onDismissBanner,
  onBack,
  onRetry,
  onOpenDeck,
  onRemoveBookmark,
}) {
  return (
    <div className="space-y-3.5">
      <VocabTopBar
        title="Bookmarked Words"
        subtitle={
          words.length > 0
            ? `${words.length} saved in database`
            : "Saved in database for revision"
        }
        onBack={onBack}
      />

      {banner && (
        <VocabFeedbackBanner
          message={banner.text}
          isError={banner.tone === "error"}
          onDismiss={onDismissBanner}
        />
      )}

      {loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : words.length === 0 ? (
        <VocabEmptyState
          title="No bookmarks yet"
          subtitle="Tap the bookmark button on any word card to save it in your database."
          icon={Bookmark}
        />
      ) : (
        <div className="space-y-2.5 pb-4">
          {words.map((w, index) => (
            <div
              key={w.id}
              className="flex items-center justify-between gap-2.5 rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 dark:border-[#263B2E] dark:bg-[#15221A]"
            >
              <button
                type="button"
                onClick={() => onOpenDeck(words, index)}
                className="min-w-0 flex-1 text-left"
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="truncate font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                    {w.word}
                  </span>
                  <span className="rounded-[8px] bg-[#D1FAE5] px-1.5 py-0.5 text-[11px] font-bold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                    {w.level}
                  </span>
                  {w.partOfSpeech && (
                    <span className="rounded-[8px] bg-[#FEF3C7] px-1.5 py-0.5 text-[11px] font-medium text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
                      {w.partOfSpeech}
                    </span>
                  )}
                </div>
                {w.pronunciation && (
                  <p className="mt-0.5 truncate text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                    {w.pronunciation}
                  </p>
                )}
                <VocabVerbFormsLine word={w} compact />
                <p className="mt-0.5 truncate text-sm font-medium text-[#0E6B3B] dark:text-[#52B788]">
                  {w.meaning}
                </p>
              </button>
              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => speakText(w.word)}
                  className="flex h-10 w-10 items-center justify-center rounded-xl border border-[#E5E7EB] text-[#0E6B3B] transition hover:bg-[#D1FAE5]/40 dark:border-[#263B2E] dark:text-[#52B788]"
                  aria-label={`Listen ${w.word}`}
                >
                  <Volume2 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onRemoveBookmark(w)}
                  className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-[#DC2626]/35 bg-[#FEE2E2]/55 px-3 py-1.5 text-xs font-bold text-[#DC2626] transition hover:bg-[#FEE2E2] dark:border-[#FCA5A5]/35 dark:bg-[#4C1D1D]/55 dark:text-[#FCA5A5]"
                  aria-label={`Remove ${w.word} from bookmarks`}
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Remove</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function VocabAnalyticsView({
  analytics,
  historyData,
  loading,
  error,
  onBack,
  onRetry,
}) {
  const maxWeeklyVal = Math.max(
    5,
    ...(analytics?.weeklyActivity || []).map((p) => p.newWords + p.reviewedWords)
  );
  const learningCount = analytics?.statusBreakdown?.learning ?? 0;
  const reviewCount = analytics?.statusBreakdown?.review ?? 0;
  const masteredCount = analytics?.statusBreakdown?.mastered ?? 0;
  const distTotal = Math.max(1, learningCount + reviewCount + masteredCount);

  return (
    <div className="space-y-3.5 pb-4">
      <VocabTopBar
        title="Progress & Analytics"
        subtitle="Real activity from your learning log"
        onBack={onBack}
      />

      {loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : (
        analytics && (
          <div className="space-y-3.5">
            <div className="grid grid-cols-3 gap-2.5">
              {[
                { label: "Streak", value: `${analytics.streak} days` },
                { label: "Quiz Accuracy", value: `${analytics.quizStats.accuracyPercent}%` },
                { label: "Quizzes", value: `${analytics.quizStats.totalQuizzes}` },
              ].map((stat) => (
                <div
                  key={stat.label}
                  className="rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 dark:border-[#263B2E] dark:bg-[#15221A]"
                >
                  <p className="font-display text-xl font-bold text-[#0E6B3B] dark:text-[#52B788]">
                    {stat.value}
                  </p>
                  <p className="mt-1 text-xs text-[#6B7280] dark:text-[#A7BDB0]">{stat.label}</p>
                </div>
              ))}
            </div>

            <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
              <div>
                <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                  Last 7 Days Activity
                </h2>
                <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                  Green = New words · Gold = Reviewed words
                </p>
              </div>

              <div className="grid grid-cols-7 items-end gap-2 pt-2">
                {analytics.weeklyActivity.map((p) => {
                  const newPct = Math.max(4, Math.round((p.newWords / maxWeeklyVal) * 100));
                  const revPct = Math.max(4, Math.round((p.reviewedWords / maxWeeklyVal) * 100));
                  return (
                    <div key={p.date} className="flex flex-col items-center gap-1.5">
                      <div className="flex h-[130px] items-end gap-1">
                        <div
                          title={`${p.newWords} new`}
                          className="w-2.5 rounded-t-[4px] bg-[#0E6B3B] transition-all dark:bg-[#52B788]"
                          style={{ height: `${newPct}%` }}
                        />
                        <div
                          title={`${p.reviewedWords} reviewed`}
                          className="w-2.5 rounded-t-[4px] bg-[#D97706] transition-all dark:bg-[#F3B44B]"
                          style={{ height: `${revPct}%` }}
                        />
                      </div>
                      <span className="text-[11px] text-[#6B7280] dark:text-[#A7BDB0]">
                        {p.date.slice(-5)}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>

            <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
              <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Mastery Distribution
              </h2>
              <div className="flex h-5 w-full overflow-hidden rounded-[8px] bg-[#E5E7EB]/40 dark:bg-[#263B2E]/40">
                {learningCount > 0 && (
                  <div
                    className="h-full bg-[#D97706] dark:bg-[#F3B44B]"
                    style={{ width: `${(learningCount / distTotal) * 100}%` }}
                  />
                )}
                {reviewCount > 0 && (
                  <div
                    className="h-full bg-[#6B7280]/45 dark:bg-[#A7BDB0]/45"
                    style={{ width: `${(reviewCount / distTotal) * 100}%` }}
                  />
                )}
                {masteredCount > 0 && (
                  <div
                    className="h-full bg-[#0E6B3B] dark:bg-[#52B788]"
                    style={{ width: `${(masteredCount / distTotal) * 100}%` }}
                  />
                )}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[#D97706] dark:text-[#F3B44B]">
                  Learning: {learningCount}
                </span>
                <span className="text-[#111827] dark:text-[#F0F7F2]">
                  In Review: {reviewCount}
                </span>
                <span className="font-bold text-[#0E6B3B] dark:text-[#52B788]">
                  Mastered: {masteredCount}
                </span>
              </div>
            </div>

            <div className="space-y-1.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
              <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Speaking Practice Summary ({analytics.speakingStats.totalSessions} sessions)
              </h2>
              <p className="text-sm text-[#6B7280] dark:text-[#A7BDB0]">
                Average Grammar: {analytics.speakingStats.avgGrammarScore}% · Vocabulary:{" "}
                {analytics.speakingStats.avgVocabularyScore}% · Fluency:{" "}
                {analytics.speakingStats.avgFluencyScore}%
              </p>
            </div>

            {historyData && historyData.quizzes.length > 0 && (
              <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
                <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                  Recent Quizzes
                </h2>
                <div className="space-y-2">
                  {historyData.quizzes.slice(0, 6).map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between rounded-[12px] bg-[#F8FAF9] px-3.5 py-2.5 text-xs dark:bg-[#0D1510]"
                    >
                      <div>
                        <p className="font-bold uppercase text-[#111827] dark:text-[#F0F7F2]">
                          {q.quizType.replace(/_/g, " ")}
                        </p>
                        <p className="text-[#6B7280] dark:text-[#A7BDB0]">
                          {q.correctAnswers}/{q.totalQuestions} correct · {q.timeTaken}s
                        </p>
                      </div>
                      <span className="rounded-full bg-[#D1FAE5] px-2.5 py-0.5 font-bold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                        {q.score}%
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )
      )}
    </div>
  );
}

export function VocabSettingsView({
  settings,
  categories,
  loading,
  error,
  saving,
  banner,
  onDismissBanner,
  onBack,
  onRetry,
  onSave,
  onSyncBanner,
}) {
  const [dailyGoalInput, setDailyGoalInput] = useState(
    String(Math.max(5, settings?.dailyGoal ?? 5))
  );
  const [selectedCats, setSelectedCats] = useState(settings?.preferredCategoryIds || []);
  const [autoPronounce, setAutoPronounce] = useState(settings?.autoPronounce ?? true);
  const [reminderEnabled, setReminderEnabled] = useState(settings?.reminderEnabled ?? false);
  const [reminderTime, setReminderTime] = useState(settings?.reminderTime || "20:00");
  const [timezone, setTimezone] = useState(settings?.timezone || "Asia/Dhaka");

  useEffect(() => {
    if (!settings) return;
    setDailyGoalInput(String(Math.max(5, settings.dailyGoal || 5)));
    setSelectedCats(settings.preferredCategoryIds || []);
    setAutoPronounce(settings.autoPronounce ?? true);
    setReminderEnabled(settings.reminderEnabled ?? false);
    setReminderTime(settings.reminderTime || "20:00");
    setTimezone(settings.timezone || "Asia/Dhaka");
  }, [settings]);

  const parsedDailyGoal = Number(dailyGoalInput);
  const isDailyGoalValid =
    dailyGoalInput.trim().length > 0 &&
    Number.isInteger(parsedDailyGoal) &&
    parsedDailyGoal >= 5 &&
    parsedDailyGoal <= 500;

  return (
    <div className="space-y-3.5 pb-4">
      <VocabTopBar
        title="Vocabulary Settings"
        subtitle="Customize daily pace & pronunciation"
        onBack={onBack}
      />

      {banner && (
        <VocabFeedbackBanner
          message={banner.text}
          isError={banner.tone === "error"}
          onDismiss={onDismissBanner}
        />
      )}

      {loading ? (
        <VocabLoadingSkeleton lines={3} />
      ) : error || !settings ? (
        <VocabErrorState
          message={error || "Could not load vocabulary settings."}
          onRetry={onRetry}
        />
      ) : (
        <div className="space-y-3.5">
          <div className="space-y-3 rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]">
            <p className="font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
              Daily New Words Goal (5 or more)
            </p>
            <div>
              <input
                type="number"
                min={5}
                max={500}
                value={dailyGoalInput}
                onChange={(e) => setDailyGoalInput(e.target.value.replace(/\D/g, "").slice(0, 3))}
                placeholder="Enter 5 or more"
                className={`h-12 w-full rounded-[12px] border bg-transparent px-3.5 text-sm text-[#111827] outline-none dark:text-[#F0F7F2] ${
                  isDailyGoalValid
                    ? "border-[#E5E7EB] focus:border-[#0E6B3B] dark:border-[#263B2E] dark:focus:border-[#52B788]"
                    : "border-[#DC2626] dark:border-[#FCA5A5]"
                }`}
              />
              <p
                className={`mt-1 text-xs ${
                  isDailyGoalValid
                    ? "text-[#6B7280] dark:text-[#A7BDB0]"
                    : "text-[#DC2626] dark:text-[#FCA5A5]"
                }`}
              >
                {isDailyGoalValid
                  ? `Daily goal: ${parsedDailyGoal} words / day`
                  : "Enter between 5 and 500 words per day."}
              </p>
            </div>

            <div className="flex flex-wrap gap-2">
              {DAILY_GOAL_PRESETS.map((goal) => {
                const active = parsedDailyGoal === goal;
                return (
                  <button
                    key={goal}
                    type="button"
                    onClick={() => setDailyGoalInput(String(goal))}
                    className={`rounded-[12px] border px-3 py-1.5 text-xs font-semibold transition ${
                      active
                        ? "border-[#0E6B3B] bg-[#D1FAE5] text-[#0E6B3B] dark:border-[#52B788] dark:bg-[#163D28] dark:text-[#52B788]"
                        : "border-[#E5E7EB] text-[#6B7280] dark:border-[#263B2E] dark:text-[#A7BDB0]"
                    }`}
                  >
                    {goal} / day
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-[#E5E7EB] bg-[#F8FAF9] px-3.5 py-3 dark:border-[#263B2E] dark:bg-[#0D1510]">
              <div>
                <p className="text-xs font-bold text-[#111827] dark:text-[#F0F7F2]">
                  Vocabulary CEFR Level: {settings?.preferredLevel || "A1"}
                </p>
                <p className="text-[11px] text-[#6B7280] dark:text-[#A7BDB0]">
                  Permanent CEFR levels are managed only from your Profile page.
                </p>
              </div>
              <Link
                href="/profile"
                className="rounded-[10px] bg-[#0E6B3B] px-3 py-1.5 text-xs font-bold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
              >
                Edit in Profile
              </Link>
            </div>
          </div>

          {categories.length > 0 && (
            <div className="space-y-2.5 rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]">
              <p className="font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
                Preferred Categories
              </p>
              <select
                value=""
                onChange={(e) => {
                  const id = e.target.value;
                  if (id && !selectedCats.includes(id)) {
                    setSelectedCats((prev) => [...prev, id]);
                  }
                }}
                aria-label="Add preferred vocabulary category"
                className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-[#F8FAF9] px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#0D1510] dark:text-[#F0F7F2]"
              >
                <option value="">
                  {selectedCats.length === 0
                    ? "All Categories (Select to filter)..."
                    : "Add another preferred category..."}
                </option>
                {categories
                  .filter((cat) => !selectedCats.includes(cat.id))
                  .map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
              </select>
              {selectedCats.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {selectedCats.map((catId) => {
                    const cat = categories.find((c) => c.id === catId);
                    if (!cat) return null;
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() =>
                          setSelectedCats((prev) => prev.filter((id) => id !== cat.id))
                        }
                        className="inline-flex items-center gap-1.5 rounded-[12px] border border-[#0E6B3B] bg-[#D1FAE5] px-3 py-1.5 text-xs font-semibold text-[#0E6B3B] transition dark:border-[#52B788] dark:bg-[#163D28] dark:text-[#52B788]"
                      >
                        <span>{cat.name}</span>
                        <span aria-hidden="true">×</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          <div className="space-y-3 rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]">
            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#111827] dark:text-[#F0F7F2]">
                Auto Pronunciation
              </span>
              <input
                type="checkbox"
                checked={autoPronounce}
                onChange={(e) => setAutoPronounce(e.target.checked)}
                className="h-5 w-5 accent-[#0E6B3B]"
              />
            </label>

            <label className="flex cursor-pointer items-center justify-between gap-3">
              <span className="text-sm font-medium text-[#111827] dark:text-[#F0F7F2]">
                Daily Reminder
              </span>
              <input
                type="checkbox"
                checked={reminderEnabled}
                onChange={(e) => setReminderEnabled(e.target.checked)}
                className="h-5 w-5 accent-[#0E6B3B]"
              />
            </label>

            {reminderEnabled && (
              <div>
                <label className="mb-1 block text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  Reminder Time (HH:mm)
                </label>
                <input
                  type="time"
                  value={reminderTime}
                  onChange={(e) => setReminderTime(e.target.value)}
                  className="h-11 w-full rounded-[12px] border border-[#E5E7EB] bg-transparent px-3 text-sm text-[#111827] dark:border-[#263B2E] dark:text-[#F0F7F2]"
                />
              </div>
            )}

            <div>
              <label className="mb-1 block text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                Timezone (e.g. Asia/Dhaka)
              </label>
              <input
                type="text"
                value={timezone}
                onChange={(e) => setTimezone(e.target.value)}
                className="h-11 w-full rounded-[12px] border border-[#E5E7EB] bg-transparent px-3 text-sm text-[#111827] dark:border-[#263B2E] dark:text-[#F0F7F2]"
              />
            </div>
          </div>

          <button
            type="button"
            disabled={saving || !isDailyGoalValid}
            onClick={() =>
              onSave({
                dailyGoal: Math.min(500, Math.max(5, parsedDailyGoal || 5)),
                preferredCategoryIds: selectedCats,
                autoPronounce,
                reminderEnabled,
                reminderTime: reminderTime.trim() || "20:00",
                timezone: timezone.trim() || "Asia/Dhaka",
              })
            }
            className="h-[52px] w-full rounded-[14px] bg-[#0E6B3B] text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
          >
            {saving ? "Saving..." : "Save Settings"}
          </button>

          <DataSyncSettingsCard onStatusMessage={onSyncBanner} />
        </div>
      )}
    </div>
  );
}
