"use client";

import React, { useCallback, useRef, useState } from "react";
import { BookmarkPlus, CheckCircle2, Volume2 } from "lucide-react";
import { ModalWrapper } from "@/components/common/UiPrimitives";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { speakText } from "@/lib/speech";

export function extractLookupWord(rawToken) {
  return String(rawToken || "").replace(/^[^a-zA-Z]+|[^a-zA-Z'’-]+$/g, "");
}

export function formatLookupWordTitle(rawWord) {
  const clean = String(rawWord || "").trim();
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function ClickableWordsText({ text, onWordClick }) {
  const value = String(text || "");
  if (!onWordClick) return value;

  const parts = value.split(/(\s+)/);
  return parts.map((part, idx) => {
    if (!part || /^\s+$/.test(part)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    const cleaned = extractLookupWord(part);
    if (!cleaned || !/[a-zA-Z]/.test(cleaned)) {
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    }
    return (
      <button
        key={idx}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onWordClick(part);
        }}
        className="inline cursor-pointer rounded border-0 bg-transparent px-0.5 py-0 text-left font-inherit text-inherit leading-inherit transition hover:bg-teal-200/70 hover:text-[#0F766E] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#0F766E]/50 dark:hover:bg-teal-800/70 dark:hover:text-teal-200"
      >
        {part}
      </button>
    );
  });
}

export function useWordLookup({ uid, passageId = null, level = null } = {}) {
  const [lookupWord, setLookupWord] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [savingWord, setSavingWord] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState(null);
  const activeRequestIdRef = useRef(0);

  const handleWordClick = useCallback(
    async (rawToken) => {
      const cleaned = extractLookupWord(rawToken);
      if (!cleaned) return;

      const requestId = activeRequestIdRef.current + 1;
      activeRequestIdRef.current = requestId;

      setSaveFeedback(null);
      setLookupLoading(true);
      setLookupWord({
        word: cleaned,
        found: false,
        meaningBn: "Looking up...",
        pronunciation: "",
        partOfSpeech: "",
        example: "",
        inUserVocabulary: false,
        isBookmarked: false,
      });

      try {
        const params = new URLSearchParams({ word: cleaned });
        if (passageId) {
          params.set("passageId", String(passageId));
        }
        const res = await apiRequest(`/api/v1/reading/word-lookup?${params.toString()}`);
        if (activeRequestIdRef.current !== requestId) return;
        setLookupWord(res);
      } catch {
        if (activeRequestIdRef.current !== requestId) return;
        setLookupWord((prev) =>
          prev ? { ...prev, found: false, meaningBn: "Lookup unavailable." } : null
        );
      } finally {
        if (activeRequestIdRef.current === requestId) {
          setLookupLoading(false);
        }
      }
    },
    [passageId]
  );

  const closeLookup = useCallback(() => {
    activeRequestIdRef.current += 1;
    setLookupWord(null);
    setLookupLoading(false);
    setSavingWord(false);
    setSaveFeedback(null);
  }, []);

  const handleSaveWordToBookmark = useCallback(async () => {
    if (!lookupWord || lookupLoading || savingWord || !lookupWord.found) return;
    setSavingWord(true);
    setSaveFeedback(null);

    try {
      await apiRequest("/api/v1/reading/vocabulary/save", {
        method: "POST",
        body: {
          word: lookupWord.word,
          passageId: passageId || undefined,
          meaningBn: lookupWord.meaningBn || lookupWord.word,
          pronunciation: lookupWord.pronunciation,
          partOfSpeech: lookupWord.partOfSpeech,
          example: lookupWord.example,
          level: level || undefined,
        },
      });
      setLookupWord((prev) =>
        prev ? { ...prev, inUserVocabulary: true, isBookmarked: true } : prev
      );
      if (uid) {
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
        void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] });
      }
      setSaveFeedback({
        tone: "success",
        text: `"${formatLookupWordTitle(lookupWord.word)}" added to your bookmarks!`,
      });
    } catch (err) {
      setSaveFeedback({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not add bookmark.",
      });
    } finally {
      setSavingWord(false);
    }
  }, [level, lookupLoading, lookupWord, passageId, savingWord, uid]);

  return {
    lookupWord,
    lookupLoading,
    savingWord,
    saveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  };
}

export function WordLookupModal({
  lookupWord,
  lookupLoading = false,
  savingWord = false,
  saveFeedback = null,
  accent = "en-US",
  onClose,
  onSaveToBookmark,
}) {
  const isBookmarked = Boolean(lookupWord?.isBookmarked ?? lookupWord?.inUserVocabulary);
  const cleanPron = String(lookupWord?.pronunciation || "").replace(/^\/+|\/+$/g, "");
  const canBookmark = Boolean(lookupWord?.found) && !lookupLoading;

  return (
    <ModalWrapper
      open={Boolean(lookupWord)}
      onClose={onClose}
      title={lookupWord ? formatLookupWordTitle(lookupWord.word) : ""}
      maxWidth="max-w-md"
    >
      {lookupWord && (
        <div className="space-y-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="font-display text-xl font-extrabold text-[#0F766E] dark:text-teal-400">
                {lookupLoading ? "Looking up..." : lookupWord.meaningBn || "Meaning not found"}
              </p>
              {(cleanPron || lookupWord.partOfSpeech) && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {cleanPron ? `/${cleanPron}/ ` : ""}
                  {lookupWord.partOfSpeech}
                </p>
              )}
            </div>
            <button
              type="button"
              onClick={() => speakText(lookupWord.word, { lang: accent || "en-US" })}
              aria-label={`Pronounce ${lookupWord.word}`}
              className="shrink-0 rounded-full bg-teal-50 p-2.5 text-teal-700 transition hover:bg-teal-100 dark:bg-teal-950 dark:text-teal-300 dark:hover:bg-teal-900"
            >
              <Volume2 className="h-5 w-5" />
            </button>
          </div>

          {lookupWord.example && (
            <p className="rounded-xl bg-slate-50 p-3 text-xs leading-relaxed text-slate-600 dark:bg-slate-900 dark:text-slate-300">
              {lookupWord.example}
            </p>
          )}

          {!lookupLoading && !lookupWord.found && (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bangla meaning for this word is not in the dictionary yet.
            </p>
          )}

          {saveFeedback?.text && (
            <p
              className={`text-xs font-semibold ${
                saveFeedback.tone === "error"
                  ? "text-rose-600 dark:text-rose-400"
                  : "text-[#0E6B3B] dark:text-emerald-300"
              }`}
            >
              {saveFeedback.text}
            </p>
          )}

          <button
            type="button"
            disabled={isBookmarked || savingWord || !canBookmark}
            onClick={onSaveToBookmark}
            className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            {isBookmarked ? (
              <>
                <CheckCircle2 className="h-4 w-4" /> Added to Bookmark
              </>
            ) : (
              <>
                <BookmarkPlus className="h-4 w-4" /> {savingWord ? "Adding..." : "Add to Bookmark"}
              </>
            )}
          </button>
        </div>
      )}
    </ModalWrapper>
  );
}
