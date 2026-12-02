import React from "react";
import {
  Award,
  BarChart3,
  Bookmark,
  BookOpen,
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
import { VocabCategory, VocabDashboardData } from "../../types/api";
import {
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
} from "./VocabUi";

export function VocabDashboardView({
  dash,
  categories,
  loading,
  error,
  banner,
  onDismissBanner,
  onRetry,
  onContinueLearning,
  onStartReview,
  onOpenFlashcards,
  onOpenQuiz,
  onOpenSentenceBuilding,
  onOpenSpeaking,
  onOpenProgress,
  onOpenCategories,
  onOpenCategoryWords,
  onOpenBookmarks,
  onOpenSettings,
}: {
  dash: VocabDashboardData | null;
  categories: VocabCategory[];
  loading: boolean;
  error: string | null;
  banner: { tone: "info" | "success" | "error"; text: string } | null;
  onDismissBanner: () => void;
  onRetry: () => void;
  onContinueLearning: () => void;
  onStartReview: () => void;
  onOpenFlashcards: () => void;
  onOpenQuiz: () => void;
  onOpenSentenceBuilding: () => void;
  onOpenSpeaking: () => void;
  onOpenProgress: () => void;
  onOpenCategories: () => void;
  onOpenCategoryWords: (category: VocabCategory) => void;
  onOpenBookmarks: () => void;
  onOpenSettings: () => void;
}) {
  const dailyGoal = dash?.dailyGoal ?? 5;
  const progressPct = dash
    ? Math.max(3, Math.min(100, Math.round((dash.newWordsDone / Math.max(1, dash.dailyGoal)) * 100)))
    : 3;
  const topicList = categories.length > 0 ? categories : dash?.categories || [];

  return (
    <div className="space-y-4">
      <VocabTopBar
        title="Vocabulary Mastery"
        subtitle={`${dailyGoal} Words Daily · Smart Review`}
        actions={
          <>
            <button
              type="button"
              onClick={onOpenBookmarks}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#D97706] transition hover:bg-[#FEF3C7]/70 dark:text-[#F3B44B] dark:hover:bg-[#3E2B0D]/60"
              aria-label="Bookmarked words"
            >
              <Bookmark className="h-5 w-5 fill-current" />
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

      {loading ? (
        <VocabLoadingSkeleton lines={5} />
      ) : error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : (
        dash && (
          <div className="space-y-4">
            {/* Hero Daily Progress Card matching VocabDashboardScreen.kt */}
            <div className="rounded-[24px] bg-gradient-to-br from-[#0E6B3B] to-[#2D7A4F] p-5 text-white shadow-md">
              <div className="flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <h2 className="truncate font-display text-[22px] font-bold leading-snug text-white">
                    Hello, {dash.greetingName}
                  </h2>
                  <p className="mt-0.5 text-sm font-medium text-white/90">
                    Today's Goal: {dash.newWordsDone} / {dash.dailyGoal} words
                  </p>
                </div>
                <div className="inline-flex shrink-0 items-center gap-1 rounded-[14px] bg-[#D97706] px-2.5 py-1.5 text-xs font-bold text-white shadow-xs">
                  <Flame className="h-4 w-4 fill-current" />
                  <span>{dash.streak}d Streak</span>
                </div>
              </div>

              <div className="mt-3.5 h-2.5 w-full overflow-hidden rounded-[5px] bg-white/25">
                <div
                  className="h-full rounded-[5px] bg-[#FDE68A] transition-all duration-500"
                  style={{ width: `${progressPct}%` }}
                />
              </div>

              <div className="mt-3.5 flex flex-wrap gap-2.5">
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
                  <span>Review ({dash.dueReviews})</span>
                </button>
              </div>
            </div>

            {/* Stats Summary Row */}
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-3 dark:border-[#263B2E] dark:bg-[#15221A]">
                <p className="font-display text-[22px] font-bold leading-tight text-[#D97706] dark:text-[#F3B44B]">
                  {dash.dueReviews}
                </p>
                <p className="mt-1 text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  Due Today
                </p>
              </div>
              <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-3 dark:border-[#263B2E] dark:bg-[#15221A]">
                <p className="font-display text-[22px] font-bold leading-tight text-[#0E6B3B] dark:text-[#52B788]">
                  {dash.totalLearned}
                </p>
                <p className="mt-1 text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  Learned
                </p>
              </div>
              <div className="rounded-[16px] border border-[#E5E7EB] bg-white p-3 dark:border-[#263B2E] dark:bg-[#15221A]">
                <p className="font-display text-[22px] font-bold leading-tight text-[#0E7490] dark:text-[#22D3EE]">
                  {dash.masteredCount}
                </p>
                <p className="mt-1 text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  Mastered
                </p>
              </div>
            </div>

            {/* Practice & Skills Grid (2 columns, 6 tiles matching Android) */}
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
                    tone: "green" as const,
                    onClick: onOpenFlashcards,
                  },
                  {
                    title: "Quiz Arena",
                    subtitle: "MCQ, match & listen",
                    icon: HelpCircle,
                    tone: "gold" as const,
                    onClick: onOpenQuiz,
                  },
                  {
                    title: "Sentence Build",
                    subtitle: "Write with words",
                    icon: PenLine,
                    tone: "green" as const,
                    onClick: onOpenSentenceBuilding,
                  },
                  {
                    title: "Speaking Drill",
                    subtitle: "Speak & get scored",
                    icon: Mic,
                    tone: "gold" as const,
                    onClick: onOpenSpeaking,
                  },
                  {
                    title: "Progress Charts",
                    subtitle: "Weekly stats & accuracy",
                    icon: BarChart3,
                    tone: "green" as const,
                    onClick: onOpenProgress,
                  },
                  {
                    title: "All Categories",
                    subtitle: "Browse topics & words",
                    icon: LayoutGrid,
                    tone: "gold" as const,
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

            {/* Topics Carousel */}
            {topicList.length > 0 && (
              <div>
                <div className="mb-2 flex items-center justify-between">
                  <h2 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                    Topics
                  </h2>
                  <button
                    type="button"
                    onClick={onOpenCategories}
                    className="px-1.5 py-1 text-xs font-bold text-[#0E6B3B] hover:underline dark:text-[#52B788]"
                  >
                    See All
                  </button>
                </div>
                <div className="flex gap-2.5 overflow-x-auto pb-1">
                  {topicList.map((cat) => (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => onOpenCategoryWords(cat)}
                      className="flex w-[156px] shrink-0 flex-col items-start gap-1.5 rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 text-left transition hover:border-[#0E6B3B]/40 dark:border-[#263B2E] dark:bg-[#15221A] dark:hover:border-[#52B788]/50"
                    >
                      <span className="flex h-[34px] w-[34px] items-center justify-center rounded-[10px] bg-[#D1FAE5] text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                        <BookOpen className="h-[18px] w-[18px]" />
                      </span>
                      <span className="w-full truncate font-display text-sm font-semibold text-[#111827] dark:text-[#F0F7F2]">
                        {cat.name}
                      </span>
                      <span className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                        {cat.totalWordCount || cat.wordCount} words
                      </span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {/* Recent Activity */}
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
