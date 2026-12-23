"use client";

import React, { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CelebrationModal } from "@/components/common/UiPrimitives";
import { WordLookupModal, useWordLookup } from "@/components/common/WordLookupModal";
import { VocabDashboardView } from "@/components/vocabulary/VocabDashboardView";
import {
  VocabAnalyticsView,
  VocabBookmarksView,
  VocabCategoriesView,
  VocabSettingsView,
  VocabWordBrowserView,
} from "@/components/vocabulary/VocabExploreAndStatsViews";
import {
  VocabFlashcardsView,
  VocabWordDetailDeckView,
} from "@/components/vocabulary/VocabLearnAndFlashcards";
import {
  VocabQuizView,
  VocabReviewView,
  VocabSentenceBuildView,
} from "@/components/vocabulary/VocabPracticeViews";
import { VocabWordEditModal } from "@/components/vocabulary/VocabWordEditModal";
import { useAuth } from "@/components/providers/AuthContext";
import { useDailySync } from "@/components/providers/DailySyncProvider";
import { apiRequest } from "@/lib/apiClient";
import {
  applyPendingVocabCacheToDaily,
  applyPendingVocabCacheToWords,
  markLocalKnownWord,
  queueVocabFavorite,
  queueVocabLearn,
  queueVocabReview,
} from "@/lib/dailySyncQueue";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { evaluateSentenceWithTools } from "@/lib/sentenceChecker";
import { buildWordSeoPath } from "@/lib/seoSlugs";
import { speakText } from "@/lib/speech";

