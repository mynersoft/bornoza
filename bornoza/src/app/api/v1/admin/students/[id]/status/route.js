import { normalizeAccountStatus, serializeAdminStudentSummary } from "@/lib/adminStudentUtils";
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

async function adminUpdateStudentAccountStatus({ studentId, status, adminUid }) {
  const objectId = assertStudentObjectId(studentId);
  const nextStatus = normalizeAccountStatus(status);
  if (!nextStatus) {
    throw new AppError(
      400,
      "INVALID_ACCOUNT_STATUS",
      "Account status must be active, suspended, or deactivated."
    );
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found.");
  }
  if (existing.role === "admin" || (adminUid && existing.firebaseUid === adminUid)) {
    throw new AppError(403, "CANNOT_MODIFY_ADMIN", "Administrator account status cannot be changed here.");
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    { $set: { status: nextStatus } },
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
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const body = await readJson(req);
      const data = await adminUpdateStudentAccountStatus({
        studentId: resolved?.id,
        status: body?.status,
        adminUid,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/students/[id]/status ERROR:", error, "Request failed.");
  }
}
