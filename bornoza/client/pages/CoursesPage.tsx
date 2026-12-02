import React, { useEffect, useState } from "react";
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
  Lock,
  PlayCircle,
  RefreshCw,
  Search,
  Sparkles,
  Volume2,
} from "lucide-react";
import {
  CefrBadge,
  ErrorCard,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "../components/common/UiPrimitives";
import { apiRequest, fetchAuthorizedBlobUrl } from "../lib/apiClient";
import { CourseSummary, LessonSummary, ModuleWithLessons } from "../types/api";

function getSafeVideoEmbedUrl(rawUrl: string): string | null {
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
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "info" | "success" | "error"; text: string } | null>(
    null
  );

  // Filters
  const [search, setSearch] = useState("");
  const [level, setLevel] = useState("ALL");

  // Course Detail
  const [selectedCourse, setSelectedCourse] = useState<CourseSummary | null>(null);
  const [modules, setModules] = useState<ModuleWithLessons[]>([]);
  const [expandedModules, setExpandedModules] = useState<Set<string>>(new Set());
  const [detailLoading, setDetailLoading] = useState(false);

  // Active Lesson
  const [activeLesson, setActiveLesson] = useState<LessonSummary | null>(null);
  const [lessonLoading, setLessonLoading] = useState(false);
  const [pdfBlobUrls, setPdfBlobUrls] = useState<Record<string, string>>({});

  // SSLCOMMERZ Checkout Modal
  const [checkoutCourse, setCheckoutCourse] = useState<CourseSummary | null>(null);
  const [cusPhone, setCusPhone] = useState("");
  const [checkoutBusy, setCheckoutBusy] = useState(false);
  const [gatewayUrl, setGatewayUrl] = useState<string | null>(null);
  const [tranId, setTranId] = useState<string | null>(null);
  const [paymentStatusMsg, setPaymentStatusMsg] = useState<string | null>(null);

  const loadCourses = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ page: "1", limit: "30", level });
      if (search.trim()) params.set("search", search.trim());
      const res = await apiRequest<{ courses?: CourseSummary[]; items?: CourseSummary[] }>(
        `/api/courses?${params.toString()}`
      );
      setCourses(res.courses || res.items || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load courses.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadCourses();
    return () => {
      Object.values(pdfBlobUrls).forEach((u) => URL.revokeObjectURL(u));
    };
  }, [level]);

  const openCourse = async (courseId: string) => {
    setDetailLoading(true);
    setActiveLesson(null);
    try {
      const res = await apiRequest<{ course: CourseSummary; modules: ModuleWithLessons[] }>(
        `/api/courses/${courseId}?includeContent=true`
      );
      setSelectedCourse(res.course);
      setModules(res.modules || []);
      if (res.modules?.[0]) {
        setExpandedModules(new Set([res.modules[0].id]));
      }
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not load course details.",
      });
    } finally {
      setDetailLoading(false);
    }
  };

  const openLesson = async (lessonId: string) => {
    setLessonLoading(true);
    try {
      const res = await apiRequest<{ lesson: LessonSummary }>(`/api/lessons/${lessonId}`);
      setActiveLesson(res.lesson);
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Could not open lesson.",
      });
    } finally {
      setLessonLoading(false);
    }
  };

  const toggleLessonComplete = async (lesson: LessonSummary) => {
    const nextDone = !(lesson.progress?.isCompleted ?? false);
    try {
      await apiRequest(`/api/lessons/${lesson.id}/progress`, {
        method: "POST",
        body: {
          isCompleted: nextDone,
          progressPercentage: nextDone ? 100 : 50,
        },
      });
      setActiveLesson((prev) =>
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
          : null
      );
      if (selectedCourse) {
        openCourse(selectedCourse.id);
      }
      setBanner({
        tone: "success",
        text: nextDone ? "Lesson marked as completed!" : "Lesson marked in progress.",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        text: err instanceof Error ? err.message : "Failed to update progress.",
      });
    }
  };

  const loadPdfForBlock = async (lessonId: string, blockId: string) => {
    const key = `${lessonId}:${blockId}`;
    if (pdfBlobUrls[key]) return;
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
    }
  };

  const handleInitCheckout = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!checkoutCourse || checkoutBusy) return;
    setCheckoutBusy(true);
    setPaymentStatusMsg(null);
    try {
      const res = await apiRequest<{ gatewayPageURL?: string; tranId?: string }>(
        "/api/payments/sslcommerz/init",
        {
          method: "POST",
          body: {
            courseId: checkoutCourse.id,
            cusPhone: cusPhone.trim(),
          },
        }
      );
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
      const res = await apiRequest<{ status?: string; message?: string; purchase?: { status?: string } }>(
        `/api/payments/sslcommerz/status?tranId=${encodeURIComponent(tranId)}`
      );
      const st = res.status || res.purchase?.status;
      if (st === "paid") {
        setBanner({ tone: "success", text: "Course unlocked! Enjoy full access." });
        const unlockedId = checkoutCourse?.id;
        setCheckoutCourse(null);
        setGatewayUrl(null);
        setTranId(null);
        loadCourses();
        if (unlockedId) openCourse(unlockedId);
      } else {
        setPaymentStatusMsg(res.message || `Current status: ${st || "pending"}. Complete checkout in the opened tab, then click Verify again.`);
      }
    } catch (err) {
      setPaymentStatusMsg(err instanceof Error ? err.message : "Could not verify payment status.");
    } finally {
      setCheckoutBusy(false);
    }
  };

  // LESSON VIEWER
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
            onClick={() => setActiveLesson(null)}
            className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <ArrowLeft className="h-4 w-4" />
            Back to Syllabus
          </button>

          <button
            type="button"
            onClick={() => toggleLessonComplete(activeLesson)}
            className={`inline-flex items-center gap-2 rounded-full px-5 py-2.5 text-xs font-extrabold text-white transition ${
              isCompleted ? "bg-emerald-600 hover:bg-emerald-700" : "bg-[#1D4ED8] hover:bg-blue-800"
            }`}
          >
            <CheckCircle2 className="h-4 w-4" />
            {isCompleted ? "Completed" : "Mark Lesson Complete"}
          </button>
        </div>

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
                  <img
                    src={block.url}
                    alt={block.alt || block.title || "Lesson visual"}
                    className="max-h-96 w-full rounded-2xl object-contain"
                  />
                )}

                {block.type === "pdf" && (
                  <div className="space-y-3">
                    {!pdfUrl ? (
                      <button
                        type="button"
                        onClick={() => loadPdfForBlock(activeLesson.id, block.id)}
                        className="inline-flex items-center gap-2 rounded-2xl bg-blue-600 px-4 py-2.5 text-xs font-bold text-white hover:bg-blue-700"
                      >
                        <FileText className="h-4 w-4" /> Open PDF Worksheet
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
                  <div className="mt-2 whitespace-pre-wrap text-sm leading-relaxed text-slate-700 dark:text-slate-200">
                    {block.text}
                  </div>
                )}
                {block.description && (
                  <p className="mt-2 text-xs text-slate-500 dark:text-slate-400">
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
            disabled={!prevLesson || prevLesson.isLocked}
            onClick={() => prevLesson && openLesson(prevLesson.id)}
            className="rounded-2xl border border-slate-200 bg-white px-5 py-3 text-xs font-bold disabled:opacity-40 dark:border-slate-700 dark:bg-[#131C31]"
          >
            ← Previous Lesson
          </button>
          <button
            type="button"
            disabled={!nextLesson || nextLesson.isLocked}
            onClick={() => nextLesson && openLesson(nextLesson.id)}
            className="rounded-2xl bg-[#1D4ED8] px-5 py-3 text-xs font-bold text-white disabled:opacity-40"
          >
            Next Lesson →
          </button>
        </div>
      </div>
    );
  }

  // COURSE DETAIL VIEW
  if (selectedCourse) {
    return (
      <div className="space-y-5">
        <button
          type="button"
          onClick={() => setSelectedCourse(null)}
          className="inline-flex items-center gap-2 rounded-full border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <ArrowLeft className="h-4 w-4" />
          All Courses
        </button>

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
                onClick={() => openLesson(selectedCourse.continueLessonId!)}
                className="inline-flex items-center gap-2 rounded-2xl bg-white px-5 py-3 text-sm font-extrabold text-[#1D4ED8] shadow-md hover:bg-blue-50"
              >
                <PlayCircle className="h-4 w-4" />
                Continue Learning ({selectedCourse.completionPercentage}%)
              </button>
            ) : null}
          </div>
        </div>

        {detailLoading || lessonLoading ? (
          <LoadingSkeleton rows={3} />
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
                    className="w-full rounded-2xl bg-[#1D4ED8] py-3 text-sm font-bold text-white hover:bg-blue-800 disabled:opacity-60"
                  >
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
                    I Paid — Verify & Unlock Course
                  </button>
                </div>
              )}
            </div>
          )}
        </ModalWrapper>
      </div>
    );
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
      </div>

      {banner && (
        <StatusBanner tone={banner.tone} message={banner.text} onDismiss={() => setBanner(null)} />
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") loadCourses();
            }}
            placeholder="Search courses..."
            className="w-full rounded-2xl border border-slate-200 bg-white py-2.5 pl-10 pr-4 text-sm outline-none dark:border-slate-700 dark:bg-[#131C31]"
          />
        </div>
        <select
          value={level}
          onChange={(e) => setLevel(e.target.value)}
          className="rounded-2xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-bold dark:border-slate-700 dark:bg-[#131C31]"
        >
          {["ALL", "Beginner", "Intermediate", "Advanced"].map((l) => (
            <option key={l} value={l}>
              Level: {l}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={loadCourses}
          className="rounded-2xl bg-[#1D4ED8] px-4 py-2.5 text-xs font-bold text-white"
        >
          Search
        </button>
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadCourses} />
      ) : courses.length === 0 ? (
        <div className="rounded-3xl border border-slate-200 bg-white p-10 text-center text-sm text-slate-500 dark:border-slate-800 dark:bg-[#131C31]">
          No courses found matching your search.
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {courses.map((c) => (
            <button
              key={c.id}
              type="button"
              onClick={() => openCourse(c.id)}
              className="group flex flex-col overflow-hidden rounded-3xl border border-slate-200 bg-white text-left shadow-xs transition hover:-translate-y-0.5 hover:border-blue-300 hover:shadow-md dark:border-slate-800 dark:bg-[#131C31]"
            >
              <div className="relative h-36 w-full bg-gradient-to-br from-blue-600 to-cyan-700">
                {c.thumbnailUrl ? (
                  <img
                    src={c.thumbnailUrl}
                    alt={c.title}
                    className="h-full w-full object-cover"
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
