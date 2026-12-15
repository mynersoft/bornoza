import { ok } from "../response.js";
import { withAuth } from "../../middleware/auth.js";
import {
  addCallRoomMembers,
  createCallRoom,
  getCallProviderConfigForUser,
  getCallRoomMessages,
  getIncomingInvites,
  getRandomCallAvailability,
  joinCallRoom,
  joinPrivateRoomByCode,
  leaveCallRoom,
  listCallLobby,
  pollCallRoomState,
  removeCallRoomMember,
  respondToCall,
  sendCallRoomMessage,
  sendCallSignal,
  startRandomCall,
} from "../../modules/calls/call.service.js";
import { readJson } from "../../validators/auth.validator.js";

export const getCallsConfig = withAuth(async () => {
  const data = await getCallProviderConfigForUser();
  return ok(data);
});

export const getCallsInvites = withAuth(
  async (_request, { user }) => {
    const data = await getIncomingInvites(user);
    return ok(data);
  },
  { limit: 120 }
);

export const getCallsRandomStatus = withAuth(
  async (request, { user }) => {
    const { searchParams } = new URL(request.url);
    const searching = searchParams.get("searching") === "1" || searchParams.get("searching") === "true";
    const data = await getRandomCallAvailability(user, { searching });
    return ok(data);
  },
  { limit: 120 }
);

export const postCallsRandom = withAuth(
  async (request, { user }) => {
    const body = await readJson(request).catch(() => ({}));
    const data = await startRandomCall(user, body);
    return ok(data, 201);
  },
  { limit: 40 }
);

export const getCallsRooms = withAuth(async (_request, { user }) => {
  const data = await listCallLobby(user);
  return ok(data);
});

export const postCallsRooms = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await createCallRoom(user, body);
    return ok(data, 201);
  },
  { limit: 30 }
);

export const postCallsJoinByCode = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await joinPrivateRoomByCode(user, body);
    return ok(data);
  },
  { limit: 30 }
);

export const getCallRoomById = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const afterIso = searchParams.get("after") || undefined;
    const mutedParam = searchParams.get("audioMuted");
    const videoParam = searchParams.get("videoEnabled");

    const data = await pollCallRoomState(user, id, {
      afterIso,
      audioMuted:
        mutedParam === null ? undefined : mutedParam === "1" || mutedParam === "true",
      videoEnabled:
        videoParam === null ? undefined : videoParam !== "0" && videoParam !== "false",
    });
    return ok(data);
  },
  { limit: 240 }
);

export const postJoinCallRoom = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request).catch(() => ({}));
    const data = await joinCallRoom(user, id, body);
    return ok(data);
  },
  { limit: 40 }
);

export const postLeaveCallRoom = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request).catch(() => ({}));
    const data = await leaveCallRoom(user, id, body);
    return ok(data);
  },
  { limit: 40 }
);

export const postRespondCallRoom = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request);
    const data = await respondToCall(user, id, body);
    return ok(data);
  },
  { limit: 40 }
);

export const postSignalCallRoom = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request);
    const data = await sendCallSignal(user, id, body);
    return ok(data, 201);
  },
  { limit: 300 }
);

export const postCallRoomMembers = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request);
    const data = await addCallRoomMembers(user, id, body);
    return ok(data);
  },
  { limit: 40 }
);

export const deleteCallRoomMember = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const memberId = searchParams.get("memberId") || "";
    const data = await removeCallRoomMember(user, id, memberId);
    return ok(data);
  },
  { limit: 40 }
);

export const getCallRoomChatMessages = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const afterIso = searchParams.get("after") || undefined;
    const limit = Number(searchParams.get("limit") || 50) || 50;
    const data = await getCallRoomMessages(user, id, { afterIso, limit });
    return ok(data);
  },
  { limit: 180 }
);

export const postCallRoomChatMessage = withAuth(
  async (request, { params, user }) => {
    const { id } = await params;
    const body = await readJson(request);
    const data = await sendCallRoomMessage(user, id, body);
    return ok(data, 201);
  },
  { limit: 120 }
);
