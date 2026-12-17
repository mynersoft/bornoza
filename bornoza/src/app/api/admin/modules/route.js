import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { assertCourseObjectId, formatModuleDoc, recalculateCourseCounts } from "@/lib/courseHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListModules(courseId) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const exists = await Course.exists({ _id: oid });
  if (!exists) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }
  const modules = await Module.find({ courseId: oid }).sort({ order: 1, createdAt: 1 }).lean();
  return { modules: modules.map((m) => formatModuleDoc(m)) };
}

async function adminCreateModule({ courseId, body = {} }) {
  const targetCourseId = assertCourseObjectId(courseId || body.courseId, "courseId");
  const courseExists = await Course.exists({ _id: targetCourseId });
  if (!courseExists) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const title = String(body.title || "").trim();
  if (title.length < 2 || title.length > 160) {
    throw new AppError(400, "VALIDATION_ERROR", "Module title must be between 2 and 160 characters.");
  }

  let order = Number(body.order);
  if (!Number.isFinite(order) || order < 1) {
    const lastModule = await Module.findOne({ courseId: targetCourseId })
      .sort({ order: -1 })
      .select("order")
      .lean();
    order = (lastModule?.order || 0) + 1;
  }

  const created = await Module.create({
    courseId: targetCourseId,
    title,
    description: String(body.description || "").trim().slice(0, 1500),
    order: Math.round(order),
    isPublished: Boolean(body.isPublished),
  });

  const counts = await recalculateCourseCounts(targetCourseId);

  return {
    module: formatModuleDoc(created),
    counts,
  };
}

async function adminReorderModules({ courseId, moduleIds = [] }) {
  const cid = assertCourseObjectId(courseId, "courseId");
  if (!Array.isArray(moduleIds) || moduleIds.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "moduleIds must be a non-empty array.");
  }

  const existingModules = await Module.find({ courseId: cid }).sort({ order: 1, createdAt: 1 }).lean();
  const existingMap = new Map(existingModules.map((m) => [String(m._id), m]));

  const seen = new Set();
  const orderedIds = [];
  for (const rawId of moduleIds) {
    const idStr = String(rawId || "");
    if (!existingMap.has(idStr)) {
      throw new AppError(400, "INVALID_ID", `Module ${idStr} does not belong to this course.`);
    }
    if (!seen.has(idStr)) {
      seen.add(idStr);
      orderedIds.push(idStr);
    }
  }
  for (const m of existingModules) {
    const idStr = String(m._id);
    if (!seen.has(idStr)) orderedIds.push(idStr);
  }

  await Module.bulkWrite(
    orderedIds.map((idStr, idx) => ({
      updateOne: {
        filter: { _id: new mongoose.Types.ObjectId(idStr), courseId: cid },
        update: { $set: { order: idx + 1 } },
      },
    }))
  );

  const updated = await Module.find({ courseId: cid }).sort({ order: 1, createdAt: 1 }).lean();
  return { modules: updated.map((m) => formatModuleDoc(m)) };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const data = await adminListModules(searchParams.get("courseId") || "");
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/modules ERROR:", error, "Request failed.");
  }
}

export async function POST(req) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const body = await readJson(req);
    const data = await adminCreateModule({ courseId: body.courseId, body });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/admin/modules ERROR:", error, "Request failed.");
  }
}

export async function PATCH(req) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const body = await readJson(req);
    const data = await adminReorderModules({
      courseId: body.courseId,
      moduleIds: body.moduleIds,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/admin/modules ERROR:", error, "Request failed.");
  }
}
