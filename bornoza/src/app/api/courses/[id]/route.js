import {
  assertCourseObjectId,
  formatCourseDoc,
  formatLessonDoc,
  formatModuleDoc,
  getPublishedCourseHierarchy,
  parseOptionalIsoDate,
} from "@/lib/courseHelpers";
import {
  calculateCourseCompletionPercent,
  hasStudentPremiumAccess,
  isLessonLockedForStudent,
} from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import Course from "@/models/Course";
import CoursePurchase from "@/models/CoursePurchase";
import LessonProgress from "@/models/LessonProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function studentGetCourseDetail({
  courseId,
  userDoc,
  includeContent = false,
  updatedAfter = null,
}) {
  const oid = assertCourseObjectId(courseId, "courseId");
  const course = await Course.findOne({ _id: oid, isPublished: true }).lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Published course not found.");
  }

  const updatedAfterDate = parseOptionalIsoDate(updatedAfter);
  const { publishedModules, orderedLessons, lessonsByMod } = await getPublishedCourseHierarchy(oid);

  const [progressDocs, purchasedDoc] = userDoc?.firebaseUid
    ? await Promise.all([
        LessonProgress.find({ userId: userDoc.firebaseUid, courseId: oid }).lean(),
        CoursePurchase.exists({ userId: userDoc.firebaseUid, courseId: oid, status: "paid" }),
      ])
    : [[], null];
  const progressMap = new Map(progressDocs.map((p) => [String(p.lessonId), p]));
  const hasPremiumAccess = hasStudentPremiumAccess(userDoc);
  const isPurchased = Boolean(purchasedDoc);
  const hasCourseAccess = !course.isPremium || hasPremiumAccess || isPurchased;

  let completedLessons = 0;
  let touchedLessons = 0;
  let continueLessonId = null;
  let firstAccessibleLessonId = null;

  const formattedModules = publishedModules.map((mod) => {
    const modLessons = lessonsByMod.get(String(mod._id)) || [];
    const formattedLessons = modLessons
      .filter((l) => !updatedAfterDate || new Date(l.updatedAt) >= updatedAfterDate)
      .map((lesson) => {
        const lid = String(lesson._id);
        const prog = progressMap.get(lid) || null;
        const locked = isLessonLockedForStudent({
          course,
          lesson,
          hasPremiumAccess,
          hasPurchasedCourse: isPurchased,
        });
        if (prog) {
          touchedLessons += 1;
          if (prog.isCompleted) completedLessons += 1;
        }
        if (!locked) {
          if (!firstAccessibleLessonId) firstAccessibleLessonId = lid;
          if (!continueLessonId && !prog?.isCompleted) continueLessonId = lid;
        }
        return formatLessonDoc(lesson, {
          includeContent: Boolean(includeContent) && !locked,
          progressDoc: prog,
          isLocked: locked,
        });
      });

    return formatModuleDoc(mod, {
      lessonCount: modLessons.length,
      lessons: formattedLessons,
    });
  });

  // Ensure stats remain accurate even when updatedAfter filtered lessons
  if (updatedAfterDate) {
    completedLessons = 0;
    touchedLessons = 0;
    for (const lesson of orderedLessons) {
      const prog = progressMap.get(String(lesson._id));
      if (prog) {
        touchedLessons += 1;
        if (prog.isCompleted) completedLessons += 1;
      }
    }
  }

  const totalLessons = orderedLessons.length;
  const completionPercentage = calculateCourseCompletionPercent(completedLessons, totalLessons);
  let enrollmentStatus = "not_started";
  if (totalLessons > 0 && completedLessons >= totalLessons) {
    enrollmentStatus = "completed";
  } else if (touchedLessons > 0 || completedLessons > 0) {
    enrollmentStatus = "in_progress";
  }

  return {
    course: formatCourseDoc(course, {
      totalModules: publishedModules.length,
      totalLessons,
      completedLessons,
      completionPercentage,
      enrollmentStatus,
      continueLessonId: continueLessonId || firstAccessibleLessonId,
      isPurchased,
      hasAccess: hasCourseAccess,
    }),
    modules: formattedModules,
    hasPremiumAccess,
    isPurchased,
    serverTimestamp: new Date().toISOString(),
  };
}

export async function GET(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const includeContent = searchParams.get("includeContent") === "true";
    const updatedAfter = searchParams.get("updatedAfter") || null;

    const data = await studentGetCourseDetail({
      courseId: id,
      userDoc: user,
      includeContent,
      updatedAfter,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/courses/[id] ERROR:", error, "Request failed.");
  }
}
