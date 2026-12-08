import React, { useCallback, useEffect, useState } from "react";
import { Edit3, FileText, FolderPlus, Plus, Search, Trash2, Upload } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "../../components/common/UiPrimitives";
import { CsvImportModal } from "../../components/admin/CsvImportModal";
import { adminApi } from "../../lib/adminApi";
import type {
  AdminReadingCategory,
  AdminReadingPassageSummary,
} from "../../types/admin";

const READING_SAMPLE_CSV = [
  "title,level,category,estimatedMinutes,englishText,bengaliTranslation,vocabulary,questions,isPublished",
  '"Morning Routine in Dhaka",A2,"Daily Life",4,"Arif wakes up at 6 AM every morning. He drinks tea and reads the newspaper.","আরিফ প্রতিদিন সকাল ৬টায় ঘুম থেকে ওঠে। সে চা খায় এবং পত্রিকা পড়ে।","routine:রুটিন|noun|Consistency builds a good routine.","mcq|What does Arif drink in the morning?|Coffee;Tea;Juice|Tea|সে সকালে চা পান করে।",true',
].join("\n");

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export function AdminReadingSection() {
  const [categories, setCategories] = useState<AdminReadingCategory[]>([]);
  const [passages, setPassages] = useState<AdminReadingPassageSummary[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<AdminReadingCategory | null>(null);
  const [catForm, setCatForm] = useState({ name: "", description: "", isActive: true });

  // Passage modal
  const [passageModalOpen, setPassageModalOpen] = useState(false);
  const [editingPassageId, setEditingPassageId] = useState<string | null>(null);
  const [savingPassage, setSavingPassage] = useState(false);
  const [passageForm, setPassageForm] = useState({
    title: "",
    level: "A2",
    categoryId: "",
    estimatedMinutes: 5,
    englishText: "",
    bengaliTranslation: "",
    isPublished: true,
    questions: [
      {
        questionId: "q_1",
        type: "mcq" as "mcq" | "true_false" | "short_answer",
        prompt: "",
        optionsText: "Option A | Option B | Option C | Option D",
        correctAnswer: "",
        explanationBn: "",
      },
    ],
  });

  // CSV Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvDefaultCategoryId, setCsvDefaultCategoryId] = useState("");
  const [csvDefaultPublished, setCsvDefaultPublished] = useState(true);

  const loadCategories = useCallback(async () => {
    const res = await adminApi.listReadingCategories();
    setCategories(res.categories || []);
  }, []);

  const loadPassages = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listReadingPassages({
        page,
        limit: 15,
        level: levelFilter !== "ALL" ? levelFilter : undefined,
        categoryId: categoryFilter || undefined,
        search: search || undefined,
      });
      setPassages(res.items || []);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load reading passages.");
    } finally {
      setLoading(false);
    }
  }, [page, levelFilter, categoryFilter, search]);

  useEffect(() => {
    loadCategories().catch(() => {});
  }, [loadCategories]);

  useEffect(() => {
    loadPassages();
  }, [loadPassages]);

  const openCreatePassage = () => {
    setEditingPassageId(null);
    setPassageForm({
      title: "",
      level: "A2",
      categoryId: categories[0]?.id || "",
      estimatedMinutes: 5,
      englishText: "",
      bengaliTranslation: "",
      isPublished: true,
      questions: [],
    });
    setPassageModalOpen(true);
  };

  const openEditPassage = async (id: string) => {
    try {
      const res = await adminApi.getReadingPassage(id);
      const p = res.passage;
      setEditingPassageId(p.id);
      setPassageForm({
        title: p.title,
        level: p.level || "A2",
        categoryId: p.categoryId || categories[0]?.id || "",
        estimatedMinutes: p.estimatedMinutes || 5,
        englishText: p.englishText || "",
        bengaliTranslation: p.bengaliTranslation || "",
        isPublished: Boolean(p.isPublished),
        questions: (p.questions || []).map((q, idx) => ({
          questionId: q.questionId || `q_${idx + 1}`,
          type: q.type || "mcq",
          prompt: q.prompt || "",
          optionsText: (q.options || []).join(" | "),
          correctAnswer: q.correctAnswer || "",
          explanationBn: q.explanationBn || "",
        })),
      });
      setPassageModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load passage detail.",
      });
    }
  };

  const handleSavePassage = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPassage(true);
    try {
      const questions = passageForm.questions
        .filter((q) => q.prompt.trim() && q.correctAnswer.trim())
        .map((q, idx) => ({
          questionId: q.questionId || `q_${idx + 1}`,
          type: q.type,
          prompt: q.prompt.trim(),
          options:
            q.type === "true_false"
              ? ["True", "False"]
              : q.optionsText
                  .split("|")
                  .map((s) => s.trim())
                  .filter(Boolean),
          correctAnswer: q.correctAnswer.trim(),
          explanationBn: q.explanationBn.trim(),
        }));

      const payload = {
        title: passageForm.title.trim(),
        level: passageForm.level,
        categoryId: passageForm.categoryId,
        estimatedMinutes: Number(passageForm.estimatedMinutes) || 5,
        englishText: passageForm.englishText.trim(),
        bengaliTranslation: passageForm.bengaliTranslation.trim(),
        isPublished: passageForm.isPublished,
        questions,
      };

      if (editingPassageId) {
        await adminApi.updateReadingPassage(editingPassageId, payload);
        setBanner({ tone: "success", message: `Updated passage "${payload.title}".` });
      } else {
        await adminApi.createReadingPassage(payload);
        setBanner({ tone: "success", message: `Created passage "${payload.title}".` });
      }
      setPassageModalOpen(false);
      await Promise.all([loadPassages(), loadCategories()]);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save passage.",
      });
    } finally {
      setSavingPassage(false);
    }
  };

  const handleDeletePassage = async (p: AdminReadingPassageSummary) => {
    if (!window.confirm(`Delete passage "${p.title}"?`)) return;
    try {
      await adminApi.deleteReadingPassage(p.id);
      setBanner({ tone: "success", message: `Deleted "${p.title}".` });
      await Promise.all([loadPassages(), loadCategories()]);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete passage.",
      });
    }
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      if (editingCat) {
        await adminApi.updateReadingCategory(editingCat.id, catForm);
        setBanner({ tone: "success", message: "Reading category updated." });
      } else {
        await adminApi.createReadingCategory(catForm);
        setBanner({ tone: "success", message: "Reading category created." });
      }
      setCatModalOpen(false);
      await loadCategories();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save category.",
      });
    }
  };

  const handleImportCsv = async ({ file, csvText }: { file: File | null; csvText: string }) => {
    const res = await adminApi.importReadingCsv({
      file,
      csv: csvText,
      defaultCategoryId: csvDefaultCategoryId || categories[0]?.id || undefined,
      defaultIsPublished: csvDefaultPublished,
    });
    await Promise.all([loadPassages(), loadCategories()]);
    return res;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Reading Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage CEFR A1–C2 reading passages, Bangla translations, comprehension quizzes, and CSV imports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setCatForm({ name: "", description: "", isActive: true });
              setCatModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FolderPlus className="h-3.5 w-3.5" /> New Category
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvDefaultCategoryId(categoryFilter || categories[0]?.id || "");
              setCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" /> CSV Import
          </button>
          <button
            type="button"
            onClick={openCreatePassage}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Passage
          </button>
        </div>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter("");
              setPage(1);
            }}
            className={`rounded-full px-3 py-1 text-xs font-bold ${
              categoryFilter === ""
                ? "bg-[#0E6B3B] text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            All Categories
          </button>
          {categories.map((cat) => (
            <div key={cat.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.id);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-bold ${
                  categoryFilter === cat.id
                    ? "bg-[#0E6B3B] text-white"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {cat.name} ({cat.passageCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(cat);
                  setCatForm({
                    name: cat.name,
                    description: cat.description,
                    isActive: cat.isActive,
                  });
                  setCatModalOpen(true);
                }}
                aria-label={`Edit category ${cat.name}`}
                className="rounded-full p-1 text-slate-400 hover:text-slate-700"
              >
                <Edit3 className="h-3 w-3" />
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Search passages by title..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={levelFilter}
          onChange={(e) => {
            setLevelFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by reading level"
          className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="ALL">All Levels</option>
          {LEVELS.map((l) => (
            <option key={l} value={l}>
              {l}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadPassages} />
      ) : passages.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No reading passages found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {passages.map((p) => (
            <div
              key={p.id}
              className="flex items-start justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <FileText className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    {p.level}
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                      p.isPublished
                        ? "bg-emerald-100 text-emerald-700"
                        : "bg-amber-100 text-amber-800"
                    }`}
                  >
                    {p.isPublished ? "Published" : "Draft"}
                  </span>
                </div>
                <h3 className="mt-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {p.title}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {p.categoryName || "General"} · {p.estimatedMinutes} min · {p.sentenceCount} sentences · {p.questionCount} quiz Qs
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEditPassage(p.id)}
                  aria-label={`Edit ${p.title}`}
                  className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDeletePassage(p)}
                  aria-label={`Delete ${p.title}`}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex justify-end gap-2 text-xs font-bold">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => setPage((p) => p - 1)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40"
          >
            Previous
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((p) => p + 1)}
            className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40"
          >
            Next
          </button>
        </div>
      )}

      {/* Passage Modal */}
      <ModalWrapper
        open={passageModalOpen}
        onClose={() => setPassageModalOpen(false)}
        title={editingPassageId ? "Edit Reading Passage" : "Create Reading Passage"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSavePassage} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Title *</label>
              <input
                required
                value={passageForm.title}
                onChange={(e) => setPassageForm({ ...passageForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-bold">Level</label>
                <select
                  value={passageForm.level}
                  onChange={(e) => setPassageForm({ ...passageForm, level: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  {LEVELS.map((l) => (
                    <option key={l} value={l}>
                      {l}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold">Category *</label>
                <select
                  required
                  value={passageForm.categoryId}
                  onChange={(e) => setPassageForm({ ...passageForm, categoryId: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 dark:border-slate-700 dark:bg-slate-900"
                >
                  {categories.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold">Minutes</label>
                <input
                  type="number"
                  min={1}
                  value={passageForm.estimatedMinutes}
                  onChange={(e) =>
                    setPassageForm({ ...passageForm, estimatedMinutes: Number(e.target.value) })
                  }
                  className="w-full rounded-xl border border-slate-200 px-2 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">English Passage Text *</label>
            <textarea
              required
              rows={5}
              value={passageForm.englishText}
              onChange={(e) => setPassageForm({ ...passageForm, englishText: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div>
            <label className="mb-1 block font-bold">Bangla Translation</label>
            <textarea
              rows={3}
              value={passageForm.bengaliTranslation}
              onChange={(e) =>
                setPassageForm({ ...passageForm, bengaliTranslation: e.target.value })
              }
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold">Comprehension Exercises</label>
              <button
                type="button"
                onClick={() =>
                  setPassageForm({
                    ...passageForm,
                    questions: [
                      ...passageForm.questions,
                      {
                        questionId: `q_${passageForm.questions.length + 1}`,
                        type: "mcq",
                        prompt: "",
                        optionsText: "Option A | Option B | Option C",
                        correctAnswer: "",
                        explanationBn: "",
                      },
                    ],
                  })
                }
                className="font-bold text-[#0E6B3B] hover:underline"
              >
                + Add Question
              </button>
            </div>

            {passageForm.questions.map((q, idx) => (
              <div
                key={idx}
                className="space-y-2 rounded-2xl border border-slate-200 p-3 dark:border-slate-800"
              >
                <div className="flex gap-2">
                  <select
                    value={q.type}
                    onChange={(e) => {
                      const next = [...passageForm.questions];
                      next[idx] = {
                        ...next[idx],
                        type: e.target.value as "mcq" | "true_false" | "short_answer",
                      };
                      setPassageForm({ ...passageForm, questions: next });
                    }}
                    className="rounded-xl border border-slate-200 px-2 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  >
                    <option value="mcq">MCQ</option>
                    <option value="true_false">True / False</option>
                    <option value="short_answer">Short Answer</option>
                  </select>
                  <input
                    value={q.prompt}
                    onChange={(e) => {
                      const next = [...passageForm.questions];
                      next[idx] = { ...next[idx], prompt: e.target.value };
                      setPassageForm({ ...passageForm, questions: next });
                    }}
                    placeholder="Question prompt"
                    className="flex-1 rounded-xl border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <button
                    type="button"
                    onClick={() =>
                      setPassageForm({
                        ...passageForm,
                        questions: passageForm.questions.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label="Remove question"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                {q.type === "mcq" && (
                  <input
                    value={q.optionsText}
                    onChange={(e) => {
                      const next = [...passageForm.questions];
                      next[idx] = { ...next[idx], optionsText: e.target.value };
                      setPassageForm({ ...passageForm, questions: next });
                    }}
                    placeholder="Options separated by | (e.g. Dhaka | Sylhet | Khulna)"
                    className="w-full rounded-xl border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                )}
                <div className="grid gap-2 sm:grid-cols-2">
                  <input
                    value={q.correctAnswer}
                    onChange={(e) => {
                      const next = [...passageForm.questions];
                      next[idx] = { ...next[idx], correctAnswer: e.target.value };
                      setPassageForm({ ...passageForm, questions: next });
                    }}
                    placeholder="Correct answer"
                    className="rounded-xl border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                  <input
                    value={q.explanationBn}
                    onChange={(e) => {
                      const next = [...passageForm.questions];
                      next[idx] = { ...next[idx], explanationBn: e.target.value };
                      setPassageForm({ ...passageForm, questions: next });
                    }}
                    placeholder="Bangla explanation (optional)"
                    className="rounded-xl border border-slate-200 px-3 py-1.5 dark:border-slate-700 dark:bg-slate-900"
                  />
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={passageForm.isPublished}
              onChange={(e) => setPassageForm({ ...passageForm, isPublished: e.target.checked })}
            />
            Publish immediately
          </label>

          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setPassageModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingPassage}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              {savingPassage ? "Saving..." : "Save Passage"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Category Modal */}
      <ModalWrapper
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? "Edit Reading Category" : "New Reading Category"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveCategory} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold">Category Name *</label>
            <input
              required
              value={catForm.name}
              onChange={(e) => setCatForm({ ...catForm, name: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={2}
              value={catForm.description}
              onChange={(e) => setCatForm({ ...catForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              Save
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* CSV Modal */}
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk Import Reading Passages CSV"
        entityLabel="passages"
        maxRows={300}
        requiredHeaders={["title", "englishText"]}
        optionalHeaders={[
          "level",
          "category",
          "estimatedMinutes",
          "bengaliTranslation",
          "vocabulary",
          "questions",
          "isPublished",
        ]}
        headerHint='New categories in the "category" column are created automatically. Multi-line quoted passages and Bangla translations are supported.'
        sampleFileName="bornoza-reading-passages-sample.csv"
        sampleCsv={READING_SAMPLE_CSV}
        onImport={handleImportCsv}
        extraOptions={
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 sm:grid-cols-2 dark:border-slate-800 dark:bg-slate-900/50">
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                Fallback Category (when column is blank)
              </label>
              <select
                value={csvDefaultCategoryId}
                onChange={(e) => setCsvDefaultCategoryId(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                <option value="">Auto (&quot;General&quot;)</option>
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <input
                type="checkbox"
                checked={csvDefaultPublished}
                onChange={(e) => setCsvDefaultPublished(e.target.checked)}
              />
              Publish passages by default
            </label>
          </div>
        }
      />
    </div>
  );
}
