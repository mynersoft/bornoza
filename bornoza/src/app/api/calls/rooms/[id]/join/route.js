import {
  assertCallObjectId,
  cleanupStaleCalls,
  isRoomMemberOrInvited,
  joinRoomDocument,
} from "@/lib/callHelpers";
import { isOneOnOneCallMode, normalizeRoomCode } from "@/lib/callProvider";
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

async function joinCallRoom(userDoc, roomIdRaw, body = {}) {
  await cleanupStaleCalls();
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "This call has already ended.");
  }

  if (isOneOnOneCallMode(room.mode)) {
    const allowed =
      String(room.hostUserId) === uid ||
      (room.targetUserId && String(room.targetUserId) === uid);
    if (!allowed) {
      throw new AppError(403, "FORBIDDEN", "You are not a participant in this 1-on-1 call.");
    }
  } else if (room.mode === "group_private") {
    const providedCode = normalizeRoomCode(body?.roomCode);
    const matchesCode = Boolean(providedCode && room.roomCode && providedCode === room.roomCode);
    const alreadyAuthorized = isRoomMemberOrInvited(room, uid);
    if (!alreadyAuthorized && !matchesCode) {
      throw new AppError(403, "INVALID_ROOM_CODE", "Valid private room code required to join.");
    }
  }

  return joinRoomDocument(userDoc, room, {
    audioMuted: Boolean(body?.audioMuted),
    videoEnabled: body?.videoEnabled !== false,
  });
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request).catch(() => ({}));
      const data = await joinCallRoom(user, id, body);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/join ERROR:", error, "Request failed.");
  }
}
