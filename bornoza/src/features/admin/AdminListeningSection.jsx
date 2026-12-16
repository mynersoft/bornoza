"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  EyeOff,
  Headphones,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";
import {
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  extractYouTubeVideoId,
  LISTENING_CATEGORY_SUGGESTIONS,
  LISTENING_LEVELS,
} from "@/lib/youtubeUtils";

const EMPTY_FORM = {
  title: "",
  youtubeUrl: "",
  level: "A2",
  category: "Daily English",
  durationLabel: "",
  description: "",
  banglaNote: "",
  transcript: "",
  sortOrder: 0,
  isPublished: true,
};

export function AdminListeningSection() {
  const [videos, setVideos] = useState([]);
  const [summary, setSummary] = useState({ total: 0, published: 0, draft: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("all");
  const [levelFilter, setLevelFilter] = useState("ALL");

  const [modalOpen, setModalOpen] = useState(false);
  const [editingVideo, setEditingVideo] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [formError, setFormError] = useState(null);
  const [saving, setSaving] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const loadVideos = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await adminApi.listListeningVideos({
        search: search.trim(),
        status: statusFilter,
        level: levelFilter,
      });
      setVideos(Array.isArray(data?.videos) ? data.videos : []);
      setSummary(data?.summary || { total: 0, published: 0, draft: 0 });
    } catch (err) {
      setError(err?.message || "Failed to load listening videos.");
    } finally {
      setLoading(false);
    }
  }, [search, statusFilter, levelFilter]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      loadVideos();
    }, 200);
    return () => window.clearTimeout(timer);
  }, [loadVideos]);

  const openCreateModal = () => {
    setEditingVideo(null);
    setForm(EMPTY_FORM);
    setFormError(null);
    setModalOpen(true);
  };

  const openEditModal = (video) => {
    setEditingVideo(video);
    setForm({
      title: video.title || "",
      youtubeUrl: video.youtubeUrl || buildYouTubeWatchUrl(video.youtubeId) || "",
      level: video.level || "A2",
      category: video.category || "Daily English",
      durationLabel: video.durationLabel || "",
      description: video.description || "",
      banglaNote: video.banglaNote || "",
      transcript: video.transcript || "",
      sortOrder: Number.isFinite(Number(video.sortOrder)) ? Number(video.sortOrder) : 0,
      isPublished: Boolean(video.isPublished),
    });
    setFormError(null);
    setModalOpen(true);
  };

  const parsedYoutubeId = extractYouTubeVideoId(form.youtubeUrl);
  const previewThumb = parsedYoutubeId ? buildYouTubeThumbnailUrl(parsedYoutubeId) : "";

  const handleSave = async (e) => {
    e.preventDefault();
    setFormError(null);

    if (form.title.trim().length < 2) {
      setFormError("Please enter a title (at least 2 characters).");
      return;
    }
    if (!parsedYoutubeId) {
      setFormError("Please paste a valid YouTube link or 11-character video ID.");
      return;
    }

    setSaving(true);
    try {
      const payload = {
        title: form.title.trim(),
        youtubeUrl: form.youtubeUrl.trim(),
        level: form.level,
        category: form.category.trim() || "Daily English",
        durationLabel: form.durationLabel.trim(),
        description: form.description.trim(),
        banglaNote: form.banglaNote.trim(),
        transcript: form.transcript.trim(),
        sortOrder: Number(form.sortOrder) || 0,
        isPublished: Boolean(form.isPublished),
      };

      const res = editingVideo
        ? await adminApi.updateListeningVideo(editingVideo.id, payload)
        : await adminApi.createListeningVideo(payload);

      setModalOpen(false);
      setBanner({
        tone: "success",
        message: res?.message || (editingVideo ? "Video updated." : "YouTube video added."),
      });
      await loadVideos();
    } catch (err) {
      setFormError(err?.message || "Failed to save video.");
    } finally {
      setSaving(false);
    }
  };

  const handleTogglePublish = async (video) => {
    try {
      await adminApi.updateListeningVideo(video.id, { isPublished: !video.isPublished });
      setBanner({
        tone: "success",
        message: video.isPublished ? "Video moved to draft." : "Video published for students.",
      });
      await loadVideos();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err?.message || "Could not update publish status.",
      });
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    try {
      await adminApi.deleteListeningVideo(deleteTarget.id);
      setDeleteTarget(null);
      setBanner({ tone: "success", message: "Listening video deleted." });
      await loadVideos();
    } catch (err) {
      setBanner({ tone: "error", message: err?.message || "Failed to delete video." });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827] sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
              <Headphones className="h-5 w-5" />
            </span>
            <h1 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
              Listening Practice (YouTube)
            </h1>
          </div>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            Paste any YouTube video URL to publish English listening lessons on Web and Android.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={loadVideos}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2.5 text-xs font-extrabold text-white shadow-xs transition hover:bg-[#0B552F]"
          >
            <Plus className="h-4 w-4" />
            Add YouTube Video
          </button>
        </div>
      </div>

      {/* Summary Stats */}
      <div className="grid grid-cols-3 gap-3">
        {[
          { label: "Total Videos", value: summary.total, tone: "text-slate-900 dark:text-white" },
          { label: "Published", value: summary.published, tone: "text-emerald-600 dark:text-emerald-400" },
          { label: "Drafts", value: summary.draft, tone: "text-amber-600 dark:text-amber-400" },
        ].map((stat) => (
          <div
            key={stat.label}
            className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]"
          >
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
              {stat.label}
            </p>
            <p className={`mt-1 font-display text-2xl font-extrabold ${stat.tone}`}>
              {stat.value}
            </p>
          </div>
        ))}
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Filters */}
      <div className="flex flex-col gap-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] sm:flex-row sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by title, topic, or note..."
            className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2 pl-10 pr-4 text-xs text-slate-900 focus:border-[#0E6B3B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          aria-label="Filter by status"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="all">All Status</option>
          <option value="published">Published</option>
          <option value="draft">Draft</option>
        </select>
        <select
          value={levelFilter}
          onChange={(e) => setLevelFilter(e.target.value)}
          aria-label="Filter by level"
          className="rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="ALL">All Levels</option>
          {LISTENING_LEVELS.map((lvl) => (
            <option key={lvl} value={lvl}>
              {lvl}
            </option>
          ))}
        </select>
      </div>

      {/* Video List */}
      {loading && videos.length === 0 ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadVideos} />
      ) : videos.length === 0 ? (
        <div className="rounded-3xl border border-dashed border-slate-300 bg-white p-10 text-center dark:border-slate-700 dark:bg-[#111827]">
          <p className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            No listening videos found
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Click &ldquo;Add YouTube Video&rdquo; to publish your first listening lesson.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {videos.map((video) => {
            const thumb = buildYouTubeThumbnailUrl(video.youtubeId);
            const watchUrl = buildYouTubeWatchUrl(video.youtubeId);
            return (
              <div
                key={video.id}
                className="flex flex-col gap-4 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827] sm:flex-row sm:items-center"
              >
                <div className="relative aspect-video w-full shrink-0 overflow-hidden rounded-2xl bg-slate-900 sm:w-44">
                  {thumb && (
                    <img src={thumb} alt={video.title} className="h-full w-full object-cover" />
                  )}
                  {video.durationLabel && (
                    <span className="absolute bottom-1.5 right-1.5 rounded bg-black/80 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {video.durationLabel}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CefrBadge level={video.level} />
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                      {video.category}
                    </span>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-[10px] font-bold ${
                        video.isPublished
                          ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300"
                      }`}
                    >
                      {video.isPublished ? "Published" : "Draft"}
                    </span>
                  </div>
                  <h3 className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                    {video.title}
                  </h3>
                  <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-500">
                    <span>ID: {video.youtubeId}</span>
                    {watchUrl && (
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 font-semibold text-[#0E6B3B] hover:underline dark:text-emerald-400"
                      >
                        <ExternalLink className="h-3 w-3" />
                        YouTube
                      </a>
                    )}
                    {video.transcript && <span>Has transcript</span>}
                  </div>
                </div>

                <div className="flex items-center gap-2 self-end sm:self-center">
                  <button
                    type="button"
                    onClick={() => handleTogglePublish(video)}
                    title={video.isPublished ? "Unpublish" : "Publish"}
                    className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-slate-200 px-3 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    {video.isPublished ? (
                      <>
                        <EyeOff className="h-3.5 w-3.5" /> Hide
                      </>
                    ) : (
                      <>
                        <Eye className="h-3.5 w-3.5" /> Publish
                      </>
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => openEditModal(video)}
                    aria-label={`Edit ${video.title}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
                  >
                    <Pencil className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(video)}
                    aria-label={`Delete ${video.title}`}
                    className="flex h-9 w-9 items-center justify-center rounded-xl border border-rose-200 text-rose-600 hover:bg-rose-50 dark:border-rose-900/60 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Create / Edit Modal */}
      <ModalWrapper
        open={modalOpen}
        onClose={() => !saving && setModalOpen(false)}
        title={editingVideo ? "Edit YouTube Video" : "Add YouTube Listening Video"}
        maxWidth="max-w-2xl"
      >
        <form onSubmit={handleSave} className="space-y-4">
          {formError && <StatusBanner tone="error" message={formError} />}

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              YouTube Video URL or ID *
            </label>
            <input
              type="text"
              required
              value={form.youtubeUrl}
              onChange={(e) => setForm((f) => ({ ...f, youtubeUrl: e.target.value }))}
              placeholder="https://www.youtube.com/watch?v=... or https://youtu.be/..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0E6B3B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
            {form.youtubeUrl.trim() &&
              (parsedYoutubeId ? (
                <div className="mt-2.5 flex items-center gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-2.5 dark:border-emerald-900/50 dark:bg-emerald-950/30">
                  <img
                    src={previewThumb}
                    alt="YouTube thumbnail preview"
                    className="aspect-video w-28 rounded-xl object-cover"
                  />
                  <div className="min-w-0 text-xs">
                    <p className="inline-flex items-center gap-1 font-bold text-emerald-800 dark:text-emerald-300">
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Valid YouTube video
                    </p>
                    <p className="mt-0.5 text-slate-600 dark:text-slate-300">
                      ID: {parsedYoutubeId}
                    </p>
                  </div>
                </div>
              ) : (
                <p className="mt-1 text-xs font-semibold text-rose-600 dark:text-rose-400">
                  Enter a valid youtube.com, youtu.be, Shorts link, or 11-character video ID.
                </p>
              ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Lesson Title *
            </label>
            <input
              type="text"
              required
              maxLength={160}
              value={form.title}
              onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
              placeholder="e.g., Ordering Coffee in Natural Spoken English"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#0E6B3B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                CEFR Level
              </label>
              <select
                value={form.level}
                onChange={(e) => setForm((f) => ({ ...f, level: e.target.value }))}
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              >
                {LISTENING_LEVELS.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {lvl}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                Topic / Category
              </label>
              <input
                type="text"
                maxLength={60}
                value={form.category}
                onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
                placeholder="Daily English"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
                Duration
              </label>
              <input
                type="text"
                maxLength={24}
                value={form.durationLabel}
                onChange={(e) => setForm((f) => ({ ...f, durationLabel: e.target.value }))}
                placeholder="e.g., 6:30"
                className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-1.5">
            {LISTENING_CATEGORY_SUGGESTIONS.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setForm((f) => ({ ...f, category: cat }))}
                className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300"
              >
                {cat}
              </button>
            ))}
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Bangla Note / Study Tip (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={1500}
              value={form.banglaNote}
              onChange={(e) => setForm((f) => ({ ...f, banglaNote: e.target.value }))}
              placeholder="শিক্ষার্থীদের জন্য সংক্ষিপ্ত বাংলা নোট বা টিপস..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Description (Optional)
            </label>
            <textarea
              rows={2}
              maxLength={1500}
              value={form.description}
              onChange={(e) => setForm((f) => ({ ...f, description: e.target.value }))}
              placeholder="Short English summary of what students will practice..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div>
            <label className="mb-1 block text-xs font-bold text-slate-700 dark:text-slate-200">
              Transcript (Optional)
            </label>
            <textarea
              rows={4}
              maxLength={12000}
              value={form.transcript}
              onChange={(e) => setForm((f) => ({ ...f, transcript: e.target.value }))}
              placeholder="Paste the spoken English transcript here..."
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-sm text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-white"
            />
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-slate-50 px-4 py-3 dark:border-slate-800 dark:bg-slate-900/60">
            <label className="inline-flex cursor-pointer items-center gap-2.5 text-xs font-bold text-slate-800 dark:text-slate-200">
              <input
                type="checkbox"
                checked={form.isPublished}
                onChange={(e) => setForm((f) => ({ ...f, isPublished: e.target.checked }))}
                className="h-4 w-4 rounded accent-[#0E6B3B]"
              />
              Publish immediately for students
            </label>
            <div className="flex items-center gap-2">
              <label className="text-xs font-bold text-slate-600 dark:text-slate-300">
                Sort Order
              </label>
              <input
                type="number"
                value={form.sortOrder}
                onChange={(e) => setForm((f) => ({ ...f, sortOrder: e.target.value }))}
                className="w-20 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setModalOpen(false)}
              className="rounded-2xl border border-slate-200 px-4 py-2.5 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving || !parsedYoutubeId}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-extrabold text-white hover:bg-[#0B552F] disabled:opacity-60"
            >
              {saving && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              {editingVideo ? "Save Changes" : "Add Video"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Delete Confirmation */}
      <ModalWrapper
        open={Boolean(deleteTarget)}
        onClose={() => !deleting && setDeleteTarget(null)}
        title="Delete Listening Video?"
        maxWidth="max-w-md"
      >
        <p className="text-sm text-slate-600 dark:text-slate-300">
          Remove <span className="font-bold text-slate-900 dark:text-white">&ldquo;{deleteTarget?.title}&rdquo;</span> from Listening Practice? This also clears watched progress for this video.
        </p>
        <div className="mt-5 flex justify-end gap-2">
          <button
            type="button"
            disabled={deleting}
            onClick={() => setDeleteTarget(null)}
            className="rounded-2xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:text-slate-200"
          >
            Cancel
          </button>
          <button
            type="button"
            disabled={deleting}
            onClick={handleConfirmDelete}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-rose-600 px-4 py-2 text-xs font-extrabold text-white hover:bg-rose-700 disabled:opacity-60"
          >
            {deleting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            Delete
          </button>
        </div>
      </ModalWrapper>
    </div>
  );
}
