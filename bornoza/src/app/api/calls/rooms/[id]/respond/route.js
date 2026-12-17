import {
  PARTICIPANT_HEARTBEAT_TTL_MS,
  assertCallObjectId,
  dispatchCallEndedPush,
  joinRoomDocument,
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

async function respondToCall(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const action = String(body?.action || "").trim().toLowerCase();
  if (!["accept", "decline", "cancel", "end"].includes(action)) {
    throw new AppError(400, "INVALID_ACTION", "Action must be accept, decline, cancel, or end.");
  }

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");

  const isHost = String(room.hostUserId) === uid;
  const isTarget = room.targetUserId && String(room.targetUserId) === uid;

  if (isOneOnOneCallMode(room.mode)) {
    if (!isHost && !isTarget) {
      throw new AppError(403, "FORBIDDEN", "You cannot modify this call.");
    }
    if (action === "accept") {
      if (!isTarget && !isHost) {
        throw new AppError(403, "FORBIDDEN", "Only the callee can accept this call.");
      }
      if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
        throw new AppError(409, "CALL_ENDED", "This call is no longer active.");
      }
      const freshParticipants = (room.participants || []).filter(
        (p) => Date.now() - new Date(p.lastHeartbeatAt || 0).getTime() <= PARTICIPANT_HEARTBEAT_TTL_MS
      );
      if (freshParticipants.length === 0) {
        room.status = "ended";
        room.endedReason = "cancelled";
        room.endedAt = new Date();
        room.participants = [];
        await room.save();
        throw new AppError(409, "CALL_ENDED", "Caller is no longer waiting on the line.");
      }
      return joinRoomDocument(userDoc, room, {
        audioMuted: Boolean(body?.audioMuted),
        videoEnabled: body?.videoEnabled !== false,
      });
    }

    if (action === "decline") {
      if (!isTarget) {
        throw new AppError(403, "FORBIDDEN", "Only the callee can decline an incoming call.");
      }
      room.status = "declined";
      room.endedReason = "declined";
      room.endedAt = new Date();
      room.participants = [];
      await room.save();
      await Promise.all([
        room.hostUserId
          ? CallSignal.create({
              roomId: room._id,
              fromUserId: userDoc._id,
              toUserId: room.hostUserId,
              type: "bye",
              payload: JSON.stringify({ userId: uid, reason: "declined" }),
            }).catch(() => {})
          : Promise.resolve(),
        dispatchCallEndedPush({
          targetUserIds: [room.hostUserId],
          roomId: room._id,
          reason: "declined",
          actorName: userDoc.name || "",
        }),
      ]);
      return { room: serializeCallRoom(room.toObject(), uid) };
    }

    // cancel or end
    const peerId = isHost ? room.targetUserId : room.hostUserId;
    const endedReason = action === "cancel" ? "cancelled" : "ended";
    room.status = "ended";
    room.endedReason = endedReason;
    room.endedAt = new Date();
    room.participants = [];
    await room.save();
    await Promise.all([
      peerId
        ? CallSignal.create({
            roomId: room._id,
            fromUserId: userDoc._id,
            toUserId: peerId,
            type: "bye",
            payload: JSON.stringify({ userId: uid, reason: endedReason }),
          }).catch(() => {})
        : Promise.resolve(),
      dispatchCallEndedPush({
        targetUserIds: [peerId],
        roomId: room._id,
        reason: endedReason,
        actorName: userDoc.name || "",
      }),
    ]);
    return { room: serializeCallRoom(room.toObject(), uid) };
  }

  // Group rooms: host can end the room
  if (action === "end") {
    if (!isHost) {
      throw new AppError(403, "FORBIDDEN", "Only the room host can end the group call.");
    }
    const notifyTargets = (room.participants || [])
      .map((p) => p.userId)
      .filter((id) => id && String(id) !== uid);
    room.status = "ended";
    room.endedReason = "host_ended";
    room.endedAt = new Date();
    room.participants = [];
    await room.save();
    if (notifyTargets.length > 0) {
      await Promise.all([
        CallSignal.insertMany(
          notifyTargets.map((targetId) => ({
            roomId: room._id,
            fromUserId: userDoc._id,
            toUserId: targetId,
            type: "bye",
            payload: JSON.stringify({ userId: uid, reason: "host_ended" }),
          }))
        ).catch(() => {}),
        dispatchCallEndedPush({
          targetUserIds: notifyTargets,
          roomId: room._id,
          reason: "host_ended",
          actorName: userDoc.name || "",
        }),
      ]);
    }
    return { room: serializeCallRoom(room.toObject(), uid) };
  }

  throw new AppError(400, "INVALID_ACTION", "Unsupported action for a group room.");
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request);
      const data = await respondToCall(user, id, body);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/respond ERROR:", error, "Request failed.");
  }
}
