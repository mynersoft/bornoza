import mongoose from "mongoose";
import { AppError } from "./errors.js";
import Course from "../models/Course.js";
import CourseLesson from "../models/CourseLesson.js";

export function assertObjectId(id, label = "ID") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
}

export function mapCourseSummary(course, stats = {}) {
  return {
    id: String(course._id),
    title: course.title,
    slug: course.slug,
    subtitle: course.subtitle || "",
    description: course.description || "",
    level: course.level || "beginner",
    durationDays: Number(course.durationDays || 60),
    coverImageUrl: course.thumbnailUrl || course.coverImageUrl || null,
    isPremium: Boolean(course.isPremium),
    isPublished: Boolean(course.isPublished),
    sortOrder: Number(course.sortOrder || 0),
    lessonCount: Number(stats.lessonCount || 0),
    publishedLessonCount: Number(stats.publishedLessonCount || 0),
    daysCovered: Number(stats.daysCovered || 0),
    attachmentCount: Number(stats.attachmentCount || 0),
    quizQuestionCount: Number(stats.quizQuestionCount || 0),
    updatedAt: course.updatedAt ? new Date(course.updatedAt).toISOString() : "",
  };
}

function mapLessonSummary(l) {
  const attachments = Array.isArray(l.attachments) ? l.attachments : [];
  return {
    id: String(l._id),
    courseId: String(l.courseId),
    dayNumber: Number(l.dayNumber || 1),
    orderInDay: Number(l.orderInDay || 1),
    title: l.title,
    summary: l.summary || "",
    estimatedMinutes: Number(l.estimatedMinutes || 15),
    isFreePreview: Boolean(l.isFreePreview),
    isPublished: Boolean(l.isPublished),
    hasTextContent: Boolean(l.textContent && l.textContent.trim().length > 0),
    hasGrammar: Boolean(l.grammarTopic?.title || l.grammarTopic?.explanation),
    grammarTitle: l.grammarTopic?.title || "",
    vocabCount: Array.isArray(l.vocabularyItems) ? l.vocabularyItems.length : 0,
    quizCount: Array.isArray(l.quizQuestions) ? l.quizQuestions.length : 0,
    pdfCount: attachments.filter((a) => a.type === "pdf").length,
    videoCount: attachments.filter((a) => a.type === "video").length,
    imageCount: attachments.filter((a) => a.type === "image").length,
    audioCount: attachments.filter((a) => a.type === "audio").length,
    linkCount: attachments.filter((a) => a.type === "link").length,
    attachmentsCount: attachments.length,
    updatedAt: l.updatedAt ? new Date(l.updatedAt).toISOString() : "",
  };
}

export function mapLessonDetail(l) {
  const grammar = l.grammarTopic || {};
  return {
    ...mapLessonSummary(l),
    textContent: l.textContent || "",
    grammarTopic: {
      title: grammar.title || "",
      formula: grammar.formula || "",
      explanation: grammar.explanation || "",
      examples: Array.isArray(grammar.examples)
        ? grammar.examples.map((ex) => ({
            en: ex.en || "",
            bn: ex.bn || "",
          }))
        : [],
    },
    vocabularyItems: Array.isArray(l.vocabularyItems)
      ? l.vocabularyItems.map((v) => ({
          word: v.word || "",
          meaningBn: v.meaningBn || "",
          pronunciation: v.pronunciation || "",
          partOfSpeech: v.partOfSpeech || "noun",
          exampleEn: v.exampleEn || "",
          exampleBn: v.exampleBn || "",
        }))
      : [],
    quizQuestions: Array.isArray(l.quizQuestions)
      ? l.quizQuestions.map((q) => ({
          questionId: q.questionId || "",
          type: q.type || "mcq",
          prompt: q.prompt || "",
          options: Array.isArray(q.options) ? q.options : [],
          correctAnswer: q.correctAnswer || "",
          explanationBn: q.explanationBn || "",
        }))
      : [],
    attachments: Array.isArray(l.attachments)
      ? l.attachments.map((a) => ({
          attachmentId: a.attachmentId || "",
          type: a.type || "link",
          title: a.title || "",
          url: a.url || "",
          publicId: a.publicId || null,
          mimeType: a.mimeType || "",
          sizeBytes: Number(a.sizeBytes || 0),
        }))
      : [],
  };
}

export async function adminGetCourseDetail({ courseId }) {
  assertObjectId(courseId, "courseId");
  const [course, lessons] = await Promise.all([
    Course.findById(courseId).lean(),
    CourseLesson.find({ courseId })
      .sort({ dayNumber: 1, orderInDay: 1, createdAt: 1 })
      .lean(),
  ]);

  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const daysSet = new Set(lessons.map((l) => l.dayNumber));
  const publishedCount = lessons.filter((l) => l.isPublished).length;
  const attachmentCount = lessons.reduce((acc, l) => acc + (l.attachments?.length || 0), 0);
  const quizQuestionCount = lessons.reduce((acc, l) => acc + (l.quizQuestions?.length || 0), 0);

  return {
    course: mapCourseSummary(course, {
      lessonCount: lessons.length,
      publishedLessonCount: publishedCount,
      daysCovered: daysSet.size,
      attachmentCount,
      quizQuestionCount,
    }),
    lessons: lessons.map(mapLessonSummary),
  };
}
