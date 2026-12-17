import { assertCallObjectId, isRoomMemberOrInvited } from "@/lib/callHelpers";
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

const VALID_SIGNAL_TYPES = new Set(["offer", "answer", "ice", "renegotiate", "bye"]);

async function sendCallSignal(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const toUserId = assertCallObjectId(body?.toUserId, "toUserId");
  const type = String(body?.type || "").trim().toLowerCase();
  const payload = typeof body?.payload === "string"
    ? body.payload
    : JSON.stringify(body?.payload ?? "");

  if (!VALID_SIGNAL_TYPES.has(type)) {
    throw new AppError(400, "INVALID_SIGNAL_TYPE", "Unsupported signaling message type.");
  }
  if (!payload || payload.length > 24_000) {
    throw new AppError(400, "INVALID_SIGNAL_PAYLOAD", "Signaling payload is missing or too large.");
  }
  if (String(toUserId) === uid) {
    throw new AppError(400, "INVALID_SIGNAL_TARGET", "Cannot send signaling messages to yourself.");
  }

  const room = await CallRoom.findById(roomId).lean();
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "Cannot signal an ended call.");
  }

  const senderInRoom = isRoomMemberOrInvited(room, uid);
  const targetInRoom = isRoomMemberOrInvited(room, String(toUserId));
  if (!senderInRoom || !targetInRoom) {
    throw new AppError(403, "FORBIDDEN", "Both peers must belong to the call room.");
  }

  const created = await CallSignal.create({
    roomId: room._id,
    fromUserId: userDoc._id,
    toUserId,
    type,
    payload,
  });

  return {
    signalId: String(created._id),
    createdAt: created.createdAt ? new Date(created.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 300 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request);
      const data = await sendCallSignal(user, id, body);
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/signal ERROR:", error, "Request failed.");
  }
}
