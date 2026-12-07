"use client";

import React from "react";
import Image from "next/image";
import { AlertCircle, CheckCircle2, Loader2, RefreshCw, Sparkles, X } from "lucide-react";

export function getInitials(name) {
  const clean = (name || "Learner").trim();
  if (!clean) return "L";
  const parts = clean.split(/\s+/);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

export function StudentAvatar({
  name,
  photoUrl,
  size = "md",
  online = false,
  className = "",
}) {
  const sizeMap = {
    xs: "h-7 w-7 text-[11px]",
    sm: "h-9 w-9 text-xs",
    md: "h-11 w-11 text-sm",
    lg: "h-14 w-14 text-base",
    xl: "h-20 w-20 text-xl",
  };
  const pxMap = { xs: 28, sm: 36, md: 44, lg: 56, xl: 80 };
  const px = pxMap[size] || 44;

  return (
    <div className={`relative inline-flex shrink-0 ${className}`}>
      {photoUrl ? (
        <Image
          src={photoUrl}
          alt={name || "Student avatar"}
          width={px}
          height={px}
          unoptimized
          className={`${sizeMap[size]} rounded-full object-cover ring-2 ring-emerald-500/25`}
        />
      ) : (
        <div
          className={`${sizeMap[size]} flex items-center justify-center rounded-full bg-gradient-to-br from-[#0E6B3B] to-[#15803D] font-display font-bold text-white ring-2 ring-emerald-500/20`}
        >
          {getInitials(name)}
        </div>
      )}
      {online && (
        <span className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-white bg-emerald-500 dark:border-[#131c31]" />
      )}
    </div>
  );
}

export function CefrBadge({ level }) {
  const normalized = (level || "A2").trim();
  const upper = normalized.toUpperCase();
  let colors =
    "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/70 dark:text-emerald-300";
  if (upper.startsWith("B1") || upper === "INTERMEDIATE") {
    colors = "bg-blue-100 text-blue-800 dark:bg-blue-950/70 dark:text-blue-300";
  } else if (upper.startsWith("B2")) {
    colors = "bg-indigo-100 text-indigo-800 dark:bg-indigo-950/70 dark:text-indigo-300";
  } else if (upper.startsWith("C") || upper === "ADVANCED") {
    colors = "bg-purple-100 text-purple-800 dark:bg-purple-950/70 dark:text-purple-300";
  }
  return (
    <span
      className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-wide ${colors}`}
    >
      {normalized}
    </span>
  );
}

export function StatusBanner({
  tone = "info",
  message,
  onDismiss,
}) {
  const styles = {
    info: "border-blue-200 bg-blue-50 text-blue-800 dark:border-blue-900/50 dark:bg-blue-950/40 dark:text-blue-200",
    success:
      "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900/50 dark:bg-emerald-950/40 dark:text-emerald-200",
    warning:
      "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200",
    error:
      "border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200",
  };
  return (
    <div
      className={`flex items-center justify-between gap-3 rounded-2xl border px-4 py-3 text-sm font-medium ${styles[tone]}`}
    >
      <div className="flex items-center gap-2.5">
        {tone === "success" ? (
          <CheckCircle2 className="h-4 w-4 shrink-0" />
        ) : (
          <AlertCircle className="h-4 w-4 shrink-0" />
        )}
        <span>{message}</span>
      </div>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          className="rounded-lg p-1 opacity-70 transition hover:opacity-100"
          aria-label="Dismiss"
        >
          <X className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}

export function LoadingSkeleton({ rows = 3 }) {
  return (
    <div className="space-y-4">
      {Array.from({ length: rows }).map((_, idx) => (
        <div
          key={idx}
          className="h-28 w-full animate-pulse rounded-3xl border border-slate-200/70 bg-white/80 dark:border-slate-800 dark:bg-slate-900/60"
        />
      ))}
    </div>
  );
}

export function FullScreenLoader({
  title = "Loading...",
  subtitle = "Fetching latest data from Bornoza...",
  fullscreen = false,
  className = "",
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`flex flex-col items-center justify-center px-6 text-center ${
        fullscreen
          ? "fixed inset-0 z-50 bg-[#F8FAF9]/85 backdrop-blur-sm dark:bg-[#0B1120]/85"
          : "min-h-[52vh] w-full rounded-3xl border border-slate-200/70 bg-white/80 py-14 shadow-xs dark:border-slate-800 dark:bg-[#131C31]/80"
      } ${className}`}
    >
      <div className="relative flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0E6B3B] to-[#1D4ED8] text-white shadow-lg shadow-emerald-950/15">
        <Loader2 className="h-7 w-7 animate-spin" />
      </div>
      <p className="mt-4 font-display text-base font-extrabold text-slate-900 dark:text-white">
        {title}
      </p>
      {subtitle && (
        <p className="mt-1 max-w-xs text-xs font-medium text-slate-500 dark:text-slate-400">
          {subtitle}
        </p>
      )}
    </div>
  );
}

export function InlineLoadingBar({
  label = "Syncing latest data...",
  className = "",
}) {
  return (
    <div
      role="status"
      aria-live="polite"
      className={`overflow-hidden rounded-2xl border border-blue-200/80 bg-blue-50/90 dark:border-blue-900/50 dark:bg-blue-950/40 ${className}`}
    >
      <div className="h-1 w-full overflow-hidden bg-blue-100 dark:bg-blue-950">
        <div className="h-full w-1/2 animate-pulse rounded-full bg-gradient-to-r from-[#1D4ED8] via-cyan-500 to-[#0E6B3B]" />
      </div>
      <div className="flex items-center gap-2 px-3.5 py-2 text-xs font-bold text-[#1D4ED8] dark:text-blue-300">
        <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" />
        <span>{label}</span>
      </div>
    </div>
  );
}

export function ErrorCard({ message, onRetry }) {
  return (
    <div className="flex flex-col items-center justify-center rounded-3xl border border-rose-200 bg-rose-50/80 p-6 text-center dark:border-rose-900/50 dark:bg-rose-950/30">
      <AlertCircle className="mb-2 h-8 w-8 text-rose-600 dark:text-rose-400" />
      <p className="text-sm font-semibold text-rose-900 dark:text-rose-200">{message}</p>
      {onRetry && (
        <button
          type="button"
          onClick={onRetry}
          className="mt-4 inline-flex items-center gap-2 rounded-full bg-rose-600 px-4 py-2 text-xs font-semibold text-white transition hover:bg-rose-700"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          Try Again
        </button>
      )}
    </div>
  );
}

export function ModalWrapper({
  open,
  onClose,
  title,
  maxWidth = "max-w-lg",
  children,
}) {
  if (!open) return null;
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className={`relative max-h-[90vh] w-full min-w-0 overflow-y-auto overflow-x-hidden rounded-3xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6 dark:border-slate-800 dark:bg-[#131c31] ${maxWidth}`}
        onClick={(e) => e.stopPropagation()}
      >
        {title && (
          <div className="mb-4 flex items-center justify-between gap-4">
            <h3 className="min-w-0 truncate font-display text-lg font-bold text-slate-900 dark:text-white">
              {title}
            </h3>
            <button
              type="button"
              onClick={onClose}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-slate-100 text-slate-600 transition hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              aria-label="Close modal"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        )}
        {children}
      </div>
    </div>
  );
}

export function CelebrationModal({
  open,
  title,
  subtitle,
  onClose,
}) {
  if (!open) return null;
  return (
    <ModalWrapper open={open} onClose={onClose} maxWidth="max-w-md">
      <div className="flex flex-col items-center py-4 text-center">
        <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-teal-600 text-white shadow-lg shadow-emerald-500/30">
          <Sparkles className="h-8 w-8" />
        </div>
        <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
          {title}
        </h3>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-300">{subtitle}</p>
        <button
          type="button"
          onClick={onClose}
          className="mt-6 w-full rounded-2xl bg-[#0E6B3B] py-3 font-semibold text-white transition hover:bg-[#0B552F]"
        >
          Keep Going
        </button>
      </div>
    </ModalWrapper>
  );
}
