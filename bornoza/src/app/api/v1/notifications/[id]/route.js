import {
  deleteStudentNotificationById,
  patchStudentNotificationById,
} from "../../../../../lib/handlers/notification.handlers.js";

export const runtime = "nodejs";
export const PATCH = patchStudentNotificationById;
export const DELETE = deleteStudentNotificationById;
