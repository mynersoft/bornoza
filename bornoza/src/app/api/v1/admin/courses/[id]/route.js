import { adminGetCourseDetail, assertObjectId } from "@/lib/adminCourses";
import { connectDB } from "@/lib/connectDB";
import { normalizeCoursePayload } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import CourseLesson from "@/models/CourseLesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminUpdateCourse({ courseId, body }) {
  assertObjectId(courseId, "courseId");
  const { errors, data } = normalizeCoursePayload(body, { partial: true });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }
  if (!Object.keys(data).length) {
    throw new AppError(400, "EMPTY_UPDATE", "No valid course fields provided.");
  }

  const updated = await Course.findByIdAndUpdate(
    courseId,
    { $set: data },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  return adminGetCourseDetail({ courseId });
}

async function adminDeleteCourse({ courseId }) {
  assertObjectId(courseId, "courseId");
  const deleted = await Course.findByIdAndDelete(courseId).lean();
  if (!deleted) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }
  await CourseLesson.deleteMany({ courseId });
  return { deletedId: String(courseId) };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminGetCourseDetail({ courseId: id });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/courses/[id] ERROR:", error, "Request failed.");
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
    return handleRouteError("PATCH /api/v1/admin/courses/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeleteCourse({ courseId: id });
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/courses/[id] ERROR:", error, "Request failed.");
  }
}
