"use client";

import React, { useMemo } from "react";
import { BookOpenCheck, CheckCircle2, Circle, Feather } from "lucide-react";

function checkWordPresent(line, reqWord) {
  const words = (String(line || "").toLowerCase().match(/[a-z']+/g) || []);
  const r = String(reqWord || "").toLowerCase().replace(/[^a-z']/g, "");
  if (!r) return false;
  return words.some((t) => {
    if (t === r) return true;
    if (t === `${r}s` || t === `${r}es` || t === `${r}ed` || t === `${r}d` || t === `${r}ing`) return true;
    if (r.endsWith("e") && (t === `${r.slice(0, -1)}ing` || t === `${r.slice(0, -1)}ed`)) return true;
    if (r.endsWith("y") && (t === `${r.slice(0, -1)}ies` || t === `${r.slice(0, -1)}ied`)) return true;
    return false;
  });
}

export function StoryRelayGame({
  question,
  value,
  secondaryValue,
  disabled,
  onChange,
  onSecondaryChange,
  onTap,
}) {
  const requiredWords = useMemo(
    () =>
      Array.isArray(question?.promptData?.requiredWords)
        ? question.promptData.requiredWords
        : [],
    [question]
  );
  const options = Array.isArray(question?.options) ? question.options : [];
  const lineText = typeof value === "string" ? value : "";
  const selectedContinuation = typeof secondaryValue === "string" ? secondaryValue : "";

  const liveStats = useMemo(() => {
    const trimmed = lineText.trim();
    const tokens = trimmed.toLowerCase().match(/[a-z']+/g) || [];
    const wordCount = tokens.length;
    const minWords = Number(question?.promptData?.minWords) || 5;
    const minRequired = Math.min(
      requiredWords.length,
      Number(question?.promptData?.minRequiredUsed) || Math.min(3, requiredWords.length)
    );
    const matched = requiredWords.filter((w) => checkWordPresent(trimmed, w));
    const hasPunctuation = /[.!?]$/.test(trimmed);
    const hasRepeat = /\b([a-z]+)\s+\1\b/i.test(trimmed);

    return {
      wordCount,
      minWords,
      minRequired,
      matched,
      hasPunctuation,
      hasRepeat,
    };
  }, [lineText, requiredWords, question?.promptData]);

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-cyan-200/80 bg-cyan-50/75 p-4 dark:border-cyan-900/50 dark:bg-cyan-950/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
            <Feather className="h-4 w-4" />
            Story Relay • Step 1 &amp; 2
          </span>
          <span className="rounded-full bg-cyan-600/15 px-2.5 py-0.5 text-[11px] font-bold text-cyan-800 dark:text-cyan-200">
            Rule-Based Check
          </span>
        </div>

        <p className="mt-2 text-base font-bold leading-snug text-slate-900 dark:text-white">
          {question.question}
        </p>

        {/* 5-Word Prompt Chips */}
        {requiredWords.length > 0 && (
          <div className="mt-3">
            <p className="mb-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              5-Word Prompt (use at least {liveStats.minRequired})
            </p>
            <div className="flex flex-wrap gap-1.5">
              {requiredWords.map((word) => {
                const used = liveStats.matched.includes(word);
                return (
                  <span
                    key={word}
                    className={`inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-extrabold transition ${
                      used
                        ? "bg-emerald-600 text-white"
                        : "bg-white text-slate-700 ring-1 ring-slate-200 dark:bg-slate-900 dark:text-slate-200 dark:ring-slate-700"
                    }`}
                  >
                    {used && <CheckCircle2 className="h-3 w-3" />}
                    {word}
                  </span>
                );
              })}
            </div>
          </div>
        )}
      </div>

      {/* Step 1: Write One Line */}
      <div>
        <label className="mb-1.5 block text-xs font-bold text-slate-700 dark:text-slate-200">
          1. Write your story line ({liveStats.wordCount} words • min {liveStats.minWords})
        </label>
        <textarea
          rows={3}
          disabled={disabled}
          value={lineText}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Write one creative sentence using the prompt words and ending with ., !, or ?..."
          className="w-full rounded-2xl border-2 border-slate-200 bg-white p-3.5 text-sm font-medium text-slate-900 outline-none focus:border-cyan-600 disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
        />

        {/* Transparent Rule-Based Live Checklist */}
        <div className="mt-2 flex flex-wrap gap-2 text-[11px] font-bold">
          <span
            className={`rounded-lg px-2 py-1 ${
              liveStats.wordCount >= liveStats.minWords
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            Words: {liveStats.wordCount}/{liveStats.minWords}+
          </span>
          <span
            className={`rounded-lg px-2 py-1 ${
              liveStats.matched.length >= liveStats.minRequired
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            Prompt Words: {liveStats.matched.length}/{liveStats.minRequired}+
          </span>
          <span
            className={`rounded-lg px-2 py-1 ${
              liveStats.hasPunctuation
                ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                : "bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400"
            }`}
          >
            Punctuation (.!?)
          </span>
          {liveStats.hasRepeat && (
            <span className="rounded-lg bg-rose-100 px-2 py-1 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
              Repeated word detected
            </span>
          )}
        </div>
      </div>

      {/* Step 2: Choose 1 of 3 Continuations */}
      <div className="space-y-2">
        <p className="flex items-center gap-1.5 text-xs font-bold text-slate-700 dark:text-slate-200">
          <BookOpenCheck className="h-4 w-4 text-cyan-600 dark:text-cyan-400" />
          2. Choose the best story continuation
        </p>
        <div className="space-y-2" role="radiogroup" aria-label="Choose story continuation">
          {options.map((opt, idx) => {
            const isSelected = selectedContinuation === opt.id;
            return (
              <button
                key={opt.id || idx}
                type="button"
                role="radio"
                aria-checked={isSelected}
                disabled={disabled}
                onClick={() => {
                  onTap?.();
                  onSecondaryChange?.(opt.id);
                }}
                className={`flex min-h-[50px] w-full items-center gap-3 rounded-2xl border-2 px-4 py-2.5 text-left transition ${
                  isSelected
                    ? "border-cyan-600 bg-cyan-50/85 text-slate-900 dark:border-cyan-400 dark:bg-cyan-950/40 dark:text-white"
                    : "border-slate-200 bg-white text-slate-800 hover:border-cyan-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
                }`}
              >
                {isSelected ? (
                  <CheckCircle2 className="h-5 w-5 shrink-0 text-cyan-600 dark:text-cyan-400" />
                ) : (
                  <Circle className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
                )}
                <span className="flex-1 text-sm font-semibold">{opt.text}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
