"use client";

import React, { useMemo } from "react";
import { FileSearch, Pencil, X } from "lucide-react";

function tokenizeReport(question) {
  const explicitTokens = question?.promptData?.tokens;
  if (Array.isArray(explicitTokens) && explicitTokens.length > 0) {
    return explicitTokens.map((t, idx) => ({
      idx,
      raw: String(t),
      clean: String(t).replace(/^[("']+|[.,!?;:")']+$/g, ""),
    }));
  }
  return String(question?.question || "")
    .split(/\s+/)
    .filter(Boolean)
    .map((t, idx) => ({
      idx,
      raw: t,
      clean: t.replace(/^[("']+|[.,!?;:")']+$/g, ""),
    }));
}

export function CaseFilesGame({ question, value, disabled, onChange, onTap }) {
  const tokens = useMemo(() => tokenizeReport(question), [question]);
  const expectedCount = Number(question?.promptData?.errorCount) || 2;
  const fixes = Array.isArray(value) ? value : [];

  const isSelectedToken = (cleanWord, idx) =>
    fixes.some((f) => f.tokenIdx === idx || f.wrong.toLowerCase() === cleanWord.toLowerCase());

  const toggleWord = (token) => {
    if (disabled || !token.clean) return;
    onTap?.();
    const existsIdx = fixes.findIndex(
      (f) => f.tokenIdx === token.idx || f.wrong.toLowerCase() === token.clean.toLowerCase()
    );
    if (existsIdx >= 0) {
      onChange(fixes.filter((_, i) => i !== existsIdx));
      return;
    }
    onChange([
      ...fixes,
      {
        tokenIdx: token.idx,
        wrong: token.clean,
        correction: "",
      },
    ]);
  };

  const updateCorrection = (idx, nextCorrection) => {
    if (disabled) return;
    onChange(
      fixes.map((item, i) => (i === idx ? { ...item, correction: nextCorrection } : item))
    );
  };

  const removeFix = (idx) => {
    if (disabled) return;
    onTap?.();
    onChange(fixes.filter((_, i) => i !== idx));
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-indigo-200/80 bg-indigo-50/70 p-4 dark:border-indigo-900/50 dark:bg-indigo-950/30">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-700 dark:text-indigo-300">
            <FileSearch className="h-4 w-4" />
            Police Grammar Report
          </span>
          <span className="rounded-full bg-indigo-600/10 px-2.5 py-0.5 text-[11px] font-bold text-indigo-700 dark:bg-indigo-400/20 dark:text-indigo-200">
            Tap {expectedCount} wrong words
          </span>
        </div>

        <div className="mt-3 flex flex-wrap gap-1.5 leading-relaxed">
          {tokens.map((token) => {
            const active = isSelectedToken(token.clean, token.idx);
            return (
              <button
                key={`${token.idx}-${token.raw}`}
                type="button"
                disabled={disabled}
                onClick={() => toggleWord(token)}
                aria-pressed={active}
                className={`min-h-[40px] rounded-xl px-2.5 py-1 text-left font-medium transition ${
                  active
                    ? "bg-amber-400/35 text-amber-950 ring-2 ring-amber-500 dark:bg-amber-500/30 dark:text-amber-100"
                    : "bg-white/80 text-slate-900 hover:bg-indigo-100/80 dark:bg-[#0F172A] dark:text-slate-100 dark:hover:bg-indigo-900/40"
                }`}
              >
                {token.raw}
              </button>
            );
          })}
        </div>
      </div>

      {fixes.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-300 px-4 py-3 text-center text-xs font-medium text-slate-500 dark:border-slate-700 dark:text-slate-400">
          Tap any incorrect word in the crime report above, then write its correction below.
        </p>
      ) : (
        <div className="space-y-2.5">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            Your Corrections ({fixes.length})
          </p>
          {fixes.map((fix, idx) => (
            <div
              key={`${fix.tokenIdx}-${fix.wrong}`}
              className="flex flex-col gap-2 rounded-2xl border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-[#0F172A] sm:flex-row sm:items-center"
            >
              <div className="flex items-center gap-2">
                <span className="rounded-lg bg-rose-100 px-2.5 py-1 text-xs font-extrabold text-rose-700 line-through dark:bg-rose-950/60 dark:text-rose-300">
                  {fix.wrong}
                </span>
                <Pencil className="h-3.5 w-3.5 text-slate-400" />
              </div>
              <input
                type="text"
                disabled={disabled}
                value={fix.correction}
                onChange={(e) => updateCorrection(idx, e.target.value)}
                placeholder={`Replace "${fix.wrong}" with...`}
                aria-label={`Correction for ${fix.wrong}`}
                autoCapitalize="none"
                className="h-11 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 text-sm font-semibold text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
              />
              <button
                type="button"
                disabled={disabled}
                onClick={() => removeFix(idx)}
                aria-label={`Remove ${fix.wrong}`}
                className="inline-flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-slate-400 hover:bg-slate-100 hover:text-rose-600 dark:hover:bg-slate-800"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
