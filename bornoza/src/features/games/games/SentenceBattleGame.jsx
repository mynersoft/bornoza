"use client";

import React, { useEffect, useMemo, useState } from "react";
import { Bot, Delete, RotateCcw, Sparkles, Swords } from "lucide-react";

function extractTiles(question) {
  const tiles = question?.promptData?.tiles;
  if (Array.isArray(tiles) && tiles.length > 0) {
    return tiles.map((word, idx) => ({ id: `${idx}-${word}`, word: String(word) }));
  }
  return [];
}

export function SentenceBattleGame({ question, value, disabled, onChange, onTap }) {
  const tiles = useMemo(() => extractTiles(question), [question]);
  const [pickedIndices, setPickedIndices] = useState([]);

  useEffect(() => {
    setPickedIndices([]);
  }, [question?.id]);

  const sentencePreview = pickedIndices.map((idx) => tiles[idx]?.word).filter(Boolean).join(" ");
  const currentText = typeof value === "string" ? value : sentencePreview;

  const syncFromIndices = (nextIndices) => {
    setPickedIndices(nextIndices);
    const built = nextIndices.map((idx) => tiles[idx]?.word).filter(Boolean).join(" ");
    onChange(built);
  };

  const handleAddTile = (idx) => {
    if (disabled || pickedIndices.includes(idx)) return;
    onTap?.();
    syncFromIndices([...pickedIndices, idx]);
  };

  const handleRemovePickedAt = (pos) => {
    if (disabled) return;
    onTap?.();
    syncFromIndices(pickedIndices.filter((_, i) => i !== pos));
  };

  const handleBackspace = () => {
    if (disabled || pickedIndices.length === 0) return;
    onTap?.();
    syncFromIndices(pickedIndices.slice(0, -1));
  };

  const handleClear = () => {
    if (disabled) return;
    onTap?.();
    syncFromIndices([]);
  };

  return (
    <div className="space-y-4">
      <div className="rounded-2xl border border-violet-200/80 bg-violet-50/75 p-4 dark:border-violet-900/50 dark:bg-violet-950/30">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-violet-800 dark:text-violet-300">
            <Swords className="h-4 w-4" />
            Sentence Builder Battle
          </span>
          <span className="inline-flex items-center gap-1 rounded-full bg-violet-600/15 px-2.5 py-0.5 text-[11px] font-bold text-violet-800 dark:text-violet-200">
            <Bot className="h-3.5 w-3.5" />
            {question.promptData?.rivalName || "Bot TurboGrammar"} is ready
          </span>
        </div>

        <p className="mt-2 text-base font-bold leading-snug text-slate-900 dark:text-white">
          {question.question}
        </p>

        <p className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          <Sparkles className="h-3.5 w-3.5" />
          Tip: Funny, grammatically valid sentences earn +50 bonus XP!
        </p>
      </div>

      {/* Assembled Sentence Drop Area */}
      <div className="min-h-[76px] rounded-2xl border-2 border-dashed border-violet-300 bg-slate-50/70 p-3.5 dark:border-violet-800 dark:bg-[#0B1120]">
        {pickedIndices.length === 0 ? (
          <p className="py-2 text-center text-xs font-medium text-slate-400">
            Tap word tiles below in order to build your winning sentence...
          </p>
        ) : (
          <div className="flex flex-wrap gap-2">
            {pickedIndices.map((tileIdx, pos) => (
              <button
                key={`${tileIdx}-${pos}`}
                type="button"
                disabled={disabled}
                onClick={() => handleRemovePickedAt(pos)}
                aria-label={`Remove word ${tiles[tileIdx]?.word}`}
                className="min-h-[40px] rounded-xl bg-violet-600 px-3 py-1.5 text-sm font-bold text-white shadow-xs transition hover:bg-rose-600 disabled:opacity-70"
              >
                {tiles[tileIdx]?.word}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Available Word Tiles */}
      {tiles.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {tiles.map((tile, idx) => {
            const used = pickedIndices.includes(idx);
            return (
              <button
                key={tile.id}
                type="button"
                disabled={disabled || used}
                onClick={() => handleAddTile(idx)}
                className={`min-h-[44px] rounded-xl border-2 px-3.5 py-2 text-sm font-bold transition ${
                  used
                    ? "border-slate-200 bg-slate-100 text-slate-300 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-600"
                    : "border-violet-300 bg-white text-slate-900 shadow-xs hover:-translate-y-0.5 hover:border-violet-500 dark:border-violet-700 dark:bg-[#0F172A] dark:text-white"
                }`}
              >
                {tile.word}
              </button>
            );
          })}
        </div>
      )}

      {/* Optional Direct Sentence Preview / Quick Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs font-medium text-slate-500 dark:text-slate-400">
          Current: <span className="font-bold text-slate-800 dark:text-slate-200">{currentText || "—"}</span>
        </p>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={disabled || pickedIndices.length === 0}
            onClick={handleBackspace}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Delete className="h-4 w-4" />
            Undo
          </button>
          <button
            type="button"
            disabled={disabled || pickedIndices.length === 0}
            onClick={handleClear}
            className="inline-flex min-h-[44px] items-center gap-1 rounded-xl border border-slate-200 bg-white px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-4 w-4" />
            Clear
          </button>
        </div>
      </div>
    </div>
  );
}
