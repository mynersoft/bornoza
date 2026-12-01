import React, { useCallback, useEffect, useState } from "react";
import {
  Calendar,
  Copy,
  Edit3,
  FolderPlus,
  GraduationCap,
  Layers,
  Plus,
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
} from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type {
  AdminCourseModule,
  AdminHierarchicalCourse,
  AdminHierarchicalLesson,
  AdminLessonContentBlock,
  AdminV1Attachment,
  AdminV1DailyLessonSummary,
} from "../../types/admin";

const COURSE_LEVELS = ["Beginner", "Intermediate", "Advanced", "IELTS"];

export function AdminCoursesSection() {
  const [courses, setCourses] = useState<AdminHierarchicalCourse[]>([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  // Selected course detail
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [viewMode, setViewMode] = useState<"modules" | "syllabus60">("modules");
  const [modules, setModules] = useState<AdminCourseModule[]>([]);
  const [dailyLessons, setDailyLessons] = useState<AdminV1DailyLessonSummary[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Course modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState<AdminHierarchicalCourse | null>(null);
  const [courseForm, setCourseForm] = useState({
    title: "",
    subtitle: "",
    description: "",
    level: "Beginner",
    category: "Spoken English",
    durationDays: 60,
    isPremium: false,
    price: 0,
    isPublished: false,
    thumbnailUrl: "",
  });
  const [savingCourse, setSavingCourse] = useState(false);

  // Module modal
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState<AdminCourseModule | null>(null);
  const [moduleForm, setModuleForm] = useState({ title: "", description: "", isPublished: true });

  // Hierarchical Lesson modal
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState<string | null>(null);
  const [lessonModuleId, setLessonModuleId] = useState("");
  const [lessonForm, setLessonForm] = useState({
    title: "",
    subtitle: "",
    description: "",
    estimatedDurationMinutes: 15,
    isPremium: false,
    isPublished: true,
    blocks: [{ type: "text" as const, title: "Lesson Notes", description: "", url: "", publicId: "", text: "", alt: "", durationSeconds: 0, order: 1, isDownloadable: false }] as AdminLessonContentBlock[],
  });

  // 60-Day Daily Lesson modal
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [editingDailyId, setEditingDailyId] = useState<string | null>(null);
  const [dailyForm, setDailyForm] = useState({
    dayNumber: 1,
    orderInDay: 1,
    title: "",
    summary: "",
    estimatedMinutes: 20,
    textContent: "",
    isFreePreview: false,
    isPublished: true,
    attachments: [] as AdminV1Attachment[],
  });

  const loadCourses = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.listCourses({ limit: 50, search: search || undefined });
      setCourses(res.courses || []);
      if (!selectedCourseId && res.courses?.length > 0) {
        setSelectedCourseId(res.courses[0].id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load courses.");
    } finally {
      setLoading(false);
    }
  }, [search, selectedCourseId]);

  const loadCourseDetail = useCallback(async (courseId: string) => {
    setLoadingDetail(true);
    try {
      const [hier, v1] = await Promise.all([
        adminApi.getCourseDetail(courseId),
        adminApi.getV1CourseDetail(courseId).catch(() => ({ lessons: [] })),
      ]);
      setModules(hier.modules || []);
      setDailyLessons(v1.lessons || []);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load course curriculum.",
      });
    } finally {
      setLoadingDetail(false);
    }
  }, []);

  useEffect(() => {
    loadCourses();
  }, [loadCourses]);

  useEffect(() => {
    if (selectedCourseId) loadCourseDetail(selectedCourseId);
  }, [selectedCourseId, loadCourseDetail]);

  const selectedCourse = courses.find((c) => c.id === selectedCourseId) || null;

  const handleSaveCourse = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingCourse(true);
    try {
      const payload = {
        ...courseForm,
        price: courseForm.isPremium ? Number(courseForm.price) || 0 : 0,
        durationDays: Math.max(1, Number(courseForm.durationDays) || 60),
      };
      if (editingCourse) {
        await adminApi.updateCourse(editingCourse.id, payload);
        setBanner({ tone: "success", message: `Updated course "${payload.title}".` });
      } else {
        const res = await adminApi.createCourse(payload);
        setSelectedCourseId(res.course.id);
        setBanner({ tone: "success", message: `Created course "${payload.title}".` });
      }
      setCourseModalOpen(false);
      await loadCourses();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save course.",
      });
    } finally {
      setSavingCourse(false);
    }
  };

  const handleDeleteCourse = async (course: AdminHierarchicalCourse) => {
    if (!window.confirm(`Delete course "${course.title}" and all its modules/lessons?`)) return;
    try {
      await adminApi.deleteCourse(course.id);
      if (selectedCourseId === course.id) setSelectedCourseId(null);
      setBanner({ tone: "success", message: `Deleted "${course.title}".` });
      await loadCourses();
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete course.",
      });
    }
  };

  const handleUploadThumbnail = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const res = await adminApi.uploadCourseMedia(file, "image");
      setCourseForm((prev) => ({ ...prev, thumbnailUrl: res.url }));
      setBanner({ tone: "success", message: "Course cover image uploaded." });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Thumbnail upload failed.",
      });
    }
  };

  const handleSaveModule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    try {
      if (editingModule) {
        await adminApi.updateModule(editingModule.id, moduleForm);
        setBanner({ tone: "success", message: `Updated module "${moduleForm.title}".` });
      } else {
        await adminApi.createModule({ courseId: selectedCourseId, ...moduleForm });
        setBanner({ tone: "success", message: `Created module "${moduleForm.title}".` });
      }
      setModuleModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save module.",
      });
    }
  };

  const openEditLesson = async (lesson: AdminHierarchicalLesson) => {
    try {
      const res = await adminApi.getLesson(lesson.id);
      const l = res.lesson;
      setEditingLessonId(l.id);
      setLessonModuleId(l.moduleId);
      setLessonForm({
        title: l.title,
        subtitle: l.subtitle || "",
        description: l.description || "",
        estimatedDurationMinutes: l.estimatedDurationMinutes || 15,
        isPremium: l.isPremium,
        isPublished: l.isPublished,
        blocks:
          l.content && l.content.length > 0
            ? l.content
            : [{ type: "text", title: "Notes", description: "", url: "", publicId: "", text: "", alt: "", durationSeconds: 0, order: 1, isDownloadable: false }],
      });
      setLessonModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load lesson.",
      });
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    try {
      const blocks = lessonForm.blocks.map((b, idx) => ({ ...b, order: idx + 1 }));
      if (editingLessonId) {
        await adminApi.updateLesson(editingLessonId, {
          title: lessonForm.title,
          subtitle: lessonForm.subtitle,
          description: lessonForm.description,
          estimatedDurationMinutes: Number(lessonForm.estimatedDurationMinutes) || 15,
          isPremium: lessonForm.isPremium,
          isPublished: lessonForm.isPublished,
          content: blocks,
        });
        setBanner({ tone: "success", message: "Lesson updated." });
      } else {
        await adminApi.createLesson({
          courseId: selectedCourseId,
          moduleId: lessonModuleId,
          title: lessonForm.title,
          subtitle: lessonForm.subtitle,
          description: lessonForm.description,
          estimatedDurationMinutes: Number(lessonForm.estimatedDurationMinutes) || 15,
          isPremium: lessonForm.isPremium,
          isPublished: lessonForm.isPublished,
          content: blocks,
        });
        setBanner({ tone: "success", message: "Lesson added to module." });
      }
      setLessonModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save lesson.",
      });
    }
  };

  const handleSeed60Days = async () => {
    if (!selectedCourseId) return;
    try {
      const res = await adminApi.seed60DaySyllabus(selectedCourseId);
      setBanner({
        tone: "success",
        message: `Generated ${res.createdCount} daily syllabus outline(s).`,
      });
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to seed 60-day syllabus.",
      });
    }
  };

  const openEditDailyLesson = async (lessonId: string) => {
    if (!selectedCourseId) return;
    try {
      const res = await adminApi.getV1DailyLesson(selectedCourseId, lessonId);
      const l = res.lesson;
      setEditingDailyId(l.id);
      setDailyForm({
        dayNumber: l.dayNumber,
        orderInDay: l.orderInDay,
        title: l.title,
        summary: l.summary || "",
        estimatedMinutes: l.estimatedMinutes || 20,
        textContent: l.textContent || "",
        isFreePreview: l.isFreePreview,
        isPublished: l.isPublished,
        attachments: l.attachments || [],
      });
      setDailyModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load daily lesson.",
      });
    }
  };

  const handleSaveDailyLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    try {
      if (editingDailyId) {
        await adminApi.updateV1DailyLesson(selectedCourseId, editingDailyId, dailyForm);
        setBanner({ tone: "success", message: `Updated Day ${dailyForm.dayNumber} lesson.` });
      } else {
        await adminApi.createV1DailyLesson(selectedCourseId, dailyForm);
        setBanner({ tone: "success", message: `Added Day ${dailyForm.dayNumber} lesson.` });
      }
      setDailyModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save daily lesson.",
      });
    }
  };

  const handleUploadDailyAttachment = async (
    e: React.ChangeEvent<HTMLInputElement>,
    kind: "pdf" | "audio" | "video"
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const uploaded = await adminApi.uploadV1CourseAttachment(file, kind);
      setDailyForm((prev) => ({
        ...prev,
        attachments: [...prev.attachments, uploaded],
      }));
      setBanner({ tone: "success", message: `Attached ${uploaded.title}.` });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Attachment upload failed.",
      });
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Course Management
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage courses, modular lessons with media blocks, and 60-day guided daily syllabi.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setEditingCourse(null);
            setCourseForm({
              title: "",
              subtitle: "",
              description: "",
              level: "Beginner",
              category: "Spoken English",
              durationDays: 60,
              isPremium: false,
              price: 0,
              isPublished: false,
              thumbnailUrl: "",
            });
            setCourseModalOpen(true);
          }}
          className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
        >
          <Plus className="h-3.5 w-3.5" /> New Course
        </button>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      <div className="relative">
        <Search className="absolute left-3.5 top-2.5 h-4 w-4 text-slate-400" />
        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search courses by title or category..."
          className="w-full rounded-2xl border border-slate-200 bg-white py-2 pl-10 pr-4 text-xs dark:border-slate-800 dark:bg-slate-900"
        />
      </div>

      {loading ? (
        <LoadingSkeleton rows={3} />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadCourses} />
      ) : (
        <div className="grid gap-6 lg:grid-cols-12">
          {/* Course List Column */}
          <div className="space-y-3 lg:col-span-5">
            {courses.map((c) => (
              <div
                key={c.id}
                onClick={() => setSelectedCourseId(c.id)}
                className={`cursor-pointer rounded-3xl border p-4 transition ${
                  selectedCourseId === c.id
                    ? "border-[#0E6B3B] bg-[#E6F4EC]/50 dark:border-emerald-500 dark:bg-emerald-950/25"
                    : "border-slate-200 bg-white hover:border-slate-300 dark:border-slate-800 dark:bg-[#111827]"
                }`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    {c.thumbnailUrl ? (
                      <img
                        src={c.thumbnailUrl}
                        alt={c.title}
                        className="h-12 w-12 shrink-0 rounded-2xl object-cover"
                      />
                    ) : (
                      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
                        <GraduationCap className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="truncate font-display text-sm font-extrabold text-slate-900 dark:text-white">
                        {c.title}
                      </p>
                      <p className="text-[11px] text-slate-500">
                        {c.level} · {c.durationDays}d · {c.isPremium ? `৳${c.price}` : "Free"}
                      </p>
                      <span
                        className={`mt-1 inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          c.isPublished
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {c.isPublished ? "Published" : "Draft"}
                      </span>
                    </div>
                  </div>
                  <div className="flex shrink-0 gap-1" onClick={(e) => e.stopPropagation()}>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingCourse(c);
                        setCourseForm({
                          title: c.title,
                          subtitle: c.subtitle,
                          description: c.description,
                          level: c.level,
                          category: c.category,
                          durationDays: c.durationDays,
                          isPremium: c.isPremium,
                          price: c.price,
                          isPublished: c.isPublished,
                          thumbnailUrl: c.thumbnailUrl,
                        });
                        setCourseModalOpen(true);
                      }}
                      aria-label={`Edit ${c.title}`}
                      className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800"
                    >
                      <Edit3 className="h-4 w-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteCourse(c)}
                      aria-label={`Delete ${c.title}`}
                      className="rounded-xl p-1.5 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Curriculum Editor Column */}
          <div className="rounded-3xl border border-slate-200 bg-white p-5 lg:col-span-7 dark:border-slate-800 dark:bg-[#111827]">
            {!selectedCourse ? (
              <p className="text-xs text-slate-500">Select or create a course to manage modules and daily lessons.</p>
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4 dark:border-slate-800">
                  <div>
                    <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                      {selectedCourse.title}
                    </h3>
                    <p className="text-[11px] text-slate-500">
                      {modules.length} module(s) · {dailyLessons.length} daily syllabus lesson(s)
                    </p>
                  </div>
                  <div className="inline-flex rounded-2xl bg-slate-100 p-1 dark:bg-slate-800">
                    <button
                      type="button"
                      onClick={() => setViewMode("modules")}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                        viewMode === "modules"
                          ? "bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-900 dark:text-emerald-300"
                          : "text-slate-500"
                      }`}
                    >
                      <Layers className="h-3.5 w-3.5" /> Modules
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode("syllabus60")}
                      className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold ${
                        viewMode === "syllabus60"
                          ? "bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-900 dark:text-emerald-300"
                          : "text-slate-500"
                      }`}
                    >
                      <Calendar className="h-3.5 w-3.5" /> Daily Syllabus
                    </button>
                  </div>
                </div>

                {loadingDetail ? (
                  <LoadingSkeleton rows={3} />
                ) : viewMode === "modules" ? (
                  <div className="space-y-4">
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingModule(null);
                          setModuleForm({ title: "", description: "", isPublished: true });
                          setModuleModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white"
                      >
                        <FolderPlus className="h-3.5 w-3.5" /> Add Module
                      </button>
                    </div>

                    {modules.length === 0 ? (
                      <p className="text-xs text-slate-500">No modules yet. Add a module to organize lessons.</p>
                    ) : (
                      modules.map((mod) => (
                        <div
                          key={mod.id}
                          className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div>
                              <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                                Module {mod.order}: {mod.title}
                              </p>
                              <p className="text-[11px] text-slate-500">{mod.lessonCount} lessons</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLessonId(null);
                                  setLessonModuleId(mod.id);
                                  setLessonForm({
                                    title: "",
                                    subtitle: "",
                                    description: "",
                                    estimatedDurationMinutes: 15,
                                    isPremium: false,
                                    isPublished: true,
                                    blocks: [{ type: "text", title: "Lesson Notes", description: "", url: "", publicId: "", text: "", alt: "", durationSeconds: 0, order: 1, isDownloadable: false }],
                                  });
                                  setLessonModalOpen(true);
                                }}
                                className="rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-bold text-[#0E6B3B]"
                              >
                                + Lesson
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingModule(mod);
                                  setModuleForm({
                                    title: mod.title,
                                    description: mod.description,
                                    isPublished: mod.isPublished,
                                  });
                                  setModuleModalOpen(true);
                                }}
                                aria-label={`Edit module ${mod.title}`}
                                className="rounded-xl p-1.5 text-slate-500 hover:bg-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Delete module "${mod.title}"?`)) return;
                                  await adminApi.deleteModule(mod.id);
                                  await loadCourseDetail(selectedCourse.id);
                                }}
                                aria-label={`Delete module ${mod.title}`}
                                className="rounded-xl p-1.5 text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          {mod.lessons.length > 0 && (
                            <div className="mt-3 space-y-2 border-t border-slate-100 pt-3 dark:border-slate-800">
                              {mod.lessons.map((l) => (
                                <div
                                  key={l.id}
                                  className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 px-3 py-2 text-xs dark:bg-slate-900"
                                >
                                  <div>
                                    <p className="font-bold text-slate-800 dark:text-slate-100">
                                      {l.order}. {l.title}
                                    </p>
                                    <p className="text-[11px] text-slate-500">
                                      {l.estimatedDurationMinutes}m · {l.contentCount} block(s) · {l.isPublished ? "Published" : "Draft"}
                                    </p>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      onClick={() => openEditLesson(l)}
                                      aria-label={`Edit lesson ${l.title}`}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 dark:text-slate-300"
                                    >
                                      <Edit3 className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        await adminApi.duplicateLesson(l.id);
                                        await loadCourseDetail(selectedCourse.id);
                                      }}
                                      aria-label={`Duplicate lesson ${l.title}`}
                                      className="rounded-lg p-1.5 text-indigo-600 hover:bg-indigo-50"
                                    >
                                      <Copy className="h-3.5 w-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={async () => {
                                        if (!window.confirm(`Delete lesson "${l.title}"?`)) return;
                                        await adminApi.deleteLesson(l.id);
                                        await loadCourseDetail(selectedCourse.id);
                                      }}
                                      aria-label={`Delete lesson ${l.title}`}
                                      className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                                    >
                                      <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                  </div>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                ) : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={handleSeed60Days}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100"
                      >
                        <Sparkles className="h-3.5 w-3.5" /> Auto-Seed {selectedCourse.durationDays}-Day Syllabus
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDailyId(null);
                          setDailyForm({
                            dayNumber: dailyLessons.length + 1,
                            orderInDay: 1,
                            title: "",
                            summary: "",
                            estimatedMinutes: 20,
                            textContent: "",
                            isFreePreview: false,
                            isPublished: true,
                            attachments: [],
                          });
                          setDailyModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white"
                      >
                        <Plus className="h-3.5 w-3.5" /> Add Daily Lesson
                      </button>
                    </div>

                    {dailyLessons.length === 0 ? (
                      <p className="text-xs text-slate-500">
                        No daily syllabus lessons yet. Click Auto-Seed to create day outlines.
                      </p>
                    ) : (
                      <div className="max-h-96 space-y-2 overflow-y-auto pr-1">
                        {dailyLessons.map((dl) => (
                          <div
                            key={dl.id}
                            className="flex items-center justify-between gap-2 rounded-2xl border border-slate-100 px-3.5 py-2.5 text-xs dark:border-slate-800"
                          >
                            <div className="min-w-0">
                              <p className="truncate font-bold text-slate-800 dark:text-slate-100">
                                Day {dl.dayNumber}: {dl.title}
                              </p>
                              <p className="text-[11px] text-slate-500">
                                {dl.estimatedMinutes}m · {dl.attachmentsCount} attachments ·{" "}
                                {dl.isPublished ? "Published" : "Draft"}
                              </p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => openEditDailyLesson(dl.id)}
                                aria-label={`Edit Day ${dl.dayNumber}`}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={async () => {
                                  if (!window.confirm(`Delete Day ${dl.dayNumber} lesson?`)) return;
                                  await adminApi.deleteV1DailyLesson(selectedCourse.id, dl.id);
                                  await loadCourseDetail(selectedCourse.id);
                                }}
                                aria-label={`Delete Day ${dl.dayNumber}`}
                                className="rounded-lg p-1.5 text-rose-500 hover:bg-rose-50"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Course Modal */}
      <ModalWrapper
        open={courseModalOpen}
        onClose={() => setCourseModalOpen(false)}
        title={editingCourse ? "Edit Course" : "Create Course"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold">Course Title *</label>
            <input
              required
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Subtitle</label>
            <input
              value={courseForm.subtitle}
              onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={3}
              value={courseForm.description}
              onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold">Level</label>
              <select
                value={courseForm.level}
                onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {COURSE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Category</label>
              <input
                value={courseForm.category}
                onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Duration (Days)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={courseForm.durationDays}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, durationDays: Number(e.target.value) })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Thumbnail URL or Upload</label>
              <div className="flex gap-2">
                <input
                  value={courseForm.thumbnailUrl}
                  onChange={(e) => setCourseForm({ ...courseForm, thumbnailUrl: e.target.value })}
                  placeholder="https://..."
                  className="flex-1 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
                />
                <label className="cursor-pointer rounded-xl border border-slate-200 px-3 py-2 font-bold dark:border-slate-700">
                  <Upload className="inline h-3.5 w-3.5" />
                  <input type="file" accept="image/*" onChange={handleUploadThumbnail} className="hidden" />
                </label>
              </div>
            </div>
            <div>
              <label className="mb-1 block font-bold">Price (BDT)</label>
              <input
                type="number"
                min={0}
                disabled={!courseForm.isPremium}
                value={courseForm.price}
                onChange={(e) => setCourseForm({ ...courseForm, price: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="flex flex-wrap gap-4">
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={courseForm.isPremium}
                onChange={(e) => setCourseForm({ ...courseForm, isPremium: e.target.checked })}
              />
              Premium Paid Course
            </label>
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={courseForm.isPublished}
                onChange={(e) => setCourseForm({ ...courseForm, isPublished: e.target.checked })}
              />
              Published
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCourseModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCourse}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F]"
            >
              {savingCourse ? "Saving..." : "Save Course"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Module Modal */}
      <ModalWrapper
        open={moduleModalOpen}
        onClose={() => setModuleModalOpen(false)}
        title={editingModule ? "Edit Module" : "New Module"}
        maxWidth="max-w-md"
      >
        <form onSubmit={handleSaveModule} className="space-y-4 text-xs">
          <div>
            <label className="mb-1 block font-bold">Module Title *</label>
            <input
              required
              value={moduleForm.title}
              onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={2}
              value={moduleForm.description}
              onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <label className="flex items-center gap-2 font-bold">
            <input
              type="checkbox"
              checked={moduleForm.isPublished}
              onChange={(e) => setModuleForm({ ...moduleForm, isPublished: e.target.checked })}
            />
            Published
          </label>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModuleModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              Save Module
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Module Lesson Modal */}
      <ModalWrapper
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        title={editingLessonId ? "Edit Lesson" : "Create Module Lesson"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveLesson} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold">Lesson Title *</label>
              <input
                required
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Minutes</label>
              <input
                type="number"
                min={1}
                value={lessonForm.estimatedDurationMinutes}
                onChange={(e) =>
                  setLessonForm({
                    ...lessonForm,
                    estimatedDurationMinutes: Number(e.target.value),
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold">Lesson Text Block</label>
            <textarea
              rows={4}
              value={lessonForm.blocks[0]?.text || ""}
              onChange={(e) => {
                const blocks = [...lessonForm.blocks];
                blocks[0] = { ...blocks[0], text: e.target.value };
                setLessonForm({ ...lessonForm, blocks });
              }}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={lessonForm.isPremium}
                onChange={(e) => setLessonForm({ ...lessonForm, isPremium: e.target.checked })}
              />
              Premium Lesson
            </label>
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={lessonForm.isPublished}
                onChange={(e) => setLessonForm({ ...lessonForm, isPublished: e.target.checked })}
              />
              Published
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setLessonModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              Save Lesson
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* 60-Day Daily Lesson Modal */}
      <ModalWrapper
        open={dailyModalOpen}
        onClose={() => setDailyModalOpen(false)}
        title={editingDailyId ? `Edit Day ${dailyForm.dayNumber}` : "Add Daily Syllabus Lesson"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveDailyLesson} className="space-y-4 text-xs">
          <div className="grid gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block font-bold">Day Number *</label>
              <input
                type="number"
                min={1}
                max={365}
                value={dailyForm.dayNumber}
                onChange={(e) => setDailyForm({ ...dailyForm, dayNumber: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="sm:col-span-2">
              <label className="mb-1 block font-bold">Daily Lesson Title *</label>
              <input
                required
                value={dailyForm.title}
                onChange={(e) => setDailyForm({ ...dailyForm, title: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold">Summary</label>
            <input
              value={dailyForm.summary}
              onChange={(e) => setDailyForm({ ...dailyForm, summary: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Lesson Content</label>
            <textarea
              rows={5}
              value={dailyForm.textContent}
              onChange={(e) => setDailyForm({ ...dailyForm, textContent: e.target.value })}
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <label className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 font-bold hover:bg-slate-50 dark:border-slate-700">
              + Upload PDF
              <input
                type="file"
                accept="application/pdf"
                onChange={(e) => handleUploadDailyAttachment(e, "pdf")}
                className="hidden"
              />
            </label>
            <label className="cursor-pointer rounded-xl border border-slate-200 px-3 py-1.5 font-bold hover:bg-slate-50 dark:border-slate-700">
              + Upload Audio
              <input
                type="file"
                accept="audio/*"
                onChange={(e) => handleUploadDailyAttachment(e, "audio")}
                className="hidden"
              />
            </label>
            {dailyForm.attachments.length > 0 && (
              <span className="text-[11px] text-emerald-600">
                {dailyForm.attachments.length} attachment(s) ready
              </span>
            )}
          </div>
          <div className="flex gap-4">
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={dailyForm.isFreePreview}
                onChange={(e) => setDailyForm({ ...dailyForm, isFreePreview: e.target.checked })}
              />
              Free Preview
            </label>
            <label className="flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={dailyForm.isPublished}
                onChange={(e) => setDailyForm({ ...dailyForm, isPublished: e.target.checked })}
              />
              Published
            </label>
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDailyModalOpen(false)}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white"
            >
              Save Daily Lesson
            </button>
          </div>
        </form>
      </ModalWrapper>
    </div>
  );
}
