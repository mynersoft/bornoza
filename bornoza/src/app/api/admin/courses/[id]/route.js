import { deleteCourseMedia } from "@/lib/cloudinaryMedia";
import { connectDB } from "@/lib/connectDB";
import {
  assertCourseObjectId,
  cleanupUnreferencedLessonMedia,
  formatCourseDoc,
  formatLessonDoc,
  formatModuleDoc,
  recalculateCourseCounts,
} from "@/lib/courseHelpers";
import { isValidMediaUrl, normalizeCourseLevel } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import Lesson from "@/models/Lesson";
import LessonProgress from "@/models/LessonProgress";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function cleanupUnreferencedThumbnail(publicId, excludeCourseId = null) {
  const clean = String(publicId || "").trim();
  if (!clean) return;
  const query = { thumbnailPublicId: clean };
  if (excludeCourseId) {
    query._id = { $ne: excludeCourseId };
  }
  const stillUsed = await Course.exists(query);
  if (!stillUsed) {
    await deleteCourseMedia(clean, "image");
  }
}

async function adminGetCourseDetail(courseId) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const course = await Course.findById(oid).lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const [modules, lessons] = await Promise.all([
    Module.find({ courseId: oid }).sort({ order: 1, createdAt: 1 }).lean(),
    Lesson.find({ courseId: oid }).sort({ order: 1, createdAt: 1 }).lean(),
  ]);

  const lessonsByModule = new Map();
  for (const lesson of lessons) {
    const key = String(lesson.moduleId);
    if (!lessonsByModule.has(key)) lessonsByModule.set(key, []);
    lessonsByModule.get(key).push(formatLessonDoc(lesson, { includeContent: false }));
  }

  const formattedModules = modules.map((mod) => {
    const modLessons = lessonsByModule.get(String(mod._id)) || [];
    return formatModuleDoc(mod, {
      lessonCount: modLessons.length,
      lessons: modLessons,
    });
  });

  return {
    course: formatCourseDoc(course, {
      totalModules: modules.length,
      totalLessons: lessons.length,
    }),
    modules: formattedModules,
  };
}

async function adminUpdateCourse({ courseId, body = {} }) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const existing = await Course.findById(oid);
  if (!existing) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const previousThumbnailPublicId = existing.thumbnailPublicId;

  if (body.title !== undefined) {
    const title = String(body.title || "").trim();
    if (title.length < 2 || title.length > 160) {
      throw new AppError(400, "VALIDATION_ERROR", "Course title must be between 2 and 160 characters.");
    }
    existing.title = title;
  }
  if (body.subtitle !== undefined) {
    existing.subtitle = String(body.subtitle || "").trim().slice(0, 240);
  }
  if (body.description !== undefined) {
    existing.description = String(body.description || "").trim().slice(0, 4000);
  }
  if (body.thumbnailUrl !== undefined) {
    const url = String(body.thumbnailUrl || "").trim();
    if (!isValidMediaUrl(url, { allowEmpty: true })) {
      throw new AppError(400, "INVALID_MEDIA_URL", "thumbnailUrl must be a valid http/https URL.");
    }
    existing.thumbnailUrl = url;
  }
  if (body.thumbnailPublicId !== undefined) {
    existing.thumbnailPublicId = String(body.thumbnailPublicId || "").trim().slice(0, 300);
  }
  if (body.level !== undefined) {
    existing.level = normalizeCourseLevel(body.level, existing.level);
  }
  if (body.category !== undefined) {
    existing.category = String(body.category || "General").trim().slice(0, 80) || "General";
  }
  if (body.durationDays !== undefined) {
    existing.durationDays = Math.min(365, Math.max(1, Math.round(Number(body.durationDays) || 30)));
  }
  if (body.isPremium !== undefined) {
    existing.isPremium = Boolean(body.isPremium);
  }
  if (body.price !== undefined || body.isPremium !== undefined) {
    const rawPrice = body.price !== undefined ? Number(body.price) : existing.price;
    existing.price = existing.isPremium ? Math.max(0, Number.isFinite(rawPrice) ? rawPrice : 0) : 0;
  }
  if (body.isPublished !== undefined) {
    existing.isPublished = Boolean(body.isPublished);
  }
  const publishChildren = Boolean(body.publishChildren || body.publishAll);
  if (publishChildren) {
    existing.isPublished = true;
  }

  await existing.save();

  let publishedModulesCount = 0;
  let publishedLessonsCount = 0;
  if (publishChildren) {
    const [modRes, lesRes] = await Promise.all([
      Module.updateMany({ courseId: oid }, { $set: { isPublished: true } }),
      Lesson.updateMany({ courseId: oid }, { $set: { isPublished: true } }),
    ]);
    publishedModulesCount = Number(modRes?.modifiedCount || 0);
    publishedLessonsCount = Number(lesRes?.modifiedCount || 0);
    await recalculateCourseCounts(oid);
  }

  if (
    previousThumbnailPublicId &&
    previousThumbnailPublicId !== existing.thumbnailPublicId
  ) {
    await cleanupUnreferencedThumbnail(previousThumbnailPublicId, existing._id);
  }

  const latestCourse = publishChildren ? await Course.findById(oid).lean() : existing;
  return {
    course: formatCourseDoc(latestCourse || existing),
    ...(publishChildren ? { publishedModulesCount, publishedLessonsCount } : {}),
  };
}

async function adminDeleteCourse(courseId) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const course = await Course.findById(oid).lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const lessons = await Lesson.find({ courseId: oid }).select("_id content").lean();
  const deletedLessonIds = lessons.map((l) => l._id);

  await Promise.all([
    LessonProgress.deleteMany({ courseId: oid }),
    Lesson.deleteMany({ courseId: oid }),
    Module.deleteMany({ courseId: oid }),
    Course.deleteOne({ _id: oid }),
  ]);

  await Promise.allSettled([
    cleanupUnreferencedLessonMedia(lessons, deletedLessonIds),
    cleanupUnreferencedThumbnail(course.thumbnailPublicId, oid),
  ]);

  return { deleted: true, courseId: String(oid) };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminGetCourseDetail(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/courses/[id] ERROR:", error, "Request failed.");
  }
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const body = await readJson(req);
    const data = await adminUpdateCourse({ courseId: id, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/admin/courses/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeleteCourse(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/admin/courses/[id] ERROR:", error, "Request failed.");
  }
}
