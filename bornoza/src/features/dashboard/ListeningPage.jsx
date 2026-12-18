"use client";

import React, { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import {
  CheckCircle2,
  Circle,
  Clock,
  ExternalLink,
  FileText,
  Headphones,
  Loader2,
  Play,
  RefreshCw,
  Search,
  Volume2,
  X,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { queryClient, queryKeys } from "@/lib/queryClient";
import { speakText } from "@/lib/speech";
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  LISTENING_LEVELS,
} from "@/lib/youtubeUtils";

function buildListeningQuery(params) {
  const sp = new URLSearchParams();
  if (params.level && params.level !== "ALL") sp.set("level", params.level);
  if (params.category && params.category !== "ALL") sp.set("category", params.category);
  if (params.search && params.search.trim()) sp.set("search", params.search.trim());
  const built = sp.toString();
  return built ? `?${built}` : "";
}

export function ListeningPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [level, setLevel] = useState("ALL");
  const [category, setCategory] = useState("ALL");
  const [selectedId, setSelectedId] = useState(null);
  const [detailTab, setDetailTab] = useState("notes");
  const [banner, setBanner] = useState(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedSearch(searchInput.trim()), 280);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const filterParams = useMemo(
    () => ({ level, category, search: debouncedSearch }),
    [level, category, debouncedSearch]
  );

  const { data, isLoading, isFetching, error, refetch } = useQuery({
    queryKey: queryKeys.listeningVideos(uid, filterParams),
    queryFn: ({ signal }) =>
      apiRequest(`/api/v1/listening${buildListeningQuery(filterParams)}`, { signal }),
    enabled: Boolean(firebaseUser?.uid),
    staleTime: 60_000,
    refetchOnMount: true,
    refetchOnWindowFocus: false,
  });

  const videos = useMemo(() => (Array.isArray(data?.videos) ? data.videos : []), [data]);
  const categories = useMemo(
    () => (Array.isArray(data?.categories) ? data.categories : []),
    [data]
  );
  const summary = data?.summary || { total: 0, completed: 0, remaining: 0 };

  const activeVideo = useMemo(() => {
    if (!videos.length) return null;
    if (selectedId) {
      const found = videos.find((v) => v.id === selectedId);
      if (found) return found;
    }
    return videos.find((v) => !v.completed) || videos[0];
  }, [videos, selectedId]);

  useEffect(() => {
    if (!activeVideo) return;
    const hasNotes = Boolean(activeVideo.banglaNote || activeVideo.description);
    const hasTranscript = Boolean(activeVideo.transcript);
    if (detailTab === "notes" && !hasNotes && hasTranscript) {
      setDetailTab("transcript");
    } else if (detailTab === "transcript" && !hasTranscript && hasNotes) {
      setDetailTab("notes");
    }
  }, [activeVideo, detailTab]);

  const toggleCompleteMutation = useMutation({
    mutationFn: ({ videoId, completed }) =>
      apiRequest(`/api/v1/listening/${encodeURIComponent(videoId)}/complete`, {
        method: "POST",
        body: { completed },
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["user", uid, "listening"] });
      queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      setBanner({
        tone: "success",
        message: res?.completed ? "Marked as watched." : "Removed from watched list.",
      });
    },
    onError: (err) => {
      setBanner({
        tone: "error",
        message: err?.message || "Could not update listening progress.",
      });
    },
  });

  const embedUrl = activeVideo ? buildYouTubeEmbedUrl(activeVideo.youtubeId) : "";
  const watchUrl = activeVideo ? buildYouTubeWatchUrl(activeVideo.youtubeId) : "";
  const progressPct =
    summary.total > 0 ? Math.min(100, Math.round((summary.completed / summary.total) * 100)) : 0;
  const hasFilters = level !== "ALL" || category !== "ALL" || Boolean(debouncedSearch);

  const resetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setLevel("ALL");
    setCategory("ALL");
  };

  return (
    <div className="space-y-6">
      {/* Header Hero */}
      <section className="rounded-[28px] bg-gradient-to-br from-[#9F1239] via-[#BE123C] to-[#EA580C] p-6 text-white shadow-lg shadow-rose-950/20">
        <div className="flex flex-col gap-5 sm:flex-row sm:items-center sm:justify-between">
          <div className="max-w-xl">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-[11px] font-bold uppercase tracking-wider text-rose-100">
              <Headphones className="h-3.5 w-3.5" />
              Listening Practice
            </span>
            <h1 className="mt-3 font-display text-2xl font-extrabold sm:text-3xl">
              Learn English with YouTube Videos
            </h1>
            <p className="mt-1.5 text-sm leading-relaxed text-rose-50/90">
              Watch focused YouTube lessons curated by level, read Bangla study notes and transcripts, and track every video you finish.
            </p>
          </div>

          <div className="min-w-[200px] rounded-2xl bg-white/15 p-4 backdrop-blur-xs">
            <div className="flex items-center justify-between text-xs font-bold text-rose-50">
              <span>Watched Progress</span>
              <span>{progressPct}%</span>
            </div>
            <p className="mt-1 font-display text-2xl font-extrabold">
              {summary.completed} / {summary.total}
            </p>
            <div className="mt-2.5 h-2 w-full overflow-hidden rounded-full bg-black/20">
              <div
                className="h-full rounded-full bg-white transition-all duration-300"
                style={{ width: `${progressPct}%` }}
              />
            </div>
            <p className="mt-1.5 text-[11px] text-rose-100/90">
              {summary.remaining > 0
                ? `${summary.remaining} video${summary.remaining === 1 ? "" : "s"} left to watch`
                : summary.total > 0
                  ? "All published videos watched!"
                  : "Videos added by admin appear here"}
            </p>
          </div>
        </div>
      </section>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Search & Filters */}
      <section className="space-y-3 rounded-3xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search listening videos, topics, or Bangla notes..."
              aria-label="Search listening videos"
              className="w-full rounded-2xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#0E6B3B] focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-white dark:focus:border-emerald-400"
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput("");
                  setDebouncedSearch("");
                }}
                aria-label="Clear search"
                className="absolute right-2.5 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full text-slate-400 hover:bg-slate-200 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {categories.length > 0 && (
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value)}
                aria-label="Filter by category"
                className="rounded-2xl border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs font-bold text-slate-700 focus:border-[#0E6B3B] focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
              >
                <option value="ALL">All Topics</option>
                {categories.map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            )}

            <button
              type="button"
              onClick={() => refetch()}
              disabled={isFetching}
              aria-label="Refresh listening videos"
              className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-slate-50 text-slate-600 transition hover:bg-slate-100 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <RefreshCw className={`h-4 w-4 ${isFetching ? "animate-spin" : ""}`} />
            </button>
          </div>
        </div>

        <div className="flex flex-wrap gap-1.5">
          {["ALL", ...LISTENING_LEVELS].map((lvl) => {
            const active = level === lvl;
            return (
              <button
                key={lvl}
                type="button"
                onClick={() => setLevel(lvl)}
                className={`rounded-full px-3.5 py-1.5 text-xs font-bold transition ${
                  active
                    ? "bg-[#0E6B3B] text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                    : "bg-slate-100 text-slate-600 hover:bg-slate-200 dark:bg-slate-800 dark:text-slate-300 dark:hover:bg-slate-700"
                }`}
              >
                {lvl === "ALL" ? "All Levels" : lvl}
              </button>
            );
          })}
        </div>
      </section>

      {isLoading && !data ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard
          message={error?.message || "Failed to load listening videos."}
          onRetry={() => refetch()}
        />
      ) : videos.length === 0 ? (
        <section className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-300 bg-white px-6 py-14 text-center dark:border-slate-700 dark:bg-[#131C31]">
          <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
            <Headphones className="h-7 w-7" />
          </div>
          <h2 className="mt-4 font-display text-lg font-extrabold text-slate-900 dark:text-white">
            {hasFilters ? "No matching videos found" : "No listening videos yet"}
          </h2>
          <p className="mt-1 max-w-sm text-xs leading-relaxed text-slate-500 dark:text-slate-400">
            {hasFilters
              ? "Try another search term, level, or topic filter."
              : "Check back soon as new YouTube English listening lessons are published."}
          </p>
          {hasFilters && (
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-full bg-[#0E6B3B] px-5 py-2 text-xs font-bold text-white transition hover:bg-[#0B552F]"
            >
              Reset Filters
            </button>
          )}
        </section>
      ) : (
        <div className="space-y-6">
          {/* Active Player Card */}
          {activeVideo && (
            <section className="overflow-hidden rounded-[28px] border border-slate-200 bg-white shadow-sm dark:border-slate-800 dark:bg-[#131C31]">
              <div className="relative aspect-video w-full bg-slate-950">
                {embedUrl ? (
                  <iframe
                    key={activeVideo.id}
                    src={embedUrl}
                    title={activeVideo.title}
                    className="h-full w-full border-0"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    referrerPolicy="strict-origin-when-cross-origin"
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"
                    allowFullScreen
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-sm text-slate-400">
                    Unable to load video player.
                  </div>
                )}
              </div>

              <div className="space-y-4 p-5 sm:p-6">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                  <div className="min-w-0 flex-1 space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <CefrBadge level={activeVideo.level} />
                      <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                        {activeVideo.category}
                      </span>
                      {activeVideo.durationLabel && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                          <Clock className="h-3 w-3" />
                          {activeVideo.durationLabel}
                        </span>
                      )}
                      {activeVideo.completed && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="h-3 w-3" />
                          Watched
                        </span>
                      )}
                    </div>
                    <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
                      {activeVideo.title}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      disabled={toggleCompleteMutation.isPending}
                      onClick={() =>
                        toggleCompleteMutation.mutate({
                          videoId: activeVideo.id,
                          completed: !activeVideo.completed,
                        })
                      }
                      className={`inline-flex items-center gap-2 rounded-2xl px-4 py-2.5 text-xs font-extrabold transition disabled:opacity-70 ${
                        activeVideo.completed
                          ? "border border-emerald-300 bg-emerald-50 text-emerald-800 hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300"
                          : "bg-[#0E6B3B] text-white shadow-xs hover:bg-[#0B552F]"
                      }`}
                    >
                      {toggleCompleteMutation.isPending ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : activeVideo.completed ? (
                        <CheckCircle2 className="h-4 w-4" />
                      ) : (
                        <Circle className="h-4 w-4" />
                      )}
                      {activeVideo.completed ? "Watched" : "Mark as Watched"}
                    </button>

                    {watchUrl && (
                      <a
                        href={watchUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        Open on YouTube
                      </a>
                    )}
                  </div>
                </div>

                {(activeVideo.banglaNote || activeVideo.description || activeVideo.transcript) && (
                  <div className="space-y-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      {(activeVideo.banglaNote || activeVideo.description) && (
                        <button
                          type="button"
                          onClick={() => setDetailTab("notes")}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            detailTab === "notes"
                              ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <Headphones className="h-3.5 w-3.5" />
                          Study Notes
                        </button>
                      )}
                      {activeVideo.transcript && (
                        <button
                          type="button"
                          onClick={() => setDetailTab("transcript")}
                          className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition ${
                            detailTab === "transcript"
                              ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]"
                              : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
                          }`}
                        >
                          <FileText className="h-3.5 w-3.5" />
                          Transcript
                        </button>
                      )}
                    </div>

                    {detailTab === "notes" ? (
                      <div className="space-y-3">
                        {activeVideo.banglaNote && (
                          <div className="rounded-2xl border border-emerald-200/80 bg-emerald-50/70 p-4 text-sm leading-relaxed text-emerald-950 whitespace-pre-line dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-100">
                            <p className="mb-1 text-[11px] font-extrabold uppercase tracking-wider text-[#0E6B3B] dark:text-emerald-400">
                              Bangla Note
                            </p>
                            {activeVideo.banglaNote}
                          </div>
                        )}
                        {activeVideo.description && (
                          <p className="whitespace-pre-line text-sm leading-relaxed text-slate-600 dark:text-slate-300">
                            {activeVideo.description}
                          </p>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2.5 rounded-2xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-800 dark:bg-slate-900/60">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                            Video Transcript
                          </span>
                          <button
                            type="button"
                            onClick={() => speakText(activeVideo.transcript.slice(0, 1200))}
                            className="inline-flex items-center gap-1 rounded-full bg-slate-200 px-3 py-1 text-[11px] font-bold text-slate-700 transition hover:bg-slate-300 dark:bg-slate-800 dark:text-slate-200"
                          >
                            <Volume2 className="h-3 w-3" />
                            Read Aloud
                          </button>
                        </div>
                        <p className="max-h-72 overflow-y-auto whitespace-pre-line text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                          {activeVideo.transcript}
                        </p>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </section>
          )}

          {/* Playlist Grid */}
          <section className="space-y-3">
            <div className="flex items-center justify-between">
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Video Lessons ({videos.length})
              </h3>
            </div>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {videos.map((video) => {
                const isSelected = activeVideo?.id === video.id;
                const thumb = buildYouTubeThumbnailUrl(video.youtubeId);
                return (
                  <button
                    key={video.id}
                    type="button"
                    onClick={() => {
                      setSelectedId(video.id);
                      window.scrollTo({ top: 0, behavior: "smooth" });
                    }}
                    className={`group flex flex-col overflow-hidden rounded-3xl border text-left transition hover:-translate-y-0.5 hover:shadow-md ${
                      isSelected
                        ? "border-[#0E6B3B] bg-emerald-50/40 ring-2 ring-[#0E6B3B]/20 dark:border-emerald-400 dark:bg-emerald-950/20"
                        : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                    }`}
                  >
                    <div className="relative aspect-video w-full overflow-hidden bg-slate-900">
                      {thumb && (
                        <img
                          src={thumb}
                          alt={video.title}
                          loading="lazy"
                          className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                        />
                      )}
                      <div className="absolute inset-0 flex items-center justify-center bg-black/25 transition group-hover:bg-black/40">
                        <span className="flex h-11 w-11 items-center justify-center rounded-full bg-white/95 text-rose-600 shadow-lg transition group-hover:scale-110">
                          <Play className="ml-0.5 h-5 w-5 fill-current" />
                        </span>
                      </div>
                      {video.durationLabel && (
                        <span className="absolute bottom-2 right-2 rounded-lg bg-black/80 px-2 py-0.5 text-[10px] font-bold text-white">
                          {video.durationLabel}
                        </span>
                      )}
                      {video.completed && (
                        <span className="absolute left-2 top-2 inline-flex items-center gap-1 rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white shadow-xs">
                          <CheckCircle2 className="h-3 w-3" />
                          Watched
                        </span>
                      )}
                    </div>

                    <div className="flex flex-1 flex-col gap-2 p-4">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <CefrBadge level={video.level} />
                        <span className="truncate text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                          {video.category}
                        </span>
                      </div>
                      <h4 className="line-clamp-2 font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {video.title}
                      </h4>
                      {video.banglaNote && (
                        <p className="line-clamp-2 text-xs text-slate-600 dark:text-slate-400">
                          {video.banglaNote}
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
