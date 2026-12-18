import {
  assertCallObjectId,
  dispatchCallEndedPush,
  hydrateRoomMembersMap,
  isRoomMemberOrInvited,
  recordRoomConnectedTime,
  serializeCallRoom,
} from "@/lib/callHelpers";
import { isOneOnOneCallMode } from "@/lib/callProvider";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";
import CallSignal from "@/models/CallSignal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function leaveCallRoom(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) return { left: true };

  if (!isRoomMemberOrInvited(room, uid) && room.mode !== "group_public") {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this call room.");
  }

  const now = new Date();
  const recorded = recordRoomConnectedTime(room, userDoc._id, body?.connectedSeconds, {
    now,
    allowEndedGraceMs: 120_000,
  });

  if (["ended", "declined", "missed"].includes(room.status)) {
    if (recorded.updated) {
      await room.save();
    }
    const plain = room.toObject();
    const memberUserMap = isOneOnOneCallMode(plain.mode)
      ? new Map()
      : await hydrateRoomMembersMap([plain]);
    return {
      left: true,
      room: serializeCallRoom(plain, uid, memberUserMap),
    };
  }

  const remaining = (room.participants || []).filter((p) => String(p.userId) !== uid);
  const wasRinging = room.status === "ringing";
  const oneOnOnePeerId = isOneOnOneCallMode(room.mode)
    ? String(room.hostUserId) === uid
      ? room.targetUserId
      : room.hostUserId
    : null;

  const signalTargetMap = new Map();
  for (const p of remaining) {
    if (p?.userId && String(p.userId) !== uid) {
      signalTargetMap.set(String(p.userId), p.userId);
    }
  }
  if (oneOnOnePeerId && String(oneOnOnePeerId) !== uid) {
    signalTargetMap.set(String(oneOnOnePeerId), oneOnOnePeerId);
  }
  const signalTargets = Array.from(signalTargetMap.values());

  if (signalTargets.length > 0) {
    await CallSignal.insertMany(
      signalTargets.map((targetId) => ({
        roomId: room._id,
        fromUserId: userDoc._id,
        toUserId: targetId,
        type: "bye",
        payload: JSON.stringify({ userId: uid, reason: wasRinging ? "cancelled" : "ended" }),
      }))
    ).catch(() => {});
  }

  room.participants = remaining;
  const endRoomRequested = Boolean(body?.endRoom) && String(room.hostUserId) === uid;
  const shouldEndRoom = isOneOnOneCallMode(room.mode) || endRoomRequested;
  const endedReason = endRoomRequested
    ? "host_ended"
    : wasRinging
      ? "cancelled"
      : "completed";

  if (shouldEndRoom) {
    room.status = "ended";
    room.endedReason = endedReason;
    room.endedAt = new Date();
  }
  await room.save();

  if (shouldEndRoom && signalTargets.length > 0) {
    await dispatchCallEndedPush({
      targetUserIds: signalTargets,
      roomId: room._id,
      reason: endedReason,
      actorName: userDoc.name || "",
    });
  }

  const plain = room.toObject();
  const memberUserMap = isOneOnOneCallMode(plain.mode)
    ? new Map()
    : await hydrateRoomMembersMap([plain]);

  return {
    left: true,
    room: serializeCallRoom(plain, uid, memberUserMap),
  };
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request).catch(() => ({}));
      const data = await leaveCallRoom(user, id, body);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/leave ERROR:", error, "Request failed.");
  }
}
