import crypto from "node:crypto";
import { mapCourseSummary } from "@/lib/adminCourses";
import { connectDB } from "@/lib/connectDB";
import { normalizeCoursePayload, slugifyCourseTitle } from "@/lib/courseUtils";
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

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

async function adminListCourses({ search = "" } = {}) {
  const query = {};
  const trimmed = String(search || "").trim();
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), "i");
    query.$or = [{ title: rx }, { subtitle: rx }, { level: rx }];
  }

  const courses = await Course.find(query)
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();

  const courseIds = courses.map((c) => c._id);
  const statsRows = courseIds.length
    ? await CourseLesson.aggregate([
        { $match: { courseId: { $in: courseIds } } },
        {
          $group: {
            _id: "$courseId",
            lessonCount: { $sum: 1 },
            publishedLessonCount: { $sum: { $cond: ["$isPublished", 1, 0] } },
            daysSet: { $addToSet: "$dayNumber" },
            attachmentCount: { $sum: { $size: { $ifNull: ["$attachments", []] } } },
            quizQuestionCount: { $sum: { $size: { $ifNull: ["$quizQuestions", []] } } },
          },
        },
      ])
    : [];

  const statsMap = new Map(
    statsRows.map((r) => [
      String(r._id),
      {
        lessonCount: r.lessonCount,
        publishedLessonCount: r.publishedLessonCount,
        daysCovered: Array.isArray(r.daysSet) ? r.daysSet.length : 0,
        attachmentCount: r.attachmentCount,
        quizQuestionCount: r.quizQuestionCount,
      },
    ])
  );

  return {
    items: courses.map((c) => mapCourseSummary(c, statsMap.get(String(c._id)) || {})),
  };
}

async function adminCreateCourse({ body, adminUid }) {
  const { errors, data } = normalizeCoursePayload(body, { partial: false });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }

  let slug = slugifyCourseTitle(data.title);
  const existing = await Course.findOne({ slug }).select("_id").lean();
  if (existing) {
    slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
  }

  const created = await Course.create({
    ...data,
    slug,
    createdByUid: adminUid || null,
  });

  return { course: mapCourseSummary(created) };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const data = await adminListCourses({
      search: searchParams.get("search") || "",
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/courses ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await adminCreateCourse({ body, adminUid });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/courses ERROR:", error, "Request failed.");
  }
}
