import {
  assertCallObjectId,
  ensureLinkedChatRoom,
  hydrateRoomMembersMap,
  isRoomMemberOrInvited,
  serializeCallRoom,
} from "@/lib/callHelpers";
import { isOneOnOneCallMode } from "@/lib/callProvider";
import { getRoomMessages, sendChatMessage } from "@/lib/chatHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getCallRoomMessages(userDoc, roomIdRaw, { afterIso, limit = 50 } = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Room chat is only available in Talk rooms.");
  }

  const hasAccess = room.mode === "group_public" || isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this Talk room.");
  }

  const chatRoomId = await ensureLinkedChatRoom(room, userDoc);
  const chatResult = await getRoomMessages(userDoc, chatRoomId, { afterIso, limit });
  const plain = room.toObject();
  const memberUserMap = await hydrateRoomMembersMap([plain]);

  return {
    ...chatResult,
    callRoom: serializeCallRoom(plain, uid, memberUserMap),
  };
}

async function sendCallRoomMessage(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Room chat is only available in Talk rooms.");
  }
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "This Talk room has ended.");
  }

  const hasAccess = room.mode === "group_public" || isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this Talk room.");
  }

  if (!Array.isArray(room.memberIds)) room.memberIds = [];
  if (!room.memberIds.some((id) => String(id) === uid)) {
    if (room.memberIds.length >= (room.maxParticipants || 20)) {
      throw new AppError(409, "ROOM_FULL", "This Talk room has reached its member capacity.");
    }
    room.memberIds.push(userDoc._id);
  }

  const chatRoomId = await ensureLinkedChatRoom(room, userDoc);
  room.updatedAt = new Date();
  await room.save();

  return sendChatMessage(userDoc, chatRoomId, body);
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 180 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const { searchParams } = new URL(request.url);
      const afterIso = searchParams.get("after") || undefined;
      const limit = Number(searchParams.get("limit") || 50) || 50;
      const data = await getCallRoomMessages(user, id, { afterIso, limit });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/calls/rooms/[id]/messages ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 120 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request);
      const data = await sendCallRoomMessage(user, id, body);
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/messages ERROR:", error, "Request failed.");
  }
}
