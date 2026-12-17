import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  adminSavePassage,
  assertReadingObjectId,
  getReadingPassageDetail,
} from "@/lib/readingHelpers";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import ReadingAttempt from "@/models/ReadingAttempt";
import ReadingPassage from "@/models/ReadingPassage";
import UserReadingProgress from "@/models/UserReadingProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminDeletePassage(id) {
  const objId = assertReadingObjectId(id, "passageId");
  const res = await ReadingPassage.deleteOne({ _id: objId });
  if (res.deletedCount === 0) {
    throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }
  await Promise.all([
    UserReadingProgress.deleteMany({ passageId: objId }),
    ReadingAttempt.deleteMany({ passageId: objId }),
  ]);
  return { deleted: true };
}

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await getReadingPassageDetail({
      userId: adminUid || "admin",
      passageId: id,
      includeUnpublished: true,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/reading/passages/[id] ERROR:", error, "Request failed.");
  }
}

export async function PUT(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const body = await readJson(req);
    const data = await adminSavePassage({ id, adminUid, body });
    return ok(data);
  } catch (error) {
    return handleRouteError("PUT /api/v1/admin/reading/passages/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
    const { id } = await params;
    const data = await adminDeletePassage(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/reading/passages/[id] ERROR:", error, "Request failed.");
  }
}
