import { connectDB } from "@/lib/connectDB";
import {
  checkAndCreateIrregularStreakNotification,
  createNotification,
  getUnreadNotificationCount,
} from "@/lib/notificationHelpers";
import {
  handleRouteError,
  ok,
  readJson,
  requireRateLimit,
  toPublicUser,
  upsertUserFromToken,
  verifyRequestToken,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request) {
  try {
    const limited = requireRateLimit(request, 30);
    if (limited) return limited;
    const [decoded, body] = await Promise.all([
      verifyRequestToken(request),
      readJson(request),
      connectDB(),
    ]);
    const name = typeof body?.name === "string" ? body.name.trim().slice(0, 80) : undefined;
    const updateName = Boolean(body?.updateName && name);
    const { user, isNewUser } = await upsertUserFromToken(decoded, { name, updateName });
    let unreadNotificationsCount = 0;
    try {
      if (isNewUser) {
        await createNotification({
          userId: user.firebaseUid,
          type: "announcement",
          title: "Welcome to Bornoza!",
          message: "Start your 60-day English mastery journey with daily words, spoken patterns, and reading practice.",
          actionRoute: "/vocabulary",
          actionLabel: "Start Learning",
          source: "system",
          campaignKey: `welcome:${user.firebaseUid}`,
        });
      } else {
        await checkAndCreateIrregularStreakNotification(user);
      }
      unreadNotificationsCount = await getUnreadNotificationCount(user.firebaseUid);
    } catch {
      unreadNotificationsCount = 0;
    }
    return ok(
      { user: { ...toPublicUser(user), unreadNotificationsCount }, isNewUser },
      isNewUser ? 201 : 200
    );
  } catch (error) {
    return handleRouteError("POST /api/v1/auth/sync ERROR:", error, "Request failed.");
  }
}
