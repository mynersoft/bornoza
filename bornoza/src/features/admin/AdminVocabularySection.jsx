"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  BookOpen,
  Edit3,
  FolderPlus,
  Image as ImageIcon,
  Loader2,
  Plus,
  Search,
  Trash2,
  Upload,
  Volume2,
  X,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { adminApi } from "@/lib/adminApi";
import { speakText } from "@/lib/speech";

const VOCAB_SAMPLE_CSV = [
  "word,meaning,pronunciation,partOfSpeech,level,category,exampleEn,exampleBn,isPublished",
  'resilient,সহনশীল,/rɪˈzɪliənt/,adjective,B1,Daily Life,"She is resilient under pressure.","সে চাপের মধ্যেও দৃঢ় থাকে।",true',
  'gratitude,কৃতজ্ঞতা,/ˈɡrætɪtjuːd/,noun,A2,Emotions,"Express gratitude every day.","প্রতিদিন কৃতজ্ঞতা প্রকাশ করো।",true',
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
    pronunciation: "",
    imageUrl: "",
    partOfSpeech: "noun",
    level: "A1",
    categoryId: "",
    exampleEn: "",
    exampleBn: "",
    synonymsText: "",
    antonymsText: "",
    tagsText: "",
    isPublished: true,
  });
  const [savingWord, setSavingWord] = useState(false);
  const [uploadingWordImage, setUploadingWordImage] = useState(false);
  const [wordImagePreviewObjectUrl, setWordImagePreviewObjectUrl] = useState("");
  const [wordImagePreviewBroken, setWordImagePreviewBroken] = useState(false);

  useEffect(() => {
    return () => {
      if (wordImagePreviewObjectUrl) {
        URL.revokeObjectURL(wordImagePreviewObjectUrl);
      }
    };
  }, [wordImagePreviewObjectUrl]);

  const clearWordImagePreviewState = useCallback(() => {
    setWordImagePreviewBroken(false);
    setWordImagePreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  }, []);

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
    clearWordImagePreviewState();
    setUploadingWordImage(false);
    setWordForm({
      word: "",
      meaning: "",
      pronunciation: "",
      imageUrl: "",
      partOfSpeech: "noun",
      level: "A1",
      categoryId: categories[0]?.id || "",
      exampleEn: "",
      exampleBn: "",
      synonymsText: "",
      antonymsText: "",
      tagsText: "",
      isPublished: true,
    });
    setWordModalOpen(true);
  };

  const openEditWord = (w) => {
    setEditingWord(w);
    clearWordImagePreviewState();
    setUploadingWordImage(false);
    setWordForm({
      word: w.word,
      meaning: w.meaning,
      pronunciation: w.pronunciation || "",
      imageUrl: w.imageUrl || "",
      partOfSpeech: w.partOfSpeech || "noun",
      level: w.level || "A1",
      categoryId: w.categoryId || categories[0]?.id || "",
      exampleEn: w.examples?.[0]?.en || "",
      exampleBn: w.examples?.[0]?.bn || "",
      synonymsText: (w.synonyms || []).join(", "),
      antonymsText: (w.antonyms || []).join(", "),
      tagsText: (w.tags || []).join(", "),
      isPublished: w.isPublished !== false,
    });
    setWordModalOpen(true);
  };

  const handleSaveWord = async (e) => {
    e.preventDefault();
    setSavingWord(true);
    try {
      const examples =
        wordForm.exampleEn.trim() && wordForm.exampleBn.trim()
          ? [{ en: wordForm.exampleEn.trim(), bn: wordForm.exampleBn.trim() }]
          : [];
      const payload = {
        word: wordForm.word.trim(),
        meaning: wordForm.meaning.trim(),
        pronunciation: wordForm.pronunciation.trim(),
        imageUrl: wordForm.imageUrl.trim() || null,
        partOfSpeech: wordForm.partOfSpeech,
        level: wordForm.level,
        categoryId: wordForm.categoryId || undefined,
        examples,
        synonyms: wordForm.synonymsText.split(",").map((s) => s.trim()).filter(Boolean),
        antonyms: wordForm.antonymsText.split(",").map((s) => s.trim()).filter(Boolean),
        tags: wordForm.tagsText.split(",").map((s) => s.trim()).filter(Boolean),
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

  const handleUploadWordImage = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setWordImagePreviewBroken(false);
    const localPreviewUrl = URL.createObjectURL(file);
    setWordImagePreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return localPreviewUrl;
    });
    setUploadingWordImage(true);
    try {
      const uploaded = await adminApi.uploadCourseMedia(file, "image");
      setWordForm((prev) => ({ ...prev, imageUrl: uploaded.url }));
      setBanner({ tone: "success", message: "Word image uploaded." });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Image upload failed.",
      });
    } finally {
      setUploadingWordImage(false);
      setWordImagePreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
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
            Manage words, Bangla meanings, examples, images, TTS pronunciation, and bulk CSV imports.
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

      {/* Category Chips */}
      {categories.length > 0 && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCategoryFilter("");
              setPage(1);
            }}
            className={`rounded-full px-3 py-1 text-xs font-bold transition ${
              categoryFilter === ""
                ? "bg-[#0E6B3B] text-white"
                : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
            }`}
          >
            All ({total})
          </button>
          {categories.map((cat) => (
            <div key={cat.id} className="inline-flex items-center gap-1">
              <button
                type="button"
                onClick={() => {
                  setCategoryFilter(cat.id);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-bold transition ${
                  categoryFilter === cat.id
                    ? "bg-[#0E6B3B] text-white"
                    : "border border-slate-200 bg-white text-slate-600 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                }`}
              >
                {cat.name} ({cat.wordCount})
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingCat(cat);
                  setCatForm({
                    name: cat.name,
                    description: cat.description,
                    sortOrder: cat.sortOrder,
                    isActive: cat.isActive,
                  });
                  setCatModalOpen(true);
                }}
                aria-label={`Edit category ${cat.name}`}
                className="rounded-full p-1 text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <Edit3 className="h-3 w-3" />
              </button>
              {cat.wordCount === 0 && (
                <button
                  type="button"
                  onClick={() => handleDeleteCategory(cat)}
                  aria-label={`Delete category ${cat.name}`}
                  className="rounded-full p-1 text-rose-400 hover:text-rose-600"
                >
                  <Trash2 className="h-3 w-3" />
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {/* Filters */}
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
            placeholder="Search English word or Bangla meaning..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs font-medium outline-none focus:border-[#0E6B3B] dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={levelFilter}
          onChange={(e) => {
            setLevelFilter(e.target.value);
            setPage(1);
          }}
          aria-label="Filter by CEFR level"
          className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="ALL">All Levels</option>
          {LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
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
                      {w.imageUrl ? (
                        <img
                          src={w.imageUrl}
                          alt={w.word}
                          className="h-9 w-9 rounded-xl object-cover"
                        />
                      ) : (
                        <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                          <BookOpen className="h-4 w-4" />
                        </div>
                      )}
                      <div>
                        <p className="font-bold text-slate-900 dark:text-white">{w.word}</p>
                        <p className="text-[11px] text-slate-500">
                          {w.partOfSpeech} {w.pronunciation ? `· ${w.pronunciation}` : ""}
                        </p>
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
        onClose={() => {
          setWordModalOpen(false);
          clearWordImagePreviewState();
          setUploadingWordImage(false);
        }}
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
              <label className="mb-1 block font-bold">Pronunciation (IPA)</label>
              <input
                value={wordForm.pronunciation}
                onChange={(e) => setWordForm({ ...wordForm, pronunciation: e.target.value })}
                placeholder="/rɪˈzɪliənt/"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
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
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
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
            <div>
              <label className="mb-1 block font-bold">Word Image URL or Upload</label>
              <div className="flex gap-2">
                <input
                  value={wordForm.imageUrl}
                  disabled={uploadingWordImage}
                  onChange={(e) => {
                    setWordImagePreviewBroken(false);
                    setWordForm({ ...wordForm, imageUrl: e.target.value });
                  }}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                />
                <label
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-[#0E6B3B] hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 ${
                    uploadingWordImage ? "pointer-events-none opacity-75" : ""
                  }`}
                >
                  {uploadingWordImage ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Uploading...</span>
                    </>
                  ) : (
                    <>
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload</span>
                    </>
                  )}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp,image/gif,image/*"
                    disabled={uploadingWordImage}
                    onChange={handleUploadWordImage}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
          </div>

          {(uploadingWordImage ||
            Boolean(wordImagePreviewObjectUrl) ||
            /^(https?:\/\/|\/|data:image\/)/i.test((wordForm.imageUrl || "").trim())) && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-bold text-slate-700 dark:text-slate-200">
                  <ImageIcon className="h-3.5 w-3.5 text-slate-500" />
                  Image Preview
                </span>
                {!uploadingWordImage && (wordForm.imageUrl || "").trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      clearWordImagePreviewState();
                      setWordForm((prev) => ({ ...prev, imageUrl: "" }));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 hover:bg-rose-50 dark:text-rose-400"
                  >
                    <X className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>
              <div className="relative flex h-32 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                {!wordImagePreviewBroken &&
                (wordImagePreviewObjectUrl || (wordForm.imageUrl || "").trim()) ? (
                  <img
                    src={wordImagePreviewObjectUrl || wordForm.imageUrl.trim()}
                    alt={wordForm.word || "Word image preview"}
                    onLoad={() => setWordImagePreviewBroken(false)}
                    onError={() => setWordImagePreviewBroken(true)}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <span className="text-[11px] text-slate-500">
                    Image preview unavailable for this URL.
                  </span>
                )}
                {uploadingWordImage && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 bg-slate-950/60 text-white backdrop-blur-[2px]">
                    <Loader2 className="h-5 w-5 animate-spin text-emerald-400" />
                    <span className="text-xs font-bold">Uploading image...</span>
                  </div>
                )}
              </div>
            </div>
          )}

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Example (English)</label>
              <input
                value={wordForm.exampleEn}
                onChange={(e) => setWordForm({ ...wordForm, exampleEn: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Example (Bangla)</label>
              <input
                value={wordForm.exampleBn}
                onChange={(e) => setWordForm({ ...wordForm, exampleBn: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Synonyms (comma separated)</label>
              <input
                value={wordForm.synonymsText}
                onChange={(e) => setWordForm({ ...wordForm, synonymsText: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Tags (comma separated)</label>
              <input
                value={wordForm.tagsText}
                onChange={(e) => setWordForm({ ...wordForm, tagsText: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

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
              onClick={() => {
                setWordModalOpen(false);
                clearWordImagePreviewState();
                setUploadingWordImage(false);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingWord || uploadingWordImage}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              {savingWord
                ? "Saving..."
                : uploadingWordImage
                  ? "Uploading Image..."
                  : "Save Word"}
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
          "pronunciation",
          "partOfSpeech",
          "level",
          "category",
          "exampleEn",
          "exampleBn",
          "example2En",
          "example2Bn",
          "synonyms",
          "antonyms",
          "isPublished",
        ]}
        headerHint='New categories in the "category" column are created automatically. Duplicate words are skipped safely.'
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
