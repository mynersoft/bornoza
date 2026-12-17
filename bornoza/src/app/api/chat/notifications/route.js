import { serializeMessage } from "@/lib/chatHelpers";
import { buildChatPushDataPayload } from "@/lib/chatNotifications";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import ChatMessage from "@/models/ChatMessage";
import ChatRoom from "@/models/ChatRoom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getRecentIncomingMessages(userDoc, { afterIso, limit = 25 } = {}) {
  const rooms = await ChatRoom.find({ memberIds: userDoc._id })
    .select("_id name roomType avatarEmoji")
    .lean();

  const serverTime = new Date().toISOString();
  if (!rooms.length) {
    return { serverTime, notifications: [] };
  }

  const roomMap = new Map(rooms.map((r) => [String(r._id), r]));
  const roomIds = rooms.map((r) => r._id);

  let afterDate = new Date(Date.now() - 10 * 60_000);
  if (afterIso) {
    const parsed = new Date(afterIso);
    if (!Number.isNaN(parsed.getTime())) {
      afterDate = parsed;
    }
  }

  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 25));
  const messages = await ChatMessage.find({
    roomId: { $in: roomIds },
    senderId: { $ne: userDoc._id },
    createdAt: { $gt: afterDate },
  })
    .select("roomId senderId senderName senderBadge text replyTo createdAt")
    .sort({ createdAt: 1 })
    .limit(safeLimit)
    .lean();

  const uid = String(userDoc._id);
  const notifications = messages
    .map((m) => {
      const room = roomMap.get(String(m.roomId));
      if (!room) return null;
      const serialized = serializeMessage(m, uid);
      return buildChatPushDataPayload({
        message: serialized,
        room,
        senderName: serialized.senderName,
      });
    })
    .filter(Boolean);

  return { serverTime, notifications };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 120 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      const afterIso = searchParams.get("after") || undefined;
      const limit = Number(searchParams.get("limit") || 25);
      const data = await getRecentIncomingMessages(user, { afterIso, limit });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/chat/notifications ERROR:", error, "Request failed.");
  }
}
