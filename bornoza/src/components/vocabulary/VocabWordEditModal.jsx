"use client";

import React, { useEffect, useState } from "react";
import { Loader2, Save } from "lucide-react";
import { ModalWrapper } from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";
import { queryClient } from "@/lib/queryClient";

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

function buildInitialForm(word, categories = []) {
  return {
    word: String(word?.word || ""),
    meaning: String(word?.meaning || ""),
    pronunciation: String(word?.pronunciation || ""),
    partOfSpeech: String(word?.partOfSpeech || "noun").toLowerCase(),
    v1: String(word?.verbForms?.v1 || word?.v1 || ""),
    v2: String(word?.verbForms?.v2 || word?.v2 || ""),
    v3: String(word?.verbForms?.v3 || word?.v3 || ""),
    level: String(word?.level || "A1").toUpperCase(),
    categoryId: String(word?.categoryId || categories[0]?.id || ""),
    example1En: String(word?.examples?.[0]?.en || ""),
    example1Bn: String(word?.examples?.[0]?.bn || ""),
    example2En: String(word?.examples?.[1]?.en || ""),
    example2Bn: String(word?.examples?.[1]?.bn || ""),
    example3En: String(word?.examples?.[2]?.en || ""),
    example3Bn: String(word?.examples?.[2]?.bn || ""),
    synonymsText: Array.isArray(word?.synonyms) ? word.synonyms.join(", ") : "",
    antonymsText: Array.isArray(word?.antonyms) ? word.antonyms.join(", ") : "",
    isPublished: word?.isPublished !== false,
  };
}

