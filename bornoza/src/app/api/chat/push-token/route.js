import { mergeUserFcmTokens, removeUserFcmToken, sanitizeFcmToken } from "@/lib/chatNotifications";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import ChatPresence from "@/models/ChatPresence";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function registerPushToken(userDoc, tokenRaw) {
  const token = sanitizeFcmToken(tokenRaw);
  if (!token) {
    throw new AppError(400, "INVALID_PUSH_TOKEN", "Valid FCM device token is required.");
  }
  const current = await User.findById(userDoc._id).select("fcmTokens").lean();
  const nextTokens = mergeUserFcmTokens(current?.fcmTokens, token);
  await User.updateOne({ _id: userDoc._id }, { $set: { fcmTokens: nextTokens } });
  return { registered: true, tokenCount: nextTokens.length };
}

async function unregisterPushToken(userDoc, tokenRaw) {
  const token = sanitizeFcmToken(tokenRaw);
  const current = await User.findById(userDoc._id).select("fcmTokens").lean();
  const nextTokens = token ? removeUserFcmToken(current?.fcmTokens, token) : current?.fcmTokens || [];
  await Promise.all([
    User.updateOne(
      { _id: userDoc._id },
      {
        $set: {
          fcmTokens: nextTokens,
          lastActiveAt: null,
          randomSearchExpiresAt: null,
        },
      }
    ),
    ChatPresence.deleteMany({ userId: userDoc._id }).catch(() => {}),
  ]);
  return { unregistered: Boolean(token), tokenCount: nextTokens.length };
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const data = await registerPushToken(user, body?.token);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/chat/push-token ERROR:", error, "Request failed.");
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      let token = searchParams.get("token") || "";
      if (!token) {
        try {
          const body = await readJson(request);
          token = body?.token || "";
        } catch {
          // Optional body on DELETE
        }
      }
      const data = await unregisterPushToken(user, token);
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/chat/push-token ERROR:", error, "Request failed.");
  }
}
