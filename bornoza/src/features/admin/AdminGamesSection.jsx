"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  BarChart3,
  CalendarCheck2,
  CheckCircle2,
  Edit3,
  Eye,
  Flag,
  Gamepad2,
  Loader2,
  Plus,
  Power,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";
import {
  BORNOZA_DISTRICTS,
  GAME_CEFR_LEVELS,
  GAME_DIFFICULTIES,
  GAME_XP_RULES,
  getDhakaDateKey,
} from "@/lib/games/constants";

const SAMPLE_IMPORT_JSON = JSON.stringify(
  [
    {
      gameType: "idiom_escape",
      difficulty: "medium",
      cefrLevel: "B1",
      topic: "Everyday Idioms",
      question:
        'A friend says: "Our exam project is due tomorrow, so let us hit the books!" What does "hit the books" mean?',
      promptData: { roomClue: "Library Lock #1" },
      options: [
        { id: "a", text: "Study seriously and with focus" },
        { id: "b", text: "Slam heavy textbooks on the table", wrongReason: "Literal trap, not the idiom." },
        { id: "c", text: "Sell old notebooks", wrongReason: "Does not mean selling books." },
      ],
      correctAnswer: "a",
      hint: "Think about what students do right before an exam.",
      explanation: "'Hit the books' is a common idiom meaning to start studying hard.",
      banglaMeaning: "মনোযোগ দিয়ে পড়াশোনা শুরু করা",
      exampleSentence: "After tea, Rafi hit the books for two hours.",
      xp: 100,
      isActive: true,
    },
  ],
  null,
  2
);

const SAMPLE_IMPORT_CSV = [
  "gameType,difficulty,cefrLevel,topic,question,promptData,options,correctAnswer,hint,explanation,banglaMeaning,exampleSentence,xp,isActive",
  'word_heist,easy,B1,Travel,"Unscramble this travel word: R A P O I T R","{""scrambled"":""R A P O I T R"",""clue"":""Place where planes take off""}","[]","airport","Starts with A and ends with T.","An airport is where passengers board airplanes.","বিমানবন্দর","We arrived at Hazrat Shahjalal International Airport early.",100,true',
].join("\n");

const DEFAULT_FORM = {
  gameType: "word_heist",
  difficulty: "medium",
  cefrLevel: "B1",
  topic: "General",
  question: "",
  promptDataText: "{}",
  optionsText: "[]",
  correctAnswerText: "",
  hint: "",
  explanation: "",
  banglaMeaning: "",
  exampleSentence: "",
  xp: GAME_XP_RULES.CORRECT_BASE_XP,
  isActive: true,
};

function formatAnswerDisplay(val) {
  if (typeof val === "string") return val;
  return JSON.stringify(val, null, 2);
}