export function VocabWordEditModal({ open, word, onClose, onSaved }) {
  const [categories, setCategories] = useState([]);
  const [form, setForm] = useState(() => buildInitialForm(word, []));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!open || !word) return;
    setError("");
    setForm(buildInitialForm(word, categories));
    let cancelled = false;
    adminApi
      .listVocabCategories()
      .then((res) => {
        if (cancelled) return;
        const list = Array.isArray(res?.categories) ? res.categories : [];
        setCategories(list);
        setForm((prev) => ({
          ...prev,
          categoryId: prev.categoryId || list[0]?.id || "",
        }));
      })
      .catch(() => {
        // Keep editing usable even if categories fail to fetch.
      });
    return () => {
      cancelled = true;
    };
  }, [open, word?.id]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!word?.id) return;
    const cleanWord = form.word.trim();
    const cleanMeaning = form.meaning.trim();
    if (!cleanWord || !cleanMeaning) {
      setError("Word and Bangla meaning are required.");
      return;
    }

    setSaving(true);
    setError("");
    try {
      const examples = [1, 2, 3]
        .map((idx) => ({
          en: form[`example${idx}En`].trim(),
          bn: form[`example${idx}Bn`].trim(),
        }))
        .filter((ex) => ex.en || ex.bn);

      const synonyms = form.synonymsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);
      const antonyms = form.antonymsText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const payload = {
        word: cleanWord,
        meaning: cleanMeaning,
        pronunciation: form.pronunciation.trim(),
        partOfSpeech: form.partOfSpeech,
        verbForms: {
          v1: form.v1.trim(),
          v2: form.v2.trim(),
          v3: form.v3.trim(),
        },
        level: form.level,
        categoryId: form.categoryId || undefined,
        examples,
        synonyms,
        antonyms,
        isPublished: Boolean(form.isPublished),
      };

      await adminApi.updateVocabWord(word.id, payload);
      const selectedCat = categories.find((c) => String(c.id) === String(form.categoryId));
      const mergedWord = {
        ...word,
        ...payload,
        categoryName: selectedCat?.name || word.categoryName || "",
      };
      void queryClient.invalidateQueries({ queryKey: ["user"] });
      onSaved?.(mergedWord);
      onClose?.();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to update vocabulary word.");
    } finally {
      setSaving(false);
    }
  };

  const inputClass =
    "w-full rounded-xl border border-[#D1D5DB] bg-white px-3 py-2 text-sm text-[#111827] outline-none focus:border-[#0E6B3B] focus:ring-2 focus:ring-[#0E6B3B]/20 dark:border-[#263B2E] dark:bg-[#0D1611] dark:text-[#F0F7F2] dark:focus:border-[#52B788]";
  const labelClass =
    "mb-1 block text-xs font-semibold text-[#374151] dark:text-[#A7BDB0]";

  return (
    <ModalWrapper
      open={Boolean(open && word)}
      onClose={onClose}
      title={word ? `Edit "${word.word}"` : "Edit Word"}
      maxWidth="max-w-lg"
    >
      <form onSubmit={handleSubmit} className="max-h-[75vh] space-y-3.5 overflow-y-auto pr-1">
        {error && (
          <p className="rounded-xl bg-rose-50 px-3 py-2 text-xs font-semibold text-rose-700 dark:bg-rose-950/60 dark:text-rose-300">
            {error}
          </p>
        )}

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="edit-vocab-word">
              English Word *
            </label>
            <input
              id="edit-vocab-word"
              required
              value={form.word}
              onChange={(e) => setForm((p) => ({ ...p, word: e.target.value }))}
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="edit-vocab-meaning">
              Bangla Meaning *
            </label>
            <input
              id="edit-vocab-meaning"
              required
              value={form.meaning}
              onChange={(e) => setForm((p) => ({ ...p, meaning: e.target.value }))}
              className={inputClass}
            />
          </div>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <div>
            <label className={labelClass} htmlFor="edit-vocab-pos">
              Part of Speech
            </label>
            <select
              id="edit-vocab-pos"
              value={form.partOfSpeech}
              onChange={(e) => setForm((p) => ({ ...p, partOfSpeech: e.target.value }))}
              className={inputClass}
            >
              {PARTS_OF_SPEECH.map((pos) => (
                <option key={pos} value={pos}>
                  {pos}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className={labelClass} htmlFor="edit-vocab-level">
              CEFR Level
            </label>
            <select
              id="edit-vocab-level"
              value={form.level}
              onChange={(e) => setForm((p) => ({ ...p, level: e.target.value }))}
              className={inputClass}
            >
              {LEVELS.map((lvl) => (
                <option key={lvl} value={lvl}>
                  {lvl}
                </option>
              ))}
            </select>
          </div>
          <div className="col-span-2 sm:col-span-1">
            <label className={labelClass} htmlFor="edit-vocab-pron">
              Pronunciation
            </label>
            <input
              id="edit-vocab-pron"
              value={form.pronunciation}
              onChange={(e) => setForm((p) => ({ ...p, pronunciation: e.target.value }))}
              placeholder="/.../"
              className={inputClass}
            />
          </div>
        </div>

        {categories.length > 0 && (
          <div>
            <label className={labelClass} htmlFor="edit-vocab-cat">
              Category
            </label>
            <select
              id="edit-vocab-cat"
              value={form.categoryId}
              onChange={(e) => setForm((p) => ({ ...p, categoryId: e.target.value }))}
              className={inputClass}
            >
              {categories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>
        )}

        {form.partOfSpeech === "verb" && (
          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className={labelClass} htmlFor="edit-vocab-v1">V1</label>
              <input
                id="edit-vocab-v1"
                value={form.v1}
                onChange={(e) => setForm((p) => ({ ...p, v1: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="edit-vocab-v2">V2</label>
              <input
                id="edit-vocab-v2"
                value={form.v2}
                onChange={(e) => setForm((p) => ({ ...p, v2: e.target.value }))}
                className={inputClass}
              />
            </div>
            <div>
              <label className={labelClass} htmlFor="edit-vocab-v3">V3</label>
              <input
                id="edit-vocab-v3"
                value={form.v3}
                onChange={(e) => setForm((p) => ({ ...p, v3: e.target.value }))}
                className={inputClass}
              />
            </div>
          </div>
        )}

        <div className="space-y-2">
          <p className={labelClass}>Examples (EN / BN)</p>
          {[1, 2, 3].map((idx) => (
            <div key={idx} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                value={form[`example${idx}En`]}
                onChange={(e) =>
                  setForm((p) => ({ ...p, [`example${idx}En`]: e.target.value }))
                }
                placeholder={`Example ${idx} (English)`}
                className={inputClass}
              />
              <input
                value={form[`example${idx}Bn`]}
                onChange={(e) =>
                  setForm((p) => ({ ...p, [`example${idx}Bn`]: e.target.value }))
                }
                placeholder={`Example ${idx} (Bangla)`}
                className={inputClass}
              />
            </div>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label className={labelClass} htmlFor="edit-vocab-syn">
              Synonyms (comma-separated)
            </label>
            <input
              id="edit-vocab-syn"
              value={form.synonymsText}
              onChange={(e) => setForm((p) => ({ ...p, synonymsText: e.target.value }))}
              placeholder="also, besides, too"
              className={inputClass}
            />
          </div>
          <div>
            <label className={labelClass} htmlFor="edit-vocab-ant">
              Antonyms (comma-separated)
            </label>
            <input
              id="edit-vocab-ant"
              value={form.antonymsText}
              onChange={(e) => setForm((p) => ({ ...p, antonymsText: e.target.value }))}
              placeholder="except, without"
              className={inputClass}
            />
          </div>
        </div>

        <label className="flex items-center gap-2 text-xs font-semibold text-[#374151] dark:text-[#A7BDB0]">
          <input
            type="checkbox"
            checked={form.isPublished}
            onChange={(e) => setForm((p) => ({ ...p, isPublished: e.target.checked }))}
            className="h-4 w-4 rounded accent-[#0E6B3B]"
          />
          Published (visible to learners)
        </label>

        <div className="flex items-center justify-end gap-2 pt-2">
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border border-[#D1D5DB] px-4 py-2.5 text-xs font-semibold text-[#374151] hover:bg-slate-50 dark:border-[#263B2E] dark:text-[#E5E7EB] dark:hover:bg-[#1E3026]"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white transition hover:bg-[#0B552F] disabled:opacity-60"
          >
            {saving ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </div>
      </form>
    </ModalWrapper>
  );
}
