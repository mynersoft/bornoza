"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  Calendar,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  FileSpreadsheet,
  FolderPlus,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Sparkles,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import dynamic from "next/dynamic";
import { CsvImportModal } from "@/components/admin/CsvImportModal";
import { DailyLessonEditorFields } from "@/components/admin/DailyLessonEditorFields";
import {
  createEmptyLessonBlock,
  LessonContentBlocksEditor,
} from "@/components/admin/LessonContentBlocksEditor";

const TiptapRichTextEditor = dynamic(
  () =>
    import("@/components/admin/TiptapRichTextEditor").then(
      (m) => m.TiptapRichTextEditor
    ),
  {
    ssr: false,
    loading: () => (
      <div className="h-[220px] w-full animate-pulse rounded-2xl border border-slate-200 bg-slate-50 dark:border-slate-700 dark:bg-slate-900" />
    ),
  }
);
import {
  ErrorCard,
  FullScreenLoader,
  InlineLoadingBar,
  LoadingSkeleton,
  ModalWrapper,
  StatusBanner,
} from "@/components/common/UiPrimitives";
import { adminApi } from "@/lib/adminApi";
import { plainTextFromHtml } from "@/lib/sanitizeHtml";

const COURSE_LEVELS = ["Beginner", "Intermediate", "Advanced"];

const COURSE_SAMPLE_CSV = [
  "courseTitle,subtitle,level,category,durationDays,isPremium,price,isPublished,moduleOrder,moduleTitle,lessonOrder,lessonTitle,estimatedDurationMinutes,videoUrl,videoTitle,pdfUrl,pdfTitle,textContent,imageUrl,imageAlt",
  '"Spoken English Foundation","Speak naturally in 30 days",Beginner,"Spoken English",30,false,0,true,1,"Module 1: Greetings & Basics",1,"Lesson 1: Everyday Greetings",12,"https://www.youtube.com/watch?v=dQw4w9WgXcQ","Greeting Dialogues","https://example.com/greetings-sheet.pdf","Greetings Worksheet","Practice Hello, Good morning, How are you doing today?","",""',
  '"Spoken English Foundation","Speak naturally in 30 days",Beginner,"Spoken English",30,false,0,true,1,"Module 1: Greetings & Basics",2,"Lesson 2: Polite Introductions",15,"","","","","Write down 5 ways to introduce yourself at work or school.","https://example.com/intro-chart.png","Introduction chart"',
].join("\n");

const DAILY_LESSON_SAMPLE_CSV = [
  "dayNumber,orderInDay,title,summary,estimatedMinutes,isFreePreview,isPublished,textContent,grammarTitle,grammarFormula,grammarExplanation,vocabularyItems,quizQuestions,pdfUrl,videoUrl",
  '1,1,"Day 1: Daily Greetings","Essential English greetings and polite replies",20,true,true,"Practice greeting friends, colleagues, and elders naturally.","Present Simple Be-Verb","Subject + am/is/are + Complement","Use am with I, is with singular subjects, and are with plural/you.","Confident:আত্মবিশ্বাসী|adjective|/ˈkɒnfɪdənt/|I feel confident today.|আমি আজ আত্মবিশ্বাসী বোধ করছি।","mcq|Which verb completes: She ___ happy.|am;is;are|is|She singular হওয়ায় is বসবে।","https://example.com/day1-notes.pdf","https://www.youtube.com/watch?v=dQw4w9WgXcQ"',
].join("\n");

