import React from "react";
import { AlertCircle, ArrowLeft, BookOpen, CheckCircle2, RefreshCw } from "lucide-react";
import { VocabWord } from "../../types/api";

export function isVocabWordKnown(word: VocabWord): boolean {
  const status = String(word.progress?.status || word.status || "").toLowerCase();
  return status === "mastered" || status === "review" || status === "learning" && Boolean(word.progress?.learnedAt);
}

export function isVocabWordMasteredOrKnown(word: VocabWord): boolean {
  const status = String(word.progress?.status || word.status || "").toLowerCase();
  return status === "mastered" || Boolean(word.progress?.learnedAt);
}

export function isVocabWordFavorite(word: VocabWord): boolean {
  return Boolean(word.progress?.isFavorite ?? word.isFavorite);
}

export function VocabTopBar({
  title,
  subtitle,
  onBack,
  actions,
}: {
  title: string;
  subtitle?: string | null;
  onBack?: () => void;
  actions?: React.ReactNode;
}) {
  return (
    <div className="flex items-center justify-between gap-3 py-1">
      <div className="flex min-w-0 items-center gap-2.5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-[#111827] transition hover:bg-black/5 dark:text-[#F0F7F2] dark:hover:bg-white/10"
            aria-label="Back"
          >
            <ArrowLeft className="h-5 w-5" />
          </button>
        )}
        <div className="min-w-0">
          <h1 className="truncate font-display text-[20px] font-bold leading-tight text-[#111827] dark:text-[#F0F7F2]">
            {title}
          </h1>
          {subtitle && (
            <p className="truncate text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
              {subtitle}
            </p>
          )}
        </div>
      </div>
      {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
    </div>
  );
}

export function VocabFeedbackBanner({
  message,
  isError = false,
  onDismiss,
}: {
  message?: string | null;
  isError?: boolean;
  onDismiss?: () => void;
}) {
  if (!message) return null;
  return (
    <div
      className={`flex items-center justify-between gap-2.5 rounded-[14px] border px-3.5 py-2.5 text-xs font-medium ${
        isError
          ? "border-[#DC2626]/40 bg-[#FEE2E2] text-[#DC2626] dark:border-[#FCA5A5]/40 dark:bg-[#4C1D1D] dark:text-[#FCA5A5]"
          : "border-[#0E6B3B]/35 bg-[#D1FAE5] text-[#111827] dark:border-[#52B788]/35 dark:bg-[#163D28] dark:text-[#F0F7F2]"
      }`}
    >
      <div className="flex items-center gap-2.5">
        {isError ? (
          <AlertCircle className="h-[18px] w-[18px] shrink-0 text-[#DC2626] dark:text-[#FCA5A5]" />
        ) : (
          <CheckCircle2 className="h-[18px] w-[18px] shrink-0 text-[#0E6B3B] dark:text-[#52B788]" />
        )}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg px-2 py-0.5 text-[11px] font-bold opacity-75 hover:opacity-100"
        >
          Dismiss
        </button>
      )}
    </div>
  );
}

export function VocabLoadingSkeleton({ lines = 4 }: { lines?: number }) {
  return (
    <div className="space-y-3 py-2">
      {Array.from({ length: lines }).map((_, idx) => (
        <div
          key={idx}
          className={`w-full animate-pulse rounded-[18px] bg-[#E5E7EB]/70 dark:bg-[#263B2E]/70 ${
            idx === 0 ? "h-[132px]" : "h-20"
          }`}
        />
      ))}
    </div>
  );
}

export function VocabErrorState({
  message,
  onRetry,
}: {
  message: string;
  onRetry: () => void;
}) {
  return (
    <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-6 text-center dark:border-[#263B2E] dark:bg-[#15221A]">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#FEE2E2] dark:bg-[#4C1D1D]">
        <AlertCircle className="h-7 w-7 text-[#DC2626] dark:text-[#FCA5A5]" />
      </div>
      <h2 className="mt-3 font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
        Something went wrong
      </h2>
      <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A7BDB0]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="mt-4 inline-flex min-h-[48px] items-center justify-center gap-2 rounded-[14px] bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
      >
        <RefreshCw className="h-[18px] w-[18px]" />
        Try Again
      </button>
    </div>
  );
}

export function VocabEmptyState({
  title,
  subtitle,
  icon: Icon = BookOpen,
  actionLabel,
  onAction,
}: {
  title: string;
  subtitle: string;
  icon?: React.ComponentType<{ className?: string }>;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-6 text-center dark:border-[#263B2E] dark:bg-[#15221A]">
      <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#D1FAE5] dark:bg-[#163D28]">
        <Icon className="h-7 w-7 text-[#0E6B3B] dark:text-[#52B788]" />
      </div>
      <h3 className="mt-3 font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
        {title}
      </h3>
      <p className="mt-1.5 text-sm text-[#6B7280] dark:text-[#A7BDB0]">{subtitle}</p>
      {actionLabel && onAction && (
        <button
          type="button"
          onClick={onAction}
          className="mt-4 inline-flex min-h-[48px] items-center justify-center rounded-[14px] bg-[#0E6B3B] px-5 py-2.5 text-sm font-bold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
        >
          {actionLabel}
        </button>
      )}
    </div>
  );
}
