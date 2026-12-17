import { cleanupStaleCalls, joinRoomDocument } from "@/lib/callHelpers";
import { normalizeRoomCode } from "@/lib/callProvider";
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

async function joinPrivateRoomByCode(userDoc, body = {}) {
  await cleanupStaleCalls();
  const roomCode = normalizeRoomCode(body?.roomCode);
  if (roomCode.length < 4) {
    throw new AppError(400, "INVALID_ROOM_CODE", "Enter a valid private room code.");
  }
  const room = await CallRoom.findOne({
    mode: "group_private",
    roomCode,
    status: "active",
  });
  if (!room) {
    throw new AppError(404, "ROOM_NOT_FOUND", "No active private call room found with that code.");
  }

  return joinRoomDocument(userDoc, room, {
    audioMuted: Boolean(body?.audioMuted),
    videoEnabled: body?.videoEnabled !== false,
  });
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const data = await joinPrivateRoomByCode(user, body);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/join-by-code ERROR:", error, "Request failed.");
  }
}
