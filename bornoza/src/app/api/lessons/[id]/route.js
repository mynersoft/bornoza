import { connectDB } from "@/lib/connectDB";
import { adminGetLesson, studentGetLessonDetail } from "@/lib/courseHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  requireRateLimit,
  requireStudent,
  resolveAdminCaller,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function handleStudentLessonGet(_req, context) {
  try {
    const auth = await requireStudent(_req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const data = await studentGetLessonDetail({ lessonId: id, userDoc: user });
    return ok(data);
  } catch (error) {
    return handleRouteError("handleStudentLessonGet /api/lessons/[id] ERROR:", error, "Request failed.");
  }
}

async function handleAdminPreviewLessonGet(req, context) {
  try {
    const limited = requireRateLimit(req, 60);
    if (limited) return limited;
    const { params } = context;
    const caller = await resolveAdminCaller(req);
    if (!caller.authenticated) {
      throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
    }
    if (!caller.isAdmin) {
      throw new AppError(403, "FORBIDDEN", "Admin access is required to preview unpublished lessons.");
    }
    await connectDB();
    const { id } = await params;
    const data = await adminGetLesson(id);
    return ok(data);
  } catch (error) {
    return handleRouteError("handleAdminPreviewLessonGet /api/lessons/[id] ERROR:", error, "Request failed.");
  }
}

export async function GET(req, context) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("preview") === "true") {
    return handleAdminPreviewLessonGet(req, context);
  }
  return handleStudentLessonGet(req, context);
}
