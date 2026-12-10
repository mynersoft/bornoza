"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpenCheck,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Eye,
  FileText,
  Gauge,
  Headphones,
  HelpCircle,
  Mic,
  MicOff,
  Pause,
  Play,
  RotateCcw,
  Search,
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
import { evaluateDictationAttempt } from "@/lib/fourStrandsUtils";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import {
  compareSpokenToExpected,
  createSpeechRecognizer,
  isSpeechRecognitionSupported,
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

export function ReadingPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [banner, setBanner] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [tempLevel, setTempLevel] = useState(null);
  const [categoryId, setCategoryId] = useState("");

  // Reader State
  const [activePassageId, setActivePassageId] = useState(null);
  const [readerMode, setReaderMode] = useState("listen");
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

  // Read Aloud State
  const [listening, setListening] = useState(false);
  const [spokenText, setSpokenText] = useState("");
  const [aloudResult, setAloudResult] = useState(null);
  const [recognizerRef, setRecognizerRef] = useState(null);
  const recognizerAbortRef = useRef(null);

  // Quiz State
  const [quizAnswers, setQuizAnswers] = useState({});
  const [quizAttempt, setQuizAttempt] = useState(null);
  const [submittingAttempt, setSubmittingAttempt] = useState(false);

  // Dictation & Shadowing State
  const [dictationText, setDictationText] = useState("");
  const [dictationResult, setDictationResult] = useState(null);
  const [dictationShowHint, setDictationShowHint] = useState(false);
  const [shadowingRate, setShadowingRate] = useState(1.0);
  const [shadowingSprintActive, setShadowingSprintActive] = useState(false);
  const [shadowingSprintLeft, setShadowingSprintLeft] = useState(45);

  // Settings Modal
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState(null);
  const settingsInitializedRef = useRef(false);
  const lastInitPassageIdRef = useRef(null);

  useEffect(() => {
    recognizerAbortRef.current = recognizerRef;
  }, [recognizerRef]);

  useEffect(() => {
    if (!shadowingSprintActive) return undefined;
    if (shadowingSprintLeft <= 0) {
      setShadowingSprintActive(false);
      return undefined;
    }
    const timer = window.setTimeout(() => {
      setShadowingSprintLeft((prev) => Math.max(0, prev - 1));
    }, 1000);
    return () => window.clearTimeout(timer);
  }, [shadowingSprintActive, shadowingSprintLeft]);

  useEffect(() => {
    return () => {
      stopSpeaking();
      recognizerAbortRef.current?.abort();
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

  const passagesQuery = useQuery({
    queryKey: queryKeys.readingPassages(uid, { level, categoryId, search: submittedSearch }),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({ page: "1", limit: "24", level });
      if (categoryId) params.set("categoryId", categoryId);
      if (submittedSearch) params.set("search", submittedSearch);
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

  const applyFilter = () => {
    const trimmed = search.trim();
    if (trimmed === submittedSearch) {
      void passagesQuery.refetch();
    } else {
      setSubmittedSearch(trimmed);
    }
  };

  const openPassage = (passageId) => {
    stopSpeaking();
    setIsPlayingAll(false);
    setQuizAnswers({});
    setQuizAttempt(null);
    setSpokenText("");
    setAloudResult(null);
    setDictationText("");
    setDictationResult(null);
    setDictationShowHint(false);
    setShadowingSprintActive(false);
    setShadowingSprintLeft(45);
    setExpandedBanglaIds({});
    setTranslatingKey(null);
    setTranslationErrors({});
    setReaderMode("listen");
    lastInitPassageIdRef.current = null;
    setActivePassageId(passageId);
  };

  const handleToggleAllBangla = () => {
    if (!activePassage) return;
    const allOpen =
      activePassage.sentences.length > 0 &&
      activePassage.sentences.every((s, idx) => Boolean(expandedBanglaIds[s.sentenceId || String(idx)]));
    if (allOpen) {
      setExpandedBanglaIds({});
      setShowBangla(false);
    } else {
      const next = {};
      activePassage.sentences.forEach((s, idx) => {
        next[s.sentenceId || String(idx)] = true;
      });
      setExpandedBanglaIds(next);
      setShowBangla(true);
    }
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
          meaningBn: lookupWord.meaningBn || lookupWord.word,
          pronunciation: lookupWord.pronunciation,
          partOfSpeech: lookupWord.partOfSpeech,
          example: lookupWord.example,
          level: activePassage.level,
        },
      });
      setLookupWord({ ...lookupWord, inUserVocabulary: true });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] });
      setBanner({ tone: "success", text: `"${lookupWord.word}" saved to your Vocabulary Hub!` });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save word.",
      });
    } finally {
      setSavingWord(false);
    }
  };

  const toggleReadAloudMic = () => {
    if (!activePassage) return;
    if (listening && recognizerRef) {
      recognizerRef.stop();
      setListening(false);
      return;
    }
    if (!isSpeechRecognitionSupported()) {
      setBanner({ tone: "error", text: "Speech recognition requires Chrome or Edge browser." });
      return;
    }
    const targetText =
      activePassage.sentences[activeSentenceIdx]?.en || activePassage.englishText;
    setSpokenText("");
    setAloudResult(null);

    const rec = createSpeechRecognizer({
      lang: accent,
      continuous: true,
      interimResults: true,
      onTranscript: (text, isFinal) => {
        setSpokenText(text);
        const match = compareSpokenToExpected(targetText, text);
        setAloudResult(match);
        if (isFinal) {
          setListening(false);
          apiRequest(`/api/v1/reading/passages/${activePassage.id}/attempt`, {
            method: "POST",
            body: {
              mode: "read_aloud",
              matchedWords: match.matchedCount,
              missingWords: match.missingWords.length,
              extraWords: match.extraWords.length,
              mismatchedWords: match.mismatchedCount,
            },
          }).catch(() => {});
        }
      },
      onError: () => setListening(false),
      onEnd: () => setListening(false),
    });
    if (rec) {
      setRecognizerRef(rec);
      setListening(true);
      rec.start();
    }
  };

  const handleSubmitComprehension = async () => {
    if (!activePassage || submittingAttempt) return;
    setSubmittingAttempt(true);
    try {
      const answers = activePassage.questions.map((q) => ({
        questionId: q.questionId,
        userAnswer: quizAnswers[q.questionId] || "",
      }));
      const res = await apiRequest(
        `/api/v1/reading/passages/${activePassage.id}/attempt`,
        {
          method: "POST",
          body: { mode: "comprehension", answers },
        }
      );
      setQuizAttempt(res.attempt);
      void queryClient.invalidateQueries({ queryKey: queryKeys.readingDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "reading", "passages"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not submit answers.",
      });
    } finally {
      setSubmittingAttempt(false);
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
            recognizerRef?.abort();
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
    return (
      <div className="space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => {
              stopSpeaking();
              recognizerRef?.abort();
              setIsPlayingAll(false);
              setActivePassageId(null);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            All Passages
          </button>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { id: "listen", label: "Listen & Read", icon: Headphones },
              { id: "dictation", label: "Dictation", icon: FileText },
              { id: "shadowing", label: "Shadowing", icon: Gauge },
              { id: "aloud", label: "Read Aloud", icon: Mic },
              { id: "quiz", label: `Questions (${activePassage.questions.length})`, icon: HelpCircle },
            ].map(({ id, label, icon: Icon }) => (
              <button
                key={id}
                type="button"
                onClick={() => {
                  stopSpeaking();
                  setIsPlayingAll(false);
                  setReaderMode(id);
                }}
                className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                  readerMode === id
                    ? "bg-[#0F766E] text-white"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-300"
                }`}
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </button>
            ))}
          </div>
        </div>

        {banner && (
          <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
        )}

        {/* Reader Header Card */}
        <div className="rounded-3xl bg-gradient-to-br from-[#0F766E] to-[#0D9488] p-6 text-white shadow-lg">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <CefrBadge level={activePassage.level} />
                <span className="text-xs font-bold text-teal-100">
                  {activePassage.categoryName} • ~{activePassage.estimatedMinutes} min
                </span>
              </div>
              <h1 className="mt-2 font-display text-2xl font-extrabold">{activePassage.title}</h1>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={accent}
                onChange={(e) => setAccent(e.target.value)}
                className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none"
              >
                <option value="en-US" className="text-slate-900">
                  US Accent
                </option>
                <option value="en-GB" className="text-slate-900">
                  UK Accent
                </option>
                <option value="en-BD" className="text-slate-900">
                  South Asian
                </option>
              </select>
              <select
                value={speed}
                onChange={(e) => setSpeed(Number(e.target.value))}
                className="rounded-xl bg-white/15 px-3 py-1.5 text-xs font-bold text-white outline-none"
              >
                <option value={0.75} className="text-slate-900">
                  0.75x Slow
                </option>
                <option value={0.95} className="text-slate-900">
                  1.0x Normal
                </option>
                <option value={1.2} className="text-slate-900">
                  1.2x Fast
                </option>
              </select>
              <button
                type="button"
                onClick={handleToggleAllBangla}
                className="rounded-xl bg-white/20 px-3 py-1.5 text-xs font-bold hover:bg-white/30"
              >
                {activePassage.sentences.length > 0 &&
                activePassage.sentences.every((s, idx) => Boolean(expandedBanglaIds[s.sentenceId || String(idx)]))
                  ? "Bangla: All ON"
                  : "All Bangla"}
              </button>
            </div>
          </div>
        </div>

        {/* MODE 1: LISTEN & READ + TAP ANY WORD LOOKUP */}
        {readerMode === "listen" && (
          <div className="space-y-4">
            <div className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-slate-800 dark:bg-[#131C31]">
              <p className="text-xs font-semibold text-slate-500">
                Tap any word to see Bangla meaning & save to Vocabulary.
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
          </div>
        )}

        {/* MODE 2: READ ALOUD */}
        {readerMode === "aloud" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase text-teal-700 dark:text-teal-400">
                Sentence {activeSentenceIdx + 1} of {activePassage.sentences.length}
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={activeSentenceIdx === 0}
                  onClick={() => {
                    setActiveSentenceIdx((i) => Math.max(0, i - 1));
                    setSpokenText("");
                    setAloudResult(null);
                  }}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activeSentenceIdx >= activePassage.sentences.length - 1}
                  onClick={() => {
                    setActiveSentenceIdx((i) => i + 1);
                    setSpokenText("");
                    setAloudResult(null);
                  }}
                  className="rounded-xl bg-[#0F766E] px-3 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                >
                  Next Sentence
                </button>
              </div>
            </div>

            <div className="mt-5 rounded-2xl bg-slate-50 p-5 dark:bg-slate-900">
              <div className="flex items-start justify-between gap-3">
                <p className="flex-1 font-display text-lg font-bold leading-relaxed text-slate-900 dark:text-white">
                  {activePassage.sentences[activeSentenceIdx]?.en}
                </p>
                <button
                  type="button"
                  onClick={() => void handleToggleSentenceBangla(activeSentenceIdx)}
                  className={`inline-flex h-8 shrink-0 items-center justify-center rounded-full border px-2.5 text-xs font-extrabold tracking-wide transition ${
                    expandedBanglaIds[
                      activePassage.sentences[activeSentenceIdx]?.sentenceId || String(activeSentenceIdx)
                    ]
                      ? "border-[#0F766E] bg-[#0F766E] text-white"
                      : "border-teal-200 bg-white text-teal-800 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-200"
                  }`}
                >
                  BN
                </button>
              </div>
              {expandedBanglaIds[
                activePassage.sentences[activeSentenceIdx]?.sentenceId || String(activeSentenceIdx)
              ] && (
                <p className="mt-2.5 rounded-xl border border-teal-200/70 bg-teal-50/70 px-3 py-2 text-xs leading-relaxed text-slate-700 dark:border-teal-800/60 dark:bg-teal-950/40 dark:text-teal-100">
                  {activePassage.sentences[activeSentenceIdx]?.bn ||
                    (translatingKey ===
                    (activePassage.sentences[activeSentenceIdx]?.sentenceId || String(activeSentenceIdx))
                      ? "Translating to Bangla..."
                      : "Bangla translation unavailable for this sentence.")}
                </p>
              )}
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  type="button"
                  onClick={() =>
                    speakText(activePassage.sentences[activeSentenceIdx]?.en || "", {
                      lang: accent,
                      rate: speed,
                    })
                  }
                  className="inline-flex items-center gap-2 rounded-2xl border border-teal-200 bg-white px-4 py-2.5 text-xs font-bold text-teal-800 dark:border-teal-800 dark:bg-slate-800 dark:text-teal-300"
                >
                  <Volume2 className="h-4 w-4" /> Hear Model Voice
                </button>
                <button
                  type="button"
                  onClick={toggleReadAloudMic}
                  className={`inline-flex items-center gap-2 rounded-2xl px-5 py-2.5 text-xs font-bold text-white ${
                    listening ? "animate-pulse bg-rose-600" : "bg-[#0F766E]"
                  }`}
                >
                  {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                  {listening ? "Stop Mic" : "Read Aloud Now"}
                </button>
              </div>

              {spokenText && aloudResult && (
                <div className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-700 dark:bg-slate-800">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-slate-500">Match Accuracy</span>
                    <span className="rounded-full bg-teal-100 px-3 py-0.5 text-xs font-extrabold text-teal-800">
                      {aloudResult.matchPercent}%
                    </span>
                  </div>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {aloudResult.expectedTokens.map((tok, i) => (
                      <span
                        key={i}
                        className={`rounded-lg px-2 py-0.5 text-xs font-semibold ${
                          tok.status === "matched"
                            ? "bg-emerald-100 text-emerald-800"
                            : "bg-rose-100 text-rose-800"
                        }`}
                      >
                        {tok.text}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* MODE 2B: DICTATION EAR TRAINING */}
        {readerMode === "dictation" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-teal-700 dark:text-teal-400">
                  Sentence {activeSentenceIdx + 1} of {activePassage.sentences.length} • Dictation
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Listen without looking at the English text, then type what you hear word-for-word.
                </p>
              </div>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={activeSentenceIdx === 0}
                  onClick={() => {
                    stopSpeaking();
                    setActiveSentenceIdx((i) => Math.max(0, i - 1));
                    setDictationText("");
                    setDictationResult(null);
                    setDictationShowHint(false);
                  }}
                  className="min-h-[40px] rounded-xl border border-slate-200 px-3 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                >
                  Prev
                </button>
                <button
                  type="button"
                  disabled={activeSentenceIdx >= activePassage.sentences.length - 1}
                  onClick={() => {
                    stopSpeaking();
                    setActiveSentenceIdx((i) => i + 1);
                    setDictationText("");
                    setDictationResult(null);
                    setDictationShowHint(false);
                  }}
                  className="min-h-[40px] rounded-xl bg-[#0F766E] px-3 text-xs font-bold text-white disabled:opacity-40"
                >
                  Next Sentence
                </button>
              </div>
            </div>

            <div className="mt-4 flex flex-wrap gap-2.5">
              <button
                type="button"
                onClick={() =>
                  speakText(activePassage.sentences[activeSentenceIdx]?.en || "", {
                    lang: accent,
                    rate: 0.85,
                  })
                }
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-xs font-extrabold text-white"
              >
                <Volume2 className="h-4 w-4" /> Play Audio (0.85x)
              </button>
              <button
                type="button"
                onClick={() => setDictationShowHint((v) => !v)}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-200 px-4 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
              >
                <Eye className="h-4 w-4" /> {dictationShowHint ? "Hide Hint" : "Reveal Hint"}
              </button>
            </div>

            {dictationShowHint && (
              <p className="mt-3 rounded-2xl bg-slate-50 p-3.5 text-sm font-semibold text-slate-700 dark:bg-slate-900 dark:text-slate-200">
                {activePassage.sentences[activeSentenceIdx]?.en}
              </p>
            )}

            <div className="mt-4 flex flex-col gap-2.5 sm:flex-row">
              <input
                type="text"
                value={dictationText}
                onChange={(e) => setDictationText(e.target.value)}
                placeholder="Type the exact sentence you heard..."
                className="min-h-[48px] flex-1 rounded-2xl border border-slate-200 bg-slate-50 px-4 text-sm text-slate-900 outline-none focus:border-[#0F766E] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
              <button
                type="button"
                disabled={!dictationText.trim()}
                onClick={() => {
                  const target = activePassage.sentences[activeSentenceIdx]?.en || "";
                  const res = evaluateDictationAttempt(target, dictationText);
                  setDictationResult(res);
                  if (res.passed) {
                    apiRequest("/api/v1/student/daily-plan", {
                      method: "POST",
                      body: { strandId: "strand2", dictationCount: 1, minutesAdded: 2 },
                    })
                      .then(() => {
                        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDailyPlan(uid) });
                      })
                      .catch(() => {});
                  }
                }}
                className="min-h-[48px] rounded-2xl bg-slate-900 px-5 text-xs font-extrabold text-white disabled:opacity-40 dark:bg-emerald-600"
              >
                Check Dictation
              </button>
            </div>

            {dictationResult && (
              <div className="mt-4 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                    Matched {dictationResult.matchedCount} of {dictationResult.totalWords} words
                  </span>
                  <span
                    className={`rounded-full px-3 py-0.5 text-xs font-extrabold ${
                      dictationResult.passed
                        ? "bg-emerald-100 text-emerald-800"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {dictationResult.accuracyPercent}%
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {dictationResult.tokens.map((tok, i) => (
                    <span
                      key={i}
                      className={`rounded-lg px-2 py-0.5 text-xs font-bold ${
                        tok.status === "matched"
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {tok.text}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}

        {/* MODE 2C: SHADOWING & FLUENCY SPEED */}
        {readerMode === "shadowing" && (
          <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <span className="text-xs font-bold uppercase text-indigo-700 dark:text-indigo-400">
                  Shadowing Fluency Trainer • Sentence {activeSentenceIdx + 1}/{activePassage.sentences.length}
                </span>
                <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                  Speak half a second behind the audio at 0.85x, then step up to 1.0x and 1.15x.
                </p>
              </div>
              <div className="flex items-center gap-1 rounded-xl bg-slate-100 p-1 dark:bg-slate-900">
                {[
                  { rate: 0.85, label: "0.85x Clear" },
                  { rate: 1.0, label: "1.0x Natural" },
                  { rate: 1.15, label: "1.15x Fluent" },
                ].map((opt) => (
                  <button
                    key={opt.rate}
                    type="button"
                    onClick={() => setShadowingRate(opt.rate)}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-extrabold transition ${
                      shadowingRate === opt.rate
                        ? "bg-white text-[#0F766E] shadow-2xs dark:bg-slate-800 dark:text-teal-300"
                        : "text-slate-500"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="mt-4 rounded-2xl bg-slate-50 p-5 dark:bg-slate-900">
              <p className="font-display text-lg font-bold leading-relaxed text-slate-900 dark:text-white">
                {activePassage.sentences[activeSentenceIdx]?.en}
              </p>
              {activePassage.sentences[activeSentenceIdx]?.bn && (
                <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
                  {activePassage.sentences[activeSentenceIdx]?.bn}
                </p>
              )}

              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => {
                    const chainPlay = (idx) => {
                      const sentence = activePassage.sentences[idx];
                      if (!sentence) {
                        setIsPlayingAll(false);
                        return;
                      }
                      setActiveSentenceIdx(idx);
                      setIsPlayingAll(true);
                      speakText(sentence.en, {
                        lang: accent,
                        rate: shadowingRate,
                        onEnd: () => {
                          if (idx + 1 < activePassage.sentences.length) {
                            chainPlay(idx + 1);
                          } else {
                            setIsPlayingAll(false);
                          }
                        },
                        onError: () => setIsPlayingAll(false),
                      });
                    };
                    if (isPlayingAll) {
                      stopSpeaking();
                      setIsPlayingAll(false);
                    } else {
                      chainPlay(activeSentenceIdx);
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0F766E] px-4 text-xs font-extrabold text-white"
                >
                  {isPlayingAll ? <Pause className="h-4 w-4" /> : <Play className="h-4 w-4" />}
                  {isPlayingAll ? "Stop Shadow Chain" : `Shadow Chain (${shadowingRate}x)`}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (shadowingSprintActive) {
                      setShadowingSprintActive(false);
                    } else {
                      if (shadowingSprintLeft === 0) setShadowingSprintLeft(45);
                      setShadowingSprintActive(true);
                    }
                  }}
                  className={`inline-flex min-h-[44px] items-center gap-2 rounded-2xl px-4 text-xs font-extrabold ${
                    shadowingSprintActive
                      ? "bg-rose-600 text-white"
                      : "border border-indigo-200 bg-white text-indigo-800 dark:border-indigo-800 dark:bg-slate-800 dark:text-indigo-200"
                  }`}
                >
                  <Clock className="h-4 w-4" />
                  {shadowingSprintActive
                    ? `Sprint Running: ${shadowingSprintLeft}s`
                    : `45s Fluency Sprint (${shadowingSprintLeft}s)`}
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setShadowingSprintActive(false);
                    setShadowingSprintLeft(45);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl border border-slate-200 px-3 text-xs font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  <RotateCcw className="h-3.5 w-3.5" /> Reset Timer
                </button>
              </div>
            </div>
          </div>
        )}

        {/* MODE 3: COMPREHENSION QUIZ */}
        {readerMode === "quiz" && (
          <div className="space-y-4">
            {quizAttempt && (
              <div className="rounded-3xl border border-teal-200 bg-teal-50 p-5 dark:border-teal-900 dark:bg-teal-950/30">
                <p className="font-display text-xl font-extrabold text-teal-900 dark:text-teal-200">
                  Score: {quizAttempt.scorePercent}% ({quizAttempt.correctCount}/
                  {quizAttempt.totalCount})
                </p>
              </div>
            )}

            {activePassage.questions.length === 0 ? (
              <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
                No comprehension questions for this passage yet.
              </div>
            ) : (
              <>
                {activePassage.questions.map((q, qIdx) => {
                  const ansRecord = quizAttempt?.answers?.find(
                    (a) => a.questionId === q.questionId
                  );
                  return (
                    <div
                      key={q.questionId}
                      className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                    >
                      <p className="font-display text-sm font-extrabold">
                        {qIdx + 1}. {q.prompt}
                      </p>
                      <div className="mt-3 space-y-2">
                        {q.options.map((opt) => (
                          <button
                            key={opt}
                            type="button"
                            disabled={Boolean(quizAttempt)}
                            onClick={() =>
                              setQuizAnswers((prev) => ({ ...prev, [q.questionId]: opt }))
                            }
                            className={`w-full rounded-xl border px-3.5 py-2.5 text-left text-xs font-semibold transition ${
                              quizAnswers[q.questionId] === opt
                                ? "border-[#0F766E] bg-teal-50 text-teal-900 dark:border-teal-500 dark:bg-teal-950/50 dark:text-teal-200"
                                : "border-slate-200 hover:bg-slate-50 dark:border-slate-700"
                            }`}
                          >
                            {opt}
                          </button>
                        ))}
                      </div>
                      {ansRecord && (
                        <div
                          className={`mt-3 rounded-xl p-3 text-xs ${
                            ansRecord.isCorrect
                              ? "bg-emerald-50 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200"
                              : "bg-rose-50 text-rose-800 dark:bg-rose-950/40 dark:text-rose-200"
                          }`}
                        >
                          <p className="font-bold">
                            {ansRecord.isCorrect
                              ? "✓ Correct!"
                              : `Correct Answer: ${ansRecord.correctAnswer}`}
                          </p>
                          {ansRecord.explanationBn && (
                            <p className="mt-1">{ansRecord.explanationBn}</p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}

                {!quizAttempt && (
                  <button
                    type="button"
                    disabled={submittingAttempt}
                    onClick={handleSubmitComprehension}
                    className="w-full rounded-2xl bg-[#0F766E] py-3.5 text-sm font-bold text-white hover:bg-[#0D9488]"
                  >
                    {submittingAttempt ? "Checking Answers..." : "Submit Comprehension Answers"}
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* Word Lookup Modal */}
        <ModalWrapper
          open={Boolean(lookupWord)}
          onClose={() => setLookupWord(null)}
          title={lookupWord ? `Word Lookup: ${lookupWord.word}` : ""}
          maxWidth="max-w-md"
        >
          {lookupWord && (
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <p className="font-display text-xl font-extrabold text-[#0F766E] dark:text-teal-400">
                    {lookupLoading ? "Looking up..." : lookupWord.meaningBn || "Meaning not found"}
                  </p>
                  {lookupWord.pronunciation && (
                    <p className="text-xs text-slate-500">
                      /{lookupWord.pronunciation}/ {lookupWord.partOfSpeech}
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
                disabled={lookupWord.inUserVocabulary || savingWord}
                onClick={handleSaveWordToVocab}
                className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] py-3 text-xs font-bold text-white disabled:opacity-60"
              >
                {lookupWord.inUserVocabulary ? (
                  <>
                    <CheckCircle2 className="h-4 w-4" /> Already in Your Vocabulary
                  </>
                ) : (
                  <>
                    <BookmarkPlus className="h-4 w-4" /> Save to My Vocabulary
                  </>
                )}
              </button>
            </div>
          )}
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
            Read, Listen & Comprehend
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
                onClick={() => openPassage(dash.continueReading.id)}
                className="rounded-2xl bg-[#0F766E] px-5 py-2.5 text-xs font-bold text-white"
              >
                Resume Passage
              </button>
            </div>
          )}

          {/* Filters */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[200px] flex-1">
                <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") applyFilter();
                  }}
                  placeholder="Search reading passages..."
                  className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none dark:border-slate-700 dark:bg-[#131C31]"
                />
              </div>
              <select
                value={level}
                onChange={(e) =>
                  setTempLevel(e.target.value === profileReadingLevel ? null : e.target.value)
                }
                className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold dark:border-slate-700 dark:bg-[#131C31]"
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
                  className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold dark:border-slate-700 dark:bg-[#131C31]"
                >
                  <option value="">All Categories</option>
                  {dash.categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              )}
              <button
                type="button"
                onClick={applyFilter}
                className="rounded-2xl bg-[#0F766E] px-4 py-2.5 text-xs font-bold text-white"
              >
                Filter
              </button>
            </div>
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
              {level !== profileReadingLevel
                ? `Temporary level: ${level} (Profile Reading CEFR stays ${profileReadingLevel})`
                : `Profile Reading CEFR: ${profileReadingLevel} · Switching level here is temporary (permanent changes save in Profile)`}
            </p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {passages.map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => openPassage(p.id)}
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
                    {p.categoryName} • {p.sentenceCount} sentences • {p.questionCount} questions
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
                Recent Reading & Quiz History
              </h2>
              <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
                {dash.history.slice(0, 8).map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => openPassage(item.passageId)}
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
