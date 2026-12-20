"use client";

import React, { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { useQuery } from "@tanstack/react-query";
import {
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Loader2,
  Lock,
  PlayCircle,
  RefreshCw,
  Search,
  Volume2,
} from "lucide-react";
import { RichHtmlContent } from "@/components/common/RichHtmlContent";
import {
  CefrBadge,
  ErrorCard,
  FullScreenLoader,
  InlineLoadingBar,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest, fetchAuthorizedBlobUrl } from "@/lib/apiClient";
import { queryClient, queryKeys, SESSION_CACHE_QUERY_OPTIONS } from "@/lib/queryClient";
import { buildCourseSeoPath, buildLessonSeoPath } from "@/lib/seoSlugs";

function getSafeVideoEmbedUrl(rawUrl) {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return null;
    const host = parsed.hostname.toLowerCase().replace(/^www\./, "");
    if (host === "youtu.be") {
      const id = parsed.pathname.slice(1).split("/")[0];
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}`
        : null;
    }
    if (host === "youtube.com" || host === "m.youtube.com") {
      if (parsed.pathname.startsWith("/embed/")) {
        const id = parsed.pathname.slice("/embed/".length).split("/")[0];
        return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
          ? `https://www.youtube-nocookie.com/embed/${id}`
          : null;
      }
      if (parsed.pathname.startsWith("/shorts/")) {
        const id = parsed.pathname.slice("/shorts/".length).split("/")[0];
        return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
          ? `https://www.youtube-nocookie.com/embed/${id}`
          : null;
      }
      const id = parsed.searchParams.get("v") || "";
      return /^[a-zA-Z0-9_-]{6,20}$/.test(id)
        ? `https://www.youtube-nocookie.com/embed/${id}`
        : null;
    }
    if (host === "vimeo.com" || host === "player.vimeo.com") {
      const id = parsed.pathname.replace(/^\/video\//, "/").split("/").filter(Boolean)[0] || "";
      return /^\d{4,15}$/.test(id) ? `https://player.vimeo.com/video/${id}` : null;
    }
    return null;
  } catch {
    return null;
  }
}

