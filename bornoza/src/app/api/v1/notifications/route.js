import { AppError } from "@/lib/errors";
import {
  checkAndCreateIrregularStreakNotification,
  serializeNotification,
} from "@/lib/notificationHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import Notification from "@/models/Notification";

export const runtime = "nodejs";

async function listStudentNotifications({
  userDoc,
  limit = 30,
  unreadOnly = false,
  now = new Date(),
} = {}) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  if (!userId) {
    throw new AppError(401, "UNAUTHORIZED", "Authentication required.");
  }

  try {
    await checkAndCreateIrregularStreakNotification(userDoc, now);
  } catch {
    // Non-blocking safeguard
  }

  const safeLimit = Math.max(1, Math.min(60, Number(limit) || 30));
  const filter = { userId };
  if (unreadOnly) filter.isRead = false;

  const [docs, unreadCount] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).limit(safeLimit).lean(),
    Notification.countDocuments({ userId, isRead: false }),
  ]);

  return {
    items: docs.map(serializeNotification),
    unreadCount: Number(unreadCount || 0),
  };
}

async function markAllNotificationsRead({ userDoc }) {
  const userId = String(userDoc?.firebaseUid || "").trim();
  const now = new Date();
  const res = await Notification.updateMany(
    { userId, isRead: false },
    { $set: { isRead: true, readAt: now } }
  );

  return {
    modifiedCount: Number(res.modifiedCount || 0),
    unreadCount: 0,
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      const limit = Number(searchParams.get("limit")) || 30;
      const unreadOnly = searchParams.get("unread") === "1";
      const data = await listStudentNotifications({ userDoc: user, limit, unreadOnly });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/notifications ERROR:", error, "Request failed.");
  }
}

export async function PATCH(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 40 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const data = await markAllNotificationsRead({ userDoc: user });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/notifications ERROR:", error, "Request failed.");
  }
}