export function VocabularyPage() {
  const { firebaseUser, isAdmin } = useAuth();
  const { syncSettings, pendingCount, syncing, syncNow } = useDailySync();
  const uid = firebaseUser?.uid || "anon";
  const [editingWord, setEditingWord] = useState(null);
  const {
    lookupWord,
    lookupLoading,
    savingWord: savingLookupWord,
    saveFeedback: lookupSaveFeedback,
    handleWordClick,
    closeLookup,
    handleSaveWordToBookmark,
  } = useWordLookup({ uid });

  const [screen, setScreen] = useState("dashboard");
  const [returnStack, setReturnStack] = useState([]);
  const [banner, setBanner] = useState(null);

  // Daily words & active deck
  const [deckSource, setDeckSource] = useState("daily");
  const [dailySession, setDailySession] = useState(null);
  const [deck, setDeck] = useState([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [learnBusy, setLearnBusy] = useState(false);
  const [celebrationOpen, setCelebrationOpen] = useState(false);
  const skipNextDailyDeckSortRef = useRef(false);
  const skipNextHistoryPushRef = useRef(false);

  // Review state
  const [reviewSubTab, setReviewSubTab] = useState("due");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Temporary session-only CEFR & category override (never saved to DB)
  const [tempCefrLevel, setTempCefrLevel] = useState(null);
  const [tempCategoryId, setTempCategoryId] = useState("");
  const [tempBrowserLevel, setTempBrowserLevel] = useState(null);

  // Dashboard instant search (300ms debounced, queries across ALL CEFR levels)
  const [dashboardSearch, setDashboardSearch] = useState("");
  const [debouncedDashboardSearch, setDebouncedDashboardSearch] = useState("");

  // Browser state (with 300ms debounced search)
  const [browserTitle, setBrowserTitle] = useState("All Words");
  const [browserCategoryId, setBrowserCategoryId] = useState("");
  const [browserSearch, setBrowserSearch] = useState("");
  const [debouncedBrowserSearch, setDebouncedBrowserSearch] = useState("");
  const [browserPage, setBrowserPage] = useState(1);
  const [browserWords, setBrowserWords] = useState([]);

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState([]);

  // Quiz state
  const [quizType, setQuizType] = useState("mixed");
  const [quizQuestions, setQuizQuestions] = useState([]);
  const [quizAnswers, setQuizAnswers] = useState({});
  const [activeMatchWordId, setActiveMatchWordId] = useState(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizStartTime, setQuizStartTime] = useState(0);
  const [quizResult, setQuizResult] = useState(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizError, setQuizError] = useState(null);

  // Sentence Building state
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [sentenceInput, setSentenceInput] = useState("");
  const [sentenceChecking, setSentenceChecking] = useState(false);
  const [sentenceError, setSentenceError] = useState(null);
  const [sentenceResult, setSentenceResult] = useState(null);

  // Settings state
  const [settings, setSettings] = useState(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const navigateTo = (next) => {
    setBanner(null);
    setReturnStack((prev) => [...prev, screen]);
    setScreen(next);
  };

  const navigateBack = () => {
    setBanner(null);
    setReturnStack((prev) => {
      const copy = [...prev];
      const target = copy.pop() || "dashboard";
      setScreen(target);
      return copy;
    });
  };

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (skipNextHistoryPushRef.current) {
      skipNextHistoryPushRef.current = false;
      return;
    }
    if (screen === "word_detail" && deck[deckIndex]) {
      const targetPath = buildWordSeoPath(deck[deckIndex]);
      if (targetPath !== "/vocabulary" && window.location.pathname !== targetPath) {
        window.history.pushState(
          { bornozaVocab: true, screen: "word_detail", deckIndex, wordPath: targetPath },
          "",
          targetPath
        );
      }
    } else if (screen !== "word_detail" && window.location.pathname.startsWith("/vocabulary/")) {
      window.history.pushState(
        { bornozaVocab: true, screen: "dashboard" },
        "",
        "/vocabulary"
      );
    }
  }, [screen, deck, deckIndex]);

  useEffect(() => {
    if (typeof window === "undefined") return undefined;
    const handlePopState = () => {
      const pathname = window.location.pathname;
      if (pathname.startsWith("/vocabulary/")) {
        const matchedIdx = deck.findIndex((w) => buildWordSeoPath(w) === pathname);
        if (matchedIdx !== -1) {
          skipNextHistoryPushRef.current = true;
          setScreen("word_detail");
          setDeckIndex(matchedIdx);
          return;
        }
      }
      if (pathname === "/vocabulary" && screen === "word_detail") {
        skipNextHistoryPushRef.current = true;
        setScreen("dashboard");
      }
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [deck, screen]);

  useEffect(() => {
    const trimmed = dashboardSearch.trim();
    if (!trimmed) {
      setDebouncedDashboardSearch("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedDashboardSearch(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [dashboardSearch]);

  useEffect(() => {
    const trimmed = browserSearch.trim();
    if (!trimmed) {
      setDebouncedBrowserSearch("");
      return;
    }
    const timer = window.setTimeout(() => {
      setDebouncedBrowserSearch(trimmed);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [browserSearch]);

  const cefrQuery = useQuery({
    queryKey: queryKeys.studentCefr(uid),
    queryFn: ({ signal }) => apiRequest("/api/v1/student/cefr", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const dashQuery = useQuery({
    queryKey: queryKeys.vocabDashboard(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/dashboard", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const profileVocabLevel =
    cefrQuery.data?.vocabularyLevel ||
    dashQuery.data?.preferredLevel ||
    settings?.preferredLevel ||
    "A1";
  const effectiveVocabLevel = tempCefrLevel || profileVocabLevel;
  const effectiveBrowserLevel = tempBrowserLevel || effectiveVocabLevel;
  const activeTempDailyParam =
    tempCefrLevel && tempCefrLevel !== profileVocabLevel ? tempCefrLevel : null;

  const categoriesQuery = useQuery({
    queryKey: queryKeys.vocabCategories(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/categories", { signal }),
    enabled: Boolean(
      firebaseUser?.uid &&
        (screen === "categories" ||
          screen === "settings" ||
          screen === "browser" ||
          screen === "word_detail" ||
          screen === "flashcards")
    ),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const settingsQuery = useQuery({
    queryKey: queryKeys.vocabSettings(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/settings", { signal }),
    enabled: Boolean(
      firebaseUser?.uid &&
        (screen === "word_detail" || screen === "flashcards" || screen === "settings")
    ),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      setSettings(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  const dailyEnabled = Boolean(
    firebaseUser?.uid &&
      (screen === "sentence" ||
        (deckSource === "daily" && (screen === "word_detail" || screen === "flashcards")))
  );

  const dailyQuery = useQuery({
    queryKey: queryKeys.vocabDaily(uid, activeTempDailyParam, tempCategoryId),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams();
      if (activeTempDailyParam) params.set("level", activeTempDailyParam);
      if (tempCategoryId) params.set("categoryId", tempCategoryId);
      const qs = params.toString();
      return apiRequest(qs ? `/api/vocabulary/daily?${qs}` : "/api/vocabulary/daily", { signal });
    },
    enabled: dailyEnabled,
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (dailyEnabled && dailyQuery.data) {
      if (skipNextDailyDeckSortRef.current) {
        skipNextDailyDeckSortRef.current = false;
        return;
      }
      const mergedDaily =
        activeTempDailyParam || tempCategoryId
          ? {
              ...dailyQuery.data,
              words: applyPendingVocabCacheToWords(uid, dailyQuery.data.words || []),
            }
          : applyPendingVocabCacheToDaily(uid, dailyQuery.data);
      setDailySession(mergedDaily);
      setDeck(mergedDaily.words || []);
    }
  }, [dailyEnabled, dailyQuery.data, activeTempDailyParam, tempCategoryId, uid]);

  const reviewQuery = useQuery({
    queryKey: queryKeys.vocabReview(uid, reviewSubTab),
    queryFn: ({ signal }) =>
      apiRequest(`/api/vocabulary/review/due?tab=${reviewSubTab}&page=1&limit=30`, { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "review"),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const dashboardSearchQuery = useQuery({
    queryKey: queryKeys.vocabWords(uid, {
      scope: "dashboard_search",
      level: "ALL",
      search: debouncedDashboardSearch,
    }),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        page: "1",
        limit: "15",
        level: "ALL",
        search: debouncedDashboardSearch,
      });
      return apiRequest(`/api/vocabulary/words?${params.toString()}`, { signal });
    },
    enabled: Boolean(
      firebaseUser?.uid && screen === "dashboard" && debouncedDashboardSearch.length > 0
    ),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const dashboardSearchWords = React.useMemo(
    () => applyPendingVocabCacheToWords(uid, dashboardSearchQuery.data?.items || []),
    [uid, dashboardSearchQuery.data]
  );

  const browserQuery = useQuery({
    queryKey: queryKeys.vocabWords(uid, {
      categoryId: browserCategoryId,
      level: effectiveBrowserLevel,
      search: debouncedBrowserSearch,
      page: browserPage,
    }),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        page: String(browserPage),
        limit: "20",
        level: effectiveBrowserLevel,
      });
      if (browserCategoryId) params.set("categoryId", browserCategoryId);
      if (debouncedBrowserSearch) params.set("search", debouncedBrowserSearch);
      return apiRequest(`/api/vocabulary/words?${params.toString()}`, { signal });
    },
    enabled: Boolean(firebaseUser?.uid && screen === "browser"),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (browserQuery.data?.items) {
      setBrowserWords(applyPendingVocabCacheToWords(uid, browserQuery.data.items));
    }
  }, [browserQuery.data, uid]);

  const bookmarksQuery = useQuery({
    queryKey: queryKeys.vocabBookmarks(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/favorites?limit=50", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "bookmarks"),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  useEffect(() => {
    if (bookmarksQuery.data?.items) {
      setBookmarks(bookmarksQuery.data.items);
    }
  }, [bookmarksQuery.data]);

  const activeDeckWordId =
    screen === "word_detail" || screen === "flashcards" ? deck[deckIndex]?.id || "" : "";

  useEffect(() => {
    if (!firebaseUser?.uid || !activeDeckWordId) return;
    let cancelled = false;
    apiRequest(`/api/vocabulary/words/${activeDeckWordId}`)
      .then((res) => {
        if (cancelled || !res?.word) return;
        const fresh = res.word;
        const mergeWord = (w) =>
          w.id === fresh.id
            ? {
                ...w,
                ...fresh,
                progress: w.progress || fresh.progress,
              }
            : w;
        setDeck((prev) => prev.map(mergeWord));
        setDailySession((prev) =>
          prev ? { ...prev, words: (prev.words || []).map(mergeWord) } : prev
        );
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [firebaseUser?.uid, activeDeckWordId]);

  const analyticsQuery = useQuery({
    queryKey: queryKeys.vocabProgress(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/progress", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "analytics"),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.vocabHistory(uid),
    queryFn: ({ signal }) => apiRequest("/api/vocabulary/history?page=1&limit=15", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "analytics"),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const dash = dashQuery.data ?? null;
  const categories = categoriesQuery.data?.categories || dash?.categories || [];
  const loadingDash = dashQuery.isLoading;
  const dashError = dashQuery.isError
    ? dashQuery.error instanceof Error
      ? dashQuery.error.message
      : "Failed to load vocabulary dashboard."
    : null;

  const loadDashboard = () => {
    void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
    void dashQuery.refetch();
  };

  const openLearnDeck = () => {
    skipNextDailyDeckSortRef.current = false;
    setDeckSource("daily");
    setDeckIndex(0);
    if (dailyQuery.data) {
      const merged =
        activeTempDailyParam || tempCategoryId
          ? {
              ...dailyQuery.data,
              words: applyPendingVocabCacheToWords(uid, dailyQuery.data.words || []),
            }
          : applyPendingVocabCacheToDaily(uid, dailyQuery.data);
      setDailySession(merged);
      setDeck(merged.words || []);
    }
    navigateTo("word_detail");
  };

  const openFlashcards = () => {
    skipNextDailyDeckSortRef.current = false;
    setDeckSource("daily");
    setDeckIndex(0);
    if (dailyQuery.data) {
      const merged =
        activeTempDailyParam || tempCategoryId
          ? {
              ...dailyQuery.data,
              words: applyPendingVocabCacheToWords(uid, dailyQuery.data.words || []),
            }
          : applyPendingVocabCacheToDaily(uid, dailyQuery.data);
      setDailySession(merged);
      setDeck(merged.words || []);
    }
    navigateTo("flashcards");
  };

  const openSentenceBuild = () => {
    setDeckSource("daily");
    setSentenceIndex(0);
    setSentenceInput("");
    setSentenceResult(null);
    setSentenceError(null);
    navigateTo("sentence");
  };

  const isTempFilterActive = Boolean(activeTempDailyParam || tempCategoryId);
  const isReadOnlyLearnDeck = isTempFilterActive || deckSource === "custom";

  const handleKnowWord = async (wordId, knowsWord) => {
    setBanner(null);

    if (isReadOnlyLearnDeck && knowsWord !== false && screen === "word_detail") {
      if (deckIndex + 1 < deck.length) {
        setDeckIndex((idx) => idx + 1);
      } else {
        navigateBack();
      }
      return;
    }

    const existingWord = deck.find((w) => w.id === wordId);
    const wasAlreadyLearned = Boolean(
      existingWord?.progress?.learnedAt ||
        existingWord?.status === "learning" ||
        existingWord?.status === "mastered"
    );

    const nowIso = new Date().toISOString();
    const patchDeckWords = (list) =>
      (list || []).map((w) =>
        w.id === wordId
          ? {
              ...w,
              status: knowsWord ? "mastered" : "learning",
              progress: {
                status: knowsWord ? "mastered" : w.progress?.status || "learning",
                isFavorite: w.progress?.isFavorite ?? Boolean(w.isFavorite),
                correctCount: (w.progress?.correctCount || 0) + (knowsWord ? 1 : 0),
                wrongCount: (w.progress?.wrongCount || 0) + (knowsWord ? 0 : 1),
                reviewCount: w.progress?.reviewCount || 0,
                intervalDays: w.progress?.intervalDays || 1,
                repetition: w.progress?.repetition || 0,
                learnedAt: w.progress?.learnedAt || nowIso,
              },
            }
          : w
      );

    // 1. Update UI & local state immediately (0ms delay on Next click)
    setDeck((prev) => patchDeckWords(prev));
    const countsTowardDailySession = deckSource === "daily" && !isTempFilterActive;
    if (countsTowardDailySession) {
      setDailySession((prev) => {
        if (!prev) return prev;
        const cap = prev.dailyGoal || deck.length || 5;
        const nextDone = wasAlreadyLearned
          ? prev.newWordsDone || 0
          : Math.min(cap, (prev.newWordsDone || 0) + 1);
        return {
          ...prev,
          words: patchDeckWords(prev.words),
          newWordsDone: nextDone,
          isGoalCompleted: Boolean(prev.isGoalCompleted || nextDone >= cap),
        };
      });

      if (deckIndex + 1 < deck.length) {
        setDeckIndex((idx) => idx + 1);
      } else {
        setCelebrationOpen(true);
      }
    } else {
      setDailySession((prev) => (prev ? { ...prev, words: patchDeckWords(prev.words) } : prev));
      if (deckIndex + 1 < deck.length) {
        setDeckIndex((idx) => idx + 1);
      }
    }

    // Optimistically update TanStack Query cache without re-sorting mid-session
    skipNextDailyDeckSortRef.current = true;
    queryClient.setQueryData(
      queryKeys.vocabDaily(uid, activeTempDailyParam, tempCategoryId),
      (old) => {
        if (!old) return old;
        if (!countsTowardDailySession) {
          return {
            ...old,
            words: patchDeckWords(old.words),
          };
        }
        const cap = old.dailyGoal || old.words?.length || 5;
        const nextDone = wasAlreadyLearned
          ? old.newWordsDone || 0
          : Math.min(cap, (old.newWordsDone || 0) + 1);
        return {
          ...old,
          words: patchDeckWords(old.words),
          newWordsDone: nextDone,
          isGoalCompleted: Boolean(old.isGoalCompleted || nextDone >= cap),
        };
      }
    );

    // 2. Known words are NOT stored in MongoDB or queued for DB sync; keep local-only.
    if (knowsWord !== false) {
      markLocalKnownWord(uid, wordId);
      return;
    }

    // 3. "Don't Know" words go to Smart Review queue (realtime or scheduled).
    if (syncSettings.mode === "realtime") {
      void apiRequest("/api/vocabulary/learn", {
        method: "POST",
        body: { vocabularyId: wordId, knowsWord: false },
      })
        .then(() => {
          void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
          void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "review"] });
          void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
        })
        .catch(() => {
          queueVocabLearn(uid, wordId, false);
        });
      return;
    }

    queueVocabLearn(uid, wordId, false);
  };

  const handleToggleBookmark = async (word, explicitNextFav = null) => {
    const currentFav = Boolean(word.progress?.isFavorite ?? word.isFavorite ?? false);
    const nextFav = typeof explicitNextFav === "boolean" ? explicitNextFav : !currentFav;
    const patchWord = (w) =>
      w.id === word.id
        ? {
            ...w,
            isFavorite: nextFav,
            progress: w.progress
              ? { ...w.progress, isFavorite: nextFav }
              : { status: w.status || "new", isFavorite: nextFav },
          }
        : w;

    setDeck((prev) => prev.map(patchWord));
    setBrowserWords((prev) => prev.map(patchWord));
    queryClient.setQueriesData({ queryKey: ["user", uid, "vocabulary", "words"] }, (old) => {
      if (!old || !Array.isArray(old.items)) return old;
      return { ...old, items: old.items.map(patchWord) };
    });
    if (!nextFav) {
      setBookmarks((prev) => prev.filter((w) => w.id !== word.id));
    } else {
      setBookmarks((prev) => {
        const exists = prev.some((w) => w.id === word.id);
        return exists ? prev.map(patchWord) : [patchWord(word), ...prev];
      });
    }

    queryClient.setQueryData(queryKeys.vocabBookmarks(uid), (old) => {
      if (!old || !Array.isArray(old.items)) return old;
      if (!nextFav) {
        const nextItems = old.items.filter((w) => w.id !== word.id);
        return { ...old, items: nextItems, total: Math.max(0, nextItems.length) };
      }
      const exists = old.items.some((w) => w.id === word.id);
      const nextItems = exists ? old.items.map(patchWord) : [patchWord(word), ...old.items];
      return { ...old, items: nextItems, total: nextItems.length };
    });

    queryClient.setQueryData(queryKeys.vocabDashboard(uid), (old) => {
      if (!old) return old;
      const curCount = Number(old.bookmarksCount || 0);
      return {
        ...old,
        bookmarksCount: Math.max(0, curCount + (nextFav ? 1 : -1)),
      };
    });

    setBanner({
      tone: "success",
      text: nextFav
        ? `Saved "${word.word}" to bookmarks in database.`
        : `Removed "${word.word}" from database & bookmarks.`,
    });

    try {
      if (nextFav) {
        await apiRequest("/api/vocabulary/favorites", {
          method: "POST",
          body: { vocabularyId: word.id, isFavorite: true },
        });
      } else {
        await apiRequest(
          `/api/vocabulary/favorites?vocabularyId=${encodeURIComponent(word.id)}`,
          { method: "DELETE" }
        );
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
    } catch (err) {
      const isOffline =
        (typeof navigator !== "undefined" && !navigator.onLine) ||
        (typeof err?.status === "number" && err.status === 0);
      if (isOffline) {
        queueVocabFavorite(uid, word.id, nextFav);
        setBanner({
          tone: "success",
          text: nextFav
            ? `Offline: queued "${word.word}" to save to bookmarks.`
            : `Offline: queued removal of "${word.word}" from bookmarks.`,
        });
      } else {
        setBanner({
          tone: "error",
          text: err instanceof Error ? err.message : "Could not update bookmark in database.",
        });
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      }
    }
  };

  const handleSubmitReview = async (vocabularyId, quality) => {
    if (reviewBusy) return;
    setBanner(null);

    if (syncSettings.mode !== "realtime") {
      queueVocabReview(uid, vocabularyId, quality);
      queryClient.setQueryData(queryKeys.vocabReview(uid, reviewSubTab), (old) => {
        if (!old || !Array.isArray(old.items)) return old;
        return {
          ...old,
          items: old.items.filter((item) => String(item.id) !== String(vocabularyId)),
        };
      });
      setBanner({ tone: "success", text: "Review cached locally for scheduled sync." });
      return;
    }

    setReviewBusy(true);
    try {
      await apiRequest("/api/vocabulary/review", {
        method: "POST",
        body: { vocabularyId, quality },
      });
      setBanner({ tone: "success", text: "Review saved & schedule updated." });
      await queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "review"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save review.",
      });
    } finally {
      setReviewBusy(false);
    }
  };

  const startQuiz = async (mode = quizType) => {
    setQuizType(mode);
    setQuizLoading(true);
    setQuizError(null);
    setQuizResult(null);
    setQuizAnswers({});
    setActiveMatchWordId(null);
    setQuizIdx(0);
    try {
      const res = await apiRequest(
        `/api/vocabulary/quiz?type=${mode}&count=5&level=${encodeURIComponent(effectiveVocabLevel)}`
      );
      const questions = res.questions || [];
      setQuizQuestions(questions);
      setQuizStartTime(Date.now());
      if (questions[0]?.questionType === "listening") {
        speakText(questions[0].prompt);
      }
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : "Could not generate quiz.");
      setQuizQuestions([]);
    } finally {
      setQuizLoading(false);
    }
  };

  const submitQuiz = async () => {
    if (quizSubmitting) return;
    setQuizSubmitting(true);
    setQuizError(null);
    try {
      const firstQ = quizQuestions[0];
      const answers =
        firstQ?.questionType === "matching" && firstQ.leftItems
          ? firstQ.leftItems.map((item) => ({
              vocabularyId: item.vocabularyId,
              questionType: "matching",
              selectedAnswer: quizAnswers[item.vocabularyId] || "",
            }))
          : quizQuestions.map((q) => ({
              vocabularyId: q.vocabularyId,
              questionType: q.questionType,
              selectedAnswer: quizAnswers[q.vocabularyId] || "",
            }));
      const timeTaken = Math.max(1, Math.round((Date.now() - quizStartTime) / 1000));
      const res = await apiRequest("/api/vocabulary/quiz", {
        method: "POST",
        body: { quizType, timeTaken, answers },
      });
      setQuizResult(res);
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabHistory(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "review"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
    } catch (err) {
      setQuizError(err instanceof Error ? err.message : "Failed to submit quiz.");
    } finally {
      setQuizSubmitting(false);
    }
  };

  const handleCheckSentence = async (vocabularyId, sentence) => {
    const cleanSentence = sentence.trim();
    if (!cleanSentence || sentenceChecking) return;
    setSentenceChecking(true);
    setSentenceError(null);
    setSentenceResult(null);

    const activeWords = dailySession?.words || deck || [];
    const targetWordObj =
      activeWords.find((w) => String(w.id) === String(vocabularyId)) ||
      activeWords[sentenceIndex] ||
      { word: "", meaning: "" };

    try {
      const res = await apiRequest("/api/vocabulary/sentence-check", {
        method: "POST",
        body: { vocabularyId, sentence: cleanSentence },
      });
      if (res && res.checkerMode === "rule_and_tool") {
        setSentenceResult(res);
      } else {
        const localEval = await evaluateSentenceWithTools({
          wordObj: targetWordObj,
          sentence: cleanSentence,
          enableExternalApis: typeof navigator === "undefined" ? true : navigator.onLine,
        });
        setSentenceResult(localEval);
      }
    } catch (err) {
      const status = typeof err?.status === "number" ? err.status : 0;
      const isOffline = typeof navigator !== "undefined" && !navigator.onLine;
      const isNetworkFailure = status === 0;
      if (isOffline || isNetworkFailure) {
        try {
          const fallbackEval = await evaluateSentenceWithTools({
            wordObj: targetWordObj,
            sentence: cleanSentence,
            enableExternalApis: !isOffline,
          });
          setSentenceResult(fallbackEval);
        } catch (fallbackErr) {
          setSentenceError(
            fallbackErr instanceof Error ? fallbackErr.message : "Could not check sentence."
          );
        }
      } else {
        setSentenceError(err instanceof Error ? err.message : "Could not check sentence.");
      }
    } finally {
      setSentenceChecking(false);
    }
  };

  const handleSelectTempCefr = (nextLvl) => {
    setTempCefrLevel(nextLvl === profileVocabLevel ? null : nextLvl);
    if (deckSource === "daily") {
      setDeckIndex(0);
    }
  };

  const openCategoryWords = (cat) => {
    setBrowserTitle(cat.name);
    setBrowserCategoryId(cat.id);
    setBrowserSearch("");
    setDebouncedBrowserSearch("");
    setTempBrowserLevel(null);
    setBrowserPage(1);
    navigateTo("browser");
  };

  const openSearchBrowser = (initialSearch = "") => {
    const clean = String(initialSearch || "").trim();
    setBrowserTitle(clean ? "Search Vocabulary" : "All Words");
    setBrowserCategoryId("");
    setBrowserSearch(clean);
    setDebouncedBrowserSearch(clean);
    setTempBrowserLevel("ALL");
    setBrowserPage(1);
    navigateTo("browser");
  };

  const saveSettings = async (nextSettings) => {
    setSettingsSaving(true);
    setBanner(null);
    try {
      const res = await apiRequest("/api/vocabulary/settings", {
        method: "PUT",
        body: nextSettings,
      });
      setSettings(res.settings);
      queryClient.setQueryData(queryKeys.vocabSettings(uid), res);
      setBanner({ tone: "success", text: "Vocabulary settings saved." });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    } finally {
      setSettingsSaving(false);
    }
  };

  const autoPronounce = settings?.autoPronounce ?? true;
  const dailyLoading = dailyQuery.isLoading;
  const dailyError = dailyQuery.isError
    ? dailyQuery.error instanceof Error
      ? dailyQuery.error.message
      : "Could not load daily words."
    : null;
  const reviewData = reviewQuery.data ?? null;
  const reviewLoading = reviewQuery.isLoading;
  const reviewError = reviewQuery.isError
    ? reviewQuery.error instanceof Error
      ? reviewQuery.error.message
      : "Could not load review queue."
    : null;
  const browserTotalPages = browserQuery.data?.totalPages || 1;
  const browserLoading = browserQuery.isLoading;
  const browserError = browserQuery.isError
    ? browserQuery.error instanceof Error
      ? browserQuery.error.message
      : "Failed to load words."
    : null;
  const bookmarksLoading = bookmarksQuery.isLoading;
  const bookmarksError = bookmarksQuery.isError
    ? bookmarksQuery.error instanceof Error
      ? bookmarksQuery.error.message
      : "Could not load bookmarked words."
    : null;
  const analytics = analyticsQuery.data ?? null;
  const historyData = historyQuery.data ?? null;
  const analyticsLoading = analyticsQuery.isLoading;
  const analyticsError = analyticsQuery.isError
    ? analyticsQuery.error instanceof Error
      ? analyticsQuery.error.message
      : "Could not load analytics."
    : null;
  const settingsLoading = settingsQuery.isLoading && !settings;
  const settingsError = settingsQuery.isError
    ? settingsQuery.error instanceof Error
      ? settingsQuery.error.message
      : "Could not load settings."
    : null;

  const syncStatus = {
    mode: syncSettings.mode,
    syncTime: syncSettings.syncTime,
    pendingCount,
    syncing,
    onSyncNow: async () => {
      try {
        const res = await syncNow();
        setBanner({
          tone: "success",
          text:
            res?.syncedCount > 0
              ? `Synced ${res.syncedCount} cached item(s) to database.`
              : "All daily progress is already synced.",
        });
      } catch (err) {
        setBanner({
          tone: "error",
          text: err instanceof Error ? err.message : "Sync failed. Please try again.",
        });
      }
    },
  };

  return (
    <div className="mx-auto w-full max-w-[640px]">
      {screen === "dashboard" && (
        <VocabDashboardView
          dash={dash}
          categories={categories}
          profileLevel={profileVocabLevel}
          activeLevel={effectiveVocabLevel}
          onSelectTempLevel={handleSelectTempCefr}
          onSelectCategory={openCategoryWords}
          searchQuery={dashboardSearch}
          debouncedSearchQuery={debouncedDashboardSearch}
          searchWords={dashboardSearchWords}
          searchTotal={dashboardSearchQuery.data?.total || 0}
          searchLoading={dashboardSearchQuery.isLoading}
          searchError={
            dashboardSearchQuery.isError
              ? dashboardSearchQuery.error instanceof Error
                ? dashboardSearchQuery.error.message
                : "Could not search vocabulary."
              : null
          }
          onSearchQueryChange={setDashboardSearch}
          onClearSearch={() => {
            setDashboardSearch("");
            setDebouncedDashboardSearch("");
          }}
          onRetrySearch={() => void dashboardSearchQuery.refetch()}
          onOpenSearchBrowser={openSearchBrowser}
          onOpenSearchResultDeck={(wordsList, index) => {
            setDeckSource("custom");
            setDeck(wordsList);
            setDeckIndex(index);
            navigateTo("word_detail");
          }}
          onToggleBookmark={handleToggleBookmark}
          loading={loadingDash}
          error={dashError}
          banner={banner}
          syncStatus={syncStatus}
          onDismissBanner={() => setBanner(null)}
          onRetry={loadDashboard}
          onContinueLearning={openLearnDeck}
          onStartReview={() => {
            setReviewSubTab("due");
            navigateTo("review");
          }}
          onOpenFlashcards={openFlashcards}
          onOpenQuiz={() => {
            navigateTo("quiz");
            startQuiz("mixed");
          }}
          onOpenSentenceBuilding={openSentenceBuild}
          onOpenCategories={() => navigateTo("categories")}
          onOpenBookmarks={() => navigateTo("bookmarks")}
          onOpenSettings={() => navigateTo("settings")}
        />
      )}

      {screen === "word_detail" && (
        <VocabWordDetailDeckView
          deck={deck}
          currentIndex={deckIndex}
          autoPronounce={autoPronounce}
          readOnlyMode={isReadOnlyLearnDeck}
          loading={dailyLoading}
          error={dailyError}
          busy={learnBusy}
          banner={banner}
          syncStatus={syncStatus}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void dailyQuery.refetch()}
          onMove={(delta) =>
            setDeckIndex((idx) => Math.max(0, Math.min(deck.length - 1, idx + delta)))
          }
          onToggleBookmark={handleToggleBookmark}
          onKnowWord={handleKnowWord}
          isAdmin={Boolean(isAdmin)}
          onEditWord={(w) => setEditingWord(w)}
          onWordClick={handleWordClick}
        />
      )}

      {screen === "flashcards" && (
        <VocabFlashcardsView
          deck={deck}
          currentIndex={deckIndex}
          activeLevel={effectiveVocabLevel}
          categories={categories}
          activeCategoryId={tempCategoryId}
          onSelectTempLevel={deckSource === "daily" ? handleSelectTempCefr : undefined}
          onSelectCategory={
            deckSource === "daily"
              ? (nextCatId) => {
                  setTempCategoryId(nextCatId);
                  setDeckIndex(0);
                }
              : undefined
          }
          loading={dailyLoading}
          error={dailyError}
          busy={learnBusy}
          banner={banner}
          syncStatus={syncStatus}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void dailyQuery.refetch()}
          onMove={(delta) =>
            setDeckIndex((idx) => Math.max(0, Math.min(deck.length - 1, idx + delta)))
          }
          onKnowWord={handleKnowWord}
          onToggleBookmark={handleToggleBookmark}
        />
      )}

      {screen === "review" && (
        <VocabReviewView
          selectedTab={reviewSubTab}
          reviewData={reviewData}
          loading={reviewLoading}
          error={reviewError}
          busy={reviewBusy}
          banner={banner}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onSelectTab={(sub) => setReviewSubTab(sub)}
          onSubmitReview={handleSubmitReview}
        />
      )}

      {screen === "quiz" && (
        <VocabQuizView
          quizType={quizType}
          questions={quizQuestions}
          answers={quizAnswers}
          activeMatchingWordId={activeMatchWordId}
          currentIndex={quizIdx}
          result={quizResult}
          loading={quizLoading}
          submitting={quizSubmitting}
          error={quizError}
          onBack={navigateBack}
          onSelectMode={(mode) => startQuiz(mode)}
          onSelectAnswer={(vocabId, option) =>
            setQuizAnswers((prev) => ({ ...prev, [vocabId]: option }))
          }
          onSelectMatchingWord={(vocabId) => setActiveMatchWordId(vocabId)}
          onPairMatching={(vocabId, meaning, nextUnpairedId) => {
            setQuizAnswers((prev) => ({ ...prev, [vocabId]: meaning }));
            setActiveMatchWordId(nextUnpairedId);
          }}
          onMoveQuestion={(delta) =>
            setQuizIdx((i) => Math.max(0, Math.min(quizQuestions.length - 1, i + delta)))
          }
          onSubmitQuiz={submitQuiz}
          onRetryQuiz={() => startQuiz(quizType)}
        />
      )}

      {screen === "sentence" && (
        <VocabSentenceBuildView
          words={dailySession?.words || deck}
          currentIndex={sentenceIndex}
          sentenceInput={sentenceInput}
          checking={sentenceChecking}
          loading={dailyLoading}
          error={sentenceError}
          result={sentenceResult}
          onBack={navigateBack}
          onRetryLoad={() => void dailyQuery.refetch()}
          onChangeSentence={setSentenceInput}
          onMoveWord={(delta) => {
            const list = dailySession?.words || deck;
            setSentenceIndex((idx) => Math.max(0, Math.min(list.length - 1, idx + delta)));
            setSentenceInput("");
            setSentenceResult(null);
            setSentenceError(null);
          }}
          onCheckSentence={handleCheckSentence}
        />
      )}

      {screen === "analytics" && (
        <VocabAnalyticsView
          analytics={analytics}
          historyData={historyData}
          loading={analyticsLoading}
          error={analyticsError}
          onBack={navigateBack}
          onRetry={() => {
            void analyticsQuery.refetch();
            void historyQuery.refetch();
          }}
        />
      )}

      {screen === "categories" && (
        <VocabCategoriesView
          categories={categories}
          loading={loadingDash || categoriesQuery.isLoading}
          error={dashError}
          onBack={navigateBack}
          onRetry={loadDashboard}
          onSelectCategory={openCategoryWords}
        />
      )}

      {screen === "browser" && (
        <VocabWordBrowserView
          title={browserTitle}
          words={browserWords}
          totalWords={browserQuery.data?.total ?? null}
          page={browserPage}
          totalPages={browserTotalPages}
          search={browserSearch}
          level={effectiveBrowserLevel}
          categories={categories}
          categoryId={browserCategoryId}
          profileLevel={profileVocabLevel}
          loading={browserLoading}
          error={browserError}
          onBack={navigateBack}
          onSearchChange={(val) => {
            setBrowserSearch(val);
            setBrowserPage(1);
          }}
          onLevelChange={(lvl) => {
            setTempBrowserLevel(lvl);
            setBrowserPage(1);
          }}
          onCategoryChange={(nextCategoryId, nextTitle) => {
            setBrowserCategoryId(nextCategoryId);
            setBrowserTitle(nextTitle || "All Words");
            setBrowserPage(1);
          }}
          onPageChange={(nextPage) => {
            setBrowserPage(nextPage);
          }}
          onRetry={() => void browserQuery.refetch()}
          onOpenDeck={(wordsList, index) => {
            setDeckSource("custom");
            setDeck(wordsList);
            setDeckIndex(index);
            navigateTo("word_detail");
          }}
        />
      )}

      {screen === "bookmarks" && (
        <VocabBookmarksView
          words={bookmarks}
          loading={bookmarksLoading}
          error={bookmarksError}
          banner={banner}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void bookmarksQuery.refetch()}
          onOpenDeck={(wordsList, index) => {
            setDeckSource("custom");
            setDeck(wordsList);
            setDeckIndex(index);
            navigateTo("word_detail");
          }}
          onRemoveBookmark={(w) => handleToggleBookmark(w, false)}
        />
      )}

      {screen === "settings" && (
        <VocabSettingsView
          settings={settings}
          categories={categories}
          loading={settingsLoading}
          error={settingsError}
          saving={settingsSaving}
          banner={banner}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void settingsQuery.refetch()}
          onSave={saveSettings}
          onSyncBanner={(msg) => setBanner(msg)}
        />
      )}

      <CelebrationModal
        open={celebrationOpen}
        title="Daily Goal Complete!"
        subtitle="You completed today's vocabulary session."
        onClose={() => {
          setCelebrationOpen(false);
          setReturnStack([]);
          setScreen("dashboard");
        }}
      />

      <VocabWordEditModal
        open={Boolean(editingWord)}
        word={editingWord}
        onClose={() => setEditingWord(null)}
        onSaved={(updatedWord) => {
          setDeck((prev) =>
            prev.map((w) => (String(w.id) === String(updatedWord.id) ? { ...w, ...updatedWord } : w))
          );
          setBrowserWords((prev) =>
            prev.map((w) => (String(w.id) === String(updatedWord.id) ? { ...w, ...updatedWord } : w))
          );
          setBookmarks((prev) =>
            prev.map((w) => (String(w.id) === String(updatedWord.id) ? { ...w, ...updatedWord } : w))
          );
          setBanner({ tone: "success", text: `Updated "${updatedWord.word}".` });
        }}
      />

      <WordLookupModal
        lookupWord={lookupWord}
        lookupLoading={lookupLoading}
        savingWord={savingLookupWord}
        saveFeedback={lookupSaveFeedback}
        onClose={closeLookup}
        onSaveToBookmark={handleSaveWordToBookmark}
      />
    </div>
  );
}
