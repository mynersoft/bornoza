"use client";

import React from "react";
import { CheckCircle2, Circle, MessageCircleQuestion } from "lucide-react";

export function AwkwardMomentsGame({ question, value, disabled, onChange, onTap }) {
  const options = Array.isArray(question?.options) ? question.options : [];
  const selectedId = typeof value === "string" ? value : "";

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-rose-200/80 bg-rose-50/70 p-4 dark:border-rose-900/50 dark:bg-rose-950/30">
        <div className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-wider text-rose-700 dark:text-rose-300">
          <MessageCircleQuestion className="h-4 w-4" />
          Real-Life Situation
        </div>
        {question.promptData?.setting && (
          <p className="mt-1 text-xs font-semibold text-slate-500 dark:text-slate-400">
            Setting: {question.promptData.setting}
          </p>
        )}
        <p className="mt-1.5 text-base font-bold leading-snug text-slate-900 dark:text-white">
          {question.question}
        </p>
      </div>

      <div className="space-y-2.5" role="radiogroup" aria-label="Choose the most natural reply">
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
                  ? "border-[#0E6B3B] bg-emerald-50/80 text-slate-900 shadow-xs dark:border-emerald-400 dark:bg-emerald-950/40 dark:text-white"
                  : "border-slate-200 bg-white text-slate-800 hover:border-slate-300 dark:border-slate-700 dark:bg-[#0F172A] dark:text-slate-100"
              }`}
            >
              {isSelected ? (
                <CheckCircle2 className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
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
