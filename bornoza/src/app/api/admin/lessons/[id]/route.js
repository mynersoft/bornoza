import { connectDB } from "@/lib/connectDB";
import {
  adminGetLesson,
  assertCourseObjectId,
  cleanupUnreferencedLessonMedia,
  formatLessonDoc,
  recalculateCourseCounts,
} from "@/lib/courseHelpers";
import { normalizeContentBlocks } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Lesson from "@/models/Lesson";
import LessonProgress from "@/models/LessonProgress";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminUpdateLesson({ lessonId, body = {} }) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const existing = await Lesson.findById(oid);
  if (!existing) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  const previousBlocks = Array.isArray(existing.content)
    ? existing.content.map((b) => ({ publicId: b.publicId, type: b.type }))
    : [];

  let nextCourseId = existing.courseId;
  if (body.moduleId !== undefined && String(body.moduleId) !== String(existing.moduleId)) {
    const targetModId = assertCourseObjectId(body.moduleId, "moduleId");
    const targetMod = await Module.findById(targetModId).lean();
    if (!targetMod) {
      throw new AppError(404, "MODULE_NOT_FOUND", "Target module not found.");
    }
    existing.moduleId = targetModId;
    existing.courseId = targetMod.courseId;
    nextCourseId = targetMod.courseId;
  }

  if (body.title !== undefined) {
    const title = String(body.title || "").trim();
    if (title.length < 2 || title.length > 160) {
      throw new AppError(400, "VALIDATION_ERROR", "Lesson title must be between 2 and 160 characters.");
    }
    existing.title = title;
  }
  if (body.subtitle !== undefined) {
    existing.subtitle = String(body.subtitle || "").trim().slice(0, 240);
  }
  if (body.description !== undefined) {
    existing.description = String(body.description || "").trim().slice(0, 3000);
  }
  if (body.order !== undefined && Number.isFinite(Number(body.order))) {
    existing.order = Math.max(0, Math.round(Number(body.order)));
  }
  if (body.estimatedDurationMinutes !== undefined) {
    existing.estimatedDurationMinutes = Math.min(
      600,
      Math.max(1, Math.round(Number(body.estimatedDurationMinutes) || 10))
    );
  }
  if (body.isPremium !== undefined) {
    existing.isPremium = Boolean(body.isPremium);
  }
  if (body.isPublished !== undefined) {
    existing.isPublished = Boolean(body.isPublished);
  }
  if (body.content !== undefined) {
    existing.content = normalizeContentBlocks(body.content);
  }

  await existing.save();

  if (body.content !== undefined && previousBlocks.length > 0) {
    const keptIds = new Set((existing.content || []).map((b) => b.publicId).filter(Boolean));
    const removedBlocks = previousBlocks.filter((b) => b.publicId && !keptIds.has(b.publicId));
    if (removedBlocks.length > 0) {
      await cleanupUnreferencedLessonMedia([{ content: removedBlocks }], [existing._id]);
    }
  }

  if (String(nextCourseId) !== String(existing.courseId)) {
    await recalculateCourseCounts(nextCourseId);
  }

  return { lesson: formatLessonDoc(existing, { includeContent: true }) };
}

async function adminDeleteLesson(lessonId) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const lesson = await Lesson.findById(oid).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  await Promise.all([
    LessonProgress.deleteMany({ lessonId: oid }),
    Lesson.deleteOne({ _id: oid }),
  ]);

  const remainingLessons = await Lesson.find({ moduleId: lesson.moduleId })
    .sort({ order: 1, createdAt: 1 })
    .select("_id")
    .lean();

  if (remainingLessons.length) {
    await Lesson.bulkWrite(
      remainingLessons.map((l, idx) => ({
        updateOne: {
          filter: { _id: l._id },
          update: { $set: { order: idx + 1 } },
        },
      }))
    );
  }

  const [counts] = await Promise.all([
    recalculateCourseCounts(lesson.courseId),
    cleanupUnreferencedLessonMedia([lesson], [oid]),
  ]);

  return { deleted: true, lessonId: String(oid), counts };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminGetLesson(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/lessons/[id] ERROR:", error, "Request failed.");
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
    const data = await adminUpdateLesson({ lessonId: id, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/admin/lessons/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeleteLesson(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/admin/lessons/[id] ERROR:", error, "Request failed.");
  }
}
