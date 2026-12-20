"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  FileText,
  Pause,
  Play,
  Settings,
  Volume2,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { buildPassageSeoPath } from "@/lib/seoSlugs";
import {
  speakText,
  stopSpeaking,
} from "@/lib/speech";

function splitBengaliSentences(raw) {
  const normalized = (raw || "").replace(/\r\n/g, "\n").trim();
  if (!normalized) return [];
  const result = [];
  const lines = normalized
    .split(/\n+/)
    .map((l) => l.trim())
    .filter(Boolean);
  for (const line of lines) {
    const parts = line
      .split(/(?<=[।॥.!?]["'”’)]?)\s+/)
      .map((p) => p.trim())
      .filter(Boolean);
    result.push(...parts);
  }
  return result;
}

function alignPassageSentenceBangla(passage) {
  const sentences = passage.sentences || [];
  const bnText = (passage.bengaliTranslation || "").trim();
  if (!sentences.length || !bnText || sentences.every((s) => (s.bn || "").trim().length > 0)) {
    return passage;
  }
  const bnParts = splitBengaliSentences(bnText);
  if (!bnParts.length) return passage;
  if (sentences.length === 1 && !(sentences[0]?.bn || "").trim()) {
    return {
      ...passage,
      sentences: [{ ...sentences[0], bn: bnText }],
    };
  }
  return {
    ...passage,
    sentences: sentences.map((s, idx) =>
      (s.bn || "").trim() ? s : { ...s, bn: bnParts[idx] || "" }
    ),
  };
}

function formatLookupWordTitle(rawWord) {
  const clean = String(rawWord || "").trim();
  if (!clean) return "";
  return clean.charAt(0).toUpperCase() + clean.slice(1);
}

export function ReadingPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [banner, setBanner] = useState(null);

  // Filters
  const [tempLevel, setTempLevel] = useState(null);
  const [categoryId, setCategoryId] = useState("");

  // Reader State
  const [activePassageId, setActivePassageId] = useState(null);
  const [readOnlyReader, setReadOnlyReader] = useState(false);
  const [activeSentenceIdx, setActiveSentenceIdx] = useState(0);
  const [isPlayingAll, setIsPlayingAll] = useState(false);
  const [showBangla, setShowBangla] = useState(true);
  const [expandedBanglaIds, setExpandedBanglaIds] = useState({});
  const [translatingKey, setTranslatingKey] = useState(null);
  const [translationErrors, setTranslationErrors] = useState({});
  const [speed, setSpeed] = useState(0.95);
  const [accent, setAccent] = useState("en-US");
  const [clientSeq, setClientSeq] = useState(1);

  // Tap-Word Lookup Popover
  const [lookupWord, setLookupWord] = useState(null);
  const [lookupLoading, setLookupLoading] = useState(false);
  const [savingWord, setSavingWord] = useState(false);

  // Settings Modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(null);
  const settingsInitializedRef = useRef(false);
  const lastInitPassageIdRef = useRef(null);

  useEffect(() => {
    return () => {
      stopSpeaking();
    };
  }, []);

  const dashQuery = useQuery({
    queryKey: queryKeys.readingDashboard(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/reading/dashboard", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const profileReadingLevel = dashQuery.data?.settings?.preferredLevel || "A1";
  const level = tempLevel || profileReadingLevel;
  const isTempReadingFilter = Boolean(
    (tempLevel && tempLevel !== profileReadingLevel) || Boolean(categoryId)
  );

  const passagesQuery = useQuery({
    queryKey: queryKeys.readingPassages(uid, { level, categoryId }),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ page: "1", limit: "24", level });
      if (categoryId) params.set("categoryId", categoryId);
      return apiRequest(`/api/v1/reading/passages?${params.toString()}`, { signal });
    },
    enabled: Boolean(firebaseUser?.uid && dashQuery.data),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const dash = dashQuery.data ?? null;
  const passages = passagesQuery.data?.items ?? [];
  const loading =
    (dashQuery.isLoading && !dashQuery.data) || (passagesQuery.isLoading && !passagesQuery.data);
  const queryErr = dashQuery.error || passagesQuery.error;
  const error =
    dashQuery.isError || passagesQuery.isError
      ? queryErr instanceof Error
        ? queryErr.message
        : "Could not load reading practice."
      : null;

  useEffect(() => {
    if (dash?.settings && !settingsInitializedRef.current) {
      settingsInitializedRef.current = true;
      setSettings(dash.settings);
      setShowBangla(dash.settings.showBengali ?? true);
      setSpeed(dash.settings.defaultSpeed || 0.95);
      setAccent(dash.settings.accent || "en-US");
    }
  }, [dash]);

  const passageQuery = useQuery({
    queryKey: queryKeys.readingPassageDetail(uid, activePassageId || ""),
    queryFn: async ({ signal }) => {
      const res = await apiRequest(`/api/v1/reading/passages/${activePassageId}`, { signal });
      return alignPassageSentenceBangla(res.passage);
    },
    enabled: Boolean(firebaseUser?.uid && activePassageId),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const activePassage = activePassageId ? passageQuery.data ?? null : null;

  useEffect(() => {
    if (passageQuery.data && lastInitPassageIdRef.current !== passageQuery.data.id) {
      lastInitPassageIdRef.current = passageQuery.data.id;
      setActiveSentenceIdx(passageQuery.data.lastSentenceIndex || 0);
    }
  }, [passageQuery.data]);

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (activePassage) {
      const targetPath = buildPassageSeoPath(activePassage);
      if (targetPath !== "/reading" && window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    } else if (!activePassageId && window.location.pathname.startsWith("/reading/")) {
      window.history.replaceState(null, "", "/reading");
    }
  }, [activePassage, activePassageId]);

  useEffect(() => {
    if (passageQuery.isError) {
      setBanner({
        tone: "error",
        text:
          passageQuery.error instanceof Error
            ? passageQuery.error.message
            : "Could not open passage.",
      });
      setActivePassageId(null);
    }
  }, [passageQuery.isError, passageQuery.error]);

  const reloadDashboardAndList = () => {
    void dashQuery.refetch();
    void passagesQuery.refetch();
  };

  const openPassage = (passageId, { readOnly = false } = {}) => {
    stopSpeaking();
    setIsPlayingAll(false);
    setExpandedBanglaIds({});
    setTranslatingKey(null);
    setTranslationErrors({});
    setReadOnlyReader(Boolean(readOnly));
    lastInitPassageIdRef.current = null;
    setActivePassageId(passageId);
  };

  const handleToggleSentenceBangla = async (idx) => {
    if (!activePassage) return;
    const sentence = activePassage.sentences[idx];
    if (!sentence) return;
    const key = sentence.sentenceId || String(idx);
    const willOpen = !expandedBanglaIds[key];

    setExpandedBanglaIds((prev) => ({ ...prev, [key]: willOpen }));
    if (!willOpen || (sentence.bn || "").trim()) {
      return;
    }

    setTranslationErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setTranslatingKey(key);
    try {
      const res = await apiRequest(
        `/api/v1/reading/passages/${activePassage.id}/sentences/translate`,
        {
          method: "POST",
          body: {
            sentenceId: sentence.sentenceId,
            sentenceIndex: idx,
            sentenceText: sentence.en,
          },
        }
      );
      const translatedBn = (res.bn || "").trim();
      if (translatedBn) {
        queryClient.setQueryData(
          queryKeys.readingPassageDetail(uid, activePassage.id),
          (prev) => {
            if (!prev) return prev;
            return {
              ...prev,
              sentences: prev.sentences.map((item, i) =>
                i === idx ? { ...item, bn: translatedBn } : item
              ),
            };
          }
        );
      }
    } catch (err) {
      setTranslationErrors((prev) => ({
        ...prev,
        [key]:
          err instanceof Error && err.message
            ? err.message
            : "Bangla translation unavailable for this sentence.",
      }));
    } finally {
      setTranslatingKey((curr) => (curr === key ? null : curr));
    }
  };

  const syncSentenceProgress = async (passage, idx, markCompleted = false) => {
    if (readOnlyReader) return;
    const sentence = passage.sentences[idx];
    const nextSeq = clientSeq + 1;
    setClientSeq(nextSeq);
    await apiRequest(`/api/v1/reading/passages/${passage.id}/progress`, {
      method: "POST",
      body: {
        lastSentenceIndex: idx,
        lastSentenceId: sentence?.sentenceId || "",
        readSentenceIds: sentence ? [sentence.sentenceId] : [],
        elapsedDeltaSeconds: 15,
        clientSequence: nextSeq,
        markCompleted,
      },
    })
      .then(() => {
        if (markCompleted) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.readingDashboard(uid) });
          void queryClient.invalidateQueries({ queryKey: ["user", uid, "reading", "passages"] });
          void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
        }
      })
      .catch(() => {});
  };

  const speakSentenceAt = (passage, idx, chain = false) => {
    const s = passage.sentences[idx];
    if (!s) {
      setIsPlayingAll(false);
      return;
    }
    setActiveSentenceIdx(idx);
    syncSentenceProgress(passage, idx, idx >= passage.sentences.length - 1);
    speakText(s.en, {
      lang: accent,
      rate: speed,
      onEnd: () => {
        if (chain && idx + 1 < passage.sentences.length) {
          speakSentenceAt(passage, idx + 1, true);
        } else {
          setIsPlayingAll(false);
        }
      },
      onError: () => setIsPlayingAll(false),
    });
  };

  const togglePlayAll = () => {
    if (!activePassage) return;
    if (isPlayingAll) {
      stopSpeaking();
      setIsPlayingAll(false);
    } else {
      setIsPlayingAll(true);
      speakSentenceAt(activePassage, activeSentenceIdx, true);
    }
  };

  const handleWordClick = async (rawToken) => {
    const cleaned = rawToken.replace(/^[^a-zA-Z]+|[^a-zA-Z'’-]+$/g, "");
    if (!cleaned || !activePassage) return;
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
      const res = await apiRequest(
        `/api/v1/reading/word-lookup?word=${encodeURIComponent(cleaned)}&passageId=${encodeURIComponent(activePassage.id)}`
      );
      setLookupWord(res);
    } catch {
      setLookupWord((prev) => (prev ? { ...prev, meaningBn: "Lookup unavailable." } : null));
    } finally {
      setLookupLoading(false);
    }
  };

  const handleSaveWordToVocab = async () => {
    if (!lookupWord || !activePassage || savingWord) return;
    setSavingWord(true);
    try {
      await apiRequest("/api/v1/reading/vocabulary/save", {
        method: "POST",
        body: {
          word: lookupWord.word,
          passageId: activePassage.id,
          meaningBn: lookupWord.meaningBn || lookupWord.word,
          pronunciation: lookupWord.pronunciation,
          partOfSpeech: lookupWord.partOfSpeech,
          example: lookupWord.example,
          level: activePassage.level,
        },
      });
      setLookupWord({ ...lookupWord, inUserVocabulary: true, isBookmarked: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] });
      setBanner({
        tone: "success",
        text: `"${formatLookupWordTitle(lookupWord.word)}" added to your bookmarks!`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not add bookmark.",
      });
    } finally {
      setSavingWord(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    try {
      const { preferredLevel: _ignoreLevel, ...restSettings } = settings;
      const res = await apiRequest("/api/v1/reading/settings", {
        method: "PUT",
        body: {
          ...restSettings,
          showBengali: showBangla,
          defaultSpeed: speed,
          accent,
        },
      });
      setSettings(res.settings);
      setSettingsOpen(false);
      void queryClient.invalidateQueries({ queryKey: queryKeys.readingDashboard(uid) });
      setBanner({ tone: "success", text: "Reading preferences saved." });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    }
  };

  if (activePassageId && !activePassage) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => {
            stopSpeaking();
            setIsPlayingAll(false);
            setActivePassageId(null);
          }}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          All Passages
        </button>
        <LoadingSkeleton rows={4} />
      </div>
    );
  }

  // PASSAGE READER VIEW
  if (activePassage) {
    const currentPassageIdx = passages.findIndex((p) => p.id === activePassage.id);
    const nextPassage =
      currentPassageIdx >= 0 && currentPassageIdx + 1 < passages.length
        ? passages[currentPassageIdx + 1]
        : currentPassageIdx === -1
          ? passages.find((p) => p.id !== activePassage.id) || null
          : null;

    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              setIsPlayingAll(false);
              setActivePassageId(null);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            All Passages
          </button>
        </div>

        {banner && (
          <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
        )}

        {/* Reader Header Card */}
        <div className="rounded-3xl bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-6 text-white shadow-lg">
          <div>
            <div className="flex items-center gap-2">
              <CefrBadge level={activePassage.level} />
              <span className="text-xs font-bold text-teal-100">
                {activePassage.categoryName} • ~{activePassage.estimatedMinutes} min
              </span>
            </div>
            <h1 className="mt-2 font-display text-2xl font-extrabold">{activePassage.title}</h1>
          </div>
        </div>

        {/* LISTEN & READ + TAP ANY WORD LOOKUP */}
        <div className="space-y-4">
          <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#131C31]">
            <p className="text-xs font-semibold text-slate-500">
                Tap any word to see Bangla meaning &amp; add to bookmark.
              </p>
              <button
                type="button"
                onClick={togglePlayAll}
                className="inline-flex items-center gap-2 rounded-full bg-[#0F766E] px-4 py-2 text-xs font-bold text-white hover:bg-[#0D9488]"
              >
                {isPlayingAll ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                {isPlayingAll ? "Pause Audio" : "Play Passage"}
              </button>
            </div>

            <div className="space-y-3">
              {activePassage.sentences.map((s, idx) => {
                const isCurrent = idx === activeSentenceIdx;
                const sKey = s.sentenceId || String(idx);
                const isBnOpen = Boolean(expandedBanglaIds[sKey]);
                const isTranslating = translatingKey === sKey;
                const bnText = (s.bn || "").trim();
                const bnError = translationErrors[sKey];

                return (
                  <div
                    key={sKey}
                    className={`rounded-2xl border p-4 transition ${
                      isCurrent
                        ? "border-teal-400 bg-teal-50/70 shadow-xs dark:border-teal-700 dark:bg-teal-950/35"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2.5">
                      <p className="flex-1 text-base leading-relaxed text-slate-900 dark:text-slate-100">
                        {s.en.split(/\s+/).map((tok, tIdx) => (
                          <span
                            key={tIdx}
                            onClick={() => handleWordClick(tok)}
                            className="mr-1.5 inline-block cursor-pointer rounded px-0.5 transition hover:bg-teal-200/70 dark:hover:bg-teal-800/70"
                          >
                            {tok}
                          </span>
                        ))}
                      </p>
                      <div className="flex shrink-0 items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void handleToggleSentenceBangla(idx)}
                          aria-pressed={isBnOpen}
                          aria-label={isBnOpen ? `Hide Bangla for sentence ${idx + 1}` : `Show Bangla for sentence ${idx + 1}`}
                          className={`inline-flex h-9 min-w-[38px] items-center justify-center rounded-full border px-2.5 text-xs font-extrabold tracking-wide transition ${
                            isBnOpen
                              ? "border-[#0F766E] bg-[#0F766E] text-white"
                              : "border-teal-200 bg-teal-50/80 text-teal-800 hover:bg-teal-100 dark:border-teal-800/80 dark:bg-teal-950/60 dark:text-teal-200"
                          }`}
                        >
                          {isTranslating ? "..." : "BN"}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setIsPlayingAll(false);
                            speakSentenceAt(activePassage, idx, false);
                          }}
                          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-teal-100 text-teal-800 dark:bg-teal-900/60 dark:text-teal-200"
                          aria-label="Play sentence"
                        >
                          <Volume2 className="h-4 w-4" />
                        </button>
                      </div>
                    </div>

                    {isBnOpen && (
                      <div className="mt-2.5 rounded-xl border border-teal-200/70 bg-teal-50/80 px-3.5 py-2.5 text-sm leading-relaxed text-slate-800 dark:border-teal-800/60 dark:bg-teal-950/45 dark:text-teal-100">
                        {isTranslating ? (
                          <span className="text-xs font-medium text-teal-700 dark:text-teal-300">
                            Translating to Bangla...
                          </span>
                        ) : bnText ? (
                          bnText
                        ) : (
                          <span className="text-xs text-slate-500 dark:text-slate-400">
                            {bnError || "Bangla translation unavailable for this sentence."}
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Bottom Next Passage Navigation */}
            <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31] sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                {nextPassage ? (
                  <>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-400">
                      Up Next
                    </p>
                    <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                      {nextPassage.title}
                    </p>
                  </>
                ) : (
                  <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                    You have reached the end of this passage list.
                  </p>
                )}
              </div>
              {nextPassage ? (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsPlayingAll(false);
                    if (!readOnlyReader && activePassage.sentences.length > 0) {
                      void syncSentenceProgress(
                        activePassage,
                        activePassage.sentences.length - 1,
                        true
                      );
                    }
                    openPassage(nextPassage.id, { readOnly: isTempReadingFilter });
                    if (typeof window !== "undefined") {
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }
                  }}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl bg-[#0F766E] px-5 py-3 text-sm font-extrabold text-white transition hover:bg-[#0D9488]"
                >
                  Next Passage
                  <ArrowRight className="h-4 w-4" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    stopSpeaking();
                    setIsPlayingAll(false);
                    setActivePassageId(null);
                  }}
                  className="inline-flex min-h-[48px] shrink-0 items-center justify-center gap-2 rounded-2xl border border-slate-200 px-5 py-3 text-sm font-bold text-slate-700 transition hover:border-teal-300 dark:border-slate-700 dark:text-slate-200"
                >
                  Back to Passages
                </button>
              )}
            </div>
          </div>

        {/* Word Lookup Modal */}
        <ModalWrapper
          open={Boolean(lookupWord)}
          onClose={() => setLookupWord(null)}
          title={lookupWord ? formatLookupWordTitle(lookupWord.word) : ""}
          maxWidth="max-w-md"
        >
          {lookupWord && (() => {
            const isBookmarked = Boolean(lookupWord.isBookmarked ?? lookupWord.inUserVocabulary);
            const cleanPron = String(lookupWord.pronunciation || "").replace(/^\/+|\/+$/g, "");
            return (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-display text-xl font-extrabold text-[#0F766E] dark:text-teal-400">
                      {lookupLoading ? "Looking up..." : lookupWord.meaningBn || "Meaning not found"}
                    </p>
                    {cleanPron && (
                      <p className="text-xs text-slate-500">
                        /{cleanPron}/ {lookupWord.partOfSpeech}
                      </p>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => speakText(lookupWord.word, { lang: accent })}
                    className="rounded-full bg-teal-50 p-2.5 text-teal-700 dark:bg-teal-950 dark:text-teal-300"
                  >
                    <Volume2 className="h-5 w-5" />
                  </button>
                </div>
                {lookupWord.example && (
                  <p className="rounded-xl bg-slate-50 p-3 text-xs text-slate-600 dark:bg-slate-900 dark:text-slate-300">
                    {lookupWord.example}
                  </p>
                )}
                <button
                  type="button"
                  disabled={isBookmarked || savingWord}
                  onClick={handleSaveWordToVocab}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3 text-xs font-bold text-white disabled:opacity-60"
                >
                  {isBookmarked ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" /> Added to Bookmark
                    </>
                  ) : (
                    <>
                      <BookmarkPlus className="h-4 w-4" /> Add to Bookmark
                    </>
                  )}
                </button>
              </div>
            );
          })()}
        </ModalWrapper>
      </div>
    );
  }

  // READING DASHBOARD VIEW
  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <FileText className="h-3.5 w-3.5" /> Interactive Reading Studio
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Read & Listen
          </h1>
          <p className="mt-1 text-sm text-teal-50/90">
            Guided English passages with instant tap-word Bangla definitions and Read Aloud feedback.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setSettingsOpen(true)}
          className="inline-flex items-center gap-2 self-start rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/25"
        >
          <Settings className="h-4 w-4" />
          Reading Settings
        </button>
      </div>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={reloadDashboardAndList} />
      ) : (
        <>
          {dash?.continueReading && (
            <div className="flex flex-col justify-between gap-4 rounded-3xl border border-teal-200 bg-teal-50/70 p-5 dark:border-teal-900 dark:bg-teal-950/30 sm:flex-row sm:items-center">
              <div>
                <span className="text-[11px] font-bold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Continue Reading • {dash.continueReading.progressPercent}% Complete
                </span>
                <h2 className="mt-1 font-display text-lg font-extrabold">
                  {dash.continueReading.title}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => openPassage(dash.continueReading.id, { readOnly: false })}
                className="rounded-2xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white"
              >
                Resume Passage
              </button>
            </div>
          )}

          {/* Filters */}
          <div className="space-y-1.5">
            <div
              className={`grid gap-2.5 ${
                dash && dash.categories.length > 0 ? "grid-cols-2" : "grid-cols-1"
              }`}
            >
              <select
                value={level}
                onChange={(e) =>
                  setTempLevel(e.target.value === profileReadingLevel ? null : e.target.value)
                }
                aria-label="Filter by reading CEFR level"
                className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
              >
                {["ALL", "A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
                  <option key={l} value={l}>
                    Level: {l}
                  </option>
                ))}
              </select>
              {dash && dash.categories.length > 0 && (
                <select
                  value={categoryId}
                  onChange={(e) => setCategoryId(e.target.value)}
                  aria-label="Filter by reading category"
                  className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
                >
                  <option value="">All Categories</option>
                  {dash.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {isTempReadingFilter
                ? `Read-only filter: ${level}${categoryId ? " · Selected category" : ""} (Progress & completion not counted · Profile Reading CEFR stays ${profileReadingLevel})`
                : `Profile Reading CEFR: ${profileReadingLevel} · Switching level or category here is read-only`}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {passages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openPassage(p.id, { readOnly: isTempReadingFilter })}
                className="flex flex-col justify-between rounded-3xl border border-slate-200 bg-white p-5 text-left transition hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <CefrBadge level={p.level} />
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-400">
                      <Clock className="h-3.5 w-3.5" /> {p.estimatedMinutes}m
                    </span>
                  </div>
                  <h3 className="mt-3 font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {p.title}
                  </h3>
                  <p className="mt-1 text-xs text-slate-500">
                    {p.categoryName} • {p.sentenceCount} sentences
                  </p>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3 text-xs font-bold dark:border-slate-800">
                  <span className="text-teal-700 dark:text-teal-400">
                    {p.status === "completed"
                      ? "✓ Completed"
                      : p.progressPercent > 0
                        ? `${p.progressPercent}% Read`
                        : "Start Reading"}
                  </span>
                  <BookOpenCheck className="h-4 w-4 text-teal-600" />
                </div>
              </button>
            ))}
          </div>

          {dash?.history && dash.history.length > 0 && (
            <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
              <h2 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Recent Reading History
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {dash.history.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openPassage(item.passageId, { readOnly: false })}
                    className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 text-left transition hover:border-teal-300 dark:border-slate-800 dark:bg-slate-900/60"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">
                        {item.passageTitle}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {item.level} • {item.mode.replace(/_/g, " ")} •{" "}
                        {new Date(item.createdAt).toLocaleDateString()}
                      </p>
                    </div>
                    <span className="shrink-0 rounded-full bg-teal-100 px-2.5 py-1 text-xs font-extrabold text-teal-800 dark:bg-teal-950/70 dark:text-teal-300">
                      {item.scorePercent}%
                    </span>
                  </button>
                ))}
              </div>
            </section>
          )}
        </>
      )}

      {/* Reading Settings Modal */}
      <ModalWrapper
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Reading Preferences"
        maxWidth="max-w-md"
      >
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-sm font-semibold">Show Bangla Translations</span>
            <input
              type="checkbox"
              checked={showBangla}
              onChange={(e) => setShowBangla(e.target.checked)}
              className="h-5 w-5 accent-[#0F766E]"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold text-slate-500">Default Accent</label>
            <select
              value={accent}
              onChange={(e) => setAccent(e.target.value)}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
            >
              <option value="en-US">US English</option>
              <option value="en-GB">UK English</option>
              <option value="en-BD">Bangladeshi / South Asian</option>
            </select>
          </div>
          {settings && (
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Daily Reading Goal (minutes)
              </label>
              <input
                type="number"
                min={5}
                max={120}
                value={settings.dailyGoalMinutes}
                onChange={(e) =>
                  setSettings({ ...settings, dailyGoalMinutes: Number(e.target.value) || 15 })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          )}
          <button
            type="button"
            onClick={handleSaveSettings}
            className="w-full rounded-2xl bg-[#0F766E] py-3 text-sm font-bold text-white"
          >
            Save Settings
          </button>
        </div>
      </ModalWrapper>
    </div>
  );
}
