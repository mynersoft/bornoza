import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { adminSaveReadingCategory, assertReadingObjectId } from "@/lib/readingHelpers";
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

async function adminDeleteReadingCategory(id) {
  const objId = assertReadingObjectId(id, "categoryId");
  const count = await ReadingPassage.countDocuments({ categoryId: objId });
  if (count > 0) {
    throw new AppError(
      400,
      "CATEGORY_IN_USE",
      `Cannot delete category while ${count} passage(s) use it.`
    );
  }
  const res = await ReadingCategory.deleteOne({ _id: objId });
  if (res.deletedCount === 0) {
    throw new AppError(404, "CATEGORY_NOT_FOUND", "Reading category not found.");
  }
  return { deleted: true };
}

export async function PUT(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const body = await readJson(req);
    const category = await adminSaveReadingCategory({ id, body });
    return ok({ category });
  } catch (error) {
    return handleRouteError("PUT /api/v1/admin/reading/categories/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeleteReadingCategory(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/reading/categories/[id] ERROR:", error, "Request failed.");
  }
}
