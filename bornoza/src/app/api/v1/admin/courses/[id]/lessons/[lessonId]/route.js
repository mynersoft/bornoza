import { assertObjectId, mapLessonDetail } from "@/lib/adminCourses";
import { connectDB } from "@/lib/connectDB";
import { normalizeLessonPayload } from "@/lib/courseUtils";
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

async function adminGetLessonDetail({ courseId, lessonId }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const lesson = await CourseLesson.findOne({ _id: lessonId, courseId }).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { lesson: mapLessonDetail(lesson) };
}

async function adminUpdateLesson({ courseId, lessonId, body }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const course = await Course.findById(courseId).select("durationDays").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const maxDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const { errors, data } = normalizeLessonPayload(body, { partial: true, maxDays });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }
  if (!Object.keys(data).length) {
    throw new AppError(400, "EMPTY_UPDATE", "No valid lesson fields provided.");
  }

  const updated = await CourseLesson.findOneAndUpdate(
    { _id: lessonId, courseId },
    { $set: data },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { lesson: mapLessonDetail(updated) };
}

async function adminDeleteLesson({ courseId, lessonId }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const deleted = await CourseLesson.findOneAndDelete({ _id: lessonId, courseId }).lean();
  if (!deleted) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { deletedId: String(lessonId) };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id, lessonId } = await params;
    const data = await adminGetLessonDetail({ courseId: id, lessonId });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/courses/[id]/lessons/[lessonId] ERROR:", error, "Request failed.");
  }
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id, lessonId } = await params;
    const body = await readJson(req);
    const data = await adminUpdateLesson({ courseId: id, lessonId, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/courses/[id]/lessons/[lessonId] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id, lessonId } = await params;
    const data = await adminDeleteLesson({ courseId: id, lessonId });
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/courses/[id]/lessons/[lessonId] ERROR:", error, "Request failed.");
  }
}
