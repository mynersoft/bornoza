import React from "react";
import {
  CheckCircle2,
  Info,
  RefreshCw,
  RotateCcw,
  Sparkles,
  Trophy,
  Volume2,
  X,
} from "lucide-react";
import { speakText } from "../../lib/speech";
import {
  VocabQuizQuestion,
  VocabQuizSubmitResponse,
  VocabReviewResponse,
  VocabSentenceCheckResult,
  VocabWord,
} from "../../types/api";
import {
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
} from "./VocabUi";

type ReviewSubTab = "due" | "difficult" | "learning" | "mastered";

const REVIEW_TAB_OPTIONS: Array<{ key: ReviewSubTab; label: string }> = [
  { key: "due", label: "Due Today" },
  { key: "difficult", label: "Difficult" },
  { key: "learning", label: "Learning" },
  { key: "mastered", label: "Mastered" },
];

export function VocabReviewView({
  selectedTab,
  reviewData,
  loading,
  error,
  busy,
  banner,
  onDismissBanner,
  onBack,
  onSelectTab,
  onSubmitReview,
}: {
  selectedTab: ReviewSubTab;
  reviewData: VocabReviewResponse | null;
  loading: boolean;
  error: string | null;
  busy: boolean;
  banner: { tone: "info" | "success" | "error"; text: string } | null;
  onDismissBanner: () => void;
  onBack: () => void;
  onSelectTab: (tab: ReviewSubTab) => void;
  onSubmitReview: (vocabularyId: string, quality: 1 | 3 | 4 | 5) => void;
}) {
  const counts = reviewData?.counts;
  const items = reviewData?.items || [];

  return (
    <div className="space-y-3">
      <VocabTopBar
        title="Smart Review"
        subtitle="Spaced Repetition (SM-2)"
        onBack={onBack}
      />

      <div className="flex gap-2 overflow-x-auto py-1">
        {REVIEW_TAB_OPTIONS.map((opt) => {
          const count = counts?.[opt.key];
          const active = selectedTab === opt.key;
          return (
            <button
              key={opt.key}
              type="button"
              onClick={() => onSelectTab(opt.key)}
              className={`shrink-0 rounded-[12px] border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-[#0E6B3B] bg-[#D1FAE5] text-[#0E6B3B] dark:border-[#52B788] dark:bg-[#163D28] dark:text-[#52B788]"
                  : "border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-slate-50 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#A7BDB0]"
              }`}
            >
              {count !== undefined ? `${opt.label} (${count})` : opt.label}
            </button>
          );
        })}
      </div>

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
        <VocabErrorState message={error} onRetry={() => onSelectTab(selectedTab)} />
      ) : items.length === 0 ? (
        <VocabEmptyState
          title="All caught up!"
          subtitle={
            selectedTab === "due"
              ? "No vocabulary words are due for review right now."
              : selectedTab === "difficult"
                ? "No difficult words flagged yet."
                : selectedTab === "mastered"
                  ? "Keep reviewing words to reach Mastered status (5+ reps & 30d interval)."
                  : "No words in this bucket yet."
          }
          icon={RotateCcw}
        />
      ) : (
        <div className="space-y-3 pb-4">
          {items.map((word) => {
            const intervalDays = word.progress?.intervalDays ?? 0;
            const repetition = word.progress?.repetition ?? 0;
            return (
              <div
                key={word.id}
                className="space-y-2.5 rounded-[18px] border border-[#E5E7EB] bg-white p-4 dark:border-[#263B2E] dark:bg-[#15221A]"
              >
                <div className="flex items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <h3 className="truncate font-display text-xl font-bold text-[#111827] dark:text-[#F0F7F2]">
                      {word.word}
                    </h3>
                    <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                      {word.meaning} · Interval {intervalDays}d · Rep {repetition}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(word.word)}
                    className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                    aria-label="Listen"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>

                <div className="grid grid-cols-4 gap-1.5">
                  {(
                    [
                      { q: 1 as const, label: "Again", positive: false },
                      { q: 3 as const, label: "Hard", positive: false },
                      { q: 4 as const, label: "Good", positive: true },
                      { q: 5 as const, label: "Easy", positive: true },
                    ]
                  ).map((btn) => (
                    <button
                      key={btn.q}
                      type="button"
                      disabled={busy}
                      onClick={() => onSubmitReview(word.id, btn.q)}
                      className={`min-h-[44px] rounded-[12px] border px-1 py-2 text-xs font-bold transition disabled:opacity-50 ${
                        btn.positive
                          ? "border-[#0E6B3B]/45 text-[#0E6B3B] hover:bg-[#D1FAE5]/40 dark:border-[#52B788]/45 dark:text-[#52B788]"
                          : "border-[#D97706]/45 text-[#D97706] hover:bg-[#FEF3C7]/40 dark:border-[#F3B44B]/45 dark:text-[#F3B44B]"
                      }`}
                    >
                      {btn.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export type QuizMode = "mixed" | "en_to_bn" | "bn_to_en" | "fill_blank" | "matching" | "listening";

const QUIZ_MODES: Array<{ id: QuizMode; label: string }> = [
  { id: "mixed", label: "Mixed Quiz" },
  { id: "en_to_bn", label: "EN → BN" },
  { id: "bn_to_en", label: "BN → EN" },
  { id: "fill_blank", label: "Fill Blank" },
  { id: "matching", label: "Matching" },
  { id: "listening", label: "Listening" },
];

function questionBadgeLabel(type: string): string {
  switch (type) {
    case "en_to_bn":
      return "English → Bengali";
    case "bn_to_en":
      return "Bengali → English";
    case "fill_blank":
      return "Fill in the Blank";
    case "listening":
      return "Listening Test";
    case "matching":
      return "Word Matching";
    default:
      return "Vocabulary Check";
  }
}

export function VocabQuizView({
  quizType,
  questions,
  answers,
  activeMatchingWordId,
  currentIndex,
  result,
  loading,
  submitting,
  error,
  onBack,
  onSelectMode,
  onSelectAnswer,
  onSelectMatchingWord,
  onPairMatching,
  onMoveQuestion,
  onSubmitQuiz,
  onRetryQuiz,
}: {
  quizType: QuizMode;
  questions: VocabQuizQuestion[];
  answers: Record<string, string>;
  activeMatchingWordId: string | null;
  currentIndex: number;
  result: VocabQuizSubmitResponse | null;
  loading: boolean;
  submitting: boolean;
  error: string | null;
  onBack: () => void;
  onSelectMode: (mode: QuizMode) => void;
  onSelectAnswer: (vocabularyId: string, option: string) => void;
  onSelectMatchingWord: (vocabularyId: string) => void;
  onPairMatching: (vocabularyId: string, meaning: string, nextUnpairedId: string | null) => void;
  onMoveQuestion: (delta: number) => void;
  onSubmitQuiz: () => void;
  onRetryQuiz: () => void;
}) {
  const modeLabel = QUIZ_MODES.find((m) => m.id === quizType)?.label || "Mixed Quiz";
  const isMatching = questions[0]?.questionType === "matching" && Boolean(questions[0]?.leftItems);

  return (
    <div className="space-y-3">
      <VocabTopBar title="Vocabulary Quiz" subtitle={modeLabel} onBack={onBack} />

      <div className="flex gap-2 overflow-x-auto py-1">
        {QUIZ_MODES.map((m) => {
          const active = quizType === m.id;
          return (
            <button
              key={m.id}
              type="button"
              onClick={() => onSelectMode(m.id)}
              className={`shrink-0 rounded-[12px] border px-3.5 py-2 text-xs font-semibold transition ${
                active
                  ? "border-[#0E6B3B] bg-[#D1FAE5] text-[#0E6B3B] dark:border-[#52B788] dark:bg-[#163D28] dark:text-[#52B788]"
                  : "border-[#E5E7EB] bg-white text-[#6B7280] hover:bg-slate-50 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#A7BDB0]"
              }`}
            >
              {m.label}
            </button>
          );
        })}
      </div>

      {loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : error && questions.length === 0 ? (
        <VocabErrorState message={error} onRetry={onRetryQuiz} />
      ) : result ? (
        <div className="space-y-3 pb-4">
          <div
            className={`rounded-[22px] border-[1.5px] bg-white p-6 text-center dark:bg-[#15221A] ${
              result.score >= 70
                ? "border-[#0E6B3B] dark:border-[#52B788]"
                : "border-[#D97706] dark:border-[#F3B44B]"
            }`}
          >
            <Trophy
              className={`mx-auto h-11 w-11 ${
                result.score >= 70
                  ? "text-[#0E6B3B] dark:text-[#52B788]"
                  : "text-[#D97706] dark:text-[#F3B44B]"
              }`}
            />
            <p className="mt-2 font-display text-4xl font-bold text-[#111827] dark:text-[#F0F7F2]">
              {result.score}%
            </p>
            <p className="mt-1 text-sm text-[#6B7280] dark:text-[#A7BDB0]">
              {result.correctAnswers} of {result.totalQuestions} correct · {result.timeTaken}s
            </p>
            <button
              type="button"
              onClick={onRetryQuiz}
              className="mt-4 inline-flex h-[50px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#0E6B3B] text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
            >
              <RefreshCw className="h-[18px] w-[18px]" />
              Play Another Quiz
            </button>
          </div>

          {result.results.map((row, idx) => (
            <div
              key={`${row.vocabularyId}-${idx}`}
              className={`flex items-center gap-3 rounded-[16px] border bg-white p-3.5 dark:bg-[#15221A] ${
                row.isCorrect
                  ? "border-[#0E6B3B]/40 dark:border-[#52B788]/40"
                  : "border-[#DC2626]/40 dark:border-[#FCA5A5]/40"
              }`}
            >
              {row.isCorrect ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-[#52B788]" />
              ) : (
                <X className="h-5 w-5 shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
              )}
              <div className="min-w-0 flex-1">
                <p className="font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
                  {row.word} — {row.meaning}
                </p>
                <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                  Your answer: {row.selectedAnswer || "(blank)"}
                </p>
                {!row.isCorrect && (
                  <p className="text-xs font-semibold text-[#0E6B3B] dark:text-[#52B788]">
                    Correct answer: {row.correctAnswer}
                  </p>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : questions.length === 0 ? (
        <VocabEmptyState
          title="Quiz unavailable"
          subtitle="Make sure at least 4 vocabulary words are published."
          actionLabel="Reload Quiz"
          onAction={onRetryQuiz}
        />
      ) : isMatching ? (
        (() => {
          const mq = questions[0];
          const leftItems = mq.leftItems || [];
          const rightItems = mq.rightItems || [];
          const pairedCount = Object.keys(answers).length;
          return (
            <div className="space-y-3 pb-4">
              <p className="text-sm text-[#6B7280] dark:text-[#A7BDB0]">
                Tap an English word, then tap its matching Bengali meaning ({pairedCount}/
                {leftItems.length} paired).
              </p>

              {error && <VocabFeedbackBanner message={error} isError />}

              <p className="text-xs font-bold text-[#0E6B3B] dark:text-[#52B788]">
                1. English Words
              </p>
              <div className="space-y-2">
                {leftItems.map((left) => {
                  const selected = activeMatchingWordId === left.vocabularyId;
                  const assigned = answers[left.vocabularyId];
                  return (
                    <button
                      key={left.vocabularyId}
                      type="button"
                      onClick={() => onSelectMatchingWord(left.vocabularyId)}
                      className={`flex min-h-[52px] w-full items-center justify-between gap-3 rounded-[14px] border p-3.5 text-left transition ${
                        selected
                          ? "border-2 border-[#0E6B3B] bg-[#D1FAE5] dark:border-[#52B788] dark:bg-[#163D28]"
                          : "border-[#E5E7EB] bg-white dark:border-[#263B2E] dark:bg-[#15221A]"
                      }`}
                    >
                      <div>
                        <p className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                          {left.word}
                        </p>
                        {left.pronunciation && (
                          <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                            {left.pronunciation}
                          </p>
                        )}
                      </div>
                      {assigned && (
                        <span className="rounded-[10px] bg-[#FEF3C7] px-2.5 py-1 text-xs font-medium text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
                          {assigned}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>

              <p className="pt-1 text-xs font-bold text-[#D97706] dark:text-[#F3B44B]">
                2. Bengali Meanings
              </p>
              <div className="space-y-2">
                {rightItems.map((right) => {
                  const used = Object.values(answers).includes(right.meaning);
                  return (
                    <button
                      key={right.optionId}
                      type="button"
                      disabled={activeMatchingWordId === null}
                      onClick={() => {
                        if (!activeMatchingWordId) return;
                        const nextUnpaired =
                          leftItems.find(
                            (li) => li.vocabularyId !== activeMatchingWordId && !answers[li.vocabularyId]
                          )?.vocabularyId || null;
                        onPairMatching(activeMatchingWordId, right.meaning, nextUnpaired);
                      }}
                      className={`min-h-[52px] w-full rounded-[14px] border p-3.5 text-left text-base transition ${
                        used
                          ? "border-[#0E6B3B] bg-[#D1FAE5]/50 text-[#111827] dark:border-[#52B788] dark:bg-[#163D28]/50 dark:text-[#F0F7F2]"
                          : "border-[#E5E7EB] bg-white text-[#111827] disabled:opacity-80 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
                      }`}
                    >
                      {right.meaning}
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                disabled={submitting || pairedCount !== leftItems.length || leftItems.length === 0}
                onClick={onSubmitQuiz}
                className="mt-2 h-[52px] w-full rounded-[14px] bg-[#0E6B3B] text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
              >
                {submitting ? "Grading..." : "Submit Matches"}
              </button>
            </div>
          );
        })()
      ) : (
        (() => {
          const safeIdx = Math.min(Math.max(0, currentIndex), questions.length - 1);
          const q = questions[safeIdx];
          const selected = answers[q.vocabularyId];
          const answeredCount = Object.keys(answers).length;
          const progressPct = Math.round(((safeIdx + 1) / questions.length) * 100);

          return (
            <div className="space-y-3.5 pb-4">
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold text-[#0E6B3B] dark:text-[#52B788]">
                    Question {safeIdx + 1} of {questions.length}
                  </span>
                  <span className="font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                    {answeredCount}/{questions.length} answered
                  </span>
                </div>
                <div className="h-[7px] w-full overflow-hidden rounded-[4px] bg-[#E5E7EB] dark:bg-[#263B2E]">
                  <div
                    className="h-full rounded-[4px] bg-[#0E6B3B] transition-all dark:bg-[#52B788]"
                    style={{ width: `${progressPct}%` }}
                  />
                </div>
              </div>

              {error && <VocabFeedbackBanner message={error} isError />}

              <div className="space-y-3 rounded-[22px] border border-[#E5E7EB] bg-white p-5 dark:border-[#263B2E] dark:bg-[#15221A]">
                <span className="inline-block rounded-[8px] bg-[#FEF3C7] px-2.5 py-1 text-xs font-bold text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
                  {questionBadgeLabel(q.questionType)}
                </span>

                {q.questionType === "listening" ? (
                  <>
                    <p className="text-base font-semibold text-[#111827] dark:text-[#F0F7F2]">
                      Listen carefully and choose the matching English word.
                    </p>
                    <button
                      type="button"
                      onClick={() => speakText(q.prompt)}
                      className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#0E6B3B] text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
                    >
                      <Volume2 className="h-5 w-5" />
                      Play Word Audio
                    </button>
                    {q.hint && (
                      <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                        Meaning clue: {q.hint}
                      </p>
                    )}
                  </>
                ) : (
                  <>
                    <h3 className="font-display text-2xl font-bold text-[#111827] dark:text-[#F0F7F2]">
                      {q.prompt}
                    </h3>
                    {q.hint && (
                      <p className="text-sm text-[#6B7280] dark:text-[#A7BDB0]">{q.hint}</p>
                    )}
                    {q.questionType === "en_to_bn" && (
                      <button
                        type="button"
                        onClick={() => speakText(q.prompt)}
                        className="inline-flex min-h-[44px] items-center gap-1.5 rounded-[12px] border border-[#E5E7EB] px-3.5 py-2 text-xs font-semibold text-[#0E6B3B] transition hover:bg-[#D1FAE5]/40 dark:border-[#263B2E] dark:text-[#52B788]"
                      >
                        <Volume2 className="h-[18px] w-[18px]" />
                        Pronounce
                      </button>
                    )}
                  </>
                )}
              </div>

              <div className="space-y-2.5">
                {q.options.map((option) => {
                  const chosen = selected === option;
                  return (
                    <button
                      key={option}
                      type="button"
                      onClick={() => onSelectAnswer(q.vocabularyId, option)}
                      className={`flex min-h-[54px] w-full items-center justify-between gap-3 rounded-[16px] border p-4 text-left transition ${
                        chosen
                          ? "border-2 border-[#0E6B3B] bg-[#D1FAE5] dark:border-[#52B788] dark:bg-[#163D28]"
                          : "border-[#E5E7EB] bg-white hover:bg-slate-50 dark:border-[#263B2E] dark:bg-[#15221A]"
                      }`}
                    >
                      <span
                        className={`text-base ${
                          chosen ? "font-bold" : "font-medium"
                        } text-[#111827] dark:text-[#F0F7F2]`}
                      >
                        {option}
                      </span>
                      {chosen && (
                        <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-[#52B788]" />
                      )}
                    </button>
                  );
                })}
              </div>

              <div className="flex gap-2.5 pt-1">
                <button
                  type="button"
                  disabled={safeIdx === 0 || submitting}
                  onClick={() => onMoveQuestion(-1)}
                  className="h-[50px] flex-1 rounded-[14px] border border-[#E5E7EB] bg-white text-sm font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
                >
                  Previous
                </button>
                {safeIdx < questions.length - 1 ? (
                  <button
                    type="button"
                    disabled={submitting}
                    onClick={() => {
                      const next = questions[safeIdx + 1];
                      onMoveQuestion(1);
                      if (next?.questionType === "listening") {
                        speakText(next.prompt);
                      }
                    }}
                    className="h-[50px] flex-1 rounded-[14px] bg-[#0E6B3B] text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
                  >
                    Next
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={submitting || answeredCount < questions.length}
                    onClick={onSubmitQuiz}
                    className="h-[50px] flex-1 rounded-[14px] bg-[#D97706] text-sm font-bold text-white transition hover:brightness-95 disabled:opacity-50 dark:bg-[#F3B44B] dark:text-[#072214]"
                  >
                    {submitting ? "Submitting..." : "Submit Quiz"}
                  </button>
                )}
              </div>
            </div>
          );
        })()
      )}
    </div>
  );
}

export function VocabSentenceBuildView({
  words,
  currentIndex,
  sentenceInput,
  checking,
  loading,
  error,
  result,
  onBack,
  onRetryLoad,
  onChangeSentence,
  onMoveWord,
  onCheckSentence,
}: {
  words: VocabWord[];
  currentIndex: number;
  sentenceInput: string;
  checking: boolean;
  loading: boolean;
  error: string | null;
  result: VocabSentenceCheckResult | null;
  onBack: () => void;
  onRetryLoad: () => void;
  onChangeSentence: (val: string) => void;
  onMoveWord: (delta: number) => void;
  onCheckSentence: (vocabularyId: string, sentence: string) => void;
}) {
  const currentWord = words[currentIndex] || null;

  return (
    <div className="space-y-3.5">
      <VocabTopBar
        title="Sentence Building"
        subtitle={words.length > 0 ? `Word ${currentIndex + 1} of ${words.length}` : null}
        onBack={onBack}
      />

      {loading && words.length === 0 ? (
        <VocabLoadingSkeleton lines={3} />
      ) : error && words.length === 0 ? (
        <VocabErrorState message={error} onRetry={onRetryLoad} />
      ) : !currentWord ? (
        <VocabEmptyState
          title="No words to practice"
          subtitle="Load today's vocabulary words first."
          actionLabel="Load Words"
          onAction={onRetryLoad}
        />
      ) : (
        <div className="space-y-3.5 pb-4">
          <div className="space-y-1.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
            <p className="text-[11px] font-bold uppercase tracking-wide text-[#D97706] dark:text-[#F3B44B]">
              TARGET WORD ({currentWord.level} · {currentWord.partOfSpeech})
            </p>
            <h2 className="font-display text-3xl font-bold text-[#111827] dark:text-[#F0F7F2]">
              {currentWord.word}
            </h2>
            <p className="text-base font-semibold text-[#0E6B3B] dark:text-[#52B788]">
              বাংলা অর্থ: {currentWord.meaning}
            </p>
            <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
              এই শব্দটি ব্যবহার করে একটি ইংরেজি বাক্য লিখুন।
            </p>
          </div>

          <textarea
            rows={3}
            value={sentenceInput}
            onChange={(e) => onChangeSentence(e.target.value)}
            placeholder={`Write an English sentence using "${currentWord.word}"`}
            className="w-full rounded-[16px] border border-[#E5E7EB] bg-white p-3.5 text-sm text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2] dark:focus:border-[#52B788]"
          />

          {error && <VocabFeedbackBanner message={error} isError />}

          <button
            type="button"
            disabled={checking || !sentenceInput.trim()}
            onClick={() => onCheckSentence(currentWord.id, sentenceInput)}
            className="inline-flex h-[52px] w-full items-center justify-center gap-2 rounded-[14px] bg-[#0E6B3B] text-sm font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
          >
            <Sparkles className="h-[18px] w-[18px]" />
            <span>{checking ? "Checking Sentence..." : "Check Sentence"}</span>
          </button>

          {result && (
            <div
              className={`space-y-2 rounded-[18px] border border-[#E5E7EB] p-4 dark:border-[#263B2E] ${
                !result.aiConfigured
                  ? "bg-[#FEF3C7] dark:bg-[#3E2B0D]"
                  : result.isCorrect
                    ? "bg-[#D1FAE5] dark:bg-[#163D28]"
                    : "bg-[#FEE2E2] dark:bg-[#4C1D1D]"
              }`}
            >
              <div className="flex items-center gap-2">
                {!result.aiConfigured ? (
                  <Info className="h-5 w-5 shrink-0 text-[#D97706] dark:text-[#F3B44B]" />
                ) : result.isCorrect ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-[#52B788]" />
                ) : (
                  <X className="h-5 w-5 shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
                )}
                <span className="font-display text-sm font-bold text-[#111827] dark:text-[#F0F7F2]">
                  {!result.aiConfigured
                    ? "Basic Check (AI evaluation not configured)"
                    : result.isCorrect
                      ? "দারুণ হয়েছে! বাক্যটি সঠিক"
                      : "সংশোধন প্রয়োজন"}
                </span>
              </div>
              <p className="text-sm text-[#111827] dark:text-[#F0F7F2]">{result.feedbackBn}</p>
              {result.correctedSentence && (
                <p className="text-sm font-semibold text-[#0E6B3B] dark:text-[#52B788]">
                  Suggested: {result.correctedSentence}
                </p>
              )}
            </div>
          )}

          <div className="flex justify-between pt-1">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => onMoveWord(-1)}
              className="min-h-[44px] rounded-[14px] border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:text-[#F0F7F2]"
            >
              Previous Word
            </button>
            <button
              type="button"
              disabled={currentIndex >= words.length - 1}
              onClick={() => onMoveWord(1)}
              className="min-h-[44px] rounded-[14px] border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:text-[#F0F7F2]"
            >
              Next Word
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