export function AdminGamesSection() {
  const [tab, setTab] = useState("auto");
  const [banner, setBanner] = useState(null);
  const [syncingAuto, setSyncingAuto] = useState(false);
  const [lastSyncInfo, setLastSyncInfo] = useState(null);

  // Questions state
  const [questions, setQuestions] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [totalQuestions, setTotalQuestions] = useState(0);
  const [search, setSearch] = useState("");
  const [gameTypeFilter, setGameTypeFilter] = useState("");
  const [cefrFilter, setCefrFilter] = useState("");
  const [difficultyFilter, setDifficultyFilter] = useState("");
  const [activeFilter, setActiveFilter] = useState("");
  const [loadingList, setLoadingList] = useState(true);
  const [listError, setListError] = useState(null);

  // Create / Edit modal
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [saving, setSaving] = useState(false);

  // Preview modal
  const [previewItem, setPreviewItem] = useState(null);
  const [previewBanglaOpen, setPreviewBanglaOpen] = useState(false);

  // Bulk import state
  const [importMode, setImportMode] = useState("json");
  const [importPayload, setImportPayload] = useState(SAMPLE_IMPORT_JSON);
  const [importing, setImporting] = useState(false);
  const [importReport, setImportReport] = useState(null);

  // Daily challenge state
  const [dailyChallenges, setDailyChallenges] = useState([]);
  const [loadingDaily, setLoadingDaily] = useState(false);
  const [dailyForm, setDailyForm] = useState({
    dateKey: getDhakaDateKey(),
    title: "Bornoza City Featured Challenge",
    description: "Complete today's featured round to claim +500 XP!",
    gameType: "case_files",
    difficulty: "medium",
    bonusXP: GAME_XP_RULES.DAILY_CHALLENGE_XP,
    isActive: true,
  });
  const [savingDaily, setSavingDaily] = useState(false);

  // Stats & Reports state
  const [stats, setStats] = useState(null);
  const [loadingStats, setLoadingStats] = useState(false);

  const loadQuestions = useCallback(async () => {
    setLoadingList(true);
    setListError(null);
    try {
      const res = await adminApi.listGameQuestions({
        page,
        limit: 15,
        gameType: gameTypeFilter || undefined,
        cefrLevel: cefrFilter || undefined,
        difficulty: difficultyFilter || undefined,
        isActive: activeFilter || undefined,
        search: search || undefined,
      });
      setQuestions(res.items || []);
      setTotalQuestions(res.pagination?.total || 0);
      setTotalPages(res.pagination?.totalPages || 1);
    } catch (err) {
      setListError(err?.message || "Failed to load Bornoza Games questions.");
    } finally {
      setLoadingList(false);
    }
  }, [page, gameTypeFilter, cefrFilter, difficultyFilter, activeFilter, search]);

  const loadStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const res = await adminApi.getGameStats();
      setStats(res);
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to load game stats." });
    } finally {
      setLoadingStats(false);
    }
  }, []);

  const loadDailyChallenges = useCallback(async () => {
    setLoadingDaily(true);
    try {
      const res = await adminApi.listGameDailyChallenges({ page: 1, limit: 20 });
      setDailyChallenges(res.items || []);
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to load daily challenges." });
    } finally {
      setLoadingDaily(false);
    }
  }, []);

  useEffect(() => {
    void loadQuestions();
  }, [loadQuestions]);

  useEffect(() => {
    if (tab === "auto" || tab === "stats") void loadStats();
    if (tab === "daily" || tab === "auto") void loadDailyChallenges();
  }, [tab, loadStats, loadDailyChallenges]);

  const handleRunAutoSync = async () => {
    setSyncingAuto(true);
    setBanner(null);
    try {
      const res = await adminApi.runGameAutoSync();
      setLastSyncInfo(res?.autoSync || { coreInserted: 0, vocabSynced: 0 });
      if (res?.stats) setStats(res.stats);
      setBanner({
        tone: "success",
        message: `Auto-Engine synced (${res?.autoSync?.coreInserted || 0} base + ${res?.autoSync?.vocabSynced || 0} vocabulary puzzles).`,
      });
      await Promise.all([loadQuestions(), loadDailyChallenges()]);
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Auto-sync failed." });
    } finally {
      setSyncingAuto(false);
    }
  };

  const openCreateModal = () => {
    setEditingItem(null);
    setForm(DEFAULT_FORM);
    setEditorOpen(true);
  };

  const openEditModal = (item) => {
    setEditingItem(item);
    setForm({
      gameType: item.gameType,
      difficulty: item.difficulty || "medium",
      cefrLevel: item.cefrLevel || "B1",
      topic: item.topic || "General",
      question: item.question || "",
      promptDataText: JSON.stringify(item.promptData || {}, null, 2),
      optionsText: JSON.stringify(item.options || [], null, 2),
      correctAnswerText: formatAnswerDisplay(item.correctAnswer),
      hint: item.hint || "",
      explanation: item.explanation || "",
      banglaMeaning: item.banglaMeaning || "",
      exampleSentence: item.exampleSentence || "",
      xp: item.xp || GAME_XP_RULES.CORRECT_BASE_XP,
      isActive: item.isActive !== false,
    });
    setEditorOpen(true);
  };

  const handleSaveQuestion = async (e) => {
    e.preventDefault();
    setSaving(true);
    setBanner(null);
    try {
      const payload = {
        gameType: form.gameType,
        difficulty: form.difficulty,
        cefrLevel: form.cefrLevel,
        topic: form.topic,
        question: form.question,
        promptData: form.promptDataText,
        options: form.optionsText,
        correctAnswer: form.correctAnswerText,
        hint: form.hint,
        explanation: form.explanation,
        banglaMeaning: form.banglaMeaning,
        exampleSentence: form.exampleSentence,
        xp: Number(form.xp) || GAME_XP_RULES.CORRECT_BASE_XP,
        isActive: Boolean(form.isActive),
      };

      if (editingItem) {
        await adminApi.updateGameQuestion(editingItem.id, payload);
        setBanner({ tone: "success", message: "Question updated successfully." });
      } else {
        await adminApi.createGameQuestion(payload);
        setBanner({ tone: "success", message: "New game question created." });
      }
      setEditorOpen(false);
      await loadQuestions();
      if (tab === "stats") await loadStats();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to save question." });
    } finally {
      setSaving(false);
    }
  };

  const handleToggleActive = async (item) => {
    try {
      await adminApi.updateGameQuestion(item.id, { isActive: !item.isActive });
      setBanner({
        tone: "success",
        message: `Question ${item.isActive ? "deactivated" : "activated"}.`,
      });
      await loadQuestions();
      if (tab === "stats") await loadStats();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to update active state." });
    }
  };

  const handleDeleteQuestion = async (item) => {
    if (!window.confirm(`Permanently delete this ${item.gameName} question?`)) return;
    try {
      await adminApi.deleteGameQuestion(item.id, { hard: true });
      setBanner({ tone: "success", message: "Question deleted permanently." });
      await loadQuestions();
      if (tab === "stats") await loadStats();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to delete question." });
    }
  };

  const handleResolveReport = async (item) => {
    try {
      await adminApi.updateGameQuestion(item.id, { reportStatus: "resolved" });
      setBanner({ tone: "success", message: "Report marked resolved and cleared." });
      await loadStats();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Could not resolve report." });
    }
  };

  const handleBulkImport = async (dryRun) => {
    setImporting(true);
    setImportReport(null);
    setBanner(null);
    try {
      let body;
      if (importMode === "json") {
        let parsed;
        try {
          parsed = JSON.parse(importPayload);
        } catch {
          throw new Error("Invalid JSON syntax. Please verify brackets and quotes.");
        }
        const questionsArr = Array.isArray(parsed) ? parsed : parsed?.questions || [];
        body = { questions: questionsArr, dryRun };
      } else {
        body = { csv: importPayload, dryRun };
      }
      const report = await adminApi.bulkImportGameQuestions(body);
      setImportReport(report);
      if (!dryRun) {
        setBanner({
          tone: "success",
          message: `Imported ${report.importedCount} new and updated ${report.updatedCount} questions (${report.skippedCount} skipped).`,
        });
        await loadQuestions();
      }
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Bulk import failed." });
    } finally {
      setImporting(false);
    }
  };

  const handleFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const content = String(reader.result || "");
      if (file.name.toLowerCase().endsWith(".csv")) {
        setImportMode("csv");
      } else {
        setImportMode("json");
      }
      setImportPayload(content);
      setImportReport(null);
    };
    reader.readAsText(file);
  };

  const handleSaveDailyChallenge = async (e) => {
    e.preventDefault();
    setSavingDaily(true);
    setBanner(null);
    try {
      await adminApi.upsertGameDailyChallenge(dailyForm);
      setBanner({
        tone: "success",
        message: `Daily Challenge scheduled for ${dailyForm.dateKey}.`,
      });
      await loadDailyChallenges();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to save Daily Challenge." });
    } finally {
      setSavingDaily(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header & Tabs */}
      <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#0E6B3B] text-white">
              <Gamepad2 className="h-5 w-5" />
            </div>
            <div>
              <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                Bornoza Games (Auto-Pilot)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Runs 100% automatically—no manual admin setup needed. Questions, Daily Challenges,
                Leagues &amp; Moderation self-manage.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={syncingAuto}
              onClick={handleRunAutoSync}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 text-xs font-extrabold text-[#0E6B3B] hover:bg-emerald-100 disabled:opacity-50 dark:border-emerald-800/70 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              {syncingAuto ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <RefreshCw className="h-4 w-4" />
              )}
              Sync Vocabulary Pool
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0E6B3B] px-4 text-xs font-extrabold text-white hover:bg-[#0B552F]"
            >
              <Plus className="h-4 w-4" />
              Optional Add
            </button>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap gap-2 border-t border-slate-100 pt-4 dark:border-slate-800">
          {[
            { id: "auto", label: "Auto-Pilot Status", icon: Sparkles },
            { id: "questions", label: `Question Bank (${totalQuestions})`, icon: Gamepad2 },
            { id: "daily", label: "Daily Challenges", icon: CalendarCheck2 },
            { id: "import", label: "Optional Bulk Import", icon: Upload },
            { id: "stats", label: "Stats & Reports", icon: BarChart3 },
          ].map(({ id, label, icon: Icon }) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[40px] items-center gap-1.5 rounded-xl px-3.5 text-xs font-extrabold transition ${
                tab === id
                  ? "bg-slate-900 text-white dark:bg-emerald-500 dark:text-slate-950"
                  : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Icon className="h-4 w-4" />
              {label}
            </button>
          ))}
        </div>
      </section>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.message} onDismiss={() => setBanner(null)} />
      )}

      {/* TAB 0: AUTO-PILOT OVERVIEW */}
      {tab === "auto" && (
        <section className="space-y-4 rounded-3xl border border-emerald-200/80 bg-white p-5 dark:border-emerald-900/50 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-[11px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                <Sparkles className="h-3.5 w-3.5" />
                Zero-Admin Automation Active
              </span>
              <h3 className="mt-2 font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Everything runs automatically for learners
              </h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                You do not need to create questions, schedule daily challenges, manage leagues, or review reports manually.
              </p>
            </div>
            {lastSyncInfo && (
              <div className="rounded-2xl bg-emerald-50 px-3.5 py-2 text-xs font-bold text-[#0E6B3B] dark:bg-emerald-950/40 dark:text-emerald-300">
                Last sync: +{lastSyncInfo.coreInserted} curated, +{lastSyncInfo.vocabSynced} from Vocabulary
              </div>
            )}
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[
              {
                title: "Auto Question Seeding",
                body: "Automatically populates 90+ curated B1–B2 puzzles (15+ per district) whenever any district needs questions.",
              },
              {
                title: "Live Vocabulary Sync",
                body: "Published B1–B2 Vocabulary entries are deterministically converted into Word Heist scrambled puzzles with Bangla clues.",
              },
              {
                title: "Auto Daily Challenge",
                body: "Picks & saves today's featured +500 XP Daily Challenge at midnight Asia/Dhaka across all 6 districts.",
              },
              {
                title: "Auto Weekly Leagues & Freezes",
                body: "Assigns 30-student Bronze/Silver/Gold groups every Monday and refills +1 Streak Freeze every 7 natural streak days.",
              },
              {
                title: "Auto Mistake Review Queue",
                body: "Missed answers are scheduled into 1-day → 3-day → 7-day spaced repetition and graduate automatically.",
              },
              {
                title: "Self-Healing Moderation",
                body: "Any question reaching 5+ learner reports is automatically paused while healthy backup questions keep rounds running.",
              },
            ].map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-slate-200 bg-slate-50/70 p-4 text-xs dark:border-slate-800 dark:bg-slate-900/60"
              >
                <p className="flex items-center gap-1.5 font-extrabold text-slate-900 dark:text-white">
                  <CheckCircle2 className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
                  {item.title}
                </p>
                <p className="mt-1.5 leading-relaxed text-slate-600 dark:text-slate-300">
                  {item.body}
                </p>
              </div>
            ))}
          </div>

          {stats && (
            <div className="grid grid-cols-2 gap-3 border-t border-slate-100 pt-4 dark:border-slate-800 sm:grid-cols-4">
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] font-bold text-slate-400">Active Pool</p>
                <p className="font-display text-xl font-extrabold">{stats.totalActiveQuestions}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] font-bold text-slate-400">B1 / B2 Split</p>
                <p className="font-display text-xl font-extrabold">
                  {stats.cefrCounts?.B1 || 0} / {stats.cefrCounts?.B2 || 0}
                </p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] font-bold text-slate-400">Players Active</p>
                <p className="font-display text-xl font-extrabold">{stats.totalPlayers}</p>
              </div>
              <div className="rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                <p className="text-[11px] font-bold text-slate-400">Today&apos;s Challenge</p>
                <p className="font-display text-sm font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                  {dailyChallenges[0]?.gameName || "Auto Active"}
                </p>
              </div>
            </div>
          )}
        </section>
      )}

      {/* TAB 1: QUESTIONS CRUD */}
      {tab === "questions" && (
        <div className="space-y-4">
          <div className="grid gap-2.5 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] sm:grid-cols-5">
            <div className="relative sm:col-span-2">
              <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-slate-400" />
              <input
                type="text"
                value={search}
                onChange={(e) => {
                  setSearch(e.target.value);
                  setPage(1);
                }}
                placeholder="Search question, topic, Bangla..."
                className="h-10 w-full rounded-xl border border-slate-200 bg-slate-50 pl-9 pr-3 text-xs outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>

            <select
              value={gameTypeFilter}
              onChange={(e) => {
                setGameTypeFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All 6 Games</option>
              {BORNOZA_DISTRICTS.map((d) => (
                <option key={d.gameType} value={d.gameType}>
                  {d.name}
                </option>
              ))}
            </select>

            <select
              value={cefrFilter}
              onChange={(e) => {
                setCefrFilter(e.target.value);
                setPage(1);
              }}
              className="h-10 rounded-xl border border-slate-200 bg-slate-50 px-3 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              <option value="">All CEFR</option>
              {GAME_CEFR_LEVELS.map((l) => (
                <option key={l} value={l}>
                  {l}
                </option>
              ))}
            </select>

            <div className="flex gap-2">
              <select
                value={difficultyFilter}
                onChange={(e) => {
                  setDifficultyFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="">Any Diff</option>
                {GAME_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>

              <select
                value={activeFilter}
                onChange={(e) => {
                  setActiveFilter(e.target.value);
                  setPage(1);
                }}
                className="h-10 flex-1 rounded-xl border border-slate-200 bg-slate-50 px-2.5 text-xs font-semibold dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                <option value="">All Status</option>
                <option value="true">Active</option>
                <option value="false">Inactive</option>
              </select>
            </div>
          </div>

          {loadingList ? (
            <LoadingSkeleton rows={4} />
          ) : listError ? (
            <ErrorCard message={listError} onRetry={loadQuestions} />
          ) : questions.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#111827] dark:text-slate-400">
              No questions match your filters. Add one or run Bulk Import / seed script.
            </div>
          ) : (
            <div className="space-y-3">
              {questions.map((q) => (
                <article
                  key={q.id}
                  className={`rounded-3xl border bg-white p-4 dark:bg-[#111827] ${
                    q.isActive
                      ? "border-slate-200 dark:border-slate-800"
                      : "border-rose-200/70 opacity-75 dark:border-rose-900/40"
                  }`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                          {q.gameName}
                        </span>
                        <span className="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-extrabold text-blue-800 dark:bg-blue-950/60 dark:text-blue-300">
                          {q.cefrLevel}
                        </span>
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold capitalize text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                          {q.difficulty}
                        </span>
                        {!q.isActive && (
                          <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-extrabold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
                            Inactive
                          </span>
                        )}
                        {q.reportCount > 0 && (
                          <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-extrabold text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                            {q.reportCount} report(s)
                          </span>
                        )}
                      </div>

                      <p className="text-sm font-bold text-slate-900 dark:text-white">
                        {q.question}
                      </p>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Bangla: {q.banglaMeaning} • Topic: {q.topic}
                      </p>
                    </div>

                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewItem(q);
                          setPreviewBanglaOpen(false);
                        }}
                        title="Preview"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-slate-100 text-slate-700 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-200"
                      >
                        <Eye className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditModal(q)}
                        title="Edit"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-blue-50 text-blue-700 hover:bg-blue-100 dark:bg-blue-950/50 dark:text-blue-300"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleToggleActive(q)}
                        title={q.isActive ? "Deactivate" : "Activate"}
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-50 text-amber-700 hover:bg-amber-100 dark:bg-amber-950/50 dark:text-amber-300"
                      >
                        <Power className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteQuestion(q)}
                        title="Delete permanently"
                        className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-50 text-rose-700 hover:bg-rose-100 dark:bg-rose-950/50 dark:text-rose-300"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </div>
                </article>
              ))}

              {totalPages > 1 && (
                <div className="flex items-center justify-between pt-2">
                  <button
                    type="button"
                    disabled={page <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
                  >
                    Previous
                  </button>
                  <span className="text-xs font-bold text-slate-500">
                    Page {page} of {totalPages}
                  </span>
                  <button
                    type="button"
                    disabled={page >= totalPages}
                    onClick={() => setPage((p) => p + 1)}
                    className="rounded-xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold disabled:opacity-40 dark:border-slate-700 dark:bg-slate-900"
                  >
                    Next
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: BULK IMPORT */}
      {tab === "import" && (
        <section className="space-y-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setImportMode("json");
                  setImportPayload(SAMPLE_IMPORT_JSON);
                  setImportReport(null);
                }}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
                  importMode === "json"
                    ? "bg-[#0E6B3B] text-white"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                JSON Array
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportMode("csv");
                  setImportPayload(SAMPLE_IMPORT_CSV);
                  setImportReport(null);
                }}
                className={`rounded-xl px-4 py-2 text-xs font-extrabold ${
                  importMode === "csv"
                    ? "bg-[#0E6B3B] text-white"
                    : "bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300"
                }`}
              >
                CSV Text
              </button>
            </div>

            <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200">
              <Upload className="h-3.5 w-3.5" />
              Load .csv / .json File
              <input
                type="file"
                accept=".csv,.json,application/json,text/csv"
                onChange={handleFileUpload}
                className="hidden"
              />
            </label>
          </div>

          <textarea
            rows={12}
            value={importPayload}
            onChange={(e) => setImportPayload(e.target.value)}
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 p-3.5 font-mono text-xs text-slate-900 outline-none focus:border-[#0E6B3B] dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
          />

          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              disabled={importing}
              onClick={() => handleBulkImport(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl border border-slate-300 bg-white px-5 text-xs font-extrabold text-slate-800 hover:bg-slate-50 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              Validate (Dry Run)
            </button>
            <button
              type="button"
              disabled={importing}
              onClick={() => handleBulkImport(false)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 text-xs font-extrabold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              {importing && <Loader2 className="h-4 w-4 animate-spin" />}
              Import &amp; Upsert Questions
            </button>
          </div>

          {importReport && (
            <div className="space-y-3 rounded-2xl border border-slate-200 bg-slate-50 p-4 dark:border-slate-700 dark:bg-slate-900">
              <div className="flex flex-wrap gap-3 text-xs font-extrabold">
                <span>Total Rows: {importReport.totalRows}</span>
                <span className="text-emerald-600 dark:text-emerald-400">
                  Valid: {importReport.validCount}
                </span>
                {!importReport.dryRun && (
                  <>
                    <span className="text-blue-600 dark:text-blue-400">
                      Inserted: {importReport.importedCount}
                    </span>
                    <span className="text-indigo-600 dark:text-indigo-400">
                      Updated: {importReport.updatedCount}
                    </span>
                  </>
                )}
                <span className="text-rose-600 dark:text-rose-400">
                  Skipped: {importReport.skippedCount}
                </span>
              </div>

              {importReport.errors?.length > 0 && (
                <div className="space-y-1 border-t border-slate-200 pt-2 text-xs text-rose-700 dark:border-slate-800 dark:text-rose-300">
                  {importReport.errors.map((err, i) => (
                    <p key={i}>
                      Row {err.row}: {err.message}
                    </p>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* TAB 3: DAILY CHALLENGES */}
      {tab === "daily" && (
        <div className="grid gap-5 lg:grid-cols-2">
          <form
            onSubmit={handleSaveDailyChallenge}
            className="space-y-3.5 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
          >
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Schedule Daily Challenge
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Date (Dhaka YYYY-MM-DD)</label>
                <input
                  type="text"
                  required
                  value={dailyForm.dateKey}
                  onChange={(e) => setDailyForm((f) => ({ ...f, dateKey: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Bonus XP (100-2000)</label>
                <input
                  type="number"
                  min={100}
                  max={2000}
                  value={dailyForm.bonusXP}
                  onChange={(e) =>
                    setDailyForm((f) => ({ ...f, bonusXP: Number(e.target.value) || 500 }))
                  }
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs font-bold">Game District</label>
                <select
                  value={dailyForm.gameType}
                  onChange={(e) => setDailyForm((f) => ({ ...f, gameType: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {BORNOZA_DISTRICTS.map((d) => (
                    <option key={d.gameType} value={d.gameType}>
                      {d.name} ({d.districtName})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-bold">Difficulty</label>
                <select
                  value={dailyForm.difficulty}
                  onChange={(e) => setDailyForm((f) => ({ ...f, difficulty: e.target.value }))}
                  className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {GAME_DIFFICULTIES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">Challenge Title</label>
              <input
                type="text"
                required
                value={dailyForm.title}
                onChange={(e) => setDailyForm((f) => ({ ...f, title: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs font-bold">Description</label>
              <textarea
                rows={2}
                value={dailyForm.description}
                onChange={(e) => setDailyForm((f) => ({ ...f, description: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 p-3 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>

            <button
              type="submit"
              disabled={savingDaily}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-2xl bg-[#0E6B3B] text-xs font-extrabold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              {savingDaily && <Loader2 className="h-4 w-4 animate-spin" />}
              Save Daily Challenge
            </button>
          </form>

          <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Scheduled Daily Challenges
            </h3>
            {loadingDaily ? (
              <LoadingSkeleton rows={2} />
            ) : dailyChallenges.length === 0 ? (
              <p className="text-xs text-slate-500">
                No custom daily challenges scheduled yet (automatic city rotation is active).
              </p>
            ) : (
              <div className="space-y-2.5">
                {dailyChallenges.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-2xl border border-slate-200 p-3 text-xs dark:border-slate-800"
                  >
                    <div className="flex items-center justify-between font-extrabold">
                      <span className="text-[#0E6B3B] dark:text-emerald-300">{c.dateKey}</span>
                      <span className="text-amber-600">+{c.bonusXP} XP</span>
                    </div>
                    <p className="mt-1 font-bold text-slate-900 dark:text-white">{c.title}</p>
                    <p className="text-slate-500">
                      {c.gameName} • {c.difficulty} • {c.isActive ? "Active" : "Inactive"}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}

      {/* TAB 4: STATS & REPORTED QUESTIONS */}
      {tab === "stats" && (
        <div className="space-y-5">
          {loadingStats ? (
            <LoadingSkeleton rows={3} />
          ) : stats ? (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="text-[11px] font-bold text-slate-400">Active Questions</p>
                  <p className="mt-1 font-display text-2xl font-extrabold">
                    {stats.totalActiveQuestions}
                  </p>
                  <p className="text-[11px] text-slate-500">
                    B1: {stats.cefrCounts?.B1 || 0} • B2: {stats.cefrCounts?.B2 || 0}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="text-[11px] font-bold text-slate-400">Total Players</p>
                  <p className="mt-1 font-display text-2xl font-extrabold">{stats.totalPlayers}</p>
                  <p className="text-[11px] text-slate-500">
                    Weekly League: {stats.weeklyLeagueParticipants}
                  </p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="text-[11px] font-bold text-slate-400">City XP Earned</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                    {Number(stats.totalCityXP || 0).toLocaleString()}
                  </p>
                  <p className="text-[11px] text-slate-500">{stats.totalGamesPlayed} rounds played</p>
                </div>
                <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
                  <p className="text-[11px] font-bold text-slate-400">Open Reports</p>
                  <p className="mt-1 font-display text-2xl font-extrabold text-amber-600">
                    {stats.openReportCount}
                  </p>
                </div>
              </div>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
                <h3 className="mb-3 font-display text-base font-extrabold">
                  Per-District Breakdown
                </h3>
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {(stats.districts || []).map((d) => (
                    <div
                      key={d.gameType}
                      className="rounded-2xl border border-slate-200 p-3.5 text-xs dark:border-slate-800"
                    >
                      <p className="font-display text-sm font-extrabold">{d.name}</p>
                      <p className="text-slate-500">{d.districtName}</p>
                      <p className="mt-2 font-semibold">
                        Active: {d.activeQuestions} • Inactive: {d.inactiveQuestions}
                      </p>
                      <p className="text-slate-500">
                        Rounds: {d.roundsCompleted} • Avg Score: {d.avgScore} XP
                      </p>
                    </div>
                  ))}
                </div>
              </section>

              <section className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
                <h3 className="mb-3 flex items-center gap-2 font-display text-base font-extrabold">
                  <Flag className="h-4 w-4 text-amber-600" />
                  Reported Questions Queue
                </h3>
                {stats.reportedQuestions?.length === 0 ? (
                  <p className="flex items-center gap-1.5 text-xs font-semibold text-emerald-600">
                    <CheckCircle2 className="h-4 w-4" />
                    All clear! No open learner reports right now.
                  </p>
                ) : (
                  <div className="space-y-3">
                    {(stats.reportedQuestions || []).map((rq) => (
                      <div
                        key={rq.id}
                        className="rounded-2xl border border-amber-200 bg-amber-50/50 p-4 text-xs dark:border-amber-900/50 dark:bg-amber-950/20"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-extrabold text-amber-800 dark:text-amber-300">
                            {rq.gameName} • {rq.reportCount} report(s) ({rq.reportStatus})
                          </span>
                          <div className="flex gap-2">
                            <button
                              type="button"
                              onClick={() => openEditModal(rq)}
                              className="rounded-lg bg-blue-600 px-3 py-1 font-bold text-white"
                            >
                              Edit
                            </button>
                            <button
                              type="button"
                              onClick={() => handleResolveReport(rq)}
                              className="rounded-lg bg-emerald-600 px-3 py-1 font-bold text-white"
                            >
                              Mark Resolved
                            </button>
                          </div>
                        </div>
                        <p className="mt-2 font-bold text-slate-900 dark:text-white">
                          {rq.question}
                        </p>
                        {rq.reports?.slice(-3).map((rep, idx) => (
                          <p key={idx} className="mt-1 flex items-center gap-1 text-slate-600 dark:text-slate-300">
                            <AlertTriangle className="h-3 w-3 text-amber-600" />
                            {rep.reason}
                          </p>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </>
          ) : null}
        </div>
      )}

      {/* CREATE / EDIT MODAL */}
      <ModalWrapper
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        title={editingItem ? "Edit Bornoza Game Question" : "New Bornoza Game Question"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSaveQuestion} className="space-y-3 text-xs">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-bold">Game Type</label>
              <select
                value={form.gameType}
                onChange={(e) => setForm((f) => ({ ...f, gameType: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              >
                {BORNOZA_DISTRICTS.map((d) => (
                  <option key={d.gameType} value={d.gameType}>
                    {d.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Difficulty</label>
              <select
                value={form.difficulty}
                onChange={(e) => setForm((f) => ({ ...f, difficulty: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              >
                {GAME_DIFFICULTIES.map((d) => (
                  <option key={d} value={d}>
                    {d}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">CEFR</label>
              <select
                value={form.cefrLevel}
                onChange={(e) => setForm((f) => ({ ...f, cefrLevel: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              >
                {GAME_CEFR_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Topic</label>
              <input
                type="text"
                value={form.topic}
                onChange={(e) => setForm((f) => ({ ...f, topic: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">Question Prompt *</label>
            <textarea
              rows={2}
              required
              value={form.question}
              onChange={(e) => setForm((f) => ({ ...f, question: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">promptData (JSON object)</label>
              <textarea
                rows={4}
                value={form.promptDataText}
                onChange={(e) => setForm((f) => ({ ...f, promptDataText: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 p-2.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">options (JSON array)</label>
              <textarea
                rows={4}
                value={form.optionsText}
                onChange={(e) => setForm((f) => ({ ...f, optionsText: e.target.value }))}
                className="w-full rounded-xl border border-slate-200 p-2.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">correctAnswer (string or JSON array/object) *</label>
            <input
              type="text"
              required
              value={form.correctAnswerText}
              onChange={(e) => setForm((f) => ({ ...f, correctAnswerText: e.target.value }))}
              className="h-10 w-full rounded-xl border border-slate-200 px-2.5 font-mono text-[11px] dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Hint</label>
              <input
                type="text"
                value={form.hint}
                onChange={(e) => setForm((f) => ({ ...f, hint: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Bangla Meaning *</label>
              <input
                type="text"
                required
                value={form.banglaMeaning}
                onChange={(e) => setForm((f) => ({ ...f, banglaMeaning: e.target.value }))}
                className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">English Explanation *</label>
            <textarea
              rows={2}
              required
              value={form.explanation}
              onChange={(e) => setForm((f) => ({ ...f, explanation: e.target.value }))}
              className="w-full rounded-xl border border-slate-200 p-2.5 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold">Example Sentence</label>
            <input
              type="text"
              value={form.exampleSentence}
              onChange={(e) => setForm((f) => ({ ...f, exampleSentence: e.target.value }))}
              className="h-10 w-full rounded-xl border border-slate-200 px-2.5 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm((f) => ({ ...f, isActive: e.target.checked }))}
            />
            Active in student game pools
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-xl bg-[#0E6B3B] px-5 py-2 font-extrabold text-white disabled:opacity-50"
            >
              {saving && <Loader2 className="h-4 w-4 animate-spin" />}
              {editingItem ? "Save Changes" : "Create Question"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* PREVIEW MODAL */}
      <ModalWrapper
        open={Boolean(previewItem)}
        onClose={() => setPreviewItem(null)}
        title={previewItem ? `Preview: ${previewItem.gameName}` : "Preview"}
        maxWidth="max-w-lg"
      >
        {previewItem && (
          <div className="space-y-3 text-xs">
            <div className="flex gap-2">
              <span className="rounded-full bg-blue-100 px-2.5 py-0.5 font-extrabold text-blue-800">
                {previewItem.cefrLevel}
              </span>
              <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-bold capitalize text-slate-700">
                {previewItem.difficulty}
              </span>
              <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 font-bold text-[#0E6B3B]">
                {previewItem.topic}
              </span>
            </div>

            <p className="text-sm font-bold text-slate-900 dark:text-white">
              {previewItem.question}
            </p>

            {previewItem.options?.length > 0 && (
              <div className="space-y-1.5">
                {previewItem.options.map((opt) => (
                  <div
                    key={opt.id}
                    className="rounded-xl border border-slate-200 p-2.5 dark:border-slate-700"
                  >
                    <p className="font-bold">
                      [{opt.id}] {opt.text}
                    </p>
                    {opt.wrongReason && (
                      <p className="mt-0.5 text-[11px] text-rose-600 dark:text-rose-400">
                        Why wrong: {opt.wrongReason}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}

            <div className="rounded-xl bg-emerald-50 p-3 dark:bg-emerald-950/30">
              <p className="font-bold text-[#0E6B3B] dark:text-emerald-300">
                Correct Answer: {formatAnswerDisplay(previewItem.correctAnswer)}
              </p>
              <p className="mt-1 text-slate-700 dark:text-slate-200">{previewItem.explanation}</p>
              {previewItem.exampleSentence && (
                <p className="mt-1 italic text-slate-600 dark:text-slate-300">
                  &ldquo;{previewItem.exampleSentence}&rdquo;
                </p>
              )}
            </div>

            <button
              type="button"
              onClick={() => setPreviewBanglaOpen((v) => !v)}
              className="rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-1.5 font-bold text-[#0E6B3B] dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
              {previewBanglaOpen ? "Hide Bangla" : "Show Bangla"}
            </button>
            {previewBanglaOpen && (
              <p className="rounded-xl bg-amber-50 p-2.5 font-semibold text-slate-800 dark:bg-amber-950/30 dark:text-amber-100">
                {previewItem.banglaMeaning}
              </p>
            )}
          </div>
        )}
      </ModalWrapper>
    </div>
  );
}
