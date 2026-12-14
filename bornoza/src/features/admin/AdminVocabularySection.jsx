"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Edit3,
  FolderPlus,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { VocabVerbFormsLine } from "@/components/vocabulary/VocabUi";
import { adminApi } from "@/lib/adminApi";
import { queryClient } from "@/lib/queryClient";
import { speakText } from "@/lib/speech";

const VOCAB_SAMPLE_CSV = [
  "word,meaning,partOfSpeech,v1,v2,v3,level,category,example1En,example1Bn,example2En,example2Bn,example3En,example3Bn,isPublished",
  'resilient,সহনশীল,adjective,,,,B1,Daily Life,"She is resilient under pressure.","সে চাপের মধ্যেও দৃঢ় থাকে।","Resilient learners keep trying.","দৃঢ় শিক্ষার্থীরা চেষ্টা চালিয়ে যায়।","A resilient team adapts fast.","একটি সহনশীল দল দ্রুত মানিয়ে নেয়।",true',
  'go,যাওয়া,verb,go,went,gone,A1,Daily Life,"I go to school every day.","আমি প্রতিদিন স্কুলে যাই।","She went home early.","সে তাড়াতাড়ি বাড়ি গেছে।","They have gone outside.","তারা বাইরে গেছে।",true',
].join("\n");

const LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];
const PARTS_OF_SPEECH = [
  "noun",
  "verb",
  "adjective",
  "adverb",
  "phrase",
  "preposition",
  "conjunction",
];

