import { connectDB } from "@/lib/connectDB";
import { ensureUniqueCourseSlug, formatCourseDoc } from "@/lib/courseHelpers";
import { isValidMediaUrl, normalizeCourseLevel } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListCourses({
  page = 1,
  limit = 20,
  level = "ALL",
  category = "",
  published = "all",
  search = "",
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.min(50, Math.max(1, Number(limit) || 20));
  const filter = {};

  if (level && String(level).toUpperCase() !== "ALL") {
    filter.level = normalizeCourseLevel(level);
  }
  if (category && String(category).trim()) {
    filter.category = String(category).trim();
  }
  if (published === "true" || published === "published") {
    filter.isPublished = true;
  } else if (published === "false" || published === "draft") {
    filter.isPublished = false;
  }
  if (search && String(search).trim()) {
    const q = String(search).trim().replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { title: { $regex: q, $options: "i" } },
      { subtitle: { $regex: q, $options: "i" } },
      { category: { $regex: q, $options: "i" } },
    ];
  }

  const [docs, total, categories] = await Promise.all([
    Course.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip((safePage - 1) * safeLimit)
      .limit(safeLimit)
      .lean(),
    Course.countDocuments(filter),
    Course.distinct("category"),
  ]);

  return {
    courses: docs.map((d) => formatCourseDoc(d)),
    categories: categories.filter(Boolean).sort(),
    pagination: {
      page: safePage,
      limit: safeLimit,
      total,
      totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    },
  };
}

async function adminCreateCourse({ adminUid, body = {} }) {
  const title = String(body.title || "").trim();
  if (title.length < 2 || title.length > 160) {
    throw new AppError(400, "VALIDATION_ERROR", "Course title must be between 2 and 160 characters.");
  }

  const thumbnailUrl = String(body.thumbnailUrl || "").trim();
  if (!isValidMediaUrl(thumbnailUrl, { allowEmpty: true })) {
    throw new AppError(400, "INVALID_MEDIA_URL", "thumbnailUrl must be a valid http/https URL.");
  }

  const isPremium = Boolean(body.isPremium);
  const price = isPremium ? Math.max(0, Number(body.price || 0) || 0) : 0;
  const durationDays = Math.min(365, Math.max(1, Math.round(Number(body.durationDays || 30) || 30)));
  const slug = await ensureUniqueCourseSlug(body.slug || title);

  const created = await Course.create({
    title,
    slug,
    subtitle: String(body.subtitle || "").trim().slice(0, 240),
    description: String(body.description || "").trim().slice(0, 4000),
    thumbnailUrl,
    thumbnailPublicId: String(body.thumbnailPublicId || "").trim().slice(0, 300),
    level: normalizeCourseLevel(body.level, "Beginner"),
    category: String(body.category || "General").trim().slice(0, 80) || "General",
    durationDays,
    isPremium,
    price,
    isPublished: Boolean(body.isPublished),
    totalModules: 0,
    totalLessons: 0,
    createdByUid: adminUid || null,
  });

  return { course: formatCourseDoc(created) };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const data = await adminListCourses({
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
      level: searchParams.get("level") || "ALL",
      category: searchParams.get("category") || "",
      published: searchParams.get("published") || "all",
      search: searchParams.get("search") || "",
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/admin/courses ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await adminCreateCourse({ adminUid, body });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/admin/courses ERROR:", error, "Request failed.");
  }
}
