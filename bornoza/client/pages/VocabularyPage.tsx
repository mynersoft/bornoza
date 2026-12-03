import React, { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { CelebrationModal } from "../components/common/UiPrimitives";
import { VocabDashboardView } from "../components/vocabulary/VocabDashboardView";
import {
  VocabAnalyticsView,
  VocabBookmarksView,
  VocabCategoriesView,
  VocabSettingsView,
  VocabWordBrowserView,
} from "../components/vocabulary/VocabExploreAndStatsViews";
import {
  VocabFlashcardsView,
  VocabWordDetailDeckView,
} from "../components/vocabulary/VocabLearnAndFlashcards";
import {
  QuizMode,
  VocabQuizView,
  VocabReviewView,
  VocabSentenceBuildView,
} from "../components/vocabulary/VocabPracticeViews";
import { VocabSpeakingPanel } from "../components/vocabulary/VocabSpeakingPanel";
import { useAuth } from "../context/AuthContext";
import { apiRequest } from "../lib/apiClient";
import { queryClient, queryKeys } from "../lib/queryClient";
import { speakText } from "../lib/speech";
import {
  VocabCategory,
  VocabDashboardData,
  VocabHistoryResponse,
  VocabLearnSession,
  VocabProgressAnalytics,
  VocabQuizQuestion,
  VocabQuizSubmitResponse,
  VocabReviewResponse,
  VocabSentenceCheckResult,
  VocabSettings,
  VocabWord,
} from "../types/api";

type VocabScreen =
  | "dashboard"
  | "word_detail"
  | "flashcards"
  | "review"
  | "quiz"
  | "sentence"
  | "speaking"
  | "analytics"
  | "categories"
  | "browser"
  | "bookmarks"
  | "settings";

type ReviewSubTab = "due" | "difficult" | "learning" | "mastered";

export function VocabularyPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [screen, setScreen] = useState<VocabScreen>("dashboard");
  const [returnStack, setReturnStack] = useState<VocabScreen[]>([]);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Daily words & active deck
  const [deckSource, setDeckSource] = useState<"daily" | "custom">("daily");
  const [dailySession, setDailySession] = useState<VocabLearnSession | null>(null);
  const [deck, setDeck] = useState<VocabWord[]>([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [learnBusy, setLearnBusy] = useState(false);
  const [celebrationOpen, setCelebrationOpen] = useState(false);

  // Review state
  const [reviewSubTab, setReviewSubTab] = useState<ReviewSubTab>("due");
  const [reviewBusy, setReviewBusy] = useState(false);

  // Browser state (with 300ms debounced search)
  const [browserTitle, setBrowserTitle] = useState("All Words");
  const [browserCategoryId, setBrowserCategoryId] = useState("");
  const [browserSearch, setBrowserSearch] = useState("");
  const [debouncedBrowserSearch, setDebouncedBrowserSearch] = useState("");
  const [browserLevel, setBrowserLevel] = useState("ALL");
  const [browserPage, setBrowserPage] = useState(1);
  const [browserWords, setBrowserWords] = useState<VocabWord[]>([]);

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState<VocabWord[]>([]);

  // Quiz state
  const [quizType, setQuizType] = useState<QuizMode>("mixed");
  const [quizQuestions, setQuizQuestions] = useState<VocabQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [activeMatchWordId, setActiveMatchWordId] = useState<string | null>(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizStartTime, setQuizStartTime] = useState(0);
  const [quizResult, setQuizResult] = useState<VocabQuizSubmitResponse | null>(null);
  const [quizLoading, setQuizLoading] = useState(false);
  const [quizSubmitting, setQuizSubmitting] = useState(false);
  const [quizError, setQuizError] = useState<string | null>(null);

  // Sentence Building state
  const [sentenceIndex, setSentenceIndex] = useState(0);
  const [sentenceInput, setSentenceInput] = useState("");
  const [sentenceChecking, setSentenceChecking] = useState(false);
  const [sentenceError, setSentenceError] = useState<string | null>(null);
  const [sentenceResult, setSentenceResult] = useState<VocabSentenceCheckResult | null>(null);

  // Settings state
  const [settings, setSettings] = useState<VocabSettings | null>(null);
  const [settingsSaving, setSettingsSaving] = useState(false);

  const navigateTo = (next: VocabScreen) => {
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

  // Debounce word browser search input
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

  // Queries — enabled only when the corresponding screen needs them
  const dashQuery = useQuery({
    queryKey: queryKeys.vocabDashboard(uid),
    queryFn: ({ signal }) => apiRequest<VocabDashboardData>("/api/vocabulary/dashboard", { signal }),
    enabled: Boolean(firebaseUser?.uid),
    staleTime: 90_000,
  });

  const categoriesQuery = useQuery({
    queryKey: queryKeys.vocabCategories(uid),
    queryFn: ({ signal }) =>
      apiRequest<{ categories: VocabCategory[] }>("/api/vocabulary/categories", { signal }),
    enabled: Boolean(
      firebaseUser?.uid &&
        (screen === "dashboard" || screen === "categories" || screen === "settings")
    ),
    staleTime: 10 * 60_000,
  });

  const settingsQuery = useQuery({
    queryKey: queryKeys.vocabSettings(uid),
    queryFn: ({ signal }) =>
      apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings", { signal }),
    enabled: Boolean(
      firebaseUser?.uid &&
        (screen === "dashboard" ||
          screen === "word_detail" ||
          screen === "flashcards" ||
          screen === "settings")
    ),
    staleTime: 5 * 60_000,
  });

  useEffect(() => {
    if (settingsQuery.data?.settings) {
      setSettings(settingsQuery.data.settings);
    }
  }, [settingsQuery.data]);

  const dailyEnabled = Boolean(
    firebaseUser?.uid &&
      (screen === "sentence" ||
        screen === "speaking" ||
        (deckSource === "daily" && (screen === "word_detail" || screen === "flashcards")))
  );

  const dailyQuery = useQuery({
    queryKey: queryKeys.vocabDaily(uid),
    queryFn: ({ signal }) => apiRequest<VocabLearnSession>("/api/vocabulary/daily", { signal }),
    enabled: dailyEnabled,
    staleTime: 2 * 60_000,
  });

  useEffect(() => {
    if (dailyEnabled && dailyQuery.data) {
      setDailySession(dailyQuery.data);
      setDeck(dailyQuery.data.words || []);
    }
  }, [dailyEnabled, dailyQuery.data]);

  const reviewQuery = useQuery({
    queryKey: queryKeys.vocabReview(uid, reviewSubTab),
    queryFn: ({ signal }) =>
      apiRequest<VocabReviewResponse>(
        `/api/vocabulary/review/due?tab=${reviewSubTab}&page=1&limit=30`,
        { signal }
      ),
    enabled: Boolean(firebaseUser?.uid && screen === "review"),
    staleTime: 60_000,
  });

  const browserQuery = useQuery({
    queryKey: queryKeys.vocabWords(uid, {
      categoryId: browserCategoryId,
      level: browserLevel,
      search: debouncedBrowserSearch,
      page: browserPage,
    }),
    queryFn: ({ signal }) => {
      const params = new URLSearchParams({
        page: String(browserPage),
        limit: "20",
        level: browserLevel,
      });
      if (browserCategoryId) params.set("categoryId", browserCategoryId);
      if (debouncedBrowserSearch) params.set("search", debouncedBrowserSearch);
      return apiRequest<{ items: VocabWord[]; page: number; totalPages: number }>(
        `/api/vocabulary/words?${params.toString()}`,
        { signal }
      );
    },
    enabled: Boolean(firebaseUser?.uid && screen === "browser"),
    staleTime: 2 * 60_000,
  });

  useEffect(() => {
    if (browserQuery.data?.items) {
      setBrowserWords(browserQuery.data.items);
    }
  }, [browserQuery.data]);

  const bookmarksQuery = useQuery({
    queryKey: queryKeys.vocabBookmarks(uid),
    queryFn: ({ signal }) =>
      apiRequest<{ items: VocabWord[] }>("/api/vocabulary/favorites?limit=50", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "bookmarks"),
    staleTime: 2 * 60_000,
  });

  useEffect(() => {
    if (bookmarksQuery.data?.items) {
      setBookmarks(bookmarksQuery.data.items);
    }
  }, [bookmarksQuery.data]);

  const analyticsQuery = useQuery({
    queryKey: queryKeys.vocabProgress(uid),
    queryFn: ({ signal }) =>
      apiRequest<VocabProgressAnalytics>("/api/vocabulary/progress", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "analytics"),
    staleTime: 2 * 60_000,
  });

  const historyQuery = useQuery({
    queryKey: queryKeys.vocabHistory(uid),
    queryFn: ({ signal }) =>
      apiRequest<VocabHistoryResponse>("/api/vocabulary/history?page=1&limit=15", { signal }),
    enabled: Boolean(firebaseUser?.uid && screen === "analytics"),
    staleTime: 2 * 60_000,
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
    setDeckSource("daily");
    setDeckIndex(0);
    navigateTo("word_detail");
  };

  const openFlashcards = () => {
    setDeckSource("daily");
    setDeckIndex(0);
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

  const openSpeaking = () => {
    setDeckSource("daily");
    navigateTo("speaking");
  };

  const handleKnowWord = async (wordId: string, knowsWord: boolean) => {
    if (learnBusy) return;
    setLearnBusy(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ daily: { newWordsDone: number; isGoalCompleted: boolean } }>(
        "/api/vocabulary/learn",
        {
          method: "POST",
          body: { vocabularyId: wordId, knowsWord },
        }
      );

      setDeck((prev) =>
        prev.map((w) =>
          w.id === wordId
            ? {
                ...w,
                status: knowsWord ? "learning" : w.status,
                progress: {
                  status: w.progress?.status || "learning",
                  isFavorite: w.progress?.isFavorite ?? Boolean(w.isFavorite),
                  correctCount: (w.progress?.correctCount || 0) + (knowsWord ? 1 : 0),
                  wrongCount: (w.progress?.wrongCount || 0) + (knowsWord ? 0 : 1),
                  reviewCount: w.progress?.reviewCount || 0,
                  intervalDays: w.progress?.intervalDays || 1,
                  repetition: w.progress?.repetition || 0,
                  learnedAt: new Date().toISOString(),
                },
              }
            : w
        )
      );

      if (res.daily) {
        setDailySession((prev) =>
          prev
            ? {
                ...prev,
                newWordsDone: res.daily.newWordsDone ?? prev.newWordsDone + 1,
                isGoalCompleted: res.daily.isGoalCompleted ?? prev.isGoalCompleted,
              }
            : prev
        );
      }

      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "review"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });

      if (deckIndex + 1 < deck.length) {
        setDeckIndex((idx) => idx + 1);
      } else {
        setCelebrationOpen(true);
        void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDaily(uid) });
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not save word progress.",
      });
    } finally {
      setLearnBusy(false);
    }
  };

  const handleToggleBookmark = async (word: VocabWord) => {
    const nextFav = !(word.progress?.isFavorite ?? word.isFavorite ?? false);
    try {
      await apiRequest("/api/vocabulary/favorites", {
        method: "POST",
        body: { vocabularyId: word.id, isFavorite: nextFav },
      });
      const patchWord = (w: VocabWord): VocabWord =>
        w.id === word.id
          ? {
              ...w,
              isFavorite: nextFav,
              progress: w.progress ? { ...w.progress, isFavorite: nextFav } : w.progress,
            }
          : w;
      setDeck((prev) => prev.map(patchWord));
      setBrowserWords((prev) => prev.map(patchWord));
      if (!nextFav) {
        setBookmarks((prev) => prev.filter((w) => w.id !== word.id));
      } else {
        setBookmarks((prev) => prev.map(patchWord));
      }
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabBookmarks(uid) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "vocabulary", "words"] });
      setBanner({
        tone: "success",
        text: nextFav ? `Saved "${word.word}" to bookmarks.` : `Removed "${word.word}" from bookmarks.`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not update bookmark.",
      });
    }
  };

  const handleSubmitReview = async (vocabularyId: string, quality: 1 | 3 | 4 | 5) => {
    if (reviewBusy) return;
    setReviewBusy(true);
    setBanner(null);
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

  const startQuiz = async (mode: QuizMode = quizType) => {
    setQuizType(mode);
    setQuizLoading(true);
    setQuizError(null);
    setQuizResult(null);
    setQuizAnswers({});
    setActiveMatchWordId(null);
    setQuizIdx(0);
    try {
      const res = await apiRequest<{ quizType: string; questions: VocabQuizQuestion[] }>(
        `/api/vocabulary/quiz?type=${mode}&count=5`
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
      const res = await apiRequest<VocabQuizSubmitResponse>("/api/vocabulary/quiz", {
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

  const handleCheckSentence = async (vocabularyId: string, sentence: string) => {
    if (!sentence.trim() || sentenceChecking) return;
    setSentenceChecking(true);
    setSentenceError(null);
    setSentenceResult(null);
    try {
      const res = await apiRequest<VocabSentenceCheckResult>("/api/vocabulary/sentence-check", {
        method: "POST",
        body: { vocabularyId, sentence: sentence.trim() },
      });
      setSentenceResult(res);
    } catch (err) {
      setSentenceError(err instanceof Error ? err.message : "Could not check sentence.");
    } finally {
      setSentenceChecking(false);
    }
  };

  const openCategoryWords = (cat: VocabCategory) => {
    setBrowserTitle(cat.name);
    setBrowserCategoryId(cat.id);
    setBrowserSearch("");
    setDebouncedBrowserSearch("");
    setBrowserLevel("ALL");
    setBrowserPage(1);
    navigateTo("browser");
  };

  const saveSettings = async (nextSettings: VocabSettings) => {
    setSettingsSaving(true);
    setBanner(null);
    try {
      const res = await apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings", {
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

  return (
    <div className="mx-auto w-full max-w-[640px]">
      {screen === "dashboard" && (
        <VocabDashboardView
          dash={dash}
          categories={categories}
          loading={loadingDash}
          error={dashError}
          banner={banner}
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
          onOpenSpeaking={openSpeaking}
          onOpenProgress={() => navigateTo("analytics")}
          onOpenCategories={() => navigateTo("categories")}
          onOpenCategoryWords={openCategoryWords}
          onOpenBookmarks={() => navigateTo("bookmarks")}
          onOpenSettings={() => navigateTo("settings")}
        />
      )}

      {screen === "word_detail" && (
        <VocabWordDetailDeckView
          deck={deck}
          currentIndex={deckIndex}
          autoPronounce={autoPronounce}
          loading={dailyLoading}
          error={dailyError}
          busy={learnBusy}
          banner={banner}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void dailyQuery.refetch()}
          onMove={(delta) =>
            setDeckIndex((idx) => Math.max(0, Math.min(deck.length - 1, idx + delta)))
          }
          onToggleBookmark={handleToggleBookmark}
          onKnowWord={handleKnowWord}
        />
      )}

      {screen === "flashcards" && (
        <VocabFlashcardsView
          deck={deck}
          currentIndex={deckIndex}
          loading={dailyLoading}
          error={dailyError}
          busy={learnBusy}
          banner={banner}
          onDismissBanner={() => setBanner(null)}
          onBack={navigateBack}
          onRetry={() => void dailyQuery.refetch()}
          onMove={(delta) =>
            setDeckIndex((idx) => Math.max(0, Math.min(deck.length - 1, idx + delta)))
          }
          onKnowWord={handleKnowWord}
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

      {screen === "speaking" && (
        <VocabSpeakingPanel
          targetWords={dailySession?.words || []}
          onBack={navigateBack}
          onRetryLoadWords={() => void dailyQuery.refetch()}
          onSessionSaved={() => {
            void queryClient.invalidateQueries({ queryKey: queryKeys.vocabDashboard(uid) });
            void queryClient.invalidateQueries({ queryKey: queryKeys.vocabProgress(uid) });
            void queryClient.invalidateQueries({ queryKey: queryKeys.vocabHistory(uid) });
            void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
          }}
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
          page={browserPage}
          totalPages={browserTotalPages}
          search={browserSearch}
          level={browserLevel}
          loading={browserLoading}
          error={browserError}
          onBack={navigateBack}
          onSearchChange={(val) => {
            setBrowserSearch(val);
            setBrowserPage(1);
          }}
          onLevelChange={(lvl) => {
            setBrowserLevel(lvl);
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
          onBack={navigateBack}
          onRetry={() => void bookmarksQuery.refetch()}
          onOpenDeck={(wordsList, index) => {
            setDeckSource("custom");
            setDeck(wordsList);
            setDeckIndex(index);
            navigateTo("word_detail");
          }}
          onRemoveBookmark={handleToggleBookmark}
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
    </div>
  );
}
