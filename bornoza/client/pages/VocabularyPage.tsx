import React, { useEffect, useState } from "react";
import {
  BarChart3,
  BookOpen,
  CheckCircle2,
  Flame,
  Heart,
  HelpCircle,
  Layers,
  Mic,
  RotateCw,
  Search,
  Settings,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  CefrBadge,
  CelebrationModal,
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "../components/common/UiPrimitives";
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

type VocabTab = "overview" | "learn" | "review" | "browse" | "quiz" | "speaking" | "analytics";

export function VocabularyPage() {
  const [tab, setTab] = useState<VocabTab>("overview");
  const [dash, setDash] = useState<VocabDashboardData | null>(null);
  const [loadingDash, setLoadingDash] = useState(true);
  const [dashError, setDashError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Learn state
  const [learnSession, setLearnSession] = useState<VocabLearnSession | null>(null);
  const [learnIndex, setLearnIndex] = useState(0);
  const [cardFlipped, setCardFlipped] = useState(false);
  const [learnBusy, setLearnBusy] = useState(false);

  // Review state
  const [reviewSubTab, setReviewSubTab] = useState<"due" | "difficult" | "learning" | "mastered">(
    "due"
  );
  const [reviewData, setReviewData] = useState<VocabReviewResponse | null>(null);
  const [reviewIndex, setReviewIndex] = useState(0);
  const [reviewFlipped, setReviewFlipped] = useState(false);
  const [reviewLoading, setReviewLoading] = useState(false);

  // Browse state
  const [words, setWords] = useState<VocabWord[]>([]);
  const [categories, setCategories] = useState<VocabCategory[]>([]);
  const [browseSearch, setBrowseSearch] = useState("");
  const [browseLevel, setBrowseLevel] = useState("ALL");
  const [browseCategory, setBrowseCategory] = useState("");
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [browseLoading, setBrowseLoading] = useState(false);

  // Word Detail & AI Sentence Builder modal
  const [activeWord, setActiveWord] = useState<VocabWord | null>(null);
  const [sentenceInput, setSentenceInput] = useState("");
  const [sentenceChecking, setSentenceChecking] = useState(false);
  const [sentenceResult, setSentenceResult] = useState<VocabSentenceCheckResult | null>(null);

  // Quiz state
  const [quizType, setQuizType] = useState<
    "mixed" | "en_to_bn" | "bn_to_en" | "fill_blank" | "listening" | "matching"
  >("mixed");
  const [quizQuestions, setQuizQuestions] = useState<VocabQuizQuestion[]>([]);
  const [quizAnswers, setQuizAnswers] = useState<Record<string, string>>({});
  const [selectedMatchWordId, setSelectedMatchWordId] = useState<string | null>(null);
  const [quizIdx, setQuizIdx] = useState(0);
  const [quizStartTime, setQuizStartTime] = useState(0);
  const [quizResult, setQuizResult] = useState<VocabQuizSubmitResponse | null>(null);
  const [quizBusy, setQuizBusy] = useState(false);

  // Analytics, History & Settings
  const [analytics, setAnalytics] = useState<VocabProgressAnalytics | null>(null);
  const [historyData, setHistoryData] = useState<VocabHistoryResponse | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [settings, setSettings] = useState<VocabSettings | null>(null);
  const [celebrationOpen, setCelebrationOpen] = useState(false);

  const loadDashboard = async () => {
    setLoadingDash(true);
    setDashError(null);
    try {
      const [d, catRes] = await Promise.all([
        apiRequest<VocabDashboardData>("/api/vocabulary/dashboard"),
        apiRequest<{ categories: VocabCategory[] }>("/api/vocabulary/categories").catch(() => ({
          categories: [],
        })),
      ]);
      setDash(d);
      setCategories(catRes.categories || d.categories || []);
    } catch (err) {
      setDashError(err instanceof Error ? err.message : "Failed to load vocabulary dashboard.");
    } finally {
      setLoadingDash(false);
    }
  };

  useEffect(() => {
    loadDashboard();
  }, []);

  const openLearn = async () => {
    setTab("learn");
    setCardFlipped(false);
    setLearnIndex(0);
    try {
      const session = await apiRequest<VocabLearnSession>("/api/vocabulary/daily");
      setLearnSession(session);
      if (session.words[0]?.word) speakText(session.words[0].word);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load daily words.",
      });
    }
  };

  const openSpeakingTab = async () => {
    setTab("speaking");
    if (!learnSession) {
      apiRequest<VocabLearnSession>("/api/vocabulary/daily")
        .then((session) => setLearnSession(session))
        .catch(() => {});
    }
  };

  const handleRecordLearn = async (knowsWord: boolean) => {
    if (!learnSession) return;
    const current = learnSession.words[learnIndex];
    if (!current || learnBusy) return;
    setLearnBusy(true);
    try {
      const res = await apiRequest<{ daily: { newWordsDone: number; isGoalCompleted: boolean } }>(
        "/api/vocabulary/learn",
        {
          method: "POST",
          body: { vocabularyId: current.id, knowsWord },
        }
      );
      setLearnSession((prev) =>
        prev
          ? {
              ...prev,
              newWordsDone: res.daily?.newWordsDone ?? prev.newWordsDone + 1,
              isGoalCompleted: res.daily?.isGoalCompleted ?? prev.isGoalCompleted,
            }
          : prev
      );
      if (learnIndex + 1 < learnSession.words.length) {
        const nextIdx = learnIndex + 1;
        setLearnIndex(nextIdx);
        setCardFlipped(false);
        if (learnSession.words[nextIdx]?.word) speakText(learnSession.words[nextIdx].word);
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

  const loadReviewQueue = async (subTab = reviewSubTab) => {
    setReviewLoading(true);
    setReviewFlipped(false);
    setReviewIndex(0);
    try {
      const data = await apiRequest<VocabReviewResponse>(
        `/api/vocabulary/review/due?tab=${subTab}&page=1&limit=30`
      );
      setReviewData(data);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load review queue.",
      });
    } finally {
      setReviewLoading(false);
    }
  };

  const handleSubmitReview = async (quality: 0 | 3 | 4 | 5) => {
    const word = reviewData?.items[reviewIndex];
    if (!word) return;
    try {
      await apiRequest("/api/vocabulary/review", {
        method: "POST",
        body: { vocabularyId: word.id, quality },
      });
      if (reviewData && reviewIndex + 1 < reviewData.items.length) {
        setReviewIndex((i) => i + 1);
        setReviewFlipped(false);
      } else {
        setBanner({ tone: "success", text: "Review session complete! Refreshing queue..." });
        await loadReviewQueue(reviewSubTab);
        loadDashboard();
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save review.",
      });
    }
  };

  const loadBrowseWords = async (fav = favoritesOnly) => {
    setBrowseLoading(true);
    try {
      if (fav) {
        const res = await apiRequest<{ items: VocabWord[] }>("/api/vocabulary/favorites?limit=40");
        setWords(res.items || []);
      } else {
        const params = new URLSearchParams({
          page: "1",
          limit: "30",
          level: browseLevel,
        });
        if (browseCategory) params.set("categoryId", browseCategory);
        if (browseSearch.trim()) params.set("search", browseSearch.trim());
        const res = await apiRequest<{ items: VocabWord[] }>(
          `/api/vocabulary/words?${params.toString()}`
        );
        setWords(res.items || []);
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to load words.",
      });
    } finally {
      setBrowseLoading(false);
    }
  };

  const toggleFavorite = async (word: VocabWord) => {
    const next = !(word.progress?.isFavorite ?? word.isFavorite ?? false);
    try {
      await apiRequest("/api/vocabulary/favorites", {
        method: "POST",
        body: { vocabularyId: word.id, isFavorite: next },
      });
      setWords((prev) =>
        prev.map((w) =>
          w.id === word.id
            ? {
                ...w,
                isFavorite: next,
                progress: w.progress ? { ...w.progress, isFavorite: next } : w.progress,
              }
            : w
        )
      );
      if (activeWord?.id === word.id) {
        setActiveWord((w) =>
          w
            ? {
                ...w,
                isFavorite: next,
                progress: w.progress ? { ...w.progress, isFavorite: next } : w.progress,
              }
            : null
        );
      }
    } catch {
      // ignore
    }
  };

  const handleSentenceCheck = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWord || !sentenceInput.trim()) return;
    setSentenceChecking(true);
    setSentenceResult(null);
    try {
      const res = await apiRequest<VocabSentenceCheckResult>("/api/vocabulary/sentence-check", {
        method: "POST",
        body: { vocabularyId: activeWord.id, sentence: sentenceInput.trim() },
      });
      setSentenceResult(res);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not check sentence.",
      });
    } finally {
      setSentenceChecking(false);
    }
  };

  const startQuiz = async () => {
    setQuizBusy(true);
    setQuizResult(null);
    setQuizAnswers({});
    setSelectedMatchWordId(null);
    setQuizIdx(0);
    try {
      const res = await apiRequest<{ quizType: string; questions: VocabQuizQuestion[] }>(
        `/api/vocabulary/quiz?type=${quizType}&count=8`
      );
      setQuizQuestions(res.questions || []);
      setQuizStartTime(Date.now());
      if (res.questions[0]?.questionType === "listening") {
        speakText(res.questions[0].prompt);
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not generate quiz.",
      });
    } finally {
      setQuizBusy(false);
    }
  };

  const submitQuiz = async () => {
    setQuizBusy(true);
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
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to submit quiz.",
      });
    } finally {
      setQuizBusy(false);
    }
  };

  const loadAnalytics = async () => {
    setTab("analytics");
    try {
      const [data, hist] = await Promise.all([
        apiRequest<VocabProgressAnalytics>("/api/vocabulary/progress"),
        apiRequest<VocabHistoryResponse>("/api/vocabulary/history?page=1&limit=15").catch(() => null),
      ]);
      setAnalytics(data);
      if (hist) setHistoryData(hist);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load analytics.",
      });
    }
  };

  const openSettingsModal = async () => {
    setSettingsOpen(true);
    try {
      const res = await apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings");
      setSettings(res.settings);
    } catch {
      // keep null
    }
  };

  const saveSettings = async () => {
    if (!settings) return;
    try {
      const res = await apiRequest<{ settings: VocabSettings }>("/api/vocabulary/settings", {
        method: "PUT",
        body: settings,
      });
      setSettings(res.settings);
      setSettingsOpen(false);
      setBanner({ tone: "success", text: "Vocabulary preferences saved." });
      loadDashboard();
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to save settings.",
      });
    }
  };

  useEffect(() => {
    if (tab === "browse") loadBrowseWords(favoritesOnly);
  }, [tab, browseLevel, browseCategory, favoritesOnly]);

  return (
    <div className="space-y-5">
      {/* Emerald Hero Banner matching VocabTheme.kt */}
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#064E3B] via-[#0E6B3B] to-[#15803D] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <BookOpen className="h-3.5 w-3.5" /> Vocabulary Mastery Hub
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Build Lasting Word Power
          </h1>
          <p className="mt-1 text-sm text-emerald-100/90">
            Daily flashcards, SM-2 spaced repetition, quizzes & AI sentence checker.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-center backdrop-blur-xs">
            <p className="font-display text-xl font-extrabold">
              {dash ? `${dash.newWordsDone}/${dash.dailyGoal}` : "--"}
            </p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
              Today Goal
            </p>
          </div>
          <div className="rounded-2xl bg-white/15 px-4 py-2.5 text-center backdrop-blur-xs">
            <p className="font-display text-xl font-extrabold">{dash?.dueReviews ?? "--"}</p>
            <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-100">
              Due Review
            </p>
          </div>
          <button
            type="button"
            onClick={openSettingsModal}
            className="flex h-11 w-11 items-center justify-center rounded-2xl bg-white/15 text-white transition hover:bg-white/25"
            aria-label="Vocabulary settings"
          >
            <Settings className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex gap-2 overflow-x-auto pb-1">
        {(
          [
            { id: "overview", label: "Overview", icon: Sparkles },
            { id: "learn", label: "Learn Daily", icon: Layers },
            { id: "review", label: "SRS Review", icon: RotateCw },
            { id: "browse", label: "Browse & Saved", icon: Search },
            { id: "quiz", label: "Quiz Arena", icon: HelpCircle },
            { id: "speaking", label: "Speaking", icon: Mic },
            { id: "analytics", label: "Analytics", icon: BarChart3 },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => {
              if (id === "learn") openLearn();
              else if (id === "review") {
                setTab("review");
                loadReviewQueue(reviewSubTab);
              } else if (id === "speaking") openSpeakingTab();
              else if (id === "analytics") loadAnalytics();
              else setTab(id);
            }}
            className={`inline-flex shrink-0 items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-bold transition ${
              tab === id
                ? "bg-[#0E6B3B] text-white shadow-sm"
                : "border border-slate-200 bg-white text-slate-600 hover:bg-slate-50 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
            }`}
          >
            <Icon className="h-4 w-4" />
            {label}
          </button>
        ))}
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.text}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* TAB 1: OVERVIEW */}
      {tab === "overview" && (
        <>
          {loadingDash ? (
            <LoadingSkeleton rows={3} />
          ) : dashError ? (
            <ErrorCard message={dashError} onRetry={loadDashboard} />
          ) : (
            dash && (
              <div className="space-y-6">
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                  {[
                    {
                      label: "Words Learned",
                      value: dash.totalLearned,
                      sub: `${dash.masteredCount} mastered`,
                      color: "text-[#0E6B3B] dark:text-emerald-400",
                    },
                    {
                      label: "Due Reviews",
                      value: dash.dueReviews,
                      sub: `${dash.reviewedToday} reviewed today`,
                      color: "text-amber-600 dark:text-amber-400",
                    },
                    {
                      label: "Daily Words",
                      value: `${dash.newWordsDone}/${dash.dailyGoal}`,
                      sub: dash.isGoalCompleted ? "Goal achieved!" : "Keep learning",
                      color: "text-blue-600 dark:text-blue-400",
                    },
                    {
                      label: "Vocab Streak",
                      value: `${dash.streak}d`,
                      sub: "Consistent days",
                      color: "text-orange-600 dark:text-orange-400",
                    },
                  ].map((stat) => (
                    <div
                      key={stat.label}
                      className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
                    >
                      <p className="text-xs font-bold uppercase tracking-wider text-slate-400">
                        {stat.label}
                      </p>
                      <p className={`mt-2 font-display text-3xl font-extrabold ${stat.color}`}>
                        {stat.value}
                      </p>
                      <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">{stat.sub}</p>
                    </div>
                  ))}
                </div>

                <div className="grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={openLearn}
                    className="flex items-center justify-between rounded-3xl bg-[#E6F4EC] p-6 text-left transition hover:brightness-95 dark:bg-[#133A29]"
                  >
                    <div>
                      <p className="font-display text-lg font-extrabold text-[#0E6B3B] dark:text-emerald-300">
                        Start Daily Word Session
                      </p>
                      <p className="mt-1 text-xs text-emerald-900/75 dark:text-emerald-100/80">
                        Learn {dash.dailyGoal} curated words with Bangla examples & audio
                      </p>
                    </div>
                    <Layers className="h-8 w-8 text-[#0E6B3B] dark:text-emerald-300" />
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      setTab("review");
                      loadReviewQueue("due");
                    }}
                    className="flex items-center justify-between rounded-3xl bg-amber-50 p-6 text-left transition hover:brightness-95 dark:bg-amber-950/35"
                  >
                    <div>
                      <p className="font-display text-lg font-extrabold text-amber-800 dark:text-amber-300">
                        Review Due Flashcards ({dash.dueReviews})
                      </p>
                      <p className="mt-1 text-xs text-amber-900/75 dark:text-amber-200/80">
                        Strengthen memory before words fade using spaced repetition
                      </p>
                    </div>
                    <RotateCw className="h-8 w-8 text-amber-600 dark:text-amber-300" />
                  </button>
                </div>

                {/* Categories */}
                {categories.length > 0 && (
                  <div>
                    <h2 className="mb-3 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                      Explore Word Categories
                    </h2>
                    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      {categories.map((cat) => (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => {
                            setBrowseCategory(cat.id);
                            setFavoritesOnly(false);
                            setTab("browse");
                          }}
                          className="flex items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left transition hover:border-emerald-300 dark:border-slate-800 dark:bg-[#131C31]"
                        >
                          <div>
                            <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                              {cat.name}
                            </p>
                            <p className="mt-0.5 line-clamp-1 text-xs text-slate-500 dark:text-slate-400">
                              {cat.description || "Curated vocabulary pack"}
                            </p>
                          </div>
                          <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                            {cat.totalWordCount || cat.wordCount}
                          </span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )
          )}
        </>
      )}

      {/* TAB 2: LEARN DAILY FLASHCARDS */}
      {tab === "learn" && (
        <div className="mx-auto max-w-2xl space-y-4">
          {!learnSession ? (
            <LoadingSkeleton rows={2} />
          ) : learnSession.words.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#131C31]">
              <p className="font-display text-lg font-bold">No words assigned right now.</p>
              <button
                type="button"
                onClick={() => setTab("browse")}
                className="mt-4 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white"
              >
                Browse All Words
              </button>
            </div>
          ) : (
            (() => {
              const word = learnSession.words[learnIndex];
              if (!word) return null;
              return (
                <div className="space-y-4">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                    <span>
                      Word {learnIndex + 1} of {learnSession.words.length}
                    </span>
                    <span>
                      Daily Progress: {learnSession.newWordsDone}/{learnSession.dailyGoal}
                    </span>
                  </div>

                  <div
                    onClick={() => setCardFlipped((f) => !f)}
                    className="cursor-pointer rounded-[32px] border border-slate-200 bg-white p-8 text-center shadow-md transition hover:shadow-lg dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <div className="flex items-center justify-between">
                      <CefrBadge level={word.level} />
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleFavorite(word);
                          }}
                          className="rounded-full p-2 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                          aria-label="Favorite word"
                        >
                          <Heart
                            className={`h-5 w-5 ${
                              word.progress?.isFavorite || word.isFavorite
                                ? "fill-rose-500 text-rose-500"
                                : ""
                            }`}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            speakText(word.word);
                          }}
                          className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                          aria-label="Speak word"
                        >
                          <Volume2 className="h-5 w-5" />
                        </button>
                      </div>
                    </div>

                    <h2 className="mt-6 font-display text-4xl font-extrabold text-slate-900 dark:text-white">
                      {word.word}
                    </h2>
                    <p className="mt-2 text-sm text-slate-500">
                      {word.pronunciation ? `/${word.pronunciation}/ • ` : ""}
                      {word.partOfSpeech}
                    </p>

                    {!cardFlipped ? (
                      <p className="mt-8 text-xs font-bold uppercase tracking-wider text-[#0E6B3B] dark:text-emerald-400">
                        Tap card to reveal Bangla meaning & examples
                      </p>
                    ) : (
                      <div className="mt-6 space-y-4 border-t border-slate-100 pt-6 text-left dark:border-slate-800">
                        <div className="text-center">
                          <p className="text-xs font-bold uppercase text-slate-400">Meaning</p>
                          <p className="mt-1 font-display text-2xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                            {word.meaning}
                          </p>
                        </div>

                        {word.examples.length > 0 && (
                          <div className="space-y-2 rounded-2xl bg-slate-50 p-4 dark:bg-slate-900">
                            {word.examples.slice(0, 2).map((ex, i) => (
                              <div key={i}>
                                <p className="text-sm font-semibold text-slate-800 dark:text-slate-100">
                                  "{ex.en}"
                                </p>
                                <p className="text-xs text-slate-500 dark:text-slate-400">
                                  {ex.bn}
                                </p>
                              </div>
                            ))}
                          </div>
                        )}

                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setActiveWord(word);
                            setSentenceInput("");
                            setSentenceResult(null);
                          }}
                          className="w-full rounded-xl border border-emerald-200 py-2 text-xs font-bold text-[#0E6B3B] hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-300"
                        >
                          Practice Writing a Sentence with AI
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-3">
                    <button
                      type="button"
                      disabled={learnBusy}
                      onClick={() => handleRecordLearn(false)}
                      className="rounded-2xl border border-amber-200 bg-amber-50 py-3.5 text-sm font-extrabold text-amber-800 transition hover:bg-amber-100 disabled:opacity-60 dark:border-amber-900/50 dark:bg-amber-950/40 dark:text-amber-200"
                    >
                      Still Learning
                    </button>
                    <button
                      type="button"
                      disabled={learnBusy}
                      onClick={() => handleRecordLearn(true)}
                      className="rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-extrabold text-white shadow-md transition hover:bg-[#0B552F] disabled:opacity-60"
                    >
                      I Know This
                    </button>
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* TAB 3: SRS REVIEW */}
      {tab === "review" && (
        <div className="mx-auto max-w-2xl space-y-4">
          <div className="grid grid-cols-4 gap-2">
            {(["due", "difficult", "learning", "mastered"] as const).map((sub) => (
              <button
                key={sub}
                type="button"
                onClick={() => {
                  setReviewSubTab(sub);
                  loadReviewQueue(sub);
                }}
                className={`rounded-2xl border py-2 text-xs font-bold capitalize transition ${
                  reviewSubTab === sub
                    ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                    : "border-slate-200 bg-white text-slate-600 dark:border-slate-800 dark:bg-[#131C31] dark:text-slate-300"
                }`}
              >
                {sub} ({reviewData?.counts?.[sub] ?? 0})
              </button>
            ))}
          </div>

          {reviewLoading ? (
            <LoadingSkeleton rows={2} />
          ) : !reviewData || reviewData.items.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center dark:border-slate-800 dark:bg-[#131C31]">
              <CheckCircle2 className="mx-auto h-10 w-10 text-emerald-500" />
              <p className="mt-2 font-display text-lg font-bold">
                Nothing due in "{reviewSubTab}"!
              </p>
              <p className="mt-1 text-xs text-slate-500">
                Learn more daily words or switch tabs to keep practicing.
              </p>
            </div>
          ) : (
            (() => {
              const card = reviewData.items[reviewIndex];
              if (!card) return null;
              return (
                <div className="space-y-4">
                  <p className="text-center text-xs font-bold text-slate-500">
                    Card {reviewIndex + 1} of {reviewData.items.length}
                  </p>
                  <div
                    onClick={() => setReviewFlipped(true)}
                    className="cursor-pointer rounded-[32px] border border-slate-200 bg-white p-8 text-center shadow-md dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <div className="flex items-center justify-between">
                      <CefrBadge level={card.level} />
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakText(card.word);
                        }}
                        className="rounded-full bg-emerald-50 p-2 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                      >
                        <Volume2 className="h-5 w-5" />
                      </button>
                    </div>
                    <h2 className="mt-5 font-display text-3xl font-extrabold">{card.word}</h2>
                    {card.pronunciation && (
                      <p className="mt-1 text-xs text-slate-500">/{card.pronunciation}/</p>
                    )}

                    {reviewFlipped ? (
                      <div className="mt-6 border-t border-slate-100 pt-5 dark:border-slate-800">
                        <p className="font-display text-2xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                          {card.meaning}
                        </p>
                        {card.examples[0] && (
                          <p className="mt-3 text-xs text-slate-600 dark:text-slate-300">
                            "{card.examples[0].en}" — {card.examples[0].bn}
                          </p>
                        )}
                      </div>
                    ) : (
                      <p className="mt-6 text-xs font-bold text-[#0E6B3B] dark:text-emerald-400">
                        Tap to reveal answer
                      </p>
                    )}
                  </div>

                  {reviewFlipped && (
                    <div className="grid grid-cols-4 gap-2">
                      {[
                        { q: 0 as const, label: "Again", cls: "bg-rose-600 hover:bg-rose-700" },
                        { q: 3 as const, label: "Hard", cls: "bg-amber-600 hover:bg-amber-700" },
                        { q: 4 as const, label: "Good", cls: "bg-emerald-600 hover:bg-emerald-700" },
                        { q: 5 as const, label: "Easy", cls: "bg-blue-600 hover:bg-blue-700" },
                      ].map((btn) => (
                        <button
                          key={btn.q}
                          type="button"
                          onClick={() => handleSubmitReview(btn.q)}
                          className={`rounded-2xl py-3 text-xs font-extrabold text-white transition ${btn.cls}`}
                        >
                          {btn.label}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* TAB 4: BROWSE & FAVORITES */}
      {tab === "browse" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px]">
              <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={browseSearch}
                onChange={(e) => setBrowseSearch(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") loadBrowseWords(favoritesOnly);
                }}
                placeholder="Search English word or Bangla meaning..."
                className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-[#131C31] dark:text-white"
              />
            </div>

            <select
              value={browseLevel}
              onChange={(e) => setBrowseLevel(e.target.value)}
              className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold dark:border-slate-700 dark:bg-[#131C31]"
            >
              {["ALL", "A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
                <option key={l} value={l}>
                  Level: {l}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => setFavoritesOnly((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-2xl border px-3.5 py-2.5 text-xs font-bold transition ${
                favoritesOnly
                  ? "border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                  : "border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-300"
              }`}
            >
              <Heart className={`h-4 w-4 ${favoritesOnly ? "fill-rose-500 text-rose-500" : ""}`} />
              Saved
            </button>

            <button
              type="button"
              onClick={() => loadBrowseWords(favoritesOnly)}
              className="rounded-2xl bg-[#0E6B3B] px-4 py-2.5 text-xs font-bold text-white"
            >
              Search
            </button>
          </div>

          {browseLoading ? (
            <LoadingSkeleton rows={3} />
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {words.map((w) => (
                <div
                  key={w.id}
                  onClick={() => {
                    setActiveWord(w);
                    setSentenceInput("");
                    setSentenceResult(null);
                  }}
                  className="cursor-pointer rounded-3xl border border-slate-200 bg-white p-4 transition hover:border-emerald-300 dark:border-slate-800 dark:bg-[#131C31]"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                          {w.word}
                        </h3>
                        <CefrBadge level={w.level} />
                      </div>
                      <p className="mt-1 text-sm font-semibold text-[#0E6B3B] dark:text-emerald-400">
                        {w.meaning}
                      </p>
                    </div>
                    <div className="flex gap-1">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          speakText(w.word);
                        }}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleFavorite(w);
                        }}
                        className="rounded-full p-1.5 text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                      >
                        <Heart
                          className={`h-4 w-4 ${
                            w.progress?.isFavorite || w.isFavorite
                              ? "fill-rose-500 text-rose-500"
                              : ""
                          }`}
                        />
                      </button>
                    </div>
                  </div>
                  <p className="mt-2 text-[11px] text-slate-400">
                    {w.partOfSpeech} {w.categoryName ? `• ${w.categoryName}` : ""}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: QUIZ ARENA */}
      {tab === "quiz" && (
        <div className="mx-auto max-w-2xl space-y-4">
          {quizResult ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <div className="text-center">
                <span className="inline-flex rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-[#0E6B3B]">
                  Quiz Completed
                </span>
                <h2 className="mt-3 font-display text-3xl font-extrabold">
                  Score: {quizResult.score}%
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  {quizResult.correctAnswers} correct out of {quizResult.totalQuestions} in{" "}
                  {quizResult.timeTaken}s
                </p>
              </div>

              <div className="mt-5 space-y-2">
                {quizResult.results.map((r, i) => (
                  <div
                    key={i}
                    className={`rounded-2xl border p-3 text-xs ${
                      r.isCorrect
                        ? "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900/50 dark:bg-emerald-950/30"
                        : "border-rose-200 bg-rose-50/70 dark:border-rose-900/50 dark:bg-rose-950/30"
                    }`}
                  >
                    <p className="font-bold">
                      {r.word} — {r.meaning}
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                      Your answer: {r.selectedAnswer || "(skipped)"} • Correct: {r.correctAnswer}
                    </p>
                  </div>
                ))}
              </div>

              <button
                type="button"
                onClick={() => {
                  setQuizResult(null);
                  setQuizQuestions([]);
                }}
                className="mt-5 w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white"
              >
                Take Another Quiz
              </button>
            </div>
          ) : quizQuestions.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
              <h2 className="font-display text-xl font-extrabold">Start Vocabulary Quiz</h2>
              <p className="mt-1 text-xs text-slate-500">
                Choose a quiz format to test meaning, spelling, context, or listening.
              </p>

              <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {[
                  { id: "mixed", label: "Mixed Challenge" },
                  { id: "en_to_bn", label: "English → Bangla" },
                  { id: "bn_to_en", label: "Bangla → English" },
                  { id: "fill_blank", label: "Fill in the Blank" },
                  { id: "listening", label: "Audio Listening" },
                  { id: "matching", label: "Matching Pairs" },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setQuizType(opt.id as typeof quizType)}
                    className={`rounded-2xl border p-3 text-xs font-bold transition ${
                      quizType === opt.id
                        ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/50 dark:text-emerald-300"
                        : "border-slate-200 dark:border-slate-700"
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <button
                type="button"
                disabled={quizBusy}
                onClick={startQuiz}
                className="mt-5 w-full rounded-2xl bg-[#0E6B3B] py-3.5 text-sm font-bold text-white hover:bg-[#0B552F] disabled:opacity-60"
              >
                {quizBusy ? "Preparing Quiz..." : "Start Quiz"}
              </button>
            </div>
          ) : quizQuestions[0]?.questionType === "matching" && quizQuestions[0].leftItems ? (
            (() => {
              const mq = quizQuestions[0];
              const leftItems = mq.leftItems || [];
              const rightItems = mq.rightItems || [];
              return (
                <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
                  <div className="flex items-center justify-between">
                    <h3 className="font-display text-lg font-extrabold">Match Words with Meanings</h3>
                    <span className="text-xs font-bold text-slate-500">
                      {Object.keys(quizAnswers).length}/{leftItems.length} paired
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-500">
                    Tap an English word on the left, then tap its matching Bangla meaning on the right.
                  </p>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2">
                    <div className="space-y-2">
                      {leftItems.map((item) => {
                        const isSelected = selectedMatchWordId === item.vocabularyId;
                        const pairedMeaning = quizAnswers[item.vocabularyId];
                        return (
                          <button
                            key={item.vocabularyId}
                            type="button"
                            onClick={() => setSelectedMatchWordId(item.vocabularyId)}
                            className={`w-full rounded-2xl border p-3 text-left transition ${
                              isSelected
                                ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-200"
                                : pairedMeaning
                                  ? "border-emerald-200 bg-emerald-50/50 dark:border-emerald-800 dark:bg-emerald-950/20"
                                  : "border-slate-200 dark:border-slate-700"
                            }`}
                          >
                            <p className="text-sm font-extrabold">{item.word}</p>
                            {pairedMeaning && (
                              <p className="mt-0.5 text-[11px] font-semibold text-[#0E6B3B] dark:text-emerald-400">
                                → {pairedMeaning}
                              </p>
                            )}
                          </button>
                        );
                      })}
                    </div>

                    <div className="space-y-2">
                      {rightItems.map((opt) => {
                        const usedBy = Object.entries(quizAnswers).find(
                          ([, val]) => val === opt.meaning
                        )?.[0];
                        return (
                          <button
                            key={opt.optionId}
                            type="button"
                            onClick={() => {
                              const targetWordId =
                                selectedMatchWordId ||
                                leftItems.find((li) => !quizAnswers[li.vocabularyId])?.vocabularyId;
                              if (!targetWordId) return;
                              setQuizAnswers((prev) => ({
                                ...prev,
                                [targetWordId]: opt.meaning,
                              }));
                              setSelectedMatchWordId(null);
                            }}
                            className={`w-full rounded-2xl border p-3 text-left text-sm font-semibold transition ${
                              usedBy
                                ? "border-emerald-300 bg-emerald-50 text-[#0E6B3B] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                            }`}
                          >
                            {opt.meaning}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={quizBusy}
                    onClick={submitQuiz}
                    className="mt-5 w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white"
                  >
                    {quizBusy ? "Grading..." : "Submit Matching Pairs"}
                  </button>
                </div>
              );
            })()
          ) : (
            (() => {
              const q = quizQuestions[quizIdx];
              if (!q) return null;
              const selected = quizAnswers[q.vocabularyId] || "";
              return (
                <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#131C31]">
                  <div className="flex items-center justify-between text-xs font-bold text-slate-500">
                    <span>
                      Question {quizIdx + 1} of {quizQuestions.length}
                    </span>
                    <span className="uppercase">{q.questionType.replace(/_/g, " ")}</span>
                  </div>

                  {q.questionType === "listening" ? (
                    <div className="my-6 text-center">
                      <button
                        type="button"
                        onClick={() => speakText(q.prompt)}
                        className="inline-flex items-center gap-2 rounded-full bg-[#0E6B3B] px-6 py-3 text-sm font-bold text-white"
                      >
                        <Volume2 className="h-5 w-5" /> Play Word Audio
                      </button>
                      {q.hint && <p className="mt-2 text-xs text-slate-500">Hint: {q.hint}</p>}
                    </div>
                  ) : (
                    <div className="my-5">
                      <h3 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
                        {q.prompt}
                      </h3>
                      {q.hint && <p className="mt-1 text-xs text-slate-500">{q.hint}</p>}
                    </div>
                  )}

                  <div className="space-y-2.5">
                    {q.options.map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setQuizAnswers((prev) => ({ ...prev, [q.vocabularyId]: opt }))
                        }
                        className={`w-full rounded-2xl border px-4 py-3 text-left text-sm font-semibold transition ${
                          selected === opt
                            ? "border-[#0E6B3B] bg-[#E6F4EC] text-[#0E6B3B] dark:border-emerald-500 dark:bg-emerald-950/60 dark:text-emerald-300"
                            : "border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-800"
                        }`}
                      >
                        {opt}
                      </button>
                    ))}
                  </div>

                  <div className="mt-6 flex justify-between gap-3">
                    <button
                      type="button"
                      disabled={quizIdx === 0}
                      onClick={() => setQuizIdx((i) => i - 1)}
                      className="rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold disabled:opacity-40 dark:border-slate-700"
                    >
                      Previous
                    </button>
                    {quizIdx + 1 < quizQuestions.length ? (
                      <button
                        type="button"
                        onClick={() => {
                          const next = quizIdx + 1;
                          setQuizIdx(next);
                          if (quizQuestions[next]?.questionType === "listening") {
                            speakText(quizQuestions[next].prompt);
                          }
                        }}
                        className="rounded-2xl bg-[#0E6B3B] px-6 py-2.5 text-xs font-bold text-white"
                      >
                        Next Question
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={quizBusy}
                        onClick={submitQuiz}
                        className="rounded-2xl bg-[#0E6B3B] px-6 py-2.5 text-xs font-bold text-white"
                      >
                        {quizBusy ? "Grading..." : "Submit Quiz"}
                      </button>
                    )}
                  </div>
                </div>
              );
            })()
          )}
        </div>
      )}

      {/* TAB 6: SPEAKING PRACTICE */}
      {tab === "speaking" && (
        <VocabSpeakingPanel
          targetWords={learnSession?.words?.length ? learnSession.words : words.slice(0, 5)}
          onSessionSaved={() => loadDashboard()}
        />
      )}

      {/* TAB 7: ANALYTICS & HISTORY */}
      {tab === "analytics" && analytics && (
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
              <p className="text-xs font-bold uppercase text-slate-400">Vocabulary Mastery</p>
              <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900">
                  Mastered: <strong>{analytics.statusBreakdown.mastered}</strong>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900">
                  Review: <strong>{analytics.statusBreakdown.review}</strong>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900">
                  Learning: <strong>{analytics.statusBreakdown.learning}</strong>
                </div>
                <div className="rounded-xl bg-slate-50 p-2 dark:bg-slate-900">
                  New: <strong>{analytics.statusBreakdown.new}</strong>
                </div>
              </div>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
              <p className="text-xs font-bold uppercase text-slate-400">Quiz Accuracy</p>
              <p className="mt-2 font-display text-3xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                {analytics.quizStats.accuracyPercent}%
              </p>
              <p className="mt-1 text-xs text-slate-500">
                {analytics.quizStats.totalQuizzes} quizzes • Avg {analytics.quizStats.averageScore}%
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
              <p className="text-xs font-bold uppercase text-slate-400">Speaking Coach</p>
              <p className="mt-2 font-display text-3xl font-extrabold text-blue-600 dark:text-blue-400">
                {analytics.speakingStats.totalSessions}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                G: {analytics.speakingStats.avgGrammarScore}% • V:{" "}
                {analytics.speakingStats.avgVocabularyScore}% • F:{" "}
                {analytics.speakingStats.avgFluencyScore}%
              </p>
            </div>

            <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
              <p className="text-xs font-bold uppercase text-slate-400">Streak</p>
              <p className="mt-2 flex items-center gap-2 font-display text-3xl font-extrabold text-orange-500">
                <Flame className="h-7 w-7" />
                {analytics.streak}d
              </p>
              <p className="mt-1 text-xs text-slate-500">{analytics.timezone}</p>
            </div>
          </div>

          <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
            <h3 className="font-display text-base font-extrabold">Last 7 Days</h3>
            <div className="mt-3 grid grid-cols-7 gap-2 text-center text-xs">
              {analytics.weeklyActivity.map((d) => (
                <div
                  key={d.date}
                  className={`rounded-2xl border p-2.5 ${
                    d.isGoalCompleted
                      ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/40"
                      : "border-slate-100 bg-slate-50 dark:border-slate-800 dark:bg-slate-900"
                  }`}
                >
                  <p className="text-[10px] font-bold text-slate-400">{d.date.slice(5)}</p>
                  <p className="mt-1 font-display text-base font-extrabold">{d.newWords}</p>
                  <p className="text-[10px] text-slate-500">new</p>
                </div>
              ))}
            </div>
          </div>

          {historyData && (historyData.quizzes.length > 0 || historyData.speakingSessions.length > 0) && (
            <div className="grid gap-4 lg:grid-cols-2">
              <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
                <h3 className="font-display text-base font-extrabold">Recent Quiz History</h3>
                <div className="mt-3 space-y-2">
                  {historyData.quizzes.length === 0 ? (
                    <p className="text-xs text-slate-500">No quiz attempts yet.</p>
                  ) : (
                    historyData.quizzes.map((q) => (
                      <div
                        key={q.id}
                        className="flex items-center justify-between rounded-2xl bg-slate-50 px-3.5 py-2.5 text-xs dark:bg-slate-900"
                      >
                        <div>
                          <p className="font-bold uppercase text-slate-700 dark:text-slate-200">
                            {q.quizType.replace(/_/g, " ")}
                          </p>
                          <p className="text-[11px] text-slate-400">
                            {q.correctAnswers}/{q.totalQuestions} correct • {q.timeTaken}s
                          </p>
                        </div>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                          {q.score}%
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>

              <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]">
                <h3 className="font-display text-base font-extrabold">Recent Speaking Feedback</h3>
                <div className="mt-3 space-y-2">
                  {historyData.speakingSessions.length === 0 ? (
                    <p className="text-xs text-slate-500">No speaking sessions yet.</p>
                  ) : (
                    historyData.speakingSessions.slice(0, 6).map((s) => (
                      <div
                        key={s.id}
                        className="rounded-2xl bg-slate-50 p-3 text-xs dark:bg-slate-900"
                      >
                        <p className="line-clamp-1 font-bold text-slate-800 dark:text-slate-100">
                          "{s.transcript}"
                        </p>
                        <p className="mt-1 text-[11px] text-slate-500">
                          Grammar {s.grammarScore}% • Vocab {s.vocabularyScore}% • Fluency{" "}
                          {s.fluencyScore}%
                        </p>
                      </div>
                    ))
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Word Detail & AI Sentence Builder Modal */}
      <ModalWrapper
        open={Boolean(activeWord)}
        onClose={() => setActiveWord(null)}
        title={activeWord ? activeWord.word : ""}
        maxWidth="max-w-lg"
      >
        {activeWord && (
          <div className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                  {activeWord.meaning}
                </p>
                <p className="text-xs text-slate-500">
                  {activeWord.pronunciation ? `/${activeWord.pronunciation}/ • ` : ""}
                  {activeWord.partOfSpeech}
                </p>
              </div>
              <button
                type="button"
                onClick={() => speakText(activeWord.word)}
                className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
              >
                <Volume2 className="h-5 w-5" />
              </button>
            </div>

            {activeWord.synonyms.length > 0 && (
              <p className="text-xs text-slate-600 dark:text-slate-300">
                <strong>Synonyms:</strong> {activeWord.synonyms.join(", ")}
              </p>
            )}

            {activeWord.examples.length > 0 && (
              <div className="space-y-2 rounded-2xl bg-slate-50 p-3.5 dark:bg-slate-900">
                {activeWord.examples.map((ex, i) => (
                  <div key={i}>
                    <p className="text-xs font-bold">{ex.en}</p>
                    <p className="text-xs text-slate-500">{ex.bn}</p>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleSentenceCheck} className="space-y-2 border-t border-slate-100 pt-4 dark:border-slate-800">
              <label className="block text-xs font-bold uppercase text-slate-500">
                AI Sentence Builder — Use "{activeWord.word}" in a sentence
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={sentenceInput}
                  onChange={(e) => setSentenceInput(e.target.value)}
                  placeholder={`Write a sentence using "${activeWord.word}"...`}
                  className="flex-1 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-sm outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900"
                />
                <button
                  type="submit"
                  disabled={sentenceChecking || !sentenceInput.trim()}
                  className="rounded-xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
                >
                  {sentenceChecking ? "Checking..." : "Check"}
                </button>
              </div>
            </form>

            {sentenceResult && (
              <div
                className={`rounded-2xl border p-3.5 text-xs ${
                  sentenceResult.isCorrect
                    ? "border-emerald-200 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/30"
                    : "border-amber-200 bg-amber-50 dark:border-amber-800 dark:bg-amber-950/30"
                }`}
              >
                <p className="font-bold">
                  {sentenceResult.isCorrect ? "✓ Natural & Correct!" : "Suggestion:"}
                </p>
                {sentenceResult.correctedSentence && (
                  <p className="mt-1 font-semibold text-emerald-800 dark:text-emerald-300">
                    {sentenceResult.correctedSentence}
                  </p>
                )}
                <p className="mt-1 text-slate-700 dark:text-slate-200">
                  {sentenceResult.feedbackBn}
                </p>
              </div>
            )}
          </div>
        )}
      </ModalWrapper>

      {/* Settings Modal */}
      <ModalWrapper
        open={settingsOpen}
        onClose={() => setSettingsOpen(false)}
        title="Vocabulary Preferences"
        maxWidth="max-w-md"
      >
        {settings ? (
          <div className="space-y-4">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Daily New Words Goal (5–500)
              </label>
              <input
                type="number"
                min={5}
                max={500}
                value={settings.dailyGoal}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    dailyGoal: Math.max(5, Math.min(500, Number(e.target.value) || 5)),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-500">
                Preferred CEFR Level
              </label>
              <select
                value={settings.preferredLevel}
                onChange={(e) => setSettings({ ...settings, preferredLevel: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-900"
              >
                {["ALL", "A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center justify-between text-xs font-bold text-slate-600 dark:text-slate-300">
              <span>Auto-Pronounce Flashcards</span>
              <input
                type="checkbox"
                checked={settings.autoPronounce}
                onChange={(e) => setSettings({ ...settings, autoPronounce: e.target.checked })}
                className="h-4 w-4 accent-[#0E6B3B]"
              />
            </label>
            <div className="flex items-center justify-between gap-3">
              <label className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
                <input
                  type="checkbox"
                  checked={settings.reminderEnabled}
                  onChange={(e) => setSettings({ ...settings, reminderEnabled: e.target.checked })}
                  className="h-4 w-4 accent-[#0E6B3B]"
                />
                <span>Daily Study Reminder</span>
              </label>
              {settings.reminderEnabled && (
                <input
                  type="time"
                  value={settings.reminderTime || "20:00"}
                  onChange={(e) => setSettings({ ...settings, reminderTime: e.target.value })}
                  className="rounded-xl border border-slate-200 px-2.5 py-1.5 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              )}
            </div>
            <button
              type="button"
              onClick={saveSettings}
              className="w-full rounded-2xl bg-[#0E6B3B] py-3 text-sm font-bold text-white"
            >
              Save Preferences
            </button>
          </div>
        ) : (
          <LoadingSkeleton rows={1} />
        )}
      </ModalWrapper>

      <CelebrationModal
        open={celebrationOpen}
        title="Daily Goal Complete!"
        subtitle="You completed today's vocabulary flashcard session."
        onClose={() => {
          setCelebrationOpen(false);
          setTab("overview");
        }}
      />
    </div>
  );
}
