import { withAdmin } from "../adminGuard.js";
import { ok } from "../response.js";
import { withAuth } from "../../middleware/auth.js";
import { readJson } from "../../validators/auth.validator.js";
import {
  adminDeleteNotification,
  adminGetNotificationsOverview,
  adminSendNotifications,
  deleteStudentNotification,
  listStudentNotifications,
  markAllNotificationsRead,
  markNotificationRead,
} from "../../modules/notifications/notification.service.js";

export const getStudentNotifications = withAuth(
  async (request, { user }) => {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit")) || 30;
    const unreadOnly = searchParams.get("unread") === "1";
    const data = await listStudentNotifications({ userDoc: user, limit, unreadOnly });
    return ok(data);
  },
  { limit: 60 }
);

export const patchStudentNotificationsReadAll = withAuth(
  async (_request, { user }) => {
    const data = await markAllNotificationsRead({ userDoc: user });
    return ok(data);
  },
  { limit: 40 }
);

export const patchStudentNotificationById = withAuth(
  async (_request, { params, user }) => {
    const resolved = await params;
    const data = await markNotificationRead({
      userDoc: user,
      notificationId: resolved?.id,
    });
    return ok(data);
  },
  { limit: 60 }
);

export const deleteStudentNotificationById = withAuth(
  async (_request, { params, user }) => {
    const resolved = await params;
    const data = await deleteStudentNotification({
      userDoc: user,
      notificationId: resolved?.id,
    });
    return ok(data);
  },
  { limit: 40 }
);

export const getAdminV1Notifications = withAdmin(
  async (request) => {
    const { searchParams } = new URL(request.url);
    const data = await adminGetNotificationsOverview({
      page: Number(searchParams.get("page")) || 1,
      limit: Number(searchParams.get("limit")) || 25,
      type: searchParams.get("type") || "all",
      search: searchParams.get("search") || "",
      inactiveDays: Number(searchParams.get("inactiveDays")) || 2,
    });
    return ok(data);
  },
  { limit: 60 }
);

export const postAdminV1Notifications = withAdmin(
  async (request, { adminUid }) => {
    const body = await readJson(request);
    const data = await adminSendNotifications({
      adminUid: adminUid || "",
      body,
    });
    return ok(data, 201);
  },
  { limit: 30 }
);

export const deleteAdminV1NotificationById = withAdmin(
  async (_request, { params }) => {
    const resolved = await params;
    const data = await adminDeleteNotification(resolved?.id);
    return ok(data);
  },
  { limit: 30 }
);
