import { adminGetCourseDetail, assertObjectId, mapLessonDetail } from "@/lib/adminCourses";
import { connectDB } from "@/lib/connectDB";
import { normalizeLessonPayload } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import Course from "@/models/Course";
import CourseLesson from "@/models/CourseLesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminSeedCourseSyllabus({ courseId, adminUid }) {
  assertObjectId(courseId, "courseId");
  const course = await Course.findById(courseId).select("durationDays title").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const totalDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const existingDays = await CourseLesson.distinct("dayNumber", { courseId });
  const existingSet = new Set(existingDays.map(Number));

  const docsToInsert = [];
  for (let day = 1; day <= totalDays; day += 1) {
    if (!existingSet.has(day)) {
      docsToInsert.push({
        courseId,
        dayNumber: day,
        orderInDay: 1,
        title: `Day ${day}: English Practice & Speaking`,
        summary: `Structured lesson outline for Day ${day} of the ${totalDays}-day syllabus.`,
        estimatedMinutes: 20,
        isPublished: false,
        isFreePreview: day === 1,
        createdByUid: adminUid || null,
      });
    }
  }

  if (docsToInsert.length > 0) {
    await CourseLesson.insertMany(docsToInsert);
  }

  const detail = await adminGetCourseDetail({ courseId });
  return {
    ...detail,
    createdCount: docsToInsert.length,
  };
}

async function adminCreateLesson({ courseId, body, adminUid }) {
  assertObjectId(courseId, "courseId");
  const course = await Course.findById(courseId).select("durationDays").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const maxDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const { errors, data } = normalizeLessonPayload(body, { partial: false, maxDays });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }

  const created = await CourseLesson.create({
    ...data,
    courseId,
    createdByUid: adminUid || null,
  });

  return { lesson: mapLessonDetail(created) };
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const body = await req.json().catch(() => ({}));
    if (body?.action === "seed_60_days") {
      const data = await adminSeedCourseSyllabus({ courseId: id, adminUid });
      return ok(data, 201);
    }
    const data = await adminCreateLesson({ courseId: id, body, adminUid });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/courses/[id]/lessons ERROR:", error, "Request failed.");
  }
}
