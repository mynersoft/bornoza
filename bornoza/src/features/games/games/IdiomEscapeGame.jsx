"use client";

import React from "react";
import { CheckCircle2, Circle, DoorOpen, KeyRound } from "lucide-react";

export function IdiomEscapeGame({ question, value, disabled, onChange, onTap }) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const selectedId = typeof value === "string" ? value : "";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-amber-200/80 bg-amber-50/75 p-4 dark:border-amber-900/50 dark:bg-amber-950/30">
        <div className="flex items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-amber-800 dark:text-amber-300">
            <KeyRound className="h-4 w-4" />
            Escape Room Clue
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:text-amber-200">
            <DoorOpen className="h-3.5 w-3.5" />
            Unlock the Door
          </span>
        </div>

        {question.promptData?.roomClue && (
          <p className="mt-1.5 text-xs font-medium italic text-slate-600 dark:text-slate-300">
            {question.promptData.roomClue}
          </p>
        )}

        <p className="mt-2 text-base font-bold leading-snug text-slate-900 dark:text-white">
          {question.question}
        </p>
      </div>

      <div className="space-y-2.5" role="radiogroup" aria-label="Choose the idiom meaning">
        {options.map((opt, idx) => {
          const isSelected = selectedId === opt.id;
          return (
            <button
              key={opt.id || idx}
              type="button"
              role="radio"
              aria-checked={isSelected}
              disabled={disabled}
              onClick={() => {
                onTap?.();
                onChange(opt.id);
              }}
              className={`flex min-h-[54px] w-full items-center gap-3 rounded-2xl border-2 px-4 py-3 text-left transition ${
                isSelected
                  ? "border-amber-500 bg-amber-50/90 text-slate-900 shadow-xs dark:border-amber-400 dark:bg-amber-950/40 dark:text-white"
                  : "border-slate-200 bg-white text-slate-800 hover:border-amber-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
              }`}
            >
              {isSelected ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
              ) : (
                <Circle className="h-5 w-5 shrink-0 text-slate-300 dark:text-slate-600" />
              )}
              <span className="flex-1 text-sm font-semibold leading-snug">{opt.text}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
