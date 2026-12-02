import React, { useEffect, useState } from "react";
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
import { apiRequest } from "../lib/apiClient";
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
  const [screen, setScreen] = useState<VocabScreen>("dashboard");
  const [returnStack, setReturnStack] = useState<VocabScreen[]>([]);

  // Dashboard & Categories
  const [dash, setDash] = useState<VocabDashboardData | null>(null);
  const [categories, setCategories] = useState<VocabCategory[]>([]);
  const [loadingDash, setLoadingDash] = useState(true);
  const [dashError, setDashError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Daily words & active deck
  const [dailySession, setDailySession] = useState<VocabLearnSession | null>(null);
  const [dailyLoading, setDailyLoading] = useState(false);
  const [dailyError, setDailyError] = useState<string | null>(null);
  const [deck, setDeck] = useState<VocabWord[]>([]);
  const [deckIndex, setDeckIndex] = useState(0);
  const [learnBusy, setLearnBusy] = useState(false);
  const [celebrationOpen, setCelebrationOpen] = useState(false);

  // Review state
  const [reviewSubTab, setReviewSubTab] = useState<ReviewSubTab>("due");
  const [reviewData, setReviewData] = useState<VocabReviewResponse | null>(null);
  const [reviewLoading, setReviewLoading] = useState(false);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [reviewBusy, setReviewBusy] = useState(false);

  // Browser state
  const [browserTitle, setBrowserTitle] = useState("All Words");
  const [browserCategoryId, setBrowserCategoryId] = useState("");
  const [browserSearch, setBrowserSearch] = useState("");
  const [browserLevel, setBrowserLevel] = useState("ALL");
  const [browserPage, setBrowserPage] = useState(1);
  const [browserTotalPages, setBrowserTotalPages] = useState(1);
  const [browserWords, setBrowserWords] = useState<VocabWord[]>([]);
  const [browserLoading, setBrowserLoading] = useState(false);
  const [browserError, setBrowserError] = useState<string | null>(null);

  // Bookmarks state
  const [bookmarks, setBookmarks] = useState<VocabWord[]>([]);
  const [bookmarksLoading, setBookmarksLoading] = useState(false);
  const [bookmarksError, setBookmarksError] = useState<string | null>(null);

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

  // Analytics & History state
  const [analytics, setAnalytics] = useState<VocabProgressAnalytics | null>(null);
  const [historyData, setHistoryData] = useState<VocabHistoryResponse | null>(null);
  const [analyticsLoading, setAnalyticsLoading] = useState(false);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);

  // Settings state
  const [settings, setSettings] = useState<VocabSettings | null>(null);
  const [settingsLoading, setSettingsLoading] = useState(false);
  const [settingsError, setSettingsError] = useState<string | null>(null);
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

  const loadDashboard = async () => {
    setLoadingDash(true);
    setDashError(null);
    try {
      const [d, catRes, settingsRes] = await Promise.all([
        apiRequest<VocabDashboardData>("/api/vocabulary/dashboard"),
        apiRequest<{ categories: VocabCategory[] }>("/api/vocabulary/categories").catch(() => ({
          categories: [],
        })),
        apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings").catch(() => null),
      ]);
      setDash(d);
      setCategories(catRes.categories || d.categories || []);
      if (settingsRes?.settings) {
        setSettings(settingsRes.settings);
      }
    } catch (err) {
      setDashError(err instanceof Error ? err.message : "Failed to load vocabulary dashboard.");
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const fetchDailyWords = async (): Promise<VocabLearnSession | null> => {
    setDailyLoading(true);
    setDailyError(null);
    try {
      const session = await apiRequest<VocabLearnSession>("/api/vocabulary/daily");
      setDailySession(session);
      setDeck(session.words || []);
      return session;
    } catch (err) {
      setDailyError(err instanceof Error ? err.message : "Could not load daily words.");
      return null;
    } finally {
      setDailyLoading(false);
    }
  };

  const openLearnDeck = async () => {
    setDeckIndex(0);
    navigateTo("word_detail");
    await fetchDailyWords();
  };

  const openFlashcards = async () => {
    setDeckIndex(0);
    navigateTo("flashcards");
    await fetchDailyWords();
  };

  const openSentenceBuild = async () => {
    setSentenceIndex(0);
    setSentenceInput("");
    setSentenceResult(null);
    setSentenceError(null);
    navigateTo("sentence");
    await fetchDailyWords();
  };

  const openSpeaking = async () => {
    navigateTo("speaking");
    if (!dailySession) {
      await fetchDailyWords();
    }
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

      if (deckIndex + 1 < deck.length) {
        setDeckIndex((idx) => idx + 1);
      } else {
        setCelebrationOpen(true);
        loadDashboard();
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

  const loadReviewQueue = async (subTab: ReviewSubTab = reviewSubTab) => {
    setReviewLoading(true);
    setReviewError(null);
    try {
      const data = await apiRequest<VocabReviewResponse>(
        `/api/vocabulary/review/due?tab=${subTab}&page=1&limit=30`
      );
      setReviewData(data);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : "Could not load review queue.");
    } finally {
      setReviewLoading(false);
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
      await loadReviewQueue(reviewSubTab);
      loadDashboard();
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
      loadDashboard();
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

  const browserReqIdRef = React.useRef(0);

  const loadBrowserWords = async (
    page = browserPage,
    level = browserLevel,
    catId = browserCategoryId,
    search = browserSearch
  ) => {
    const reqId = ++browserReqIdRef.current;
    setBrowserLoading(true);
    setBrowserError(null);
    try {
      const params = new URLSearchParams({
        page: String(page),
        limit: "20",
        level,
      });
      if (catId) params.set("categoryId", catId);
      if (search.trim()) params.set("search", search.trim());
      const res = await apiRequest<{
        items: VocabWord[];
        page: number;
        totalPages: number;
      }>(`/api/vocabulary/words?${params.toString()}`);
      if (reqId !== browserReqIdRef.current) return;
      setBrowserWords(res.items || []);
      setBrowserPage(res.page || page);
      setBrowserTotalPages(res.totalPages || 1);
    } catch (err) {
      if (reqId !== browserReqIdRef.current) return;
      setBrowserError(err instanceof Error ? err.message : "Failed to load words.");
    } finally {
      if (reqId === browserReqIdRef.current) {
        setBrowserLoading(false);
      }
    }
  };

  const openCategoryWords = (cat: VocabCategory) => {
    setBrowserTitle(cat.name);
    setBrowserCategoryId(cat.id);
    setBrowserSearch("");
    setBrowserLevel("ALL");
    setBrowserPage(1);
    navigateTo("browser");
    loadBrowserWords(1, "ALL", cat.id, "");
  };

  const loadBookmarks = async () => {
    setBookmarksLoading(true);
    setBookmarksError(null);
    try {
      const res = await apiRequest<{ items: VocabWord[] }>("/api/vocabulary/favorites?limit=50");
      setBookmarks(res.items || []);
    } catch (err) {
      setBookmarksError(err instanceof Error ? err.message : "Could not load bookmarked words.");
    } finally {
      setBookmarksLoading(false);
    }
  };

  const loadAnalytics = async () => {
    setAnalyticsLoading(true);
    setAnalyticsError(null);
    try {
      const [data, hist] = await Promise.all([
        apiRequest<VocabProgressAnalytics>("/api/vocabulary/progress"),
        apiRequest<VocabHistoryResponse>("/api/vocabulary/history?page=1&limit=15").catch(() => null),
      ]);
      setAnalytics(data);
      if (hist) setHistoryData(hist);
    } catch (err) {
      setAnalyticsError(err instanceof Error ? err.message : "Could not load analytics.");
    } finally {
      setAnalyticsLoading(false);
    }
  };

  const loadSettings = async () => {
    setSettingsLoading(true);
    setSettingsError(null);
    try {
      const res = await apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings");
      setSettings(res.settings);
    } catch (err) {
      setSettingsError(err instanceof Error ? err.message : "Could not load settings.");
    } finally {
      setSettingsLoading(false);
    }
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
      setBanner({ tone: "success", text: "Vocabulary settings saved." });
      loadDashboard();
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
            loadReviewQueue("due");
          }}
          onOpenFlashcards={openFlashcards}
          onOpenQuiz={() => {
            navigateTo("quiz");
            startQuiz("mixed");
          }}
          onOpenSentenceBuilding={openSentenceBuild}
          onOpenSpeaking={openSpeaking}
          onOpenProgress={() => {
            navigateTo("analytics");
            loadAnalytics();
          }}
          onOpenCategories={() => navigateTo("categories")}
          onOpenCategoryWords={openCategoryWords}
          onOpenBookmarks={() => {
            navigateTo("bookmarks");
            loadBookmarks();
          }}
          onOpenSettings={() => {
            navigateTo("settings");
            loadSettings();
          }}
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
          onRetry={fetchDailyWords}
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
          onRetry={fetchDailyWords}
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
          onSelectTab={(sub) => {
            setReviewSubTab(sub);
            loadReviewQueue(sub);
          }}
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
          onRetryLoad={fetchDailyWords}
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
          onRetryLoadWords={fetchDailyWords}
          onSessionSaved={loadDashboard}
        />
      )}

      {screen === "analytics" && (
        <VocabAnalyticsView
          analytics={analytics}
          historyData={historyData}
          loading={analyticsLoading}
          error={analyticsError}
          onBack={navigateBack}
          onRetry={loadAnalytics}
        />
      )}

      {screen === "categories" && (
        <VocabCategoriesView
          categories={categories}
          loading={loadingDash}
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
            loadBrowserWords(1, browserLevel, browserCategoryId, val);
          }}
          onLevelChange={(lvl) => {
            setBrowserLevel(lvl);
            setBrowserPage(1);
            loadBrowserWords(1, lvl, browserCategoryId, browserSearch);
          }}
          onPageChange={(nextPage) => {
            setBrowserPage(nextPage);
            loadBrowserWords(nextPage, browserLevel, browserCategoryId, browserSearch);
          }}
          onRetry={() => loadBrowserWords(browserPage, browserLevel, browserCategoryId, browserSearch)}
          onOpenDeck={(wordsList, index) => {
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
          onRetry={loadBookmarks}
          onOpenDeck={(wordsList, index) => {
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
          onRetry={loadSettings}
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
