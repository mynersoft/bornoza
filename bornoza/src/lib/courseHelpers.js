import mongoose from "mongoose";
import { deleteCourseMedia } from "./cloudinaryMedia.js";
import {
  hasStudentPremiumAccess,
  isLessonLockedForStudent,
  resolvePrevNextLessons,
  slugifyCourseText,
} from "./courseUtils.js";
import { AppError } from "./errors.js";
import Course from "../models/Course.js";
import CoursePurchase from "../models/CoursePurchase.js";
import Lesson from "../models/Lesson.js";
import LessonProgress from "../models/LessonProgress.js";
import Module from "../models/Module.js";

export function assertCourseObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

export function parseOptionalIsoDate(raw) {
  if (!raw) return null;
  const d = new Date(String(raw));
  if (Number.isNaN(d.getTime())) {
    throw new AppError(400, "INVALID_DATE", "updatedAfter must be a valid ISO-8601 timestamp.");
  }
  return d;
}

export function formatCourseDoc(doc, overrides = {}) {
  return {
    id: String(doc._id),
    title: doc.title,
    slug: doc.slug,
    subtitle: doc.subtitle || "",
    description: doc.description || "",
    thumbnailUrl: doc.thumbnailUrl || "",
    thumbnailPublicId: doc.thumbnailPublicId || "",
    level: doc.level || "Beginner",
    category: doc.category || "General",
    durationDays: Number(doc.durationDays || 30),
    isPremium: Boolean(doc.isPremium),
    price: Number(doc.price || 0),
    isPublished: Boolean(doc.isPublished),
    totalModules: Number(doc.totalModules || 0),
    totalLessons: Number(doc.totalLessons || 0),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    ...overrides,
  };
}

export function formatModuleDoc(doc, overrides = {}) {
  return {
    id: String(doc._id),
    courseId: String(doc.courseId),
    title: doc.title,
    description: doc.description || "",
    order: Number(doc.order || 1),
    isPublished: Boolean(doc.isPublished),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
    ...overrides,
  };
}

function formatContentBlock(block) {
  return {
    id: String(block.id || ""),
    type: block.type,
    title: block.title || "",
    description: block.description || "",
    url: block.url || "",
    publicId: block.publicId || "",
    text: block.text || "",
    alt: block.alt || "",
    durationSeconds: Number(block.durationSeconds || 0),
    order: Number(block.order || 1),
    isDownloadable: Boolean(block.isDownloadable),
  };
}

