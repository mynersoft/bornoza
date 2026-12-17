import { connectDB } from "@/lib/connectDB";
import { serializeCourseToCsv } from "@/lib/courseCsvUtils";
import { assertCourseObjectId } from "@/lib/courseHelpers";
import { slugifyCourseText } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import Course from "@/models/Course";
import Lesson from "@/models/Lesson";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminExportCourseCsv(courseId) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const course = await Course.findById(oid).lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const [modules, lessons] = await Promise.all([
    Module.find({ courseId: oid }).sort({ order: 1, createdAt: 1 }).lean(),
    Lesson.find({ courseId: oid }).sort({ order: 1, createdAt: 1 }).lean(),
  ]);

  const csv = serializeCourseToCsv({ course, modules, lessons });
  const slugBase = slugifyCourseText(course.slug || course.title || "course");
  return {
    courseId: String(course._id),
    title: course.title,
    filename: `${slugBase}-course.csv`,
    csv,
  };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminExportCourseCsv(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/courses/[id]/export ERROR:", error, "Request failed.");
  }
}
