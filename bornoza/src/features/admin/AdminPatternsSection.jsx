"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Edit3, Plus, Puzzle, Search, Trash2, Upload, Volume2 } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { adminApi } from "@/lib/adminApi";
import { speakText } from "@/lib/speech";

const CEFR_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

const PATTERN_SAMPLE_CSV = [
  "title,meaning,categoryName,level,explanation,isPremium,order,exampleEn,exampleBn",
  '"Would you mind + V-ing?","আপনি কি ... কিছু মনে করবেন?","Polite Requests","B1","ভদ্রভাবে অনুরোধ করতে ব্যবহৃত হয়।",false,1,"Would you mind opening the window?","জানালাটা একটু খুলে দিলে কি কিছু মনে করবেন?"',
  '"Used to + Verb","অতীতে নিয়মিত করতাম","Daily Life","A2","অতীতের অভ্যাস বোঝাতে ব্যবহৃত হয়।",false,2,"He used to live in Dhaka.","সে আগে ঢাকায় থাকত।"',
].join("\n");

export function AdminPatternsSection() {
  const [patterns, setPatterns] = useState([]);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("ALL");
  const [levelFilter, setLevelFilter] = useState("ALL");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [editingId, setEditingId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [form, setForm] = useState({
    title: "",
    meaning: "",
    categoryName: "Daily Life",
    level: "A1",
    explanation: "",
    isPremium: false,
    order: 0,
    examples: [{ en: "", bn: "" }],
  });

  // CSV Modal
  const [csvOpen, setCsvOpen] = useState(false);
  const [csvDefaultCategoryName, setCsvDefaultCategoryName] = useState("Daily Life");
  const [csvDefaultLevel, setCsvDefaultLevel] = useState("A1");
  const [csvDefaultIsPremium, setCsvDefaultIsPremium] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const list = await adminApi.listPatterns();
      setPatterns(Array.isArray(list) ? list : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load sentence patterns.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const categories = useMemo(() => {
    const set = new Set(patterns.map((p) => p.categoryName).filter(Boolean));
    return ["ALL", ...Array.from(set).sort()];
  }, [patterns]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return patterns.filter((p) => {
      if (categoryFilter !== "ALL" && p.categoryName !== categoryFilter) return false;
      if (levelFilter !== "ALL" && (p.level || "A1") !== levelFilter) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.meaning.toLowerCase().includes(q) ||
        p.categoryName.toLowerCase().includes(q)
      );
    });
  }, [patterns, search, categoryFilter, levelFilter]);

  const openCreate = () => {
    setEditingId(null);
    setForm({
      title: "",
      meaning: "",
      categoryName: "Daily Life",
      level: levelFilter !== "ALL" ? levelFilter : "A1",
      explanation: "",
      isPremium: false,
      order: patterns.length + 1,
      examples: [{ en: "", bn: "" }],
    });
    setModalOpen(true);
  };

  const openEdit = async (id) => {
    try {
      const detail = await adminApi.getPattern(id);
      setEditingId(detail.id);
      setForm({
        title: detail.title,
        meaning: detail.meaning,
        categoryName: detail.categoryName || "Daily Life",
        level: detail.level || "A1",
        explanation: detail.explanation || "",
        isPremium: Boolean(detail.isPremium),
        order: detail.order || 0,
        examples:
          detail.examples && detail.examples.length > 0
            ? detail.examples
            : [{ en: "", bn: "" }],
      });
      setModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load pattern detail.",
      });
    }
  };

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const cleanedExamples = form.examples
        .map((ex) => ({
          ...(ex.id ? { id: ex.id } : {}),
          en: ex.en.trim(),
          bn: ex.bn.trim(),
        }))
        .filter((ex) => ex.en && ex.bn);

      if (editingId) {
        await adminApi.updatePattern(editingId, {
          title: form.title.trim(),
          meaning: form.meaning.trim(),
          categoryName: form.categoryName.trim() || "All",
          level: form.level || "A1",
          explanation: form.explanation.trim(),
          isPremium: form.isPremium,
          order: Number(form.order) || 0,
          examples: cleanedExamples,
        });
        setBanner({ tone: "success", message: `Updated pattern "${form.title}".` });
      } else {
        await adminApi.createPattern({
          title: form.title.trim(),
          meaning: form.meaning.trim(),
          categoryName: form.categoryName.trim() || "All",
          level: form.level || "A1",
          explanation: form.explanation.trim(),
          isPremium: form.isPremium,
          order: Number(form.order) || 0,
          examples: cleanedExamples.map(({ en, bn }) => ({ en, bn })),
        });
        setBanner({ tone: "success", message: `Created pattern "${form.title}".` });
      }
      setModalOpen(false);
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save sentence pattern.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (p) => {
    if (!window.confirm(`Delete pattern "${p.title}"?`)) return;
    try {
      await adminApi.deletePattern(p.id);
      setBanner({ tone: "success", message: `Deleted "${p.title}".` });
      await load();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete pattern.",
      });
    }
  };

  const handleImportCsv = async ({ file, csvText }) => {
    const res = await adminApi.importPatternsCsv({
      file,
      csv: csvText,
      defaultCategoryName: csvDefaultCategoryName.trim() || "All",
      defaultLevel: csvDefaultLevel || "A1",
      defaultIsPremium: csvDefaultIsPremium,
    });
    await load();
    return res;
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Sentence Patterns
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage spoken grammar structures, Bangla explanations, and En/Bn sentence examples.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              setCsvDefaultCategoryName(categoryFilter !== "ALL" ? categoryFilter : "Daily Life");
              setCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Upload className="h-3.5 w-3.5" /> CSV Import
          </button>
          <button
            type="button"
            onClick={openCreate}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            <Plus className="h-3.5 w-3.5" /> Add Pattern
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

      <div className="flex flex-wrap items-center gap-3">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search grammar structure or meaning..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs dark:border-slate-800 dark:bg-slate-900"
          />
        </div>
        <select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          aria-label="Filter by pattern category"
          className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          {categories.map((c) => (
            <option key={c} value={c}>
              {c === "ALL" ? "All Categories" : c}
            </option>
          ))}
        </select>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          aria-label="Filter by pattern CEFR level"
          className="rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold dark:border-slate-800 dark:bg-slate-900"
        >
          <option value="ALL">All Levels</option>
          {CEFR_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              Level {lvl}
            </option>
          ))}
        </select>
      </div>

      {loading ? (
        <LoadingSkeleton rows={4} />
      ) : error ? (
        <ErrorCard message={error} onRetry={load} />
      ) : filtered.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-8 text-center text-xs text-slate-500 dark:border-slate-700 dark:bg-slate-900">
          No sentence patterns found.
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2">
          {filtered.map((p) => (
            <div
              key={p.id}
              className="flex items-start justify-between gap-3 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex h-7 w-7 items-center justify-center rounded-xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                    <Puzzle className="h-3.5 w-3.5" />
                  </span>
                  <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                    {p.categoryName}
                  </span>
                  <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                    {p.level || "A1"}
                  </span>
                  {p.isPremium && (
                    <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800">
                      PRO
                    </span>
                  )}
                </div>
                <h3 className="mt-2.5 font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {p.title}
                </h3>
                <p className="mt-0.5 text-xs font-semibold text-[#0E6B3B] dark:text-emerald-300">
                  {p.meaning}
                </p>
                <p className="mt-1.5 text-[11px] text-slate-500">
                  Order #{p.order} · {p.sentenceCount} example sentence(s)
                </p>
              </div>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  onClick={() => openEdit(p.id)}
                  aria-label={`Edit ${p.title}`}
                  className="rounded-xl p-2 text-slate-600 hover:bg-slate-100 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Edit3 className="h-4 w-4" />
                </button>
                <button
                  type="button"
                  onClick={() => handleDelete(p)}
                  aria-label={`Delete ${p.title}`}
                  className="rounded-xl p-2 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40"
                >
                  <Trash2 className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Pattern Modal */}
      <ModalWrapper
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editingId ? "Edit Sentence Pattern" : "Create Sentence Pattern"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Structure / Pattern Title *</label>
              <input
                required
                value={form.title}
                onChange={(e) => setForm({ ...form, title: e.target.value })}
                placeholder="I'm used to + V-ing"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Bangla Meaning *</label>
              <input
                required
                value={form.meaning}
                onChange={(e) => setForm({ ...form, meaning: e.target.value })}
                placeholder="আমি ... করতে অভ্যস্ত"
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="grid gap-3 sm:grid-cols-4">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold">Category Name</label>
              <input
                value={form.categoryName}
                onChange={(e) => setForm({ ...form, categoryName: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">CEFR Level</label>
              <select
                value={form.level || "A1"}
                onChange={(e) => setForm({ ...form, level: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Display Order</label>
              <input
                type="number"
                value={form.order}
                onChange={(e) => setForm({ ...form, order: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">Grammar Explanation (En / Bn)</label>
            <textarea
              rows={2}
              value={form.explanation}
              onChange={(e) => setForm({ ...form, explanation: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="font-bold">Examples (English + Bangla)</label>
              <button
                type="button"
                onClick={() =>
                  setForm({ ...form, examples: [...form.examples, { en: "", bn: "" }] })
                }
                className="font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
              >
                + Add Example
              </button>
            </div>
            {form.examples.map((ex, idx) => (
              <div key={idx} className="grid gap-2 sm:grid-cols-12">
                <input
                  value={ex.en}
                  onChange={(e) => {
                    const next = [...form.examples];
                    next[idx] = { ...next[idx], en: e.target.value };
                    setForm({ ...form, examples: next });
                  }}
                  placeholder="English sentence"
                  className="rounded-xl border border-slate-200 px-3 py-2 sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
                />
                <input
                  value={ex.bn}
                  onChange={(e) => {
                    const next = [...form.examples];
                    next[idx] = { ...next[idx], bn: e.target.value };
                    setForm({ ...form, examples: next });
                  }}
                  placeholder="বাংলা অনুবাদ"
                  className="rounded-xl border border-slate-200 px-3 py-2 sm:col-span-5 dark:border-slate-700 dark:bg-slate-900"
                />
                <div className="flex items-center justify-end gap-1 sm:col-span-2">
                  {ex.en && (
                    <button
                      type="button"
                      onClick={() => speakText(ex.en)}
                      aria-label="Listen example"
                      className="rounded-lg p-1.5 text-emerald-600 hover:bg-emerald-50"
                    >
                      <Volume2 className="h-4 w-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() =>
                      setForm({
                        ...form,
                        examples: form.examples.filter((_, i) => i !== idx),
                      })
                    }
                    aria-label="Remove example"
                    className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            ))}
          </div>

          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={form.isPremium}
              onChange={(e) => setForm({ ...form, isPremium: e.target.checked })}
            />
            Premium-only pattern
          </label>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F]"
            >
              {saving ? "Saving..." : "Save Pattern"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* CSV Modal */}
      <CsvImportModal
        open={csvOpen}
        onClose={() => setCsvOpen(false)}
        title="Bulk Import Sentence Patterns CSV"
        entityLabel="patterns"
        maxRows={500}
        requiredHeaders={["title", "meaning"]}
        optionalHeaders={[
          "categoryName",
          "level",
          "explanation",
          "isPremium",
          "order",
          "exampleEn",
          "exampleBn",
          "example2En",
          "example2Bn",
          "examples",
        ]}
        headerHint='Supports exampleEn/exampleBn, numbered columns (example1En, example2En...), or pipe format in "examples".'
        sampleFileName="bornoza-sentence-patterns-sample.csv"
        sampleCsv={PATTERN_SAMPLE_CSV}
        onImport={handleImportCsv}
        extraOptions={
          <div className="grid grid-cols-1 gap-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 sm:grid-cols-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                Fallback Category
              </label>
              <input
                type="text"
                value={csvDefaultCategoryName}
                onChange={(e) => setCsvDefaultCategoryName(e.target.value)}
                placeholder="Daily Life"
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                Fallback CEFR Level
              </label>
              <select
                value={csvDefaultLevel}
                onChange={(e) => setCsvDefaultLevel(e.target.value)}
                className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
              >
                {CEFR_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <label className="flex items-center gap-2 self-end rounded-xl border border-slate-200 bg-white px-3 py-2 font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200">
              <input
                type="checkbox"
                checked={csvDefaultIsPremium}
                onChange={(e) => setCsvDefaultIsPremium(e.target.checked)}
              />
              Mark as Premium by default
            </label>
          </div>
        }
      />
    </div>
  );
}
