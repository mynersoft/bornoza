import { connectDB } from "@/lib/connectDB";
import {
  assertCourseObjectId,
  cleanupUnreferencedLessonMedia,
  formatModuleDoc,
  recalculateCourseCounts,
} from "@/lib/courseHelpers";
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

async function adminUpdateModule({ moduleId, body = {} }) {
  const oid = assertCourseObjectId(moduleId, "moduleId");
  const mod = await Module.findById(oid);
  if (!mod) {
    throw new AppError(404, "MODULE_NOT_FOUND", "Module not found.");
  }

  if (body.title !== undefined) {
    const title = String(body.title || "").trim();
    if (title.length < 2 || title.length > 160) {
      throw new AppError(400, "VALIDATION_ERROR", "Module title must be between 2 and 160 characters.");
    }
    mod.title = title;
  }
  if (body.description !== undefined) {
    mod.description = String(body.description || "").trim().slice(0, 1500);
  }
  if (body.order !== undefined && Number.isFinite(Number(body.order))) {
    mod.order = Math.max(0, Math.round(Number(body.order)));
  }
  if (body.isPublished !== undefined) {
    mod.isPublished = Boolean(body.isPublished);
  }

  await mod.save();
  return { module: formatModuleDoc(mod) };
}

async function adminDeleteModule(moduleId) {
  const oid = assertCourseObjectId(moduleId, "moduleId");
  const mod = await Module.findById(oid).lean();
  if (!mod) {
    throw new AppError(404, "MODULE_NOT_FOUND", "Module not found.");
  }

  const lessons = await Lesson.find({ moduleId: oid }).select("_id content").lean();
  const lessonIds = lessons.map((l) => l._id);

  await Promise.all([
    lessonIds.length ? LessonProgress.deleteMany({ lessonId: { $in: lessonIds } }) : Promise.resolve(),
    Lesson.deleteMany({ moduleId: oid }),
    Module.deleteOne({ _id: oid }),
  ]);

  const remainingModules = await Module.find({ courseId: mod.courseId })
    .sort({ order: 1, createdAt: 1 })
    .select("_id")
    .lean();

  if (remainingModules.length) {
    await Module.bulkWrite(
      remainingModules.map((m, index) => ({
        updateOne: {
          filter: { _id: m._id },
          update: { $set: { order: index + 1 } },
        },
      }))
    );
  }

  const [counts] = await Promise.all([
    recalculateCourseCounts(mod.courseId),
    cleanupUnreferencedLessonMedia(lessons, lessonIds),
  ]);

  return { deleted: true, moduleId: String(oid), counts };
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const body = await readJson(req);
    const data = await adminUpdateModule({ moduleId: id, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/admin/modules/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeleteModule(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/admin/modules/[id] ERROR:", error, "Request failed.");
  }
}
