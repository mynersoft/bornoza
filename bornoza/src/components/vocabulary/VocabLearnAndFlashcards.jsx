"use client";

import React, { useEffect, useState } from "react";
import Image from "next/image";
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  CloudUpload,
  FlipHorizontal2,
  Volume2,
} from "lucide-react";
import { formatSyncTimeLabel } from "@/lib/dailySyncUtils";
import { speakText } from "@/lib/speech";
import {
  isVocabWordFavorite,
  isVocabWordMasteredOrKnown,
  VocabEmptyState,
  VocabErrorState,
  VocabFeedbackBanner,
  VocabLoadingSkeleton,
  VocabTopBar,
} from "./VocabUi";

const DECK_CEFR_OPTIONS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];

function flattenDeckCategories(categories = []) {
  const out = [];
  for (const cat of categories) {
    out.push(cat);
    for (const sub of cat.subcategories || []) {
      out.push({ ...sub, name: `${cat.name} · ${sub.name}` });
    }
  }
  return out;
}

export function VocabWordDetailDeckView({
  deck,
  currentIndex,
  autoPronounce,
  readOnlyMode = false,
  activeLevel = "A1",
  categories = [],
  activeCategoryId = "",
  onSelectTempLevel,
  onSelectCategory,
  loading,
  error,
  busy,
  banner,
  syncStatus,
  onDismissBanner,
  onBack,
  onRetry,
  onMove,
  onToggleBookmark,
  onKnowWord,
}) {
  const currentWord = deck[currentIndex] || null;
  const flatCategories = React.useMemo(() => flattenDeckCategories(categories), [categories]);

  useEffect(() => {
    if (currentWord?.word && autoPronounce) {
      speakText(currentWord.word);
    }
  }, [currentWord?.id, autoPronounce]);

  const isKnown = currentWord ? isVocabWordMasteredOrKnown(currentWord) : false;
  const isFav = currentWord ? isVocabWordFavorite(currentWord) : false;
  const isLastWord = currentIndex >= deck.length - 1;
  const deckSubtitle =
    deck.length > 0
      ? readOnlyMode
        ? `Word ${currentIndex + 1} of ${deck.length} · Read-only`
        : `Word ${currentIndex + 1} of ${deck.length}`
      : null;

  return (
    <div className="space-y-3.5">
      <VocabTopBar
        title="Learn Word"
        subtitle={deckSubtitle}
        onBack={onBack}
        actions={
          currentWord ? (
            <button
              type="button"
              onClick={() => onToggleBookmark(currentWord)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#D97706] transition hover:bg-[#FEF3C7]/70 dark:text-[#F3B44B] dark:hover:bg-[#3E2B0D]/60"
              aria-label="Bookmark word"
            >
              <Bookmark className={`h-5 w-5 ${isFav ? "fill-current" : ""}`} />
            </button>
          ) : null
        }
      />

      {onSelectTempLevel && (
        <div
          className={`grid gap-2.5 ${
            flatCategories.length > 0 && onSelectCategory ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <select
            value={activeLevel}
            onChange={(e) => onSelectTempLevel(e.target.value)}
            aria-label="Temporary vocabulary CEFR level"
            className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
          >
            {DECK_CEFR_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Level: {lvl}
              </option>
            ))}
          </select>

          {flatCategories.length > 0 && onSelectCategory && (
            <select
              value={activeCategoryId}
              onChange={(e) => onSelectCategory(e.target.value)}
              aria-label="Filter learn words by category"
              className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
            >
              <option value="">All Categories</option>
              {flatCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {readOnlyMode && (
        <p className="text-[11px] font-medium text-[#6B7280] dark:text-[#A7BDB0]">
          Reading by selected level/category — clicking Next will not mark words as known.
        </p>
      )}

      {banner && (
        <VocabFeedbackBanner
          message={banner.text}
          isError={banner.tone === "error"}
          onDismiss={onDismissBanner}
        />
      )}

      {deck.length === 0 && loading ? (
        <VocabLoadingSkeleton lines={4} />
      ) : deck.length === 0 && error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : !currentWord ? (
        <VocabEmptyState
          title="No words available"
          subtitle="All words are learned or none are published yet."
          actionLabel="Back to Dashboard"
          onAction={onBack}
        />
      ) : (
        <div className="space-y-3.5">
          {currentWord.imageUrl && (
            <div className="relative h-[170px] w-full overflow-hidden rounded-[18px]">
              <Image
                src={currentWord.imageUrl}
                alt={currentWord.word}
                fill
                unoptimized
                sizes="(max-width: 640px) 100vw, 560px"
                className="object-cover"
              />
            </div>
          )}

          <div className="rounded-[22px] border border-[#E5E7EB] bg-white p-5 sm:p-6 dark:border-[#263B2E] dark:bg-[#15221A]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-[8px] bg-[#D1FAE5] px-2 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                  {currentWord.level}
                </span>
                <span className="rounded-[8px] bg-[#FEF3C7] px-2 py-1 text-xs font-medium text-[#D97706] dark:bg-[#3E2B0D] dark:text-[#F3B44B]">
                  {currentWord.partOfSpeech}
                </span>
                {isKnown && (
                  <span className="rounded-[8px] bg-[#0E6B3B] px-2 py-1 text-xs font-bold text-white dark:bg-[#52B788] dark:text-[#072214]">
                    Known ✓
                  </span>
                )}
              </div>
              {currentWord.categoryName && (
                <span className="text-xs font-medium text-[#6B7280] dark:text-[#A7BDB0]">
                  {currentWord.categoryName}
                </span>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <div className="min-w-0 flex-1">
                <h2 className="break-words font-display text-3xl font-bold text-[#111827] sm:text-4xl dark:text-[#F0F7F2]">
                  {currentWord.word}
                </h2>
                {currentWord.pronunciation && (
                  <p className="mt-0.5 text-base text-[#6B7280] dark:text-[#A7BDB0]">
                    {currentWord.pronunciation}
                  </p>
                )}
              </div>
              <button
                type="button"
                onClick={() => speakText(currentWord.word)}
                className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[14px] bg-[#D1FAE5] text-[#0E6B3B] transition hover:brightness-95 dark:bg-[#163D28] dark:text-[#52B788]"
                aria-label="Listen pronunciation"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 rounded-[14px] bg-[#D1FAE5]/70 p-4 dark:bg-[#163D28]/75">
              <p className="font-display text-xl font-bold text-[#0E6B3B] sm:text-2xl dark:text-[#52B788]">
                {currentWord.meaning}
              </p>
            </div>
          </div>

          {(currentWord.examples || []).some((ex) => ex?.en || ex?.bn) && (
            <div className="rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
              <h3 className="font-display text-base font-bold text-[#111827] dark:text-[#F0F7F2]">
                Examples
              </h3>
              <div className="mt-3 space-y-3">
                {currentWord.examples
                  .filter((ex) => ex?.en || ex?.bn)
                  .map((ex, i) => (
                    <div key={i} className="flex items-center justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        {ex.en && (
                          <p className="text-base font-medium text-[#111827] dark:text-[#F0F7F2]">
                            {ex.en}
                          </p>
                        )}
                        {ex.bn && (
                          <p className="mt-0.5 text-sm text-[#6B7280] dark:text-[#A7BDB0]">{ex.bn}</p>
                        )}
                      </div>
                      {ex.en && (
                        <button
                          type="button"
                          onClick={() => speakText(ex.en)}
                          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-[#0E6B3B] transition hover:bg-[#D1FAE5]/60 dark:text-[#52B788] dark:hover:bg-[#163D28]/60"
                          aria-label="Listen example"
                        >
                          <Volume2 className="h-5 w-5" />
                        </button>
                      )}
                    </div>
                  ))}
              </div>
            </div>
          )}

          {(currentWord.synonyms.length > 0 || currentWord.antonyms.length > 0) && (
            <div className="space-y-2.5 rounded-[20px] border border-[#E5E7EB] bg-white p-[18px] dark:border-[#263B2E] dark:bg-[#15221A]">
              {currentWord.synonyms.length > 0 && (
                <div>
                  <p className="text-sm font-bold text-[#0E6B3B] dark:text-[#52B788]">Synonyms</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {currentWord.synonyms.map((s) => (
                      <span
                        key={s}
                        className="rounded-[10px] bg-[#D1FAE5] px-2.5 py-1 text-sm text-[#111827] dark:bg-[#163D28] dark:text-[#F0F7F2]"
                      >
                        {s}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {currentWord.antonyms.length > 0 && (
                <div>
                  <p className="text-sm font-bold text-[#D97706] dark:text-[#F3B44B]">Antonyms</p>
                  <div className="mt-2 flex flex-wrap gap-2">
                    {currentWord.antonyms.map((a) => (
                      <span
                        key={a}
                        className="rounded-[10px] bg-[#FEF3C7] px-2.5 py-1 text-sm text-[#111827] dark:bg-[#3E2B0D] dark:text-[#F0F7F2]"
                      >
                        {a}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )}

          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={() => onMove(-1)}
              disabled={currentIndex <= 0}
              className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] border border-[#E5E7EB] bg-white text-sm font-semibold text-[#111827] transition hover:bg-slate-50 disabled:opacity-40 dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
            >
              <ArrowLeft className="h-4 w-4" />
              Previous
            </button>
            {readOnlyMode ? (
              <button
                type="button"
                onClick={() => (isLastWord ? onBack() : onMove(1))}
                className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#0E6B3B] text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
              >
                <span>{isLastWord ? "Done" : "Next"}</span>
                {isLastWord ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => onKnowWord(currentWord.id, true)}
                className="inline-flex h-[52px] flex-1 items-center justify-center gap-1.5 rounded-[14px] bg-[#0E6B3B] text-sm font-semibold text-white transition hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
              >
                <span>{isLastWord ? "Finish" : "Next"}</span>
                {isLastWord ? <Check className="h-4 w-4" /> : <ArrowRight className="h-4 w-4" />}
              </button>
            )}
          </div>

          {syncStatus && syncStatus.pendingCount > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#FDE68A] bg-[#FEF3C7]/45 px-3.5 py-2 text-xs text-[#92400E] dark:border-[#5C4115] dark:bg-[#3E2B0D]/40 dark:text-[#F3B44B]">
              <span>
                {syncStatus.pendingCount} cached ·{" "}
                {syncStatus.mode === "scheduled"
                  ? `Auto-sync ${formatSyncTimeLabel(syncStatus.syncTime)}`
                  : syncStatus.mode === "manual"
                  ? "Manual backup"
                  : "Syncing..."}
              </span>
              <button
                type="button"
                disabled={syncStatus.syncing}
                onClick={syncStatus.onSyncNow}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0E6B3B] px-2.5 py-1 font-bold text-white disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {syncStatus.syncing ? "Syncing..." : "Sync Now"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export function VocabFlashcardsView({
  deck,
  currentIndex,
  activeLevel = "A1",
  categories = [],
  activeCategoryId = "",
  onSelectTempLevel,
  onSelectCategory,
  loading,
  error,
  busy,
  banner,
  syncStatus,
  onDismissBanner,
  onBack,
  onRetry,
  onMove,
  onKnowWord,
  onToggleBookmark,
}) {
  const word = deck[currentIndex] || null;
  const [flipped, setFlipped] = useState(false);
  const flatCategories = React.useMemo(() => flattenDeckCategories(categories), [categories]);

  useEffect(() => {
    setFlipped(false);
  }, [word?.id]);

  const isFlashcardKnown = word ? isVocabWordMasteredOrKnown(word) : false;
  const isFlashcardFav = word ? isVocabWordFavorite(word) : false;

  return (
    <div className="space-y-4">
      <VocabTopBar
        title="Flashcards"
        subtitle={deck.length > 0 ? `${currentIndex + 1} / ${deck.length} · Tap card to flip` : null}
        onBack={onBack}
        actions={
          word && onToggleBookmark ? (
            <button
              type="button"
              onClick={() => onToggleBookmark(word)}
              className="flex h-11 w-11 items-center justify-center rounded-2xl text-[#D97706] transition hover:bg-[#FEF3C7]/70 dark:text-[#F3B44B] dark:hover:bg-[#3E2B0D]/60"
              aria-label={isFlashcardFav ? "Remove bookmark" : "Bookmark word"}
            >
              <Bookmark className={`h-5 w-5 ${isFlashcardFav ? "fill-current" : ""}`} />
            </button>
          ) : null
        }
      />

      {onSelectTempLevel && (
        <div
          className={`grid gap-2.5 ${
            flatCategories.length > 0 && onSelectCategory ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <select
            value={activeLevel}
            onChange={(e) => onSelectTempLevel(e.target.value)}
            aria-label="Temporary flashcards CEFR level"
            className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
          >
            {DECK_CEFR_OPTIONS.map((lvl) => (
              <option key={lvl} value={lvl}>
                Level: {lvl}
              </option>
            ))}
          </select>

          {flatCategories.length > 0 && onSelectCategory && (
            <select
              value={activeCategoryId}
              onChange={(e) => onSelectCategory(e.target.value)}
              aria-label="Filter flashcards by category"
              className="min-h-[44px] w-full rounded-2xl border border-[#E5E7EB] bg-white px-3.5 py-2.5 text-xs font-bold text-[#111827] outline-none focus:border-[#0E6B3B] dark:border-[#263B2E] dark:bg-[#15221A] dark:text-[#F0F7F2]"
            >
              <option value="">All Categories</option>
              {flatCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          )}
        </div>
      )}

      {banner && (
        <VocabFeedbackBanner
          message={banner.text}
          isError={banner.tone === "error"}
          onDismiss={onDismissBanner}
        />
      )}

      {deck.length === 0 && loading ? (
        <VocabLoadingSkeleton lines={3} />
      ) : deck.length === 0 && error ? (
        <VocabErrorState message={error} onRetry={onRetry} />
      ) : !word ? (
        <VocabEmptyState
          title="No flashcards ready"
          subtitle="Load today's daily words first to practice flashcards."
          actionLabel="Reload Daily Words"
          onAction={onRetry}
        />
      ) : (
        <div className="space-y-4">
          <div style={{ perspective: "1200px" }}>
            <div
              role="button"
              tabIndex={0}
              onClick={() => setFlipped((f) => !f)}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  setFlipped((f) => !f);
                }
              }}
              className="relative min-h-[340px] w-full cursor-pointer transition-transform duration-500"
              style={{
                transformStyle: "preserve-3d",
                transform: flipped ? "rotateY(180deg)" : "rotateY(0deg)",
              }}
            >
              <div
                className="flex min-h-[340px] flex-col items-center justify-center rounded-[26px] border-[1.5px] border-[#E5E7EB] bg-white p-6 text-center dark:border-[#263B2E] dark:bg-[#15221A]"
                style={{ backfaceVisibility: "hidden" }}
              >
                <span className="rounded-[10px] bg-[#D1FAE5] px-2.5 py-1 text-xs font-medium text-[#0E6B3B] dark:bg-[#163D28] dark:text-[#52B788]">
                  {word.level} · {word.partOfSpeech}
                </span>

                <h2 className="mt-4 font-display text-4xl font-bold text-[#111827] dark:text-[#F0F7F2]">
                  {word.word}
                </h2>

                {word.pronunciation && (
                  <p className="mt-1.5 text-base text-[#6B7280] dark:text-[#A7BDB0]">
                    {word.pronunciation}
                  </p>
                )}

                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    speakText(word.word);
                  }}
                  className="mt-5 inline-flex min-h-[48px] items-center gap-2 rounded-[14px] border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#0E6B3B] transition hover:bg-[#D1FAE5]/40 dark:border-[#263B2E] dark:text-[#52B788]"
                >
                  <Volume2 className="h-4 w-4" />
                  Listen Pronunciation
                </button>

                <div className="mt-5 flex items-center gap-1.5 text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                  <FlipHorizontal2 className="h-4 w-4" />
                  <span>Tap card to flip for Bengali meaning</span>
                </div>
              </div>

              <div
                className="absolute inset-0 flex min-h-[340px] flex-col gap-3 overflow-y-auto rounded-[26px] border-[1.5px] border-[#0E6B3B] bg-white p-6 dark:border-[#52B788] dark:bg-[#15221A]"
                style={{
                  backfaceVisibility: "hidden",
                  transform: "rotateY(180deg)",
                }}
              >
                <div>
                  <p className="font-display text-xl font-bold text-[#111827] dark:text-[#F0F7F2]">
                    {word.word}
                  </p>
                  <p className="mt-1 font-display text-2xl font-bold text-[#0E6B3B] dark:text-[#52B788]">
                    {word.meaning}
                  </p>
                </div>

                {(word.examples || []).some((ex) => ex?.en || ex?.bn) && (
                  <div className="space-y-2">
                    <p className="text-xs font-bold text-[#D97706] dark:text-[#F3B44B]">Examples</p>
                    {word.examples
                      .filter((ex) => ex?.en || ex?.bn)
                      .map((ex, i) => (
                        <div
                          key={i}
                          className="rounded-[12px] bg-[#F8FAF9] p-3 dark:bg-[#0D1510]"
                        >
                          {ex.en && (
                            <p className="text-sm font-medium text-[#111827] dark:text-[#F0F7F2]">
                              {ex.en}
                            </p>
                          )}
                          {ex.bn && (
                            <p className="mt-0.5 text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                              {ex.bn}
                            </p>
                          )}
                        </div>
                      ))}
                  </div>
                )}

                {word.synonyms.length > 0 && (
                  <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                    Synonyms: {word.synonyms.join(", ")}
                  </p>
                )}
                {word.antonyms.length > 0 && (
                  <p className="text-xs text-[#6B7280] dark:text-[#A7BDB0]">
                    Antonyms: {word.antonyms.join(", ")}
                  </p>
                )}
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                onKnowWord(word.id, false);
              }}
              className="h-[52px] rounded-[14px] border border-[#DC2626]/50 text-sm font-semibold text-[#DC2626] transition hover:bg-[#FEE2E2]/40 dark:border-[#FCA5A5]/50 dark:text-[#FCA5A5]"
            >
              Don't Know
            </button>
            <button
              type="button"
              onClick={() => {
                setFlipped(false);
                onKnowWord(word.id, true);
              }}
              className={`h-[52px] rounded-[14px] text-sm font-semibold transition ${
                isFlashcardKnown
                  ? "border border-[#0E6B3B] bg-[#D1FAE5] text-[#0E6B3B] dark:border-[#52B788] dark:bg-[#163D28] dark:text-[#52B788]"
                  : "bg-[#0E6B3B] text-white hover:bg-[#0B552F] dark:bg-[#52B788] dark:text-[#072214]"
              }`}
            >
              {isFlashcardKnown ? "Saved as Known" : "I Know"}
            </button>
          </div>

          <div className="flex justify-between">
            <button
              type="button"
              disabled={currentIndex <= 0}
              onClick={() => onMove(-1)}
              className="min-h-[44px] rounded-[14px] border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:text-[#F0F7F2]"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={currentIndex >= deck.length - 1}
              onClick={() => onMove(1)}
              className="min-h-[44px] rounded-[14px] border border-[#E5E7EB] px-4 py-2 text-sm font-semibold text-[#111827] disabled:opacity-40 dark:border-[#263B2E] dark:text-[#F0F7F2]"
            >
              Next
            </button>
          </div>

          {syncStatus && syncStatus.pendingCount > 0 && (
            <div className="flex items-center justify-between gap-2 rounded-[14px] border border-[#FDE68A] bg-[#FEF3C7]/45 px-3.5 py-2 text-xs text-[#92400E] dark:border-[#5C4115] dark:bg-[#3E2B0D]/40 dark:text-[#F3B44B]">
              <span>
                {syncStatus.pendingCount} cached ·{" "}
                {syncStatus.mode === "scheduled"
                  ? `Auto-sync ${formatSyncTimeLabel(syncStatus.syncTime)}`
                  : syncStatus.mode === "manual"
                  ? "Manual backup"
                  : "Syncing..."}
              </span>
              <button
                type="button"
                disabled={syncStatus.syncing}
                onClick={syncStatus.onSyncNow}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0E6B3B] px-2.5 py-1 font-bold text-white disabled:opacity-50 dark:bg-[#52B788] dark:text-[#072214]"
              >
                <CloudUpload className="h-3.5 w-3.5" />
                {syncStatus.syncing ? "Syncing..." : "Sync Now"}
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
