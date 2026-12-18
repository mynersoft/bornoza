import {
  PARTICIPANT_HEARTBEAT_TTL_MS,
  assertCallObjectId,
  cleanupStaleCalls,
  hydrateRoomMembersMap,
  isRoomMemberOrInvited,
  recordRoomConnectedTime,
  serializeCallRoom,
} from "@/lib/callHelpers";
import { isOneOnOneCallMode } from "@/lib/callProvider";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";
import CallSignal from "@/models/CallSignal";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function pollCallRoomState(
  userDoc,
  roomIdRaw,
  { afterIso, audioMuted, videoEnabled, connectedSeconds } = {}
) {
  await cleanupStaleCalls();
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");

  const hasAccess =
    room.mode === "group_public" ||
    isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this call room.");
  }

  // Update caller/participant heartbeat if currently listed
  const now = new Date();
  let modified = false;
  const idx = (room.participants || []).findIndex((p) => String(p.userId) === uid);
  if (idx >= 0 && (room.status === "active" || room.status === "ringing")) {
    room.participants[idx].lastHeartbeatAt = now;
    if (typeof audioMuted === "boolean") {
      room.participants[idx].audioMuted = audioMuted;
    }
    if (typeof videoEnabled === "boolean") {
      room.participants[idx].videoEnabled = videoEnabled;
    }
    modified = true;
  }

  if (Number(connectedSeconds) >= 1) {
    const recorded = recordRoomConnectedTime(room, userDoc._id, connectedSeconds, {
      now,
      allowEndedGraceMs: 120_000,
    });
    if (recorded.updated) {
      modified = true;
    }
  }

  // Prune stale participants inside this room immediately
  const pruned = (room.participants || []).filter(
    (p) => Date.now() - new Date(p.lastHeartbeatAt || now).getTime() <= PARTICIPANT_HEARTBEAT_TTL_MS
  );
  if (pruned.length !== (room.participants || []).length) {
    room.participants = pruned;
    modified = true;
  }

  if (modified) {
    await room.save();
  }

  const signalQuery = {
    roomId: room._id,
    toUserId: userDoc._id,
  };
  if (afterIso) {
    const dt = new Date(afterIso);
    if (!Number.isNaN(dt.getTime())) {
      signalQuery.createdAt = { $gt: dt };
    }
  }

  const signals = await CallSignal.find(signalQuery)
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  const plain = room.toObject();
  const memberUserMap = isOneOnOneCallMode(plain.mode)
    ? new Map()
    : await hydrateRoomMembersMap([plain]);

  return {
    serverTime: now.toISOString(),
    room: serializeCallRoom(plain, uid, memberUserMap),
    signals: signals.map((s) => ({
      id: String(s._id),
      roomId: String(s.roomId),
      fromUserId: String(s.fromUserId),
      toUserId: String(s.toUserId),
      type: s.type,
      payload: s.payload,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : now.toISOString(),
    })),
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 240 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const { searchParams } = new URL(request.url);
      const afterIso = searchParams.get("after") || undefined;
      const mutedParam = searchParams.get("audioMuted");
      const videoParam = searchParams.get("videoEnabled");
      const connectedParam = searchParams.get("connectedSeconds");
      const connectedSeconds = connectedParam === null ? undefined : Number(connectedParam);

      const data = await pollCallRoomState(user, id, {
        afterIso,
        audioMuted:
          mutedParam === null ? undefined : mutedParam === "1" || mutedParam === "true",
        videoEnabled:
          videoParam === null ? undefined : videoParam !== "0" && videoParam !== "false",
        connectedSeconds,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/calls/rooms/[id] ERROR:", error, "Request failed.");
  }
}
