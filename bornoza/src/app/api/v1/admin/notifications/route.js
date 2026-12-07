import {
  getAdminV1Notifications,
  postAdminV1Notifications,
} from "../../../../../lib/handlers/notification.handlers.js";

export const runtime = "nodejs";
export const GET = getAdminV1Notifications;
export const POST = postAdminV1Notifications;
