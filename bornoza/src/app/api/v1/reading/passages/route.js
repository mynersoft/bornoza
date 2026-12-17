import mongoose from "mongoose";
import { formatPassageSummary } from "@/lib/readingHelpers";
import { READING_CEFR_LEVELS } from "@/lib/readingUtils";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import ReadingCategory from "@/models/ReadingCategory";
import ReadingPassage from "@/models/ReadingPassage";
import UserReadingProgress from "@/models/UserReadingProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function listReadingPassages({
  userId,
  page = 1,
  limit = 15,
  level = "ALL",
  categoryId = "",
  search = "",
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(30, Number(limit) || 15));
  const skip = (safePage - 1) * safeLimit;

  const filter = { isPublished: true };
  const cleanLevel = String(level || "ALL").trim().toUpperCase();
  if (cleanLevel !== "ALL" && READING_CEFR_LEVELS.includes(cleanLevel)) {
    filter.level = cleanLevel;
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(String(categoryId))) {
    filter.categoryId = new mongoose.Types.ObjectId(String(categoryId));
  }
  const cleanSearch = String(search || "").trim();
  if (cleanSearch) {
    const rx = new RegExp(cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.title = rx;
  }

  const [docs, total, categories] = await Promise.all([
    ReadingPassage.aggregate([
      { $match: filter },
      { $sort: { sortOrder: 1, createdAt: -1 } },
      { $skip: skip },
      { $limit: safeLimit },
      {
        $project: {
          title: 1,
          slug: 1,
          level: 1,
          categoryId: 1,
          estimatedMinutes: 1,
          isPublished: 1,
          sentenceCount: { $size: { $ifNull: ["$sentences", []] } },
          vocabCount: { $size: { $ifNull: ["$vocabulary", []] } },
          questionCount: { $size: { $ifNull: ["$questions", []] } },
        },
      },
    ]),
    ReadingPassage.countDocuments(filter),
    ReadingCategory.find().select("_id name").lean(),
  ]);

  const categoryNameMap = new Map(categories.map((c) => [String(c._id), c.name]));
  const ids = docs.map((d) => d._id);
  const progressDocs = ids.length
    ? await UserReadingProgress.find({ userId, passageId: { $in: ids } }).lean()
    : [];
  const progressMap = new Map(progressDocs.map((pr) => [String(pr.passageId), pr]));

  return {
    items: docs.map((p) =>
      formatPassageSummary(p, progressMap.get(String(p._id)) || null, categoryNameMap)
    ),
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

export async function GET(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(req.url);
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 15;
    const level = searchParams.get("level") || "ALL";
    const categoryId = searchParams.get("categoryId") || "";
    const search = searchParams.get("search") || "";

    const data = await listReadingPassages({
      userId: user.firebaseUid,
      page,
      limit,
      level,
      categoryId,
      search,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/passages ERROR:", error, "Request failed.");
  }
}
