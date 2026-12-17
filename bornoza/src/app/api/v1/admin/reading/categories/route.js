import { connectDB } from "@/lib/connectDB";
import { adminSaveReadingCategory } from "@/lib/readingHelpers";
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

async function adminListReadingCategories() {
  const cats = await ReadingCategory.find().sort({ sortOrder: 1, name: 1 }).lean();
  const counts = await ReadingPassage.aggregate([
    { $group: { _id: "$categoryId", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  return cats.map((c) => ({
    id: String(c._id),
    name: c.name,
    slug: c.slug,
    description: c.description || "",
    icon: c.icon || "menu_book",
    sortOrder: c.sortOrder || 0,
    isActive: Boolean(c.isActive),
    passageCount: countMap.get(String(c._id)) || 0,
  }));
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const categories = await adminListReadingCategories();
    return ok({ categories });
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/reading/categories ERROR:", error, "Request failed.");
  }
}

export async function POST(req) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const body = await readJson(req);
    const category = await adminSaveReadingCategory({ id: null, body });
    return ok({ category }, 201);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/reading/categories ERROR:", error, "Request failed.");
  }
}
