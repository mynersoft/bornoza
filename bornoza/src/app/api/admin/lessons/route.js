import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { assertCourseObjectId, formatLessonDoc, recalculateCourseCounts } from "@/lib/courseHelpers";
import { normalizeContentBlocks } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Lesson from "@/models/Lesson";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListLessons({ courseId = "", moduleId = "" } = {}) {
  const filter = {};
  if (moduleId) {
    filter.moduleId = assertCourseObjectId(moduleId, "moduleId");
  } else if (courseId) {
    filter.courseId = assertCourseObjectId(courseId, "courseId");
  } else {
    throw new AppError(400, "VALIDATION_ERROR", "courseId or moduleId query parameter is required.");
  }

  const lessons = await Lesson.find(filter).sort({ order: 1, createdAt: 1 }).lean();
  return {
    lessons: lessons.map((l) => formatLessonDoc(l, { includeContent: false })),
  };
}

async function adminCreateLesson({ adminUid, body = {} }) {
  const moduleId = assertCourseObjectId(body.moduleId, "moduleId");
  const mod = await Module.findById(moduleId).lean();
  if (!mod) {
    throw new AppError(404, "MODULE_NOT_FOUND", "Module not found.");
  }

  if (body.courseId && String(body.courseId) !== String(mod.courseId)) {
    throw new AppError(400, "VALIDATION_ERROR", "moduleId does not belong to the provided courseId.");
  }

  const title = String(body.title || "").trim();
  if (title.length < 2 || title.length > 160) {
    throw new AppError(400, "VALIDATION_ERROR", "Lesson title must be between 2 and 160 characters.");
  }

  const content = normalizeContentBlocks(body.content || []);
  let order = Number(body.order);
  if (!Number.isFinite(order) || order < 1) {
    const lastLesson = await Lesson.findOne({ moduleId })
      .sort({ order: -1 })
      .select("order")
      .lean();
    order = (lastLesson?.order || 0) + 1;
  }

  const created = await Lesson.create({
    courseId: mod.courseId,
    moduleId,
    title,
    subtitle: String(body.subtitle || "").trim().slice(0, 240),
    description: String(body.description || "").trim().slice(0, 3000),
    order: Math.round(order),
    estimatedDurationMinutes: Math.min(
      600,
      Math.max(1, Math.round(Number(body.estimatedDurationMinutes || 10) || 10))
    ),
    isPremium: Boolean(body.isPremium),
    isPublished: Boolean(body.isPublished),
    content,
    createdByUid: adminUid || null,
  });

  const counts = await recalculateCourseCounts(mod.courseId);

  return {
    lesson: formatLessonDoc(created, { includeContent: true }),
    counts,
  };
}

async function adminReorderLessons({ moduleId, lessonIds = [] }) {
  const mid = assertCourseObjectId(moduleId, "moduleId");
  if (!Array.isArray(lessonIds) || lessonIds.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "lessonIds must be a non-empty array.");
  }

  const existingLessons = await Lesson.find({ moduleId: mid })
    .sort({ order: 1, createdAt: 1 })
    .lean();
  const existingMap = new Map(existingLessons.map((l) => [String(l._id), l]));

  const seen = new Set();
  const orderedIds = [];
  for (const rawId of lessonIds) {
    const idStr = String(rawId || "");
    if (!existingMap.has(idStr)) {
      throw new AppError(400, "INVALID_ID", `Lesson ${idStr} does not belong to this module.`);
    }
    if (!seen.has(idStr)) {
      seen.add(idStr);
      orderedIds.push(idStr);
    }
  }
  for (const l of existingLessons) {
    const idStr = String(l._id);
    if (!seen.has(idStr)) orderedIds.push(idStr);
  }

  await Lesson.bulkWrite(
    orderedIds.map((idStr, idx) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(idStr), moduleId: mid },
        update: { $set: { order: idx + 1 } },
      },
    }))
  );

  const updated = await Lesson.find({ moduleId: mid }).sort({ order: 1, createdAt: 1 }).lean();
  return {
    lessons: updated.map((l) => formatLessonDoc(l, { includeContent: false })),
  };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const data = await adminListLessons({
      courseId: searchParams.get("courseId") || "",
      moduleId: searchParams.get("moduleId") || "",
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/lessons ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await adminCreateLesson({ adminUid, body });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/admin/lessons ERROR:", error, "Request failed.");
  }
}

export async function PATCH(req) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const body = await readJson(req);
    const data = await adminReorderLessons({
      moduleId: body.moduleId,
      lessonIds: body.lessonIds,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/admin/lessons ERROR:", error, "Request failed.");
  }
}
