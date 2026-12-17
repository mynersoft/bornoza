import {
  assertCourseObjectId,
  formatProgressDoc,
  getPublishedCourseHierarchy,
} from "@/lib/courseHelpers";
import {
  calculateCourseCompletionPercent,
  hasStudentPremiumAccess,
  isLessonLockedForStudent,
} from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import CoursePurchase from "@/models/CoursePurchase";
import Lesson from "@/models/Lesson";
import LessonProgress from "@/models/LessonProgress";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getLessonProgress({ lessonId, userDoc }) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const lesson = await Lesson.findById(oid).select("_id courseId moduleId isPremium isPublished").lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  const progressDoc = await LessonProgress.findOne({
    userId: userDoc.firebaseUid,
    lessonId: oid,
  }).lean();

  return {
    progress: formatProgressDoc(progressDoc),
  };
}

async function upsertLessonProgress({ lessonId, userDoc, body = {} }) {
  const oid = assertCourseObjectId(lessonId, "lessonId");
  const lesson = await Lesson.findById(oid).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }

  const [course, mod] = await Promise.all([
    Course.findById(lesson.courseId).lean(),
    Module.findById(lesson.moduleId).lean(),
  ]);

  if (!course || !course.isPublished || !mod || !mod.isPublished || !lesson.isPublished) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Published lesson not found.");
  }

  const hasPremiumAccess = hasStudentPremiumAccess(userDoc);
  const isPurchased = userDoc?.firebaseUid
    ? Boolean(await CoursePurchase.exists({ userId: userDoc.firebaseUid, courseId: course._id, status: "paid" }))
    : false;
  if (isLessonLockedForStudent({ course, lesson, hasPremiumAccess, hasPurchasedCourse: isPurchased })) {
    throw new AppError(403, "PREMIUM_REQUIRED", "Purchase this course or upgrade to Premium to record progress for this lesson.");
  }

  const existing = await LessonProgress.findOne({
    userId: userDoc.firebaseUid,
    lessonId: oid,
  }).lean();

  const requestedPercent =
    body.progressPercentage !== undefined
      ? Math.min(100, Math.max(0, Math.round(Number(body.progressPercentage) || 0)))
      : existing?.progressPercentage || 0;

  const markComplete =
    body.isCompleted === true ||
    requestedPercent >= 100 ||
    (body.isCompleted === undefined && Boolean(existing?.isCompleted));

  const nextPercent = markComplete ? 100 : Math.max(existing?.progressPercentage || 0, requestedPercent);
  const now = new Date();
  const completedAt =
    markComplete ? existing?.completedAt || now : body.isCompleted === false ? null : existing?.completedAt || null;

  const finalIsCompleted = body.isCompleted === false ? false : markComplete;
  const finalPercent = body.isCompleted === false ? Math.min(99, requestedPercent) : nextPercent;

  const lastPositionSeconds =
    body.lastPositionSeconds !== undefined
      ? Math.max(0, Math.round(Number(body.lastPositionSeconds) || 0))
      : Number(existing?.lastPositionSeconds || 0);

  const lastContentId =
    body.lastContentId !== undefined
      ? String(body.lastContentId || "").trim().slice(0, 80)
      : String(existing?.lastContentId || "");

  const updatedProgress = await LessonProgress.findOneAndUpdate(
    { userId: userDoc.firebaseUid, lessonId: oid },
    {
      $set: {
        courseId: lesson.courseId,
        moduleId: lesson.moduleId,
        isCompleted: finalIsCompleted,
        progressPercentage: finalPercent,
        lastContentId,
        lastPositionSeconds,
        completedAt,
      },
      $setOnInsert: {
        userId: userDoc.firebaseUid,
        lessonId: oid,
        startedAt: now,
      },
    },
    { upsert: true, new: true }
  ).lean();

  const { orderedLessons } = await getPublishedCourseHierarchy(lesson.courseId);
  const publishedLessonIds = orderedLessons.map((l) => l._id);

  const [completedCount, touchedCount] = publishedLessonIds.length
    ? await Promise.all([
        LessonProgress.countDocuments({
          userId: userDoc.firebaseUid,
          courseId: lesson.courseId,
          lessonId: { $in: publishedLessonIds },
          isCompleted: true,
        }),
        LessonProgress.countDocuments({
          userId: userDoc.firebaseUid,
          courseId: lesson.courseId,
          lessonId: { $in: publishedLessonIds },
        }),
      ])
    : [0, 0];

  const totalLessons = publishedLessonIds.length;
  const completionPercentage = calculateCourseCompletionPercent(completedCount, totalLessons);
  let enrollmentStatus = "not_started";
  if (totalLessons > 0 && completedCount >= totalLessons) {
    enrollmentStatus = "completed";
  } else if (touchedCount > 0 || completedCount > 0) {
    enrollmentStatus = "in_progress";
  }

  return {
    progress: formatProgressDoc(updatedProgress),
    courseProgress: {
      courseId: String(lesson.courseId),
      completedLessons: completedCount,
      totalLessons,
      completionPercentage,
      enrollmentStatus,
    },
  };
}

export async function GET(_req, context) {
  try {
    const auth = await requireStudent(_req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const data = await getLessonProgress({ lessonId: id, userDoc: user });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/lessons/[id]/progress ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 90 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const body = await readJson(req);
    const data = await upsertLessonProgress({
      lessonId: id,
      userDoc: user,
      body,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/lessons/[id]/progress ERROR:", error, "Request failed.");
  }
}