export function AdminCoursesSection() {
  const [courses, setCourses] = useState([]);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [banner, setBanner] = useState(null);

  // Selected course detail
  const [selectedCourseId, setSelectedCourseId] = useState(null);
  const [viewMode, setViewMode] = useState("modules");
  const [modules, setModules] = useState([]);
  const [dailyLessons, setDailyLessons] = useState([]);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [loadingLessonId, setLoadingLessonId] = useState(null);
  const [loadingDailyId, setLoadingDailyId] = useState(null);
  const [seedingSyllabus, setSeedingSyllabus] = useState(false);

  // Course modal (Course.js model)
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [courseModalError, setCourseModalError] = useState(null);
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
    thumbnailPublicId: "",
  });
  const [savingCourse, setSavingCourse] = useState(false);
  const [publishingChildren, setPublishingChildren] = useState(false);
  const [togglingPublishId, setTogglingPublishId] = useState(null);
  const [publishChildrenOnSave, setPublishChildrenOnSave] = useState(false);
  const [uploadingThumbnail, setUploadingThumbnail] = useState(false);
  const [thumbnailPreviewObjectUrl, setThumbnailPreviewObjectUrl] = useState("");
  const [thumbnailPreviewBroken, setThumbnailPreviewBroken] = useState(false);

  useEffect(() => {
    return () => {
      if (thumbnailPreviewObjectUrl) {
        URL.revokeObjectURL(thumbnailPreviewObjectUrl);
      }
    };
  }, [thumbnailPreviewObjectUrl]);

  const clearThumbnailPreviewState = useCallback(() => {
    setThumbnailPreviewBroken(false);
    setThumbnailPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return "";
    });
  }, []);

  // Module modal
  const [moduleModalOpen, setModuleModalOpen] = useState(false);
  const [editingModule, setEditingModule] = useState(null);
  const [moduleModalError, setModuleModalError] = useState(null);
  const [moduleForm, setModuleForm] = useState({
    title: "",
    description: "",
    order: 1,
    isPublished: true,
  });

  // Hierarchical Lesson modal (Lesson.js model)
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLessonId, setEditingLessonId] = useState(null);
  const [lessonModuleId, setLessonModuleId] = useState("");
  const [savingLesson, setSavingLesson] = useState(false);
  const [lessonModalError, setLessonModalError] = useState(null);
  const [lessonForm, setLessonForm] = useState({
    title: "",
    subtitle: "",
    description: "",
    order: 1,
    estimatedDurationMinutes: 15,
    isPremium: false,
    isPublished: true,
    blocks: [createEmptyLessonBlock("text", 1)],
  });

  // 60-Day Daily Lesson modal (CourseLesson.js model)
  const [dailyModalOpen, setDailyModalOpen] = useState(false);
  const [editingDailyId, setEditingDailyId] = useState(null);
  const [savingDaily, setSavingDaily] = useState(false);
  const [dailyModalError, setDailyModalError] = useState(null);
  const [dailyForm, setDailyForm] = useState({
    dayNumber: 1,
    orderInDay: 1,
    title: "",
    summary: "",
    estimatedMinutes: 20,
    textContent: "",
    isFreePreview: false,
    isPublished: true,
    attachments: [],
    grammarTopic: { title: "", formula: "", explanation: "", examples: [] },
    vocabularyItems: [],
    quizQuestions: [],
  });

  // Course & Curriculum CSV Import modal (Course.js + Module.js + Lesson.js)
  const [courseCsvOpen, setCourseCsvOpen] = useState(false);
  const [courseCsvTargetId, setCourseCsvTargetId] = useState("");
  const [courseCsvDefaultLevel, setCourseCsvDefaultLevel] = useState("Beginner");
  const [courseCsvDefaultCategory, setCourseCsvDefaultCategory] = useState("Spoken English");
  const [courseCsvDefaultPublished, setCourseCsvDefaultPublished] = useState(true);
  const [courseCsvForcePublishAll, setCourseCsvForcePublishAll] = useState(false);
  const [courseCsvUpdateExisting, setCourseCsvUpdateExisting] = useState(true);
  const [courseCsvPruneMissing, setCourseCsvPruneMissing] = useState(false);
  const [courseCsvDefaultPremium, setCourseCsvDefaultPremium] = useState(false);
  const [exportingCsvCourseId, setExportingCsvCourseId] = useState(null);

  // Daily Syllabus CSV Import modal (CourseLesson.js)
  const [dailyCsvOpen, setDailyCsvOpen] = useState(false);
  const [dailyCsvDefaultPublished, setDailyCsvDefaultPublished] = useState(true);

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

  const loadCourseDetail = useCallback(async (courseId) => {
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

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    setSavingCourse(true);
    setCourseModalError(null);
    try {
      const payload = {
        ...courseForm,
        title: courseForm.title.trim(),
        subtitle: courseForm.subtitle.trim(),
        description: courseForm.description.trim(),
        category: courseForm.category.trim() || "General",
        thumbnailUrl: courseForm.thumbnailUrl.trim(),
        thumbnailPublicId: courseForm.thumbnailUrl.trim() ? courseForm.thumbnailPublicId.trim() : "",
        price: courseForm.isPremium ? Number(courseForm.price) || 0 : 0,
        durationDays: Math.min(365, Math.max(1, Number(courseForm.durationDays) || 60)),
      };
      if (editingCourse) {
        const shouldPublishChildren = Boolean(payload.isPublished && publishChildrenOnSave);
        const res = await adminApi.updateCourse(editingCourse.id, {
          ...payload,
          ...(shouldPublishChildren ? { publishChildren: true } : {}),
        });
        const modCount = Number(res?.publishedModulesCount || 0);
        const lesCount = Number(res?.publishedLessonsCount || 0);
        setBanner({
          tone: "success",
          message: shouldPublishChildren
            ? `Updated "${payload.title}" and published ${modCount} module(s) and ${lesCount} lesson(s).`
            : `Updated course "${payload.title}".`,
        });
        if (editingCourse.id === selectedCourseId && shouldPublishChildren) {
          await loadCourseDetail(selectedCourseId);
        }
      } else {
        const res = await adminApi.createCourse(payload);
        setSelectedCourseId(res.course.id);
        setBanner({ tone: "success", message: `Created course "${payload.title}".` });
      }
      setCourseModalOpen(false);
      await loadCourses();
    } catch (err) {
      setCourseModalError(err instanceof Error ? err.message : "Failed to save course.");
    } finally {
      setSavingCourse(false);
    }
  };

  const handlePublishAllChildren = async () => {
    if (!selectedCourse || publishingChildren) return;
    setPublishingChildren(true);
    try {
      const res = await adminApi.updateCourse(selectedCourse.id, {
        isPublished: true,
        publishChildren: true,
      });
      await Promise.all([loadCourses(), loadCourseDetail(selectedCourse.id)]);
      const modCount = Number(res?.publishedModulesCount || 0);
      const lesCount = Number(res?.publishedLessonsCount || 0);
      setBanner({
        tone: "success",
        message: `Published "${selectedCourse.title}" (${modCount} module(s) and ${lesCount} lesson(s) updated to live).`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to publish modules and lessons.",
      });
    } finally {
      setPublishingChildren(false);
    }
  };

  const handleToggleModulePublish = async (mod) => {
    if (!selectedCourseId || togglingPublishId) return;
    setTogglingPublishId(`mod:${mod.id}`);
    try {
      await adminApi.updateModule(mod.id, { isPublished: !mod.isPublished });
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update module visibility.",
      });
    } finally {
      setTogglingPublishId(null);
    }
  };

  const handleToggleLessonPublish = async (lesson) => {
    if (!selectedCourseId || togglingPublishId) return;
    setTogglingPublishId(`les:${lesson.id}`);
    try {
      await adminApi.updateLesson(lesson.id, { isPublished: !lesson.isPublished });
      await Promise.all([loadCourseDetail(selectedCourseId), loadCourses()]);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to update lesson visibility.",
      });
    } finally {
      setTogglingPublishId(null);
    }
  };

  const handleExportCourseCsv = async (course) => {
    if (!course || exportingCsvCourseId) return;
    setExportingCsvCourseId(course.id);
    try {
      const res = await adminApi.exportCourseCsv(course.id);
      const blob = new Blob([`\uFEFF${res.csv || ""}`], {
        type: "text/csv;charset=utf-8;",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = res.filename || "bornoza-course.csv";
      document.body.appendChild(link);
      link.click();
      link.remove();
      URL.revokeObjectURL(url);
      setBanner({
        tone: "success",
        message: `Exported "${course.title}" CSV (includes Course ID ${course.id} for safe re-import updates).`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to export course CSV.",
      });
    } finally {
      setExportingCsvCourseId(null);
    }
  };

  const handleDeleteCourse = async (course) => {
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

  const handleUploadThumbnail = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setCourseModalError(null);
    setThumbnailPreviewBroken(false);
    const localPreviewUrl = URL.createObjectURL(file);
    setThumbnailPreviewObjectUrl((prev) => {
      if (prev) URL.revokeObjectURL(prev);
      return localPreviewUrl;
    });
    setUploadingThumbnail(true);
    try {
      const res = await adminApi.uploadCourseMedia(file, "image");
      setCourseForm((prev) => ({
        ...prev,
        thumbnailUrl: res.url,
        thumbnailPublicId: res.publicId || "",
      }));
    } catch (err) {
      setCourseModalError(err instanceof Error ? err.message : "Thumbnail upload failed.");
    } finally {
      setUploadingThumbnail(false);
      setThumbnailPreviewObjectUrl((prev) => {
        if (prev) URL.revokeObjectURL(prev);
        return "";
      });
    }
  };

  const handleSaveModule = async (e) => {
    e.preventDefault();
    if (!selectedCourseId) return;
    setModuleModalError(null);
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
      setModuleModalError(err instanceof Error ? err.message : "Failed to save module.");
    }
  };

  const openEditLesson = async (lesson) => {
    if (loadingLessonId) return;
    setLessonModalError(null);
    setLoadingLessonId(lesson.id);
    try {
      const res = await adminApi.getLesson(lesson.id);
      const l = res.lesson;
      setEditingLessonId(l.id);
      setLessonModuleId(l.moduleId);
      setLessonForm({
        title: l.title,
        subtitle: l.subtitle || "",
        description: l.description || "",
        order: l.order || 1,
        estimatedDurationMinutes: l.estimatedDurationMinutes || 15,
        isPremium: l.isPremium,
        isPublished: l.isPublished,
        blocks:
          l.content && l.content.length > 0
            ? l.content.map((b, idx) => ({
                ...b,
                order: b.order || idx + 1,
                description: b.description || "",
                url: b.url || "",
                publicId: b.publicId || "",
                text: b.text || "",
                alt: b.alt || "",
                durationSeconds: Number(b.durationSeconds || 0),
                isDownloadable: Boolean(b.isDownloadable),
              }))
            : [createEmptyLessonBlock("text", 1)],
      });
      setLessonModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load lesson.",
      });
    } finally {
      setLoadingLessonId(null);
    }
  };

  const handleSaveLesson = async (e) => {
    e.preventDefault();
    if (!selectedCourseId || savingLesson) return;

    const cleanTitle = lessonForm.title.trim();
    if (cleanTitle.length < 2) {
      setLessonModalError("Lesson title must be at least 2 characters.");
      return;
    }

    for (let i = 0; i < lessonForm.blocks.length; i += 1) {
      const blk = lessonForm.blocks[i];
      if (blk.type === "text") {
        if (!plainTextFromHtml(blk.text) && !blk.title.trim()) {
          setLessonModalError(`Text block #${i + 1} cannot be empty.`);
          return;
        }
      } else {
        const rawUrl = blk.url.trim();
        let validUrl = false;
        try {
          const parsed = new URL(rawUrl);
          validUrl = parsed.protocol === "http:" || parsed.protocol === "https:";
        } catch {
          validUrl = false;
        }
        if (!validUrl) {
          setLessonModalError(
            `${blk.type.toUpperCase()} block #${i + 1} requires a valid http/https URL or uploaded file.`
          );
          return;
        }
      }
    }

    setSavingLesson(true);
    setLessonModalError(null);
    try {
      const blocks = lessonForm.blocks.map((b, idx) => ({
        ...(b.id && !b.id.startsWith("draft_") ? { id: b.id } : {}),
        type: b.type,
        title: b.title.trim(),
        description: b.description.trim(),
        url: b.type === "text" ? "" : b.url.trim(),
        publicId: b.type === "text" ? "" : b.publicId.trim(),
        text: b.text,
        alt: b.type === "image" ? b.alt.trim() : "",
        durationSeconds:
          b.type === "video" ? Math.max(0, Math.round(Number(b.durationSeconds) || 0)) : 0,
        order: idx + 1,
        isDownloadable:
          b.type === "video" || b.type === "pdf" ? Boolean(b.isDownloadable) : false,
      }));

      const sharedPayload = {
        title: cleanTitle,
        subtitle: lessonForm.subtitle.trim(),
        description: lessonForm.description.trim(),
        order: Math.max(1, Math.round(Number(lessonForm.order) || 1)),
        estimatedDurationMinutes: Math.min(
          600,
          Math.max(1, Math.round(Number(lessonForm.estimatedDurationMinutes) || 15))
        ),
        isPremium: lessonForm.isPremium,
        isPublished: lessonForm.isPublished,
        content: blocks,
      };

      if (editingLessonId) {
        await adminApi.updateLesson(editingLessonId, sharedPayload);
        setBanner({ tone: "success", message: "Lesson updated." });
      } else {
        await adminApi.createLesson({
          courseId: selectedCourseId,
          moduleId: lessonModuleId,
          ...sharedPayload,
        });
        setBanner({ tone: "success", message: "Lesson added to module." });
      }
      setLessonModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setLessonModalError(err instanceof Error ? err.message : "Failed to save lesson.");
    } finally {
      setSavingLesson(false);
    }
  };

  const handleSeed60Days = async () => {
    if (!selectedCourseId || seedingSyllabus) return;
    setSeedingSyllabus(true);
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
    } finally {
      setSeedingSyllabus(false);
    }
  };

  const openEditDailyLesson = async (lessonId) => {
    if (!selectedCourseId || loadingDailyId) return;
    setDailyModalError(null);
    setLoadingDailyId(lessonId);
    try {
      const res = await adminApi.getV1DailyLesson(selectedCourseId, lessonId);
      const l = res.lesson;
      setEditingDailyId(l.id);
      setDailyForm({
        dayNumber: l.dayNumber,
        orderInDay: l.orderInDay || 1,
        title: l.title,
        summary: l.summary || "",
        estimatedMinutes: l.estimatedMinutes || 20,
        textContent: l.textContent || "",
        isFreePreview: l.isFreePreview,
        isPublished: l.isPublished,
        attachments: l.attachments || [],
        grammarTopic: l.grammarTopic || {
          title: "",
          formula: "",
          explanation: "",
          examples: [],
        },
        vocabularyItems: l.vocabularyItems || [],
        quizQuestions: l.quizQuestions || [],
      });
      setDailyModalOpen(true);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to load daily lesson.",
      });
    } finally {
      setLoadingDailyId(null);
    }
  };

  const handleSaveDailyLesson = async (e) => {
    e.preventDefault();
    if (!selectedCourseId || savingDaily) return;

    const cleanVocab = dailyForm.vocabularyItems.filter(
      (v) => v.word.trim() || v.meaningBn.trim()
    );
    const cleanQuiz = dailyForm.quizQuestions
      .filter((q) => q.prompt.trim() || q.correctAnswer.trim())
      .map((q) => ({
        ...q,
        options: q.options.map((o) => o.trim()).filter(Boolean),
      }));

    const payload = {
      ...dailyForm,
      vocabularyItems: cleanVocab,
      quizQuestions: cleanQuiz,
    };

    setSavingDaily(true);
    setDailyModalError(null);
    try {
      if (editingDailyId) {
        await adminApi.updateV1DailyLesson(selectedCourseId, editingDailyId, payload);
        setBanner({ tone: "success", message: `Updated Day ${dailyForm.dayNumber} lesson.` });
      } else {
        await adminApi.createV1DailyLesson(selectedCourseId, payload);
        setBanner({ tone: "success", message: `Added Day ${dailyForm.dayNumber} lesson.` });
      }
      setDailyModalOpen(false);
      await loadCourseDetail(selectedCourseId);
    } catch (err) {
      setDailyModalError(err instanceof Error ? err.message : "Failed to save daily lesson.");
    } finally {
      setSavingDaily(false);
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
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            disabled={loading}
            onClick={() => void loadCourses()}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-70 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "Fetching..." : "Refresh"}
          </button>
          <button
            type="button"
            onClick={() => {
              setCourseCsvTargetId("");
              setCourseCsvUpdateExisting(true);
              setCourseCsvPruneMissing(false);
              setCourseCsvOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <FileSpreadsheet className="h-3.5 w-3.5" /> CSV Import / Update
          </button>
          <button
            type="button"
            onClick={() => {
              setEditingCourse(null);
              setCourseModalError(null);
              setPublishChildrenOnSave(false);
              clearThumbnailPreviewState();
              setUploadingThumbnail(false);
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
                thumbnailPublicId: "",
              });
              setCourseModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
          >
            <Plus className="h-3.5 w-3.5" /> New Course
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

      {loading && courses.length === 0 ? (
        <FullScreenLoader
          title="Fetching courses from database..."
          subtitle="Loading admin course catalog and curriculum stats."
        />
      ) : error ? (
        <ErrorCard message={error} onRetry={loadCourses} />
      ) : (
        <div className="space-y-4">
          {loading && <InlineLoadingBar label="Fetching updated courses..." />}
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
                        setCourseModalError(null);
                        setPublishChildrenOnSave(false);
                        clearThumbnailPreviewState();
                        setUploadingThumbnail(false);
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
                          thumbnailPublicId: c.thumbnailPublicId || "",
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
                      {modules.length} module(s) · {dailyLessons.length} daily syllabus lesson(s) ·{" "}
                      <span className="font-mono text-[10px]">ID: {selectedCourse.id}</span>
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
                ) : viewMode === "modules" ? (() => {
                  const draftModulesCount = modules.filter((m) => !m.isPublished).length;
                  const draftLessonsCount = modules.reduce(
                    (sum, m) => sum + (m.lessons || []).filter((l) => !l.isPublished).length,
                    0
                  );
                  const hasDraftChildren = draftModulesCount > 0 || draftLessonsCount > 0;

                  return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap justify-end gap-2">
                      <button
                        type="button"
                        disabled={exportingCsvCourseId === selectedCourse.id}
                        onClick={() => handleExportCourseCsv(selectedCourse)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        {exportingCsvCourseId === selectedCourse.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <Download className="h-3.5 w-3.5" />
                        )}
                        {exportingCsvCourseId === selectedCourse.id ? "Exporting..." : "Export Course CSV"}
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setCourseCsvTargetId(selectedCourse.id);
                          setCourseCsvUpdateExisting(true);
                          setCourseCsvPruneMissing(false);
                          setCourseCsvOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                      >
                        <Upload className="h-3.5 w-3.5" /> Import / Update CSV
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingModule(null);
                          setModuleModalError(null);
                          setModuleForm({
                            title: "",
                            description: "",
                            order: modules.length + 1,
                            isPublished: true,
                          });
                          setModuleModalOpen(true);
                        }}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white"
                      >
                        <FolderPlus className="h-3.5 w-3.5" /> Add Module
                      </button>
                    </div>

                    {hasDraftChildren && (
                      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 p-3.5 dark:border-amber-800/70 dark:bg-amber-950/35">
                        <div className="flex items-start gap-2.5 min-w-0">
                          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
                          <div className="min-w-0 text-xs">
                            <p className="font-extrabold text-amber-950 dark:text-amber-200">
                              {draftModulesCount} draft module(s) &amp; {draftLessonsCount} draft lesson(s) hidden from students
                            </p>
                            <p className="text-[11px] text-amber-800 dark:text-amber-300/90">
                              Students only see published modules and lessons. Publish all at once or toggle individually below.
                            </p>
                          </div>
                        </div>
                        <button
                          type="button"
                          disabled={publishingChildren}
                          onClick={handlePublishAllChildren}
                          className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white shadow-xs transition hover:bg-[#0B552F] disabled:opacity-65"
                        >
                          {publishingChildren ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          )}
                          {publishingChildren ? "Publishing..." : "Publish All Modules & Lessons"}
                        </button>
                      </div>
                    )}

                    {modules.length === 0 ? (
                      <p className="text-xs text-slate-500">No modules yet. Add a module to organize lessons.</p>
                    ) : (
                      modules.map((mod) => (
                        <div
                          key={mod.id}
                          className="rounded-2xl border border-slate-200 p-4 dark:border-slate-800"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                                  Module {mod.order}: {mod.title}
                                </p>
                                <button
                                  type="button"
                                  disabled={togglingPublishId === `mod:${mod.id}`}
                                  onClick={() => handleToggleModulePublish(mod)}
                                  title="Click to toggle module Published/Draft visibility"
                                  className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase transition ${
                                    mod.isPublished
                                      ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                                      : "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300"
                                  } disabled:opacity-60`}
                                >
                                  {togglingPublishId === `mod:${mod.id}` && (
                                    <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                  )}
                                  {mod.isPublished ? "Published" : "Draft"}
                                </button>
                              </div>
                              <p className="text-[11px] text-slate-500">{mod.lessonCount} lessons</p>
                            </div>
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => {
                                  setEditingLessonId(null);
                                  setLessonModuleId(mod.id);
                                  setLessonModalError(null);
                                  setLessonForm({
                                    title: "",
                                    subtitle: "",
                                    description: "",
                                    order: mod.lessons.length + 1,
                                    estimatedDurationMinutes: 15,
                                    isPremium: false,
                                    isPublished: true,
                                    blocks: [createEmptyLessonBlock("text", 1)],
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
                                  setModuleModalError(null);
                                  setModuleForm({
                                    title: mod.title,
                                    description: mod.description,
                                    order: mod.order || 1,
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
                                  <div className="min-w-0">
                                    <p className="font-bold text-slate-800 dark:text-slate-100">
                                      {l.order}. {l.title}
                                    </p>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-slate-500">
                                      <span>
                                        {l.estimatedDurationMinutes}m · {l.contentCount} block(s)
                                        {l.contentTypes?.length ? ` (${l.contentTypes.join(", ")})` : ""}
                                      </span>
                                      <button
                                        type="button"
                                        disabled={togglingPublishId === `les:${l.id}`}
                                        onClick={() => handleToggleLessonPublish(l)}
                                        title="Click to toggle lesson Published/Draft visibility"
                                        className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase transition ${
                                          l.isPublished
                                            ? "bg-emerald-100 text-emerald-700 hover:bg-emerald-200 dark:bg-emerald-950/60 dark:text-emerald-300"
                                            : "bg-amber-100 text-amber-800 hover:bg-amber-200 dark:bg-amber-950/60 dark:text-amber-300"
                                        } disabled:opacity-60`}
                                      >
                                        {togglingPublishId === `les:${l.id}` && (
                                          <Loader2 className="h-2.5 w-2.5 animate-spin" />
                                        )}
                                        {l.isPublished ? "Published" : "Draft"}
                                      </button>
                                    </div>
                                  </div>
                                  <div className="flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={loadingLessonId === l.id}
                                      onClick={() => openEditLesson(l)}
                                      aria-label={`Edit lesson ${l.title}`}
                                      className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-200 disabled:opacity-60 dark:text-slate-300"
                                    >
                                      {loadingLessonId === l.id ? (
                                        <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0E6B3B]" />
                                      ) : (
                                        <Edit3 className="h-3.5 w-3.5" />
                                      )}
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
                  );
                })() : (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={seedingSyllabus}
                          onClick={handleSeed60Days}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-xs font-bold text-amber-900 hover:bg-amber-100 disabled:opacity-70"
                        >
                          {seedingSyllabus ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5" />
                          )}
                          {seedingSyllabus
                            ? "Seeding Syllabus..."
                            : `Auto-Seed ${selectedCourse.durationDays}-Day Syllabus`}
                        </button>
                        <button
                          type="button"
                          onClick={() => setDailyCsvOpen(true)}
                          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
                        >
                          <Upload className="h-3.5 w-3.5" /> Import Daily CSV
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingDailyId(null);
                          setDailyModalError(null);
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
                            grammarTopic: { title: "", formula: "", explanation: "", examples: [] },
                            vocabularyItems: [],
                            quizQuestions: [],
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
                                disabled={loadingDailyId === dl.id}
                                onClick={() => openEditDailyLesson(dl.id)}
                                aria-label={`Edit Day ${dl.dayNumber}`}
                                className="rounded-lg p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-60"
                              >
                                {loadingDailyId === dl.id ? (
                                  <Loader2 className="h-3.5 w-3.5 animate-spin text-[#0E6B3B]" />
                                ) : (
                                  <Edit3 className="h-3.5 w-3.5" />
                                )}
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
        </div>
      )}

      {/* Course Modal (Course.js model) */}
      <ModalWrapper
        open={courseModalOpen}
        onClose={() => {
          setCourseModalOpen(false);
          clearThumbnailPreviewState();
          setUploadingThumbnail(false);
        }}
        title={editingCourse ? "Edit Course" : "Create Course"}
        maxWidth="max-w-xl"
      >
        <form onSubmit={handleSaveCourse} className="space-y-4 text-xs">
          {courseModalError && (
            <StatusBanner
              tone="error"
              message={courseModalError}
              onDismiss={() => setCourseModalError(null)}
            />
          )}
          <div>
            <label className="mb-1 block font-bold">Course Title *</label>
            <input
              required
              maxLength={160}
              value={courseForm.title}
              onChange={(e) => setCourseForm({ ...courseForm, title: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Subtitle</label>
            <input
              maxLength={240}
              value={courseForm.subtitle}
              onChange={(e) => setCourseForm({ ...courseForm, subtitle: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div>
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={3}
              maxLength={4000}
              value={courseForm.description}
              onChange={(e) => setCourseForm({ ...courseForm, description: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="min-w-0">
              <label className="mb-1 block font-bold">Level</label>
              <select
                value={courseForm.level}
                onChange={(e) => setCourseForm({ ...courseForm, level: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {COURSE_LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block font-bold">Category</label>
              <input
                maxLength={80}
                value={courseForm.category}
                onChange={(e) => setCourseForm({ ...courseForm, category: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0">
              <label className="mb-1 block font-bold">Duration (Days)</label>
              <input
                type="number"
                min={1}
                max={365}
                value={courseForm.durationDays}
                onChange={(e) =>
                  setCourseForm({ ...courseForm, durationDays: Number(e.target.value) })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="min-w-0">
              <label className="mb-1 block font-bold">Thumbnail URL or Upload</label>
              <div className="flex min-w-0 gap-2">
                <input
                  value={courseForm.thumbnailUrl}
                  disabled={uploadingThumbnail}
                  onChange={(e) => {
                    setThumbnailPreviewBroken(false);
                    setCourseForm({
                      ...courseForm,
                      thumbnailUrl: e.target.value,
                      thumbnailPublicId: "",
                    });
                  }}
                  placeholder="https://..."
                  className="min-w-0 flex-1 rounded-xl border border-slate-200 px-3 py-2 disabled:opacity-60 dark:border-slate-700 dark:bg-slate-900"
                />
                <label
                  className={`inline-flex shrink-0 cursor-pointer items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2 font-bold text-[#0E6B3B] transition hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 ${
                    uploadingThumbnail ? "pointer-events-none opacity-75" : ""
                  }`}
                >
                  {uploadingThumbnail ? (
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
                    disabled={uploadingThumbnail}
                    onChange={handleUploadThumbnail}
                    className="hidden"
                  />
                </label>
              </div>
            </div>
            <div className="min-w-0">
              <label className="mb-1 block font-bold">Price (BDT)</label>
              <input
                type="number"
                min={0}
                disabled={!courseForm.isPremium}
                value={courseForm.price}
                onChange={(e) => setCourseForm({ ...courseForm, price: Number(e.target.value) })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          {(uploadingThumbnail ||
            Boolean(thumbnailPreviewObjectUrl) ||
            /^(https?:\/\/|\/|data:image\/)/i.test(courseForm.thumbnailUrl.trim())) && (
            <div className="space-y-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-3 dark:border-slate-700 dark:bg-slate-900/60">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <ImageIcon className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                  <span className="font-bold text-slate-700 dark:text-slate-200">
                    Thumbnail Preview
                  </span>
                  {uploadingThumbnail ? (
                    <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-950/70 dark:text-amber-300">
                      <Loader2 className="h-2.5 w-2.5 animate-spin" />
                      Uploading...
                    </span>
                  ) : courseForm.thumbnailPublicId ? (
                    <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                      Uploaded
                    </span>
                  ) : null}
                </div>
                {!uploadingThumbnail && courseForm.thumbnailUrl.trim() && (
                  <button
                    type="button"
                    onClick={() => {
                      clearThumbnailPreviewState();
                      setCourseForm((prev) => ({
                        ...prev,
                        thumbnailUrl: "",
                        thumbnailPublicId: "",
                      }));
                    }}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold text-rose-600 transition hover:bg-rose-50 dark:text-rose-400 dark:hover:bg-rose-950/40"
                  >
                    <X className="h-3 w-3" />
                    Remove
                  </button>
                )}
              </div>

              <div className="relative flex h-40 w-full items-center justify-center overflow-hidden rounded-xl border border-slate-200 bg-slate-100 dark:border-slate-700 dark:bg-slate-950">
                {!thumbnailPreviewBroken &&
                (thumbnailPreviewObjectUrl || courseForm.thumbnailUrl.trim()) ? (
                  <img
                    src={thumbnailPreviewObjectUrl || courseForm.thumbnailUrl.trim()}
                    alt={courseForm.title || "Course cover preview"}
                    onLoad={() => setThumbnailPreviewBroken(false)}
                    onError={() => setThumbnailPreviewBroken(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="flex flex-col items-center gap-1 px-4 text-center text-[11px] text-slate-500 dark:text-slate-400">
                    <ImageIcon className="h-5 w-5 opacity-60" />
                    <span>Image preview unavailable for this URL.</span>
                  </div>
                )}

                {uploadingThumbnail && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-950/60 text-white backdrop-blur-[2px]">
                    <Loader2 className="h-6 w-6 animate-spin text-emerald-400" />
                    <span className="text-xs font-bold">Uploading thumbnail...</span>
                  </div>
                )}
              </div>
            </div>
          )}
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
          {editingCourse && courseForm.isPublished && (
            <label className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50/70 px-3 py-2 font-bold text-emerald-900 dark:border-emerald-800/60 dark:bg-emerald-950/30 dark:text-emerald-200">
              <input
                type="checkbox"
                checked={publishChildrenOnSave}
                onChange={(e) => setPublishChildrenOnSave(e.target.checked)}
              />
              Also publish all modules &amp; lessons in this course
            </label>
          )}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setCourseModalOpen(false);
                clearThumbnailPreviewState();
                setUploadingThumbnail(false);
              }}
              className="rounded-xl border border-slate-200 px-4 py-2 font-bold dark:border-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingCourse || uploadingThumbnail}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F] disabled:opacity-60"
            >
              {savingCourse
                ? "Saving..."
                : uploadingThumbnail
                  ? "Uploading Thumbnail..."
                  : "Save Course"}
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
          {moduleModalError && (
            <StatusBanner
              tone="error"
              message={moduleModalError}
              onDismiss={() => setModuleModalError(null)}
            />
          )}
          <div className="grid gap-3 sm:grid-cols-4">
            <div className="min-w-0 sm:col-span-3">
              <label className="mb-1 block font-bold">Module Title *</label>
              <input
                required
                maxLength={160}
                value={moduleForm.title}
                onChange={(e) => setModuleForm({ ...moduleForm, title: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Order</label>
              <input
                type="number"
                min={1}
                value={moduleForm.order}
                onChange={(e) =>
                  setModuleForm({
                    ...moduleForm,
                    order: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={2}
              maxLength={1500}
              value={moduleForm.description}
              onChange={(e) => setModuleForm({ ...moduleForm, description: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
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

      {/* Module Lesson Modal (Lesson.js model) */}
      <ModalWrapper
        open={lessonModalOpen}
        onClose={() => setLessonModalOpen(false)}
        title={editingLessonId ? "Edit Lesson" : "Create Module Lesson"}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveLesson} className="min-w-0 space-y-4 text-xs">
          {lessonModalError && (
            <StatusBanner
              tone="error"
              message={lessonModalError}
              onDismiss={() => setLessonModalError(null)}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-6">
            <div className="min-w-0 sm:col-span-4">
              <label className="mb-1 block font-bold">Lesson Title *</label>
              <input
                required
                maxLength={160}
                value={lessonForm.title}
                onChange={(e) => setLessonForm({ ...lessonForm, title: e.target.value })}
                placeholder="e.g. Lesson 1: Mastering Everyday Greetings"
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Minutes</label>
              <input
                type="number"
                min={1}
                max={600}
                value={lessonForm.estimatedDurationMinutes}
                onChange={(e) =>
                  setLessonForm({
                    ...lessonForm,
                    estimatedDurationMinutes: Number(e.target.value),
                  })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Order</label>
              <input
                type="number"
                min={1}
                value={lessonForm.order}
                onChange={(e) =>
                  setLessonForm({
                    ...lessonForm,
                    order: Math.max(1, Number(e.target.value) || 1),
                  })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block font-bold">Subtitle</label>
            <input
              maxLength={240}
              value={lessonForm.subtitle}
              onChange={(e) => setLessonForm({ ...lessonForm, subtitle: e.target.value })}
              placeholder="Short lesson focus or learning outcome (optional)"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1 block font-bold">Description</label>
            <textarea
              rows={2}
              maxLength={3000}
              value={lessonForm.description}
              onChange={(e) => setLessonForm({ ...lessonForm, description: e.target.value })}
              placeholder="Overview shown to students in this lesson (optional)"
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <LessonContentBlocksEditor
            blocks={lessonForm.blocks}
            onChange={(nextBlocks) => setLessonForm((prev) => ({ ...prev, blocks: nextBlocks }))}
            onError={(msg) => setLessonModalError(msg || null)}
          />

          <div className="flex flex-wrap gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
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
              disabled={savingLesson}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F] disabled:opacity-60"
            >
              {savingLesson ? "Saving..." : "Save Lesson"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* 60-Day Daily Lesson Modal (CourseLesson.js model) */}
      <ModalWrapper
        open={dailyModalOpen}
        onClose={() => setDailyModalOpen(false)}
        title={editingDailyId ? `Edit Day ${dailyForm.dayNumber}` : "Add Daily Syllabus Lesson"}
        maxWidth="max-w-3xl"
      >
        <form onSubmit={handleSaveDailyLesson} className="min-w-0 space-y-4 text-xs">
          {dailyModalError && (
            <StatusBanner
              tone="error"
              message={dailyModalError}
              onDismiss={() => setDailyModalError(null)}
            />
          )}

          <div className="grid gap-3 sm:grid-cols-6">
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Day *</label>
              <input
                type="number"
                min={1}
                max={365}
                value={dailyForm.dayNumber}
                onChange={(e) => setDailyForm({ ...dailyForm, dayNumber: Number(e.target.value) })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-3">
              <label className="mb-1 block font-bold">Daily Lesson Title *</label>
              <input
                required
                maxLength={160}
                value={dailyForm.title}
                onChange={(e) => setDailyForm({ ...dailyForm, title: e.target.value })}
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Minutes</label>
              <input
                type="number"
                min={1}
                max={240}
                value={dailyForm.estimatedMinutes}
                onChange={(e) =>
                  setDailyForm({ ...dailyForm, estimatedMinutes: Number(e.target.value) })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div className="min-w-0 sm:col-span-1">
              <label className="mb-1 block font-bold">Order</label>
              <input
                type="number"
                min={1}
                value={dailyForm.orderInDay}
                onChange={(e) =>
                  setDailyForm({ ...dailyForm, orderInDay: Math.max(1, Number(e.target.value) || 1) })
                }
                className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="min-w-0">
            <label className="mb-1 block font-bold">Summary</label>
            <input
              maxLength={400}
              value={dailyForm.summary}
              onChange={(e) => setDailyForm({ ...dailyForm, summary: e.target.value })}
              className="w-full min-w-0 rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1.5 block font-bold">
              Lesson Content (Rich Text / HTML)
            </label>
            <TiptapRichTextEditor
              value={dailyForm.textContent}
              onChange={(html) => setDailyForm((prev) => ({ ...prev, textContent: html }))}
              maxLength={25000}
              minHeightClass="min-h-[200px]"
              placeholder="Write daily lesson notes, explanations, examples, highlights, lists, and links..."
            />
          </div>

          <DailyLessonEditorFields
            form={dailyForm}
            onChange={setDailyForm}
            onError={(msg) => setDailyModalError(msg || null)}
          />

          <div className="flex flex-wrap gap-4 border-t border-slate-100 pt-3 dark:border-slate-800">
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
              disabled={savingDaily}
              className="rounded-xl bg-[#0E6B3B] px-5 py-2 font-bold text-white hover:bg-[#0B552F] disabled:opacity-60"
            >
              {savingDaily ? "Saving..." : "Save Daily Lesson"}
            </button>
          </div>
        </form>
      </ModalWrapper>

      {/* Course + Module + Lesson CSV Import / Update Modal */}
      <CsvImportModal
        open={courseCsvOpen}
        onClose={() => setCourseCsvOpen(false)}
        title={courseCsvTargetId ? "Update or Append Course via CSV" : "Bulk Import or Update Courses CSV"}
        entityLabel="rows"
        maxRows={500}
        requiredHeaders={courseCsvTargetId ? ["moduleTitle"] : ["courseTitle"]}
        optionalHeaders={[
          "courseId",
          "subtitle",
          "level",
          "category",
          "durationDays",
          "isPremium",
          "price",
          "thumbnailUrl",
          "isPublished",
          "moduleId",
          "moduleOrder",
          "moduleTitle",
          "lessonId",
          "lessonOrder",
          "lessonTitle",
          "estimatedDurationMinutes",
          "videoUrl",
          "pdfUrl",
          "imageUrl",
          "textContent",
          "blockType",
          "blockUrl",
          "content",
        ]}
        headerHint="Uploading a CSV for an existing course (matched by Target Course, courseId, courseSlug, or courseTitle) updates its details, modules, and lessons in-place while keeping the exact same Course ID and all enrolled students intact."
        sampleFileName="bornoza-courses-sample.csv"
        sampleCsv={COURSE_SAMPLE_CSV}
        onImport={async ({ file, csvText }) => {
          const res = await adminApi.importCoursesCsv({
            file,
            csv: csvText,
            targetCourseId: courseCsvTargetId || undefined,
            defaultLevel: courseCsvDefaultLevel,
            defaultCategory: courseCsvDefaultCategory,
            defaultIsPublished: courseCsvDefaultPublished,
            forcePublishAll: courseCsvForcePublishAll,
            updateExisting: courseCsvUpdateExisting,
            pruneMissing: courseCsvUpdateExisting && courseCsvPruneMissing,
            defaultIsPremium: courseCsvDefaultPremium,
          });
          await loadCourses();
          const refreshId = courseCsvTargetId || selectedCourseId || res?.matchedCourseIds?.[0];
          if (refreshId) {
            setSelectedCourseId(refreshId);
            await loadCourseDetail(refreshId);
          }
          return res;
        }}
        extraOptions={
          <div className="space-y-3 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 dark:border-slate-800 dark:bg-slate-900/50">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                  Import Target
                </label>
                <select
                  value={courseCsvTargetId}
                  onChange={(e) => setCourseCsvTargetId(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  <option value="">Auto-Match Existing Course (by Title/Slug/ID) or Create New</option>
                  {courses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {courseCsvUpdateExisting ? `Update / Sync: ${c.title}` : `Append to: ${c.title}`}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                  Fallback Level
                </label>
                <select
                  value={courseCsvDefaultLevel}
                  onChange={(e) => setCourseCsvDefaultLevel(e.target.value)}
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                >
                  {COURSE_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 block font-bold text-slate-700 dark:text-slate-200">
                  Fallback Category
                </label>
                <input
                  value={courseCsvDefaultCategory}
                  onChange={(e) => setCourseCsvDefaultCategory(e.target.value)}
                  placeholder="Spoken English"
                  className="w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-xs dark:border-slate-700 dark:bg-slate-900"
                />
              </div>
            </div>
            <div className="space-y-2 border-t border-slate-200/70 pt-2.5 dark:border-slate-800">
              <label className="flex items-center gap-2 font-bold text-emerald-800 dark:text-emerald-300">
                <input
                  type="checkbox"
                  checked={courseCsvUpdateExisting}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setCourseCsvUpdateExisting(next);
                    if (!next) setCourseCsvPruneMissing(false);
                  }}
                />
                Update existing course, modules &amp; lessons in-place (keeps Course ID &amp; enrolled students intact)
              </label>
              {courseCsvUpdateExisting && (
                <label className="flex items-center gap-2 pl-5 font-semibold text-amber-800 dark:text-amber-300">
                  <input
                    type="checkbox"
                    checked={courseCsvPruneMissing}
                    onChange={(e) => setCourseCsvPruneMissing(e.target.checked)}
                  />
                  Remove modules &amp; lessons not included in this CSV (full syllabus replace, Course ID still stays same)
                </label>
              )}
            </div>
            <div className="flex flex-wrap gap-4">
              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={courseCsvDefaultPublished}
                  onChange={(e) => setCourseCsvDefaultPublished(e.target.checked)}
                />
                Publish imported items by default
              </label>
              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={courseCsvForcePublishAll}
                  onChange={(e) => setCourseCsvForcePublishAll(e.target.checked)}
                />
                Force-publish all imported courses, modules &amp; lessons (override CSV False)
              </label>
              <label className="flex items-center gap-2 font-bold text-slate-700 dark:text-slate-200">
                <input
                  type="checkbox"
                  checked={courseCsvDefaultPremium}
                  onChange={(e) => setCourseCsvDefaultPremium(e.target.checked)}
                />
                Mark courses premium by default
              </label>
            </div>
          </div>
        }
      />

      {/* Daily Syllabus CSV Import Modal (CourseLesson.js model) */}
      {selectedCourse && (
        <CsvImportModal
          open={dailyCsvOpen}
          onClose={() => setDailyCsvOpen(false)}
          title={`Import Daily Syllabus CSV — ${selectedCourse.title}`}
          entityLabel="daily lessons"
          maxRows={365}
          requiredHeaders={["dayNumber", "title"]}
          optionalHeaders={[
            "orderInDay",
            "summary",
            "textContent",
            "estimatedMinutes",
            "isFreePreview",
            "isPublished",
            "grammarTitle",
            "grammarFormula",
            "grammarExplanation",
            "grammarExamples",
            "vocabularyItems",
            "quizQuestions",
            "pdfUrl",
            "videoUrl",
            "imageUrl",
            "audioUrl",
          ]}
          headerHint="Matches CourseLesson schema (dayNumber 1..durationDays). Duplicate dayNumber+orderInDay rows are skipped."
          sampleFileName="bornoza-daily-syllabus-sample.csv"
          sampleCsv={DAILY_LESSON_SAMPLE_CSV}
          onImport={async ({ file, csvText }) => {
            const res = await adminApi.importV1DailyLessonsCsv(selectedCourse.id, {
              file,
              csv: csvText,
              defaultIsPublished: dailyCsvDefaultPublished,
            });
            await loadCourseDetail(selectedCourse.id);
            return res;
          }}
          extraOptions={
            <label className="flex items-center gap-2 rounded-2xl border border-slate-200/80 bg-slate-50/70 p-3 font-bold text-slate-700 dark:border-slate-800 dark:bg-slate-900/50 dark:text-slate-200">
              <input
                type="checkbox"
                checked={dailyCsvDefaultPublished}
                onChange={(e) => setDailyCsvDefaultPublished(e.target.checked)}
              />
              Publish daily lessons by default
            </label>
          }
        />
      )}
    </div>
  );
}
