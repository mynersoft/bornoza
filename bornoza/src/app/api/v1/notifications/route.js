import {
  getStudentNotifications,
  patchStudentNotificationsReadAll,
} from "../../../../lib/handlers/notification.handlers.js";

export const runtime = "nodejs";
export const GET = getStudentNotifications;
export const PATCH = patchStudentNotificationsReadAll;
