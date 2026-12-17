import { normalizeUserRole, serializeAdminStudentSummary } from "@/lib/adminStudentUtils";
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

async function adminUpdateStudentRole({ studentId, role, adminUid = "" }) {
  const objectId = assertStudentObjectId(studentId);
  const nextRole = normalizeUserRole(role);
  if (!nextRole) {
    throw new AppError(400, "INVALID_ROLE", "Role must be either student or admin.");
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "User not found.");
  }

  if (adminUid && existing.firebaseUid === adminUid && nextRole !== "admin") {
    throw new AppError(403, "CANNOT_DEMOTE_SELF", "You cannot remove your own admin access.");
  }

  const protectedAdminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (
    nextRole !== "admin" &&
    existing.email &&
    protectedAdminEmails.includes(String(existing.email).toLowerCase())
  ) {
    throw new AppError(
      403,
      "PROTECTED_ADMIN_EMAIL",
      "Root ADMIN_EMAILS accounts cannot be demoted from the dashboard."
    );
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    { $set: { role: nextRole } },
    { new: true }
  ).lean();

  return {
    student: serializeAdminStudentSummary(updated),
  };
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const body = await readJson(req);
      const data = await adminUpdateStudentRole({
        studentId: resolved?.id,
        role: body?.role,
        adminUid,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/students/[id]/role ERROR:", error, "Request failed.");
  }
}
