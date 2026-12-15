import { Router } from "express";
import { ok } from "../lib/response.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { withAuth } from "../middleware/auth.js";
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
} from "../modules/calls/call.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

// GET /api/calls/config
router.get(
  "/config",
  toExpressHandler(
    withAuth(async () => {
      const data = await getCallProviderConfigForUser();
      return ok(data);
    })
  )
);

// GET /api/calls/invites
router.get(
  "/invites",
  toExpressHandler(
    withAuth(
      async (_request, { user }) => {
        const data = await getIncomingInvites(user);
        return ok(data);
      },
      { limit: 120 }
    )
  )
);

// GET /api/calls/random
router.get(
  "/random",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const { searchParams } = new URL(request.url);
        const searching =
          searchParams.get("searching") === "1" || searchParams.get("searching") === "true";
        const data = await getRandomCallAvailability(user, { searching });
        return ok(data);
      },
      { limit: 120 }
    )
  )
);

// POST /api/calls/random
router.post(
  "/random",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request).catch(() => ({}));
        const data = await startRandomCall(user, body);
        return ok(data, 201);
      },
      { limit: 40 }
    )
  )
);

// GET /api/calls/rooms
router.get(
  "/rooms",
  toExpressHandler(
    withAuth(async (_request, { user }) => {
      const data = await listCallLobby(user);
      return ok(data);
    })
  )
);

// POST /api/calls/rooms
router.post(
  "/rooms",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        const data = await createCallRoom(user, body);
        return ok(data, 201);
      },
      { limit: 30 }
    )
  )
);

// POST /api/calls/rooms/join-by-code (registered BEFORE /rooms/:id)
router.post(
  "/rooms/join-by-code",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        const data = await joinPrivateRoomByCode(user, body);
        return ok(data);
      },
      { limit: 30 }
    )
  )
);

// GET /api/calls/rooms/:id
router.get(
  "/rooms/:id",
  toExpressHandler(
    withAuth(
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
    )
  )
);

// POST /api/calls/rooms/:id/join
router.post(
  "/rooms/:id/join",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request).catch(() => ({}));
        const data = await joinCallRoom(user, id, body);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// POST /api/calls/rooms/:id/leave
router.post(
  "/rooms/:id/leave",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request).catch(() => ({}));
        const data = await leaveCallRoom(user, id, body);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// POST /api/calls/rooms/:id/respond
router.post(
  "/rooms/:id/respond",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request);
        const data = await respondToCall(user, id, body);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// POST /api/calls/rooms/:id/signal
router.post(
  "/rooms/:id/signal",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request);
        const data = await sendCallSignal(user, id, body);
        return ok(data, 201);
      },
      { limit: 300 }
    )
  )
);

// POST /api/calls/rooms/:id/members
router.post(
  "/rooms/:id/members",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request);
        const data = await addCallRoomMembers(user, id, body);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// DELETE /api/calls/rooms/:id/members?memberId=...
router.delete(
  "/rooms/:id/members",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const { searchParams } = new URL(request.url);
        const memberId = searchParams.get("memberId") || "";
        const data = await removeCallRoomMember(user, id, memberId);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// DELETE /api/calls/rooms/:id/members/:memberId
router.delete(
  "/rooms/:id/members/:memberId",
  toExpressHandler(
    withAuth(
      async (_request, { params, user }) => {
        const { id, memberId } = await params;
        const data = await removeCallRoomMember(user, id, memberId);
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

// GET /api/calls/rooms/:id/messages
router.get(
  "/rooms/:id/messages",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const { searchParams } = new URL(request.url);
        const afterIso = searchParams.get("after") || undefined;
        const limit = Number(searchParams.get("limit") || 50) || 50;
        const data = await getCallRoomMessages(user, id, { afterIso, limit });
        return ok(data);
      },
      { limit: 180 }
    )
  )
);

// POST /api/calls/rooms/:id/messages
router.post(
  "/rooms/:id/messages",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request);
        const data = await sendCallRoomMessage(user, id, body);
        return ok(data, 201);
      },
      { limit: 120 }
    )
  )
);

export default router;
