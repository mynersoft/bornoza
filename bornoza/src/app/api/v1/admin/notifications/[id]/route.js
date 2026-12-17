import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import Notification from "@/models/Notification";

export const runtime = "nodejs";

async function adminDeleteNotification(notificationId) {
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }
  const deleted = await Notification.findByIdAndDelete(
    new mongoose.Types.ObjectId(String(notificationId))
  ).lean();
  if (!deleted) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }
  return { deleted: true };
}

export async function DELETE(_request, context) {
  try {
    const auth = await requireAdmin(_request, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const data = await adminDeleteNotification(resolved?.id);
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/notifications/[id] ERROR:", error, "Request failed.");
  }
}
