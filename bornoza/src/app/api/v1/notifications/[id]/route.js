import mongoose from "mongoose";
import { AppError } from "@/lib/errors";
import { getUnreadNotificationCount, serializeNotification } from "@/lib/notificationHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import Notification from "@/models/Notification";

export const runtime = "nodejs";

async function markNotificationRead({ userDoc, notificationId }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }

  const updated = await Notification.findOneAndUpdate(
    { _id: new mongoose.Types.ObjectId(String(notificationId)), userId },
    { $set: { isRead: true, readAt: new Date() } },
    { new: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }

  const unreadCount = await getUnreadNotificationCount(userId);
  return {
    notification: serializeNotification(updated),
    unreadCount,
  };
}

async function deleteStudentNotification({ userDoc, notificationId }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!notificationId || !mongoose.Types.ObjectId.isValid(String(notificationId))) {
    throw new AppError(400, "INVALID_NOTIFICATION_ID", "Invalid notification ID.");
  }

  const deleted = await Notification.findOneAndDelete({
    _id: new mongoose.Types.ObjectId(String(notificationId)),
    userId,
  }).lean();

  if (!deleted) {
    throw new AppError(404, "NOTIFICATION_NOT_FOUND", "Notification not found.");
  }

  const unreadCount = await getUnreadNotificationCount(userId);
  return { deleted: true, unreadCount };
}

export async function PATCH(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const resolved = await params;
      const data = await markNotificationRead({
        userDoc: user,
        notificationId: resolved?.id,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/notifications/[id] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const resolved = await params;
      const data = await deleteStudentNotification({
        userDoc: user,
        notificationId: resolved?.id,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/v1/notifications/[id] ERROR:", error, "Request failed.");
  }
}
