import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { adminSavePassage, formatPassageSummary } from "@/lib/readingHelpers";
import { READING_CEFR_LEVELS } from "@/lib/readingUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import ReadingCategory from "@/models/ReadingCategory";
import ReadingPassage from "@/models/ReadingPassage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListPassages({
  page = 1,
  limit = 20,
  level = "ALL",
  categoryId = "",
  published = "all",
  search = "",
}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const filter = {};
  const cleanLevel = String(level || "ALL").trim().toUpperCase();
  if (cleanLevel !== "ALL" && READING_CEFR_LEVELS.includes(cleanLevel)) {
    filter.level = cleanLevel;
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(String(categoryId))) {
    filter.categoryId = new mongoose.Types.ObjectId(String(categoryId));
  }
  if (published === "published") filter.isPublished = true;
  if (published === "draft") filter.isPublished = false;

  const cleanSearch = String(search || "").trim();
  if (cleanSearch) {
    const rx = new RegExp(cleanSearch.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.title = rx;
  }

  const [docs, total, categories] = await Promise.all([
    ReadingPassage.aggregate([
      { $match: filter },
      { $sort: { updatedAt: -1, sortOrder: 1 } },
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

  return {
    items: docs.map((p) => formatPassageSummary(p, null, categoryNameMap)),
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
  };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const data = await adminListPassages({
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 20,
      level: searchParams.get("level") || "ALL",
      categoryId: searchParams.get("categoryId") || "",
      published: searchParams.get("published") || "all",
      search: searchParams.get("search") || "",
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/reading/passages ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await adminSavePassage({ id: null, adminUid, body });
    return ok(data, 201);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/reading/passages ERROR:", error, "Request failed.");
  }
}
