import { normalizeSubscriptionInput, serializeAdminStudentSummary } from "@/lib/adminStudentUtils";
import { assertStudentObjectId } from "@/lib/adminStudents";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminUpdateStudentSubscription({ studentId, body = {} }) {
  const objectId = assertStudentObjectId(studentId);
  const parsed = normalizeSubscriptionInput(body);
  if (!parsed.ok) {
    throw new AppError(400, parsed.code, parsed.message);
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found.");
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    {
      $set: {
        subscriptionStatus: parsed.subscriptionStatus,
        subscriptionPlan: parsed.subscriptionPlan,
        subscriptionExpiresAt: parsed.subscriptionExpiresAt,
      },
    },
    { new: true }
  ).lean();

  return {
    student: serializeAdminStudentSummary(updated),
  };
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const body = await readJson(req);
      const data = await adminUpdateStudentSubscription({
        studentId: resolved?.id,
        body,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/students/[id]/subscription ERROR:", error, "Request failed.");
  }
}
