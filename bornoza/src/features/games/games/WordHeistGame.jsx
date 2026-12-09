"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Delete, LockKeyhole, RotateCcw } from "lucide-react";

function buildScrambledLetters(question) {
  const raw = question?.promptData?.scrambled;
  if (Array.isArray(raw) && raw.length > 0) {
    return raw.map((ch, idx) => ({ id: `${idx}-${ch}`, char: String(ch).toUpperCase() }));
  }
  if (typeof raw === "string" && raw.trim()) {
    return raw
      .replace(/[^a-zA-Z]/g, "")
      .split("")
      .map((ch, idx) => ({ id: `${idx}-${ch}`, char: ch.toUpperCase() }));
  }
  return [];
}

export function WordHeistGame({ question, value, disabled, onChange, onTap }) {
  const letters = useMemo(() => buildScrambledLetters(question), [question]);
  const [usedIndices, setUsedIndices] = useState([]);

  const textValue = typeof value === "string" ? value : "";

  useEffect(() => {
    setUsedIndices([]);
  }, [question?.id]);

  const handleTileClick = (idx, char) => {
    if (disabled || usedIndices.includes(idx)) return;
    onTap?.();
    setUsedIndices((prev) => [...prev, idx]);
    onChange(`${textValue}${char.toLowerCase()}`);
  };

  const handleBackspace = () => {
    if (disabled || !textValue) return;
    onTap?.();
    setUsedIndices((prev) => prev.slice(0, -1));
    onChange(textValue.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    onTap?.();
    setUsedIndices([]);
    onChange("");
  };

  return (
    <div className="space-y-4">
      <div className="flex items-start gap-3 rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
        <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-600 text-white">
          <LockKeyhole className="h-5 w-5" />
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-300">
            Vault Clue
          </p>
          <p className="mt-1 text-base font-bold text-slate-900 dark:text-white">
            {question.question}
          </p>
          {question.promptData?.lengthHint && (
            <p className="mt-1 text-xs font-medium text-slate-500 dark:text-slate-400">
              Word length: {question.promptData.lengthHint} letters
            </p>
          )}
        </div>
      </div>

      {letters.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-bold uppercase tracking-wider text-slate-400">
            Tap Letter Tiles or Type Below
          </p>
          <div className="flex flex-wrap gap-2">
            {letters.map((item, idx) => {
              const isUsed = usedIndices.includes(idx);
              return (
                <button
                  key={item.id}
                  type="button"
                  disabled={disabled || isUsed}
                  onClick={() => handleTileClick(idx, item.char)}
                  aria-label={`Letter ${item.char}`}
                  className={`flex h-12 min-w-[48px] items-center justify-center rounded-xl border-2 px-3 font-display text-lg font-extrabold transition ${
                    isUsed
                      ? "border-slate-200 bg-slate-100 text-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600"
                      : "border-emerald-300 bg-white text-slate-900 shadow-xs hover:-translate-y-0.5 hover:border-emerald-500 dark:border-emerald-700 dark:bg-[#0F172A] dark:text-white"
                  }`}
                >
                  {item.char}
                </button>
              );
            })}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-2 sm:flex-row">
        <input
          type="text"
          value={textValue}
          disabled={disabled}
          onChange={(e) => {
            onChange(e.target.value);
            if (!e.target.value) setUsedIndices([]);
          }}
          placeholder="Type the unscrambled word..."
          aria-label="Unscrambled word answer"
          autoComplete="off"
          autoCapitalize="none"
          className="h-12 flex-1 rounded-2xl border-2 border-slate-200 bg-white px-4 font-display text-base font-bold tracking-wide text-slate-900 outline-none focus:border-[#0E6B3B] disabled:opacity-60 dark:border-slate-700 dark:bg-[#0B1120] dark:text-white"
        />
        <div className="flex gap-2">
          <button
            type="button"
            disabled={disabled || !textValue}
            onClick={handleBackspace}
            aria-label="Backspace"
            className="inline-flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Delete className="h-4 w-4" />
            Undo
          </button>
          <button
            type="button"
            disabled={disabled || !textValue}
            onClick={handleClear}
            aria-label="Clear answer"
            className="inline-flex h-12 min-w-[48px] items-center justify-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