export function CoursesPage() {
  const { firebaseUser } = useAuth();
  const uid = firebaseUser?.uid || "anon";

  const [banner, setBanner] = useState(null);

  // Filters
  const [search, setSearch] = useState("");
  const [submittedSearch, setSubmittedSearch] = useState("");
  const [level, setLevel] = useState("ALL");
  const [categoryFilter, setCategoryFilter] = useState("ALL");

  // Course Detail & Active Lesson IDs
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [expandedModules, setExpandedModules] = useState(() => new Set());
  const [activeLessonId, setActiveLessonId] = useState(null);
  const [savingComplete, setSavingComplete] = useState(false);
  const [loadingPdfKeys, setLoadingPdfKeys] = useState({});
  const [pdfBlobUrls, setPdfBlobUrls] = useState({});
  const pdfBlobUrlsRef = useRef({});

  // SSLCOMMERZ Checkout Modal
  const [checkoutCourse, setCheckoutCourse] = useState(null);
  const [cusPhone, setCusPhone] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [gatewayUrl, setGatewayUrl] = useState(null);
  const [tranId, setTranId] = useState(null);
  const [paymentStatusMsg, setPaymentStatusMsg] = useState(null);

  useEffect(() => {
    pdfBlobUrlsRef.current = pdfBlobUrls;
  }, [pdfBlobUrls]);

  useEffect(() => {
    return () => {
      Object.values(pdfBlobUrlsRef.current).forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const coursesQuery = useQuery({
    queryKey: queryKeys.coursesList(uid, { level, search: submittedSearch }),
    queryFn: async ({ signal }) => {
      const params = new URLSearchParams({ page: "1", limit: "30", level });
      if (submittedSearch) params.set("search", submittedSearch);
      const res = await apiRequest(`/api/courses?${params.toString()}`, { signal });
      return res.courses || res.items || [];
    },
    enabled: Boolean(firebaseUser?.uid),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const courses = coursesQuery.data ?? [];
  const courseCategories = Array.from(
    new Set(courses.map((c) => c.category).filter(Boolean))
  );
  const visibleCourses =
    categoryFilter === "ALL"
      ? courses
      : courses.filter((c) => c.category === categoryFilter);
  const loading = coursesQuery.isLoading;
  const catalogFetching = coursesQuery.isFetching;
  const error = coursesQuery.isError
    ? coursesQuery.error instanceof Error
      ? coursesQuery.error.message
      : "Could not load courses."
    : null;

  const courseDetailQuery = useQuery({
    queryKey: queryKeys.courseDetail(uid, selectedCourseId || ""),
    queryFn: ({ signal }) =>
      apiRequest(`/api/courses/${selectedCourseId}?includeContent=true`, { signal }),
    enabled: Boolean(firebaseUser?.uid && selectedCourseId),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const selectedCourse =
    courseDetailQuery.data?.course ??
    (selectedCourseId ? courses.find((c) => c.id === selectedCourseId) ?? null : null);
  const modules = courseDetailQuery.data?.modules ?? [];
  const detailLoading = courseDetailQuery.isLoading;
  const detailFetching = courseDetailQuery.isFetching;

  useEffect(() => {
    if (modules[0] && expandedModules.size === 0) {
      setExpandedModules(new Set([modules[0].id]));
    }
  }, [selectedCourseId, modules]);

  useEffect(() => {
    if (courseDetailQuery.isError) {
      setBanner({
        tone: "error",
        text:
          courseDetailQuery.error instanceof Error
            ? courseDetailQuery.error.message
            : "Could not load course details.",
      });
    }
  }, [courseDetailQuery.isError, courseDetailQuery.error]);

  const lessonDetailQuery = useQuery({
    queryKey: queryKeys.lessonDetail(uid, activeLessonId || ""),
    queryFn: async ({ signal }) => {
      const res = await apiRequest(`/api/lessons/${activeLessonId}`, { signal });
      return res.lesson;
    },
    enabled: Boolean(firebaseUser?.uid && activeLessonId),
    ...SESSION_CACHE_QUERY_OPTIONS,
  });

  const activeLesson = lessonDetailQuery.data ?? null;
  const lessonLoading = lessonDetailQuery.isLoading;
  const lessonFetching = lessonDetailQuery.isFetching;

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (selectedCourse && activeLesson) {
      const targetPath = buildLessonSeoPath(selectedCourse, activeLesson);
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    } else if (selectedCourse && !activeLessonId) {
      const targetPath = buildCourseSeoPath(selectedCourse);
      if (window.location.pathname !== targetPath) {
        window.history.replaceState(null, "", targetPath);
      }
    } else if (!selectedCourseId && window.location.pathname.startsWith("/courses/")) {
      window.history.replaceState(null, "", "/courses");
    }
  }, [selectedCourse, selectedCourseId, activeLesson, activeLessonId]);

  useEffect(() => {
    if (lessonDetailQuery.isError) {
      setBanner({
        tone: "error",
        text:
          lessonDetailQuery.error instanceof Error
            ? lessonDetailQuery.error.message
            : "Could not open lesson.",
      });
    }
  }, [lessonDetailQuery.isError, lessonDetailQuery.error]);

  const applySearch = () => {
    const trimmed = search.trim();
    if (trimmed === submittedSearch) {
      void coursesQuery.refetch();
    } else {
      setSubmittedSearch(trimmed);
    }
  };

  const openCourse = (courseId) => {
    setBanner(null);
    setActiveLessonId(null);
    setExpandedModules(new Set());
    setSelectedCourseId(courseId);
  };

  const openLesson = (lessonId) => {
    setBanner(null);
    setActiveLessonId(lessonId);
  };

  const toggleLessonComplete = async (lesson) => {
    if (savingComplete) return;
    const nextDone = !(lesson.progress?.isCompleted ?? false);
    setSavingComplete(true);
    try {
      await apiRequest(`/api/lessons/${lesson.id}/progress`, {
        method: "POST",
        body: {
          isCompleted: nextDone,
          progressPercentage: nextDone ? 100 : 50,
        },
      });
      queryClient.setQueryData(queryKeys.lessonDetail(uid, lesson.id), (prev) =>
        prev
          ? {
              ...prev,
              progress: {
                ...(prev.progress || {
                  id: "",
                  courseId: prev.courseId,
                  moduleId: prev.moduleId,
                  lessonId: prev.id,
                  lastContentId: "",
                  lastPositionSeconds: 0,
                }),
                isCompleted: nextDone,
                progressPercentage: nextDone ? 100 : 50,
              },
            }
          : prev
      );
      void queryClient.invalidateQueries({ queryKey: queryKeys.lessonDetail(uid, lesson.id) });
      void queryClient.invalidateQueries({ queryKey: ["user", uid, "courses"] });
      void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
      setBanner({
        tone: "success",
        text: nextDone ? "Lesson marked as completed!" : "Lesson marked in progress.",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to update progress.",
      });
    } finally {
      setSavingComplete(false);
    }
  };

  const loadPdfForBlock = async (lessonId, blockId) => {
    const key = `${lessonId}:${blockId}`;
    if (pdfBlobUrlsRef.current[key] || loadingPdfKeys[key]) return;
    setLoadingPdfKeys((prev) => ({ ...prev, [key]: true }));
    try {
      const url = await fetchAuthorizedBlobUrl(
        `/api/lessons/${lessonId}/pdf?blockId=${encodeURIComponent(blockId)}`
      );
      setPdfBlobUrls((prev) => ({ ...prev, [key]: url }));
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load PDF document.",
      });
    } finally {
      setLoadingPdfKeys((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleInitCheckout = async (e) => {
    e.preventDefault();
    if (!checkoutCourse || checkoutBusy) return;
    setCheckoutBusy(true);
    setPaymentStatusMsg(null);
    try {
      const res = await apiRequest("/api/payments/sslcommerz/init", {
        method: "POST",
        body: {
          courseId: checkoutCourse.id,
          cusPhone: cusPhone.trim(),
        },
      });
      if (res.gatewayPageURL) {
        setGatewayUrl(res.gatewayPageURL);
        setTranId(res.tranId || null);
        window.open(res.gatewayPageURL, "_blank", "noopener,noreferrer");
      } else {
        setPaymentStatusMsg("Payment gateway URL was not returned. Please try again.");
      }
    } catch (err) {
      setPaymentStatusMsg(err instanceof Error ? err.message : "Could not initialize payment.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  const handleVerifyPayment = async () => {
    if (!tranId || checkoutBusy) return;
    setCheckoutBusy(true);
    try {
      const res = await apiRequest(
        `/api/payments/sslcommerz/status?tranId=${encodeURIComponent(tranId)}`
      );
      const st = res.status || res.purchase?.status;
      if (st === "paid") {
        setBanner({ tone: "success", text: "Course unlocked! Enjoy full access." });
        const unlockedId = checkoutCourse?.id;
        setCheckoutCourse(null);
        setGatewayUrl(null);
        setTranId(null);
        void queryClient.invalidateQueries({ queryKey: ["user", uid, "courses"] });
        void queryClient.invalidateQueries({ queryKey: queryKeys.studentDashboard(uid) });
        if (unlockedId) openCourse(unlockedId);
      } else {
        setPaymentStatusMsg(
          res.message ||
            `Current status: ${st || "pending"}. Complete checkout in the opened tab, then click Verify again.`
        );
      }
    } catch (err) {
      setPaymentStatusMsg(err instanceof Error ? err.message : "Could not verify payment status.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  // LESSON VIEWER
  if (activeLessonId) {
    if (lessonLoading && !activeLesson) {
      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setActiveLessonId(null)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Syllabus
          </button>
          <FullScreenLoader
            title="Loading lesson content..."
            subtitle="Fetching video, notes, and worksheets from database."
          />
        </div>
      );
    }

    if (lessonDetailQuery.isError && !activeLesson) {
      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => setActiveLessonId(null)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Syllabus
          </button>
          <ErrorCard
            message={
              lessonDetailQuery.error instanceof Error
                ? lessonDetailQuery.error.message
                : "Could not open lesson."
            }
            onRetry={() => void lessonDetailQuery.refetch()}
          />
        </div>
      );
    }

    if (activeLesson) {
      const flatLessons = modules.flatMap((m) => m.lessons);
      const currIdx = flatLessons.findIndex((l) => l.id === activeLesson.id);
      const prevLesson = currIdx > 0 ? flatLessons[currIdx - 1] : null;
      const nextLesson =
        currIdx >= 0 && currIdx + 1 < flatLessons.length ? flatLessons[currIdx + 1] : null;
      const isCompleted = activeLesson.progress?.isCompleted ?? false;

      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveLessonId(null)}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              Back to Syllabus
            </button>

            <button
              type="button"
              disabled={savingComplete}
              onClick={() => toggleLessonComplete(activeLesson)}
              className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white transition disabled:opacity-75 ${
                isCompleted ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#1D4ED8] hover:bg-blue-800"
              }`}
            >
              {savingComplete ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <CheckCircle2 className="h-4 w-4" />
              )}
              {savingComplete ? "Saving..." : isCompleted ? "Completed" : "Mark Lesson Complete"}
            </button>
          </div>

          {lessonFetching && <InlineLoadingBar label="Refreshing lesson content..." />}

          {banner && (
            <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
          )}

        <div className="rounded-3xl bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-6 text-white shadow-lg">
          <span className="text-xs font-bold uppercase tracking-wider text-blue-100">
            Lesson {activeLesson.order} • ~{activeLesson.estimatedDurationMinutes} min
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold">{activeLesson.title}</h1>
          {activeLesson.subtitle && (
            <p className="mt-1 text-sm text-blue-100">{activeLesson.subtitle}</p>
          )}
          {activeLesson.description && (
            <p className="mt-2 text-xs leading-relaxed text-blue-50/90">
              {activeLesson.description}
            </p>
          )}
        </div>

        <div className="space-y-4">
          {(activeLesson.content || []).map((block) => {
            const pdfKey = `${activeLesson.id}:${block.id}`;
            const pdfUrl = pdfBlobUrls[pdfKey];
            const videoEmbedUrl =
              block.type === "video" && block.url ? getSafeVideoEmbedUrl(block.url) : null;
            return (
              <div
                key={block.id}
                className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#131C31]"
              >
                {block.title && (
                  <h3 className="mb-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {block.title}
                  </h3>
                )}

                {block.type === "video" && block.url && (
                  <div className="space-y-2">
                    {videoEmbedUrl ? (
                      <iframe
                        src={videoEmbedUrl}
                        title={block.title || "Lesson video"}
                        allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
                        allowFullScreen
                        className="aspect-video w-full overflow-hidden rounded-2xl border border-slate-200 bg-black dark:border-slate-700"
                      />
                    ) : (
                      <video
                        src={block.url}
                        controls
                        className="w-full overflow-hidden rounded-2xl bg-black"
                      />
                    )}
                    {block.isDownloadable && !videoEmbedUrl && (
                      <a
                        href={block.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        download
                        className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline dark:text-blue-400"
                      >
                        <Download className="h-3.5 w-3.5" /> Download Video
                      </a>
                    )}
                  </div>
                )}

                {block.type === "audio" && block.url && (
                  <div className="flex items-center gap-3 rounded-2xl bg-slate-50 p-3 dark:bg-slate-900">
                    <Volume2 className="h-5 w-5 text-blue-600" />
                    <audio src={block.url} controls className="w-full" />
                  </div>
                )}

                {block.type === "image" && block.url && (
                  <div className="relative h-72 w-full overflow-hidden rounded-2xl sm:h-96">
                    <Image
                      src={block.url}
                      alt={block.alt || block.title || "Lesson visual"}
                      fill
                      unoptimized
                      sizes="(max-width: 768px) 100vw, 800px"
                      className="object-contain"
                    />
                  </div>
                )}

                {block.type === "pdf" && (
                  <div className="space-y-3">
                    {!pdfUrl ? (
                      <button
                        type="button"
                        disabled={Boolean(loadingPdfKeys[pdfKey])}
                        onClick={() => loadPdfForBlock(activeLesson.id, block.id)}
                        className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700 disabled:opacity-75"
                      >
                        {loadingPdfKeys[pdfKey] ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <FileText className="h-4 w-4" />
                        )}
                        {loadingPdfKeys[pdfKey] ? "Loading PDF..." : "Open PDF Worksheet"}
                      </button>
                    ) : (
                      <div className="space-y-2">
                        <iframe
                          src={pdfUrl}
                          title={block.title || "Lesson PDF"}
                          className="h-[520px] w-full rounded-2xl border border-slate-200 dark:border-slate-700"
                        />
                        {block.isDownloadable && (
                          <a
                            href={pdfUrl}
                            download={`${block.title || "lesson"}.pdf`}
                            className="inline-flex items-center gap-1.5 text-xs font-bold text-blue-600 hover:underline"
                          >
                            <Download className="h-3.5 w-3.5" /> Download PDF
                          </a>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {block.text && (
                  <RichHtmlContent content={block.text} className="mt-2" />
                )}
                {block.description && (
                  <p className="mt-2.5 text-xs leading-relaxed text-slate-500 dark:text-slate-400">
                    {block.description}
                  </p>
                )}
              </div>
            );
          })}
        </div>

        {/* Prev / Next Navigation */}
        <div className="flex justify-between gap-3 pt-2">
          <button
            type="button"
            disabled={!prevLesson || prevLesson.isLocked || lessonFetching}
            onClick={() => prevLesson && openLesson(prevLesson.id)}
            className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold disabled:opacity-40 dark:border-slate-700 dark:bg-[#131C31]"
          >
            ← Previous Lesson
          </button>
          <button
            type="button"
            disabled={!nextLesson || nextLesson.isLocked || lessonFetching}
            onClick={() => nextLesson && openLesson(nextLesson.id)}
            className="inline-flex items-center gap-2 rounded-2xl bg-[#1D4ED8] px-5 py-3 text-xs font-bold text-white disabled:opacity-40"
          >
            Next Lesson →
          </button>
        </div>
      </div>
    );
    }
  }

  // COURSE DETAIL VIEW
  if (selectedCourseId) {
    if (detailLoading && !selectedCourse) {
      return (
        <div className="space-y-5">
          <button
            type="button"
            onClick={() => {
              setSelectedCourseId(null);
              setActiveLessonId(null);
            }}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            All Courses
          </button>
          <FullScreenLoader
            title="Loading course syllabus..."
            subtitle="Fetching modules and lessons from database."
          />
        </div>
      );
    }

    if (selectedCourse) {
      return (
        <div className="space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => {
                setSelectedCourseId(null);
                setActiveLessonId(null);
              }}
              className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <ArrowLeft className="h-4 w-4" />
              All Courses
            </button>

            <button
              type="button"
              disabled={detailFetching}
              onClick={() => void courseDetailQuery.refetch()}
              className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${detailFetching ? "animate-spin" : ""}`} />
              {detailFetching ? "Refreshing..." : "Refresh"}
            </button>
          </div>

          {detailFetching && <InlineLoadingBar label="Fetching course syllabus from database..." />}

          {banner && (
            <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
          )}

          <div className="rounded-3xl bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-6 text-white shadow-lg">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="max-w-2xl">
                <div className="flex items-center gap-2">
                  <CefrBadge level={selectedCourse.level} />
                  <span className="text-xs font-bold text-blue-100">
                    {selectedCourse.category} • {selectedCourse.durationDays} Days
                  </span>
                </div>
                <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
                  {selectedCourse.title}
                </h1>
                <p className="mt-1.5 text-sm text-blue-100/90">
                  {selectedCourse.description || selectedCourse.subtitle}
                </p>
              </div>

              {!selectedCourse.hasAccess && selectedCourse.isPremium ? (
                <button
                  type="button"
                  onClick={() => {
                    setCheckoutCourse(selectedCourse);
                    setGatewayUrl(null);
                    setTranId(null);
                    setPaymentStatusMsg(null);
                  }}
                  className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#1D4ED8] shadow-md hover:bg-blue-50"
                >
                  <CreditCard className="h-4 w-4" />
                  Unlock for ৳{selectedCourse.price}
                </button>
              ) : selectedCourse.continueLessonId ? (
                <button
                  type="button"
                  onClick={() => openLesson(selectedCourse.continueLessonId)}
                  className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#1D4ED8] shadow-md hover:bg-blue-50"
                >
                  <PlayCircle className="h-4 w-4" />
                  Continue Learning ({selectedCourse.completionPercentage}%)
                </button>
              ) : null}
            </div>
          </div>

          {detailLoading ? (
            <LoadingSkeleton rows={3} />
          ) : modules.length === 0 ? (
            <div className="rounded-3xl border border-slate-200 bg-white p-8 text-center dark:border-slate-800 dark:bg-[#131C31]">
              <BookOpen className="mx-auto h-9 w-9 text-blue-600/70 dark:text-blue-400/70" />
              <h3 className="mt-3 font-display text-base font-extrabold text-slate-900 dark:text-white">
                No published modules or lessons yet
              </h3>
              <p className="mx-auto mt-1 max-w-md text-xs text-slate-500 dark:text-slate-400">
                Modules and lessons appear here as soon as they are published by the instructor.
              </p>
              <button
                type="button"
                disabled={detailFetching}
                onClick={() => void courseDetailQuery.refetch()}
                className="mt-4 inline-flex items-center gap-1.5 rounded-full bg-[#1D4ED8] px-4 py-2 text-xs font-bold text-white transition hover:bg-blue-800 disabled:opacity-70"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${detailFetching ? "animate-spin" : ""}`} />
                {detailFetching ? "Refreshing..." : "Refresh Syllabus"}
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {modules.map((mod) => {
                const isOpen = expandedModules.has(mod.id);
                return (
                  <div
                    key={mod.id}
                    className="overflow-hidden rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                  >
                    <button
                      type="button"
                      onClick={() =>
                        setExpandedModules((prev) => {
                          const next = new Set(prev);
                          if (next.has(mod.id)) next.delete(mod.id);
                          else next.add(mod.id);
                          return next;
                        })
                      }
                      className="flex w-full items-center justify-between gap-4 p-5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/50"
                    >
                      <div>
                        <p className="text-xs font-bold uppercase tracking-wider text-blue-600 dark:text-blue-400">
                          Module {mod.order} • {mod.lessonCount} Lessons
                        </p>
                        <h3 className="mt-0.5 font-display text-base font-extrabold">{mod.title}</h3>
                      </div>
                      {isOpen ? (
                        <ChevronDown className="h-5 w-5 text-slate-400" />
                      ) : (
                        <ChevronRight className="h-5 w-5 text-slate-400" />
                      )}
                    </button>

                    {isOpen && (
                      <div className="divide-y divide-slate-100 border-t border-slate-100 dark:divide-slate-800 dark:border-slate-800">
                        {mod.lessons.map((les) => (
                          <button
                            key={les.id}
                            type="button"
                            onClick={() => {
                              if (les.isLocked) {
                                setCheckoutCourse(selectedCourse);
                              } else {
                                openLesson(les.id);
                              }
                            }}
                            className="flex w-full items-center justify-between gap-3 px-5 py-3.5 text-left transition hover:bg-slate-50 dark:hover:bg-slate-800/40"
                          >
                            <div className="flex items-center gap-3">
                              {les.progress?.isCompleted ? (
                                <CheckCircle2 className="h-5 w-5 shrink-0 text-emerald-500" />
                              ) : les.isLocked ? (
                                <Lock className="h-5 w-5 shrink-0 text-amber-500" />
                              ) : (
                                <PlayCircle className="h-5 w-5 shrink-0 text-blue-600" />
                              )}
                              <div>
                                <p className="text-sm font-bold text-slate-900 dark:text-white">
                                  {les.order}. {les.title}
                                </p>
                                <p className="text-xs text-slate-500">
                                  {les.estimatedDurationMinutes}m{" "}
                                  {les.contentTypes?.length
                                    ? `• ${les.contentTypes.join(", ")}`
                                    : ""}
                                </p>
                              </div>
                            </div>
                            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">
                              {les.isLocked ? "Locked" : "Open"}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

        {/* SSLCOMMERZ Checkout Modal */}
        <ModalWrapper
          open={Boolean(checkoutCourse)}
          onClose={() => setCheckoutCourse(null)}
          title={checkoutCourse ? `Unlock ${checkoutCourse.title}` : ""}
          maxWidth="max-w-md"
        >
          {checkoutCourse && (
            <div className="space-y-4">
              <div className="rounded-2xl bg-blue-50 p-4 dark:bg-blue-950/30">
                <p className="text-xs font-bold uppercase text-blue-700 dark:text-blue-300">
                  Course Price
                </p>
                <p className="mt-1 font-display text-2xl font-extrabold text-blue-900 dark:text-white">
                  ৳{checkoutCourse.price} BDT
                </p>
              </div>

              {paymentStatusMsg && <StatusBanner tone="info" message={paymentStatusMsg} />}

              {!gatewayUrl ? (
                <form onSubmit={handleInitCheckout} className="space-y-3">
                  <div>
                    <label className="mb-1 block text-xs font-bold text-slate-500">
                      Phone Number (for receipt)
                    </label>
                    <input
                      type="tel"
                      value={cusPhone}
                      onChange={(e) => setCusPhone(e.target.value)}
                      placeholder="01XXXXXXXXX"
                      className="w-full rounded-xl border border-slate-200 px-3 py-2.5 text-sm dark:border-slate-700 dark:bg-slate-900"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={checkoutBusy}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-2xl bg-[#1D4ED8] py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
                    {checkoutBusy && <Loader2 className="h-4 w-4 animate-spin" />}
                    {checkoutBusy ? "Preparing SSLCOMMERZ..." : "Proceed to Pay with SSLCOMMERZ"}
                  </button>
                </form>
              ) : (
                <div className="space-y-3">
                  <a
                    href={gatewayUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="flex w-full items-center justify-center gap-2 rounded-2xl border border-blue-200 bg-blue-50 py-3 text-xs font-bold text-blue-800"
                  >
                    <ExternalLink className="h-4 w-4" /> Open SSLCOMMERZ Checkout Page
                  </a>
                  <button
                    type="button"
                    disabled={checkoutBusy}
                    onClick={handleVerifyPayment}
                    className="flex w-full items-center justify-center gap-2 rounded-2xl bg-emerald-600 py-3 text-sm font-bold text-white"
                  >
                    <RefreshCw className={`h-4 w-4 ${checkoutBusy ? "animate-spin" : ""}`} />
                    {checkoutBusy ? "Verifying payment..." : "I Paid — Verify & Unlock Course"}
                  </button>
                </div>
              )}
            </div>
          )}
        </ModalWrapper>
      </div>
    );
    }
  }

  // COURSE CATALOG VIEW
  return (
    <div className="space-y-5">
      <div className="flex flex-col justify-between gap-4 rounded-3xl bg-gradient-to-br from-[#1D4ED8] to-[#0369A1] p-6 text-white shadow-lg sm:flex-row sm:items-center">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
            <GraduationCap className="h-3.5 w-3.5" /> Guided English Courses
          </span>
          <h1 className="mt-2 font-display text-2xl font-extrabold sm:text-3xl">
            Structured Curriculum
          </h1>
          <p className="mt-1 text-sm text-blue-100/90">
            Follow step-by-step video lessons, PDF guides, and audio modules.
          </p>
        </div>

        <button
          type="button"
          disabled={catalogFetching}
          onClick={() => void coursesQuery.refetch()}
          className="inline-flex shrink-0 items-center gap-2 self-start rounded-2xl bg-white/15 px-4 py-2.5 text-xs font-extrabold text-white backdrop-blur-xs transition hover:bg-white/25 disabled:opacity-70 sm:self-center"
        >
          <RefreshCw className={`h-4 w-4 ${catalogFetching ? "animate-spin" : ""}`} />
          {catalogFetching ? "Fetching Courses..." : "Refresh Courses"}
        </button>
      </div>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="space-y-2.5">
        <div className="flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") applySearch();
              }}
              placeholder="Search courses..."
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none dark:border-slate-700 dark:bg-[#131C31]"
            />
          </div>
          <button
            type="button"
            disabled={catalogFetching}
            onClick={applySearch}
            className="inline-flex min-h-[44px] shrink-0 items-center gap-1.5 rounded-2xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-bold text-white transition hover:bg-blue-800 disabled:opacity-75"
          >
            {catalogFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
            {catalogFetching ? "Fetching..." : "Search"}
          </button>
        </div>
        <div
          className={`grid gap-2.5 ${
            courseCategories.length > 0 ? "grid-cols-2" : "grid-cols-1"
          }`}
        >
          <select
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            disabled={catalogFetching}
            aria-label="Filter courses by level"
            className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none disabled:opacity-70 dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
          >
            {["ALL", "Beginner", "Intermediate", "Advanced"].map((l) => (
              <option key={l} value={l}>
                Level: {l}
              </option>
            ))}
          </select>
          {courseCategories.length > 0 && (
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              aria-label="Filter courses by category"
              className="min-h-[44px] w-full rounded-2xl border border-slate-200 bg-white px-3.5 py-2.5 text-xs font-bold text-slate-800 outline-none dark:border-slate-700 dark:bg-[#131C31] dark:text-slate-100"
            >
              <option value="ALL">All Categories</option>
              {courseCategories.map((cat) => (
                <option key={cat} value={cat}>
                  {cat}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>

      {catalogFetching && !loading && (
        <InlineLoadingBar label="Fetching courses from database..." />
      )}

      {loading ? (
        <FullScreenLoader
          title="Fetching courses from database..."
          subtitle="Loading guided courses, modules, and your progress."
        />
      ) : error ? (
        <ErrorCard message={error} onRetry={() => void coursesQuery.refetch()} />
      ) : visibleCourses.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
          No courses found matching your search.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {visibleCourses.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => openCourse(c.id)}
              className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
            >
              <div className="relative h-36 w-full bg-gradient-to-br from-blue-600 to-cyan-700">
                {c.thumbnailUrl ? (
                  <Image
                    src={c.thumbnailUrl}
                    alt={c.title}
                    fill
                    unoptimized
                    sizes="(max-width: 640px) 100vw, (max-width: 1024px) 50vw, 33vw"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full items-center justify-center text-white/80">
                    <BookOpen className="h-10 w-10" />
                  </div>
                )}
                <div className="absolute left-3 top-3">
                  <CefrBadge level={c.level} />
                </div>
                <span className="absolute right-3 top-3 rounded-full bg-slate-950/70 px-2.5 py-0.5 text-[11px] font-bold text-white">
                  {c.hasAccess ? "Enrolled" : c.isPremium ? `৳${c.price}` : "Free"}
                </span>
              </div>
              <div className="flex flex-1 flex-col justify-between p-5">
                <div>
                  <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                    {c.title}
                  </h3>
                  <p className="mt-1 line-clamp-2 text-xs text-slate-500">
                    {c.subtitle || c.description}
                  </p>
                </div>
                <div className="mt-4">
                  <div className="flex items-center justify-between text-[11px] font-bold text-slate-500">
                    <span>
                      {c.completedLessons}/{c.totalLessons} lessons
                    </span>
                    <span>{c.completionPercentage}%</span>
                  </div>
                  <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                    <div
                      className="h-full rounded-full bg-blue-600"
                      style={{ width: `${c.completionPercentage}%` }}
                    />
                  </div>
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