export function AdminVocabularySection() {
  const [categories, setCategories] = useState([]);
  const [words, setWords] = useState([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("");

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  // Word modal
  const [wordModalOpen, setWordModalOpen] = useState(false);
  const [editingWord, setEditingWord] = useState(null);
  const [wordForm, setWordForm] = useState({
    word: "",
    meaning: "",
    partOfSpeech: "noun",
    v1: "",
    v2: "",
    v3: "",
    level: "A1",
    categoryId: "",
    example1En: "",
    example1Bn: "",
    example2En: "",
    example2Bn: "",
    example3En: "",
    example3Bn: "",
    isPublished: true,
  });
  const [savingWord, setSavingWord] = useState(false);

  // Category modal
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState(null);
  const [catForm, setCatForm] = useState({ name: "", description: "", sortOrder: 0, isActive: true });
  const [savingCat, setSavingCat] = useState(false);

  // CSV modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvDefaultCategoryId, setCsvDefaultCategoryId] = useState("");
  const [csvDefaultPublished, setCsvDefaultPublished] = useState(true);

  const loadCategories = useCallback(async () => {
    const res = await adminApi.listVocabCategories();
    setCategories(res.categories || []);
  }, []);

  const loadWords = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listVocabWords({
        page,
        limit: 15,
        search: search || undefined,
        level: levelFilter !== "ALL" ? levelFilter : undefined,
        categoryId: categoryFilter || undefined,
      });
      setWords(res.items || []);
      setTotal(res.total || 0);
      setTotalPages(res.totalPages || 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load vocabulary.");
    } finally {
      setLoading(false);
    }
  }, [page, search, levelFilter, categoryFilter]);

  useEffect(() => {
    loadCategories().catch(() => {});
  }, [loadCategories]);

  useEffect(() => {
    loadWords();
  }, [loadWords]);

  const openCreateWord = () => {
    setEditingWord(null);
    setWordForm({
      word: "",
      meaning: "",
      partOfSpeech: "noun",
      v1: "",
      v2: "",
      v3: "",
      level: "A1",
      categoryId: categories[0]?.id || "",
      example1En: "",
      example1Bn: "",
      example2En: "",
      example2Bn: "",
      example3En: "",
      example3Bn: "",
      isPublished: true,
    });
    setWordModalOpen(true);
  };

  const openEditWord = (w) => {
    setEditingWord(w);
    setWordForm({
      word: w.word,
      meaning: w.meaning,
      partOfSpeech: w.partOfSpeech || "noun",
      v1: w.verbForms?.v1 || "",
      v2: w.verbForms?.v2 || "",
      v3: w.verbForms?.v3 || "",
      level: w.level || "A1",
      categoryId: w.categoryId || categories[0]?.id || "",
      example1En: w.examples?.[0]?.en || "",
      example1Bn: w.examples?.[0]?.bn || "",
      example2En: w.examples?.[1]?.en || "",
      example2Bn: w.examples?.[1]?.bn || "",
      example3En: w.examples?.[2]?.en || "",
      example3Bn: w.examples?.[2]?.bn || "",
      isPublished: w.isPublished !== false,
    });
    setWordModalOpen(true);
  };

  const handleSaveWord = async (e) => {
    e.preventDefault();
    setSavingWord(true);
    try {
      const examples = [1, 2, 3]
        .map((idx) => ({
          en: wordForm[`example${idx}En`].trim(),
          bn: wordForm[`example${idx}Bn`].trim(),
        }))
        .filter((ex) => ex.en || ex.bn);
      const payload = {
        word: wordForm.word.trim(),
        meaning: wordForm.meaning.trim(),
        partOfSpeech: wordForm.partOfSpeech,
        verbForms: {
          v1: wordForm.v1.trim(),
          v2: wordForm.v2.trim(),
          v3: wordForm.v3.trim(),
        },
        level: wordForm.level,
        categoryId: wordForm.categoryId || undefined,
        examples,
        isPublished: wordForm.isPublished,
      };
      if (editingWord) {
        await adminApi.updateVocabWord(editingWord.id, payload);
        setBanner({ tone: "success", message: `Updated "${payload.word}".` });
      } else {
        await adminApi.createVocabWord(payload);
        setBanner({ tone: "success", message: `Added "${payload.word}" to vocabulary.` });
      }
      setWordModalOpen(false);
      void queryClient.invalidateQueries({ queryKey: ["user"] });
      await Promise.all([loadWords(), loadCategories()]);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save word.",
      });
    } finally {
      setSavingWord(false);
    }
  };

  const handleDeleteWord = async (w) => {
    if (!window.confirm(`Delete word "${w.word}" permanently?`)) return;
    try {
      await adminApi.deleteVocabWord(w.id);
      setBanner({ tone: "success", message: `Deleted "${w.word}".` });
      await Promise.all([loadWords(), loadCategories()]);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete word.",
      });
    }
  };

  const handleSaveCategory = async (e) => {
    e.preventDefault();
    setSavingCat(true);
    try {
      if (editingCat) {
        await adminApi.updateVocabCategory(editingCat.id, catForm);
        setBanner({ tone: "success", message: `Category "${catForm.name}" updated.` });
      } else {
        await adminApi.createVocabCategory(catForm);
        setBanner({ tone: "success", message: `Category "${catForm.name}" created.` });
      }
      setCatModalOpen(false);
      await loadCategories();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save category.",
      });
    } finally {
      setSavingCat(false);
    }
  };

  const handleDeleteCategory = async (cat) => {
    if (!window.confirm(`Delete category "${cat.name}"?`)) return;
    try {
      await adminApi.deleteVocabCategory(cat.id);
      setBanner({ tone: "success", message: `Category "${cat.name}" deleted.` });
      await loadCategories();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete category.",
      });
    }
  };

  const handleImportCsv = async ({ file, csvText }) => {
    const res = await adminApi.importVocabCsv({
      file,
      csv: csvText,
      defaultCategoryId: csvDefaultCategoryId || undefined,
      defaultIsPublished: csvDefaultPublished,
    });
    void queryClient.invalidateQueries({ queryKey: ["user"] });
    await Promise.all([loadWords(), loadCategories()]);
    return res;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Vocabulary Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage words, Bangla meanings, examples, and bulk CSV imports.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setEditingCat(null);
              setCatForm({ name: "", description: "", sortOrder: 0, isActive: true });
              setCatModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FolderPlus className="h-3.5 w-3.5" /> New Category
          </button>
          <button
            type="button"
            onClick={() => {
              setCsvDefaultCategoryId(categoryFilter || "");
              setCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" /> CSV Import
          </button>
          <button
            type="button"
            onClick={openCreateWord}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Word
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

      {/* Filters: Search, Level & Category Dropdowns */}
      <div className="space-y-2.5">
        <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setPage(1);
              }}
              placeholder="Search English word or Bangla meaning..."
              className="min-h-[42px] w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs font-medium outline-none focus:border-[#0E6B3B] dark:border-slate-800 dark:bg-slate-900"
            />
          </div>
          <div className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center">
            <select
              value={levelFilter}
              onChange={(e) => {
                setLevelFilter(e.target.value);
                setPage(1);
              }}
              aria-label="Filter by CEFR level"
              className="min-h-[42px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900 sm:w-auto"
            >
              <option value="ALL">All Levels</option>
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
            {categories.length > 0 && (
              <select
                value={categoryFilter}
                onChange={(e) => {
                  setCategoryFilter(e.target.value);
                  setPage(1);
                }}
                aria-label="Filter by vocabulary category"
                className="min-h-[42px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900 sm:w-auto"
              >
                <option value="">All Categories ({total})</option>
                {categories.map((cat) => (
                  <option key={cat.id} value={cat.id}>
                    {cat.name} ({cat.wordCount})
                  </option>
                ))}
              </select>
            )}
          </div>
        </div>
        {categoryFilter && (() => {
          const selectedCat = categories.find((c) => c.id === categoryFilter);
          if (!selectedCat) return null;
          return (
            <div className="flex flex-wrap items-center gap-2 text-xs">
              <span className="font-semibold text-slate-500 dark:text-slate-400">
                Selected category: <strong className="text-slate-800 dark:text-slate-200">{selectedCat.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(selectedCat);
                  setCatForm({
                    name: selectedCat.name,
                    description: selectedCat.description,
                    sortOrder: selectedCat.sortOrder,
                    isActive: selectedCat.isActive,
                  });
                  setCatModalOpen(true);
                }}
                className="inline-flex items-center gap-1 rounded-xl border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <Edit3 className="h-3 w-3" /> Edit Category
              </button>
              {selectedCat.wordCount === 0 && (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(selectedCat)}
                  className="inline-flex items-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-100 dark:border-rose-900 dark:bg-rose-950/40"
                >
                  <Trash2 className="h-3 w-3" /> Delete Empty Category
                </button>
              )}
            </div>
          );
        })()}
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadWords} />
      ) : words.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No vocabulary words match your filters.
        </div>
      ) : (
        <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
              <tr>
                <th className="px-4 py-3">Word</th>
                <th className="px-4 py-3">Meaning &amp; Example</th>
                <th className="px-4 py-3">Category / Level</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {words.map((w) => (
                <tr key={w.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                        <BookOpen className="h-4 w-4" />
                      </div>
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{w.word}</p>
                        <p className="text-[11px] text-slate-500">{w.partOfSpeech}</p>
                        <VocabVerbFormsLine word={w} compact className="mt-1" />
                      </div>
                    </div>
                  </td>
                  <td className="max-w-xs px-4 py-3">
                    <p className="font-semibold text-slate-800 dark:text-slate-200">{w.meaning}</p>
                    {w.examples?.[0]?.en && (
                      <p className="mt-0.5 truncate text-[11px] text-slate-500">
                        “{w.examples[0].en}”
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {w.level}
                    </span>
                    <span className="ml-1.5 text-[11px] text-slate-500">{w.categoryName}</span>
                  </td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase ${
                        w.isPublished
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {w.isPublished ? "Published" : "Draft"}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => speakText(w.word)}
                        aria-label={`Pronounce ${w.word}`}
                        className="rounded-xl p-1.5 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                      >
                        <Volume2 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => openEditWord(w)}
                        aria-label={`Edit ${w.word}`}
                        className="rounded-xl p-1.5 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                      >
                        <Edit3 className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteWord(w)}
                        aria-label={`Delete ${w.word}`}
                        className="rounded-xl p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {totalPages > 1 && (
        <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
          <span>
            Page {page} of {totalPages} ({total} words)
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              className="rounded-xl border border-slate-200 px-3 py-1.5 disabled:opacity-40 dark:border-slate-700"
            >
              Next
            </button>
          </div>
        </div>
      )}

      {/* Word Editor Modal */}
      <ModalWrapper
        open={wordModalOpen}
        onClose={() => setWordModalOpen(false)}
        title={editingWord ? `Edit Word: ${editingWord.word}` : "Add Vocabulary Word"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveWord} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">English Word *</label>
              <input
                required
                value={wordForm.word}
                onChange={(e) => setWordForm({ ...wordForm, word: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Bangla Meaning *</label>
              <input
                required
                value={wordForm.meaning}
                onChange={(e) => setWordForm({ ...wordForm, meaning: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold">Part of Speech</label>
              <select
                value={wordForm.partOfSpeech}
                onChange={(e) => setWordForm({ ...wordForm, partOfSpeech: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {PARTS_OF_SPEECH.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">CEFR Level</label>
              <select
                value={wordForm.level}
                onChange={(e) => setWordForm({ ...wordForm, level: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Category</label>
              <select
                value={wordForm.categoryId}
                onChange={(e) => setWordForm({ ...wordForm, categoryId: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {categories.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div
            className={`rounded-2xl border p-3 ${
              wordForm.partOfSpeech === "verb" || wordForm.v1 || wordForm.v2 || wordForm.v3
                ? "border-indigo-200 bg-indigo-50/45 dark:border-indigo-900/60 dark:bg-indigo-950/25"
                : "border-slate-200 bg-slate-50/60 dark:border-slate-800 dark:bg-slate-900/40"
            }`}
          >
            <p className="mb-2 text-[11px] font-bold text-slate-700 dark:text-slate-200">
              Verb Forms (V1 - V2 - V3){" "}
              <span className="font-normal text-slate-500 dark:text-slate-400">
                (Optional — for verbs)
              </span>
            </p>
            <div className="grid gap-2.5 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-bold">V1 (Base)</label>
                <input
                  value={wordForm.v1}
                  placeholder="e.g. go"
                  onChange={(e) => setWordForm({ ...wordForm, v1: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">V2 (Past)</label>
                <input
                  value={wordForm.v2}
                  placeholder="e.g. went"
                  onChange={(e) => setWordForm({ ...wordForm, v2: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">V3 (Past Participle)</label>
                <input
                  value={wordForm.v3}
                  placeholder="e.g. gone"
                  onChange={(e) => setWordForm({ ...wordForm, v3: e.target.value })}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          </div>

          {[1, 2, 3].map((idx) => (
            <div key={idx} className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block font-bold">{`Example ${idx} (English)`}</label>
                <input
                  value={wordForm[`example${idx}En`]}
                  onChange={(e) =>
                    setWordForm({ ...wordForm, [`example${idx}En`]: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
              <div>
                <label className="mb-1 block font-bold">{`Example ${idx} (Bangla)`}</label>
                <input
                  value={wordForm[`example${idx}Bn`]}
                  onChange={(e) =>
                    setWordForm({ ...wordForm, [`example${idx}Bn`]: e.target.value })
                  }
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
          ))}

          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={wordForm.isPublished}
              onChange={(e) => setWordForm({ ...wordForm, isPublished: e.target.checked })}
            />
            Publish immediately to students
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setWordModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingWord}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              {savingWord ? "Saving..." : "Save Word"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Category Modal */}
      <ModalWrapper
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? "Edit Vocabulary Category" : "New Vocabulary Category"}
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
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={catForm.isActive}
              onChange={(e) => setCatForm({ ...catForm, isActive: e.target.checked })}
            />
            Active category
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCat}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F]"
            >
              {savingCat ? "Saving..." : "Save"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* CSV Bulk Import Modal */}
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk Import Vocabulary CSV"
        entityLabel="words"
        maxRows={500}
        requiredHeaders={["word", "meaning"]}
        optionalHeaders={[
          "partOfSpeech",
          "v1",
          "v2",
          "v3",
          "level",
          "category",
          "example1En",
          "example1Bn",
          "example2En",
          "example2Bn",
          "example3En",
          "example3Bn",
          "antonyms",
          "isPublished",
        ]}
        headerHint='New categories in the "category" column are created automatically. Existing words are updated with the new CSV data.'
        sampleFileName="bornoza-vocabulary-sample.csv"
        sampleCsv={VOCAB_SAMPLE_CSV}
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
                <option value="">Auto (&quot;Daily Life&quot;)</option>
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
              Publish words by default
            </label>
          </div>
        }
      />
    </div>
  );
}