export function formatProgressDoc(doc) {
  if (!doc) return null;
  return {
    id: String(doc._id),
    userId: String(doc.userId),
    courseId: String(doc.courseId),
    moduleId: String(doc.moduleId),
    lessonId: String(doc.lessonId),
    isCompleted: Boolean(doc.isCompleted),
    progressPercentage: Number(doc.progressPercentage || 0),
    lastContentId: doc.lastContentId || "",
    lastPositionSeconds: Number(doc.lastPositionSeconds || 0),
    startedAt: doc.startedAt ? new Date(doc.startedAt).toISOString() : null,
    completedAt: doc.completedAt ? new Date(doc.completedAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export function formatLessonDoc(doc, { includeContent = true, progressDoc = null, isLocked = false } = {}) {
  const blocks = Array.isArray(doc.content)
    ? [...doc.content].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
    : [];

  return {
    id: String(doc._id),
    courseId: String(doc.courseId),
    moduleId: String(doc.moduleId),
    title: doc.title,
    subtitle: doc.subtitle || "",
    description: doc.description || "",
    order: Number(doc.order || 1),
    estimatedDurationMinutes: Number(doc.estimatedDurationMinutes || 10),
    isPremium: Boolean(doc.isPremium),
    isPublished: Boolean(doc.isPublished),
    isLocked: Boolean(isLocked),
    contentCount: blocks.length,
    contentTypes: Array.from(new Set(blocks.map((b) => b.type))),
    content: includeContent && !isLocked ? blocks.map(formatContentBlock) : [],
    progress: formatProgressDoc(progressDoc),
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export async function ensureUniqueCourseSlug(baseTitle, excludeCourseId = null) {
  const base = slugifyCourseText(baseTitle);
  let candidate = base;
  let counter = 1;
  while (true) {
    const query = { slug: candidate };
    if (excludeCourseId) {
      query._id = { $ne: excludeCourseId };
    }
    const existing = await Course.exists(query);
    if (!existing) return candidate;
    counter += 1;
    candidate = `${base}-${counter}`;
  }
}

export async function recalculateCourseCounts(courseId) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const [totalModules, totalLessons] = await Promise.all([
    Module.countDocuments({ courseId: oid }),
    Lesson.countDocuments({ courseId: oid }),
  ]);
  await Course.updateOne(
    { _id: oid },
    { $set: { totalModules, totalLessons } }
  );
  return { totalModules, totalLessons };
}

export async function cleanupUnreferencedLessonMedia(lessons = [], excludeLessonIds = []) {
  const mediaEntries = [];
  for (const lesson of lessons) {
    for (const block of lesson.content || []) {
      if (block?.publicId && (block.type === "image" || block.type === "video" || block.type === "pdf")) {
        mediaEntries.push({ publicId: block.publicId, type: block.type });
      }
    }
  }
  if (!mediaEntries.length) return;

  const uniquePublicIds = Array.from(new Set(mediaEntries.map((m) => m.publicId)));
  const remainingQuery = {
    "content.publicId": { $in: uniquePublicIds },
  };
  if (excludeLessonIds.length) {
    remainingQuery._id = { $nin: excludeLessonIds };
  }
  const stillReferenced = await Lesson.find(remainingQuery).select("content.publicId").lean();
  const referencedSet = new Set();
  for (const l of stillReferenced) {
    for (const b of l.content || []) {
      if (b?.publicId) referencedSet.add(b.publicId);
    }
  }

  const deletions = [];
  const seen = new Set();
  for (const item of mediaEntries) {
    if (seen.has(item.publicId) || referencedSet.has(item.publicId)) continue;
    seen.add(item.publicId);
    deletions.push(deleteCourseMedia(item.publicId, item.type));
  }
  await Promise.allSettled(deletions);
}

export async function adminGetLesson(lessonId) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const lesson = await Lesson.findById(oid).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  const [course, mod, orderedModules, allCourseLessons] = await Promise.all([
    Course.findById(lesson.courseId).lean(),
    Module.findById(lesson.moduleId).lean(),
    Module.find({ courseId: lesson.courseId }).sort({ order: 1, createdAt: 1 }).select("_id").lean(),
    Lesson.find({ courseId: lesson.courseId })
      .sort({ order: 1, createdAt: 1 })
      .select("_id moduleId title isPremium order")
      .lean(),
  ]);

  const lessonsByMod = new Map();
  for (const l of allCourseLessons) {
    const k = String(l.moduleId);
    if (!lessonsByMod.has(k)) lessonsByMod.set(k, []);
    lessonsByMod.get(k).push(l);
  }
  const orderedCourseLessons = [];
  for (const m of orderedModules) {
    const list = lessonsByMod.get(String(m._id)) || [];
    orderedCourseLessons.push(...list);
  }

  const { previousLesson, nextLesson } = resolvePrevNextLessons(orderedCourseLessons, lesson._id);

  return {
    lesson: formatLessonDoc(lesson, { includeContent: true }),
    course: course ? formatCourseDoc(course) : null,
    module: mod ? formatModuleDoc(mod) : null,
    previousLesson,
    nextLesson,
    isPreview: true,
  };
}

export async function getPublishedCourseHierarchy(courseId) {
  const publishedModules = await Module.find({ courseId, isPublished: true })
    .sort({ order: 1, createdAt: 1 })
    .lean();

  const publishedModuleIds = publishedModules.map((m) => m._id);
  const publishedLessons = publishedModuleIds.length
    ? await Lesson.find({
        courseId,
        moduleId: { $in: publishedModuleIds },
        isPublished: true,
      })
        .sort({ order: 1, createdAt: 1 })
        .lean()
    : [];

  const lessonsByMod = new Map();
  for (const l of publishedLessons) {
    const k = String(l.moduleId);
    if (!lessonsByMod.has(k)) lessonsByMod.set(k, []);
    lessonsByMod.get(k).push(l);
  }

  const orderedLessons = [];
  for (const m of publishedModules) {
    orderedLessons.push(...(lessonsByMod.get(String(m._id)) || []));
  }

  return { publishedModules, publishedLessons, orderedLessons, lessonsByMod };
}

export async function studentGetLessonDetail({ lessonId, userDoc = null }) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const lesson = await Lesson.findById(oid).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  const [course, mod] = await Promise.all([
    Course.findById(lesson.courseId).lean(),
    Module.findById(lesson.moduleId).lean(),
  ]);

  if (!course || !course.isPublished || !mod || !mod.isPublished || !lesson.isPublished) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Published lesson not found.");
  }

  const hasPremiumAccess = hasStudentPremiumAccess(userDoc);
  const isPurchased = userDoc?.firebaseUid
    ? Boolean(await CoursePurchase.exists({ userId: userDoc.firebaseUid, courseId: course._id, status: "paid" }))
    : false;
  const locked = isLessonLockedForStudent({
    course,
    lesson,
    hasPremiumAccess,
    hasPurchasedCourse: isPurchased,
  });
  if (locked) {
    throw new AppError(
      403,
      "PREMIUM_REQUIRED",
      "Purchase this course or upgrade to Premium to access this lesson."
    );
  }

  const [{ orderedLessons }, progressDoc] = await Promise.all([
    getPublishedCourseHierarchy(course._id),
    userDoc?.firebaseUid
      ? LessonProgress.findOne({ userId: userDoc.firebaseUid, lessonId: oid }).lean()
      : Promise.resolve(null),
  ]);

  const { previousLesson, nextLesson } = resolvePrevNextLessons(orderedLessons, oid);

  return {
    lesson: formatLessonDoc(lesson, {
      includeContent: true,
      progressDoc,
      isLocked: false,
    }),
    course: formatCourseDoc(course, {
      isPurchased,
      hasAccess: !course.isPremium || hasPremiumAccess || isPurchased,
    }),
    module: formatModuleDoc(mod),
    progress: formatProgressDoc(progressDoc),
    previousLesson,
    nextLesson,
    isPreview: false,
  };
}
