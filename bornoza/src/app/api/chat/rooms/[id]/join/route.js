import { assertChatObjectId } from "@/lib/chatHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import ChatRoom from "@/models/ChatRoom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function toggleRoomMembership(userDoc, roomIdRaw, action = "join") {
  const roomId = assertChatObjectId(roomIdRaw, "roomId");
  const room = await ChatRoom.findById(roomId).lean();
  if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Chat room not found.");
  if (room.roomType === "direct") {
    const isMember = (room.memberIds || []).some((id) => String(id) === String(userDoc._id));
    if (!isMember) throw new AppError(403, "FORBIDDEN", "Not a participant in this direct chat.");
    return { joined: true, memberCount: room.memberIds.length };
  }

  if (action === "leave") {
    const updated = await ChatRoom.findByIdAndUpdate(
      roomId,
      { $pull: { memberIds: userDoc._id } },
      { new: true }
    ).lean();
    return { joined: false, memberCount: updated?.memberIds?.length || 0 };
  }

  const already = (room.memberIds || []).some((id) => String(id) === String(userDoc._id));
  if (!already && (room.memberIds?.length || 0) >= (room.maxMembers || 50)) {
    throw new AppError(400, "ROOM_FULL", "This chat room is already full.");
  }

  const updated = await ChatRoom.findByIdAndUpdate(
    roomId,
    { $addToSet: { memberIds: userDoc._id } },
    { new: true }
  ).lean();
  return { joined: true, memberCount: updated?.memberIds?.length || 0 };
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request);
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const body = await readJson(request).catch(() => ({}));
    const action = body?.action === "leave" ? "leave" : "join";
    const result = await toggleRoomMembership(user, id, action);
    return ok(result);
  } catch (error) {
    return handleRouteError("POST /api/chat/rooms/[id]/join ERROR:", error, "Request failed.");
  }
}
