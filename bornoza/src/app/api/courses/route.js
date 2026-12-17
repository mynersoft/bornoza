import { formatCourseDoc, parseOptionalIsoDate } from "@/lib/courseHelpers";
import {
  calculateCourseCompletionPercent,
  hasStudentPremiumAccess,
  normalizeCourseLevel,
} from "@/lib/courseUtils";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import Course from "@/models/Course";
import CoursePurchase from "@/models/CoursePurchase";
import Lesson from "@/models/Lesson";
import LessonProgress from "@/models/LessonProgress";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getPurchasedCourseIdSet(firebaseUid) {
  if (!firebaseUid) return new Set();
  const docs = await CoursePurchase.find({
    userId: firebaseUid,
    status: "paid",
  })
    .select("courseId")
    .lean();
  return new Set(docs.map((d) => String(d.courseId)));
}

async function studentListCourses({
  userDoc,
  page = 1,
  limit = 20,
  level = "ALL",
  category = "",
  search = "",
  updatedAfter = null,
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const filter = { isPublished: true };

  if (level && String(level).toUpperCase() !== "ALL") {
    filter.level = normalizeCourseLevel(level);
  }
  if (category && String(category).trim()) {
    filter.category = String(category).trim();
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: q, $options: "i" } },
      { subtitle: { $regex: q, $options: "i" } },
      { description: { $regex: q, $options: "i" } },
      { category: { $regex: q, $options: "i" } },
    ];
  }
  const updatedAfterDate = parseOptionalIsoDate(updatedAfter);
  if (updatedAfterDate) {
    filter.updatedAt = { $gte: updatedAfterDate };
  }

  const [courses, total, categories] = await Promise.all([
    Course.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Course.countDocuments(filter),
    Course.distinct("category", { isPublished: true }),
  ]);

  const courseIds = courses.map((c) => c._id);
  const hasPremiumAccess = hasStudentPremiumAccess(userDoc);
  const purchasedCourseIds = await getPurchasedCourseIdSet(userDoc?.firebaseUid);

  let publishedModules = [];
  let publishedLessons = [];
  let progressDocs = [];

  if (courseIds.length > 0) {
    publishedModules = await Module.find({
      courseId: { $in: courseIds },
      isPublished: true,
    })
      .select("_id courseId")
      .lean();

    const pubModIds = publishedModules.map((m) => m._id);

    const [lessonsRes, progressRes] = await Promise.all([
      pubModIds.length
        ? Lesson.find({
            courseId: { $in: courseIds },
            moduleId: { $in: pubModIds },
            isPublished: true,
          })
            .select("_id courseId moduleId")
            .lean()
        : Promise.resolve([]),
      userDoc?.firebaseUid
        ? LessonProgress.find({
            userId: userDoc.firebaseUid,
            courseId: { $in: courseIds },
          })
            .select("courseId lessonId isCompleted progressPercentage")
            .lean()
        : Promise.resolve([]),
    ]);

    publishedLessons = lessonsRes;
    progressDocs = progressRes;
  }

  const moduleCountMap = new Map();
  for (const m of publishedModules) {
    const cid = String(m.courseId);
    moduleCountMap.set(cid, (moduleCountMap.get(cid) || 0) + 1);
  }

  const publishedLessonIdSetByCourse = new Map();
  for (const l of publishedLessons) {
    const cid = String(l.courseId);
    if (!publishedLessonIdSetByCourse.has(cid)) {
      publishedLessonIdSetByCourse.set(cid, new Set());
    }
    publishedLessonIdSetByCourse.get(cid).add(String(l._id));
  }

  const progressStatsMap = new Map();
  for (const p of progressDocs) {
    const cid = String(p.courseId);
    const validLessonSet = publishedLessonIdSetByCourse.get(cid);
    if (!validLessonSet || !validLessonSet.has(String(p.lessonId))) continue;
    const entry = progressStatsMap.get(cid) || { completed: 0, touched: 0 };
    entry.touched += 1;
    if (p.isCompleted) entry.completed += 1;
    progressStatsMap.set(cid, entry);
  }

  const formattedCourses = courses.map((c) => {
    const cid = String(c._id);
    const pubModules = moduleCountMap.get(cid) || 0;
    const pubLessons = publishedLessonIdSetByCourse.get(cid)?.size || 0;
    const stats = progressStatsMap.get(cid) || { completed: 0, touched: 0 };
    const completionPercentage = calculateCourseCompletionPercent(stats.completed, pubLessons);

    let enrollmentStatus = "not_started";
    if (pubLessons > 0 && stats.completed >= pubLessons) {
      enrollmentStatus = "completed";
    } else if (stats.touched > 0 || stats.completed > 0) {
      enrollmentStatus = "in_progress";
    }

    const isPurchased = purchasedCourseIds.has(cid);
    const hasAccess = !c.isPremium || hasPremiumAccess || isPurchased;

    return formatCourseDoc(c, {
      totalModules: pubModules,
      totalLessons: pubLessons,
      completedLessons: stats.completed,
      completionPercentage,
      enrollmentStatus,
      isPurchased,
      hasAccess,
    });
  });

  return {
    courses: formattedCourses,
    categories: categories.filter(Boolean).sort(),
    hasPremiumAccess,
    serverTimestamp: new Date().toISOString(),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

export async function GET(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(req.url);
    const data = await studentListCourses({
      userDoc: user,
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
      level: searchParams.get("level") || "ALL",
      category: searchParams.get("category") || "",
      search: searchParams.get("search") || "",
      updatedAfter: searchParams.get("updatedAfter") || null,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/courses ERROR:", error, "Request failed.");
  }
}
