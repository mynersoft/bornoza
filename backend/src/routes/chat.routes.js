import { Router } from "express";
import { extractHandwritingTextFromImage } from "../lib/chatCorrection.js";
import { AppError } from "../lib/errors.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { ok } from "../lib/response.js";
import { withAuth } from "../middleware/auth.js";
import {
  correctExistingMessage,
  createGroupRoom,
  getOrCreateDirectRoom,
  getRecentIncomingMessages,
  getRoomMessages,
  listRoomsAndStarters,
  registerPushToken,
  searchStudents,
  sendChatMessage,
  toggleRoomMembership,
  unregisterPushToken,
} from "../modules/chat/chat.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

// GET /api/chat/notifications
router.get(
  "/notifications",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const { searchParams } = new URL(request.url);
        const afterIso = searchParams.get("after") || undefined;
        const limit = Number(searchParams.get("limit") || 25);
        const data = await getRecentIncomingMessages(user, { afterIso, limit });
        return ok(data);
      },
      { limit: 120 }
    )
  )
);

// POST /api/chat/ocr
router.post(
  "/ocr",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        const isPremium =
          user?.subscriptionStatus === "active" || user?.subscriptionStatus === "trial";
        const result = await extractHandwritingTextFromImage({
          imageBase64: body?.imageBase64,
          mimeType: body?.mimeType || "image/jpeg",
          userId: user?.firebaseUid || "system",
          isPremium,
        });

        if (result.errorCode === "AI_NOT_CONFIGURED") {
          throw new AppError(503, "AI_NOT_CONFIGURED", result.errorMessage);
        }
        if (result.errorCode) {
          throw new AppError(400, result.errorCode, result.errorMessage);
        }
        if (!result.text) {
          throw new AppError(
            422,
            "NO_TEXT_FOUND",
            "No readable handwriting was detected in the photo. Please try again with clearer lighting."
          );
        }

        return ok({
          text: result.text,
          aiConfigured: true,
        });
      },
      { limit: 15 }
    )
  )
);

// POST /api/chat/push-token
router.post(
  "/push-token",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        const data = await registerPushToken(user, body?.token);
        return ok(data);
      },
      { limit: 30 }
    )
  )
);

// DELETE /api/chat/push-token
router.delete(
  "/push-token",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const { searchParams } = new URL(request.url);
        let token = searchParams.get("token") || "";
        if (!token) {
          try {
            const body = await readJson(request);
            token = body?.token || "";
          } catch {
            // Optional body on DELETE
          }
        }
        const data = await unregisterPushToken(user, token);
        return ok(data);
      },
      { limit: 30 }
    )
  )
);

// GET /api/chat/students
router.get(
  "/students",
  toExpressHandler(
    withAuth(async (request, { user }) => {
      const { searchParams } = new URL(request.url);
      const search = searchParams.get("search") || "";
      const students = await searchStudents(user, search);
      return ok({ students });
    })
  )
);

// GET /api/chat/rooms
router.get(
  "/rooms",
  toExpressHandler(
    withAuth(async (_request, { user }) => {
      const data = await listRoomsAndStarters(user);
      return ok(data);
    })
  )
);

// POST /api/chat/rooms
router.post(
  "/rooms",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        if (body?.roomType === "direct" || body?.peerUserId) {
          const room = await getOrCreateDirectRoom(user, body.peerUserId);
          return ok({ room }, 201);
        }
        const room = await createGroupRoom(user, body);
        return ok({ room }, 201);
      },
      { limit: 20 }
    )
  )
);

// POST /api/chat/rooms/:id/join
router.post(
  "/rooms/:id/join",
  toExpressHandler(
    withAuth(async (request, { params, user }) => {
      const { id } = await params;
      const body = await readJson(request).catch(() => ({}));
      const action = body?.action === "leave" ? "leave" : "join";
      const result = await toggleRoomMembership(user, id, action);
      return ok(result);
    })
  )
);

// GET /api/chat/rooms/:id/messages
router.get(
  "/rooms/:id/messages",
  toExpressHandler(
    withAuth(async (request, { params, user }) => {
      const { id } = await params;
      const { searchParams } = new URL(request.url);
      const afterIso = searchParams.get("after") || undefined;
      const limit = Number(searchParams.get("limit") || 50);
      const data = await getRoomMessages(user, id, { afterIso, limit });
      return ok(data);
    })
  )
);

// POST /api/chat/rooms/:id/messages
router.post(
  "/rooms/:id/messages",
  toExpressHandler(
    withAuth(
      async (request, { params, user }) => {
        const { id } = await params;
        const body = await readJson(request);
        const data = await sendChatMessage(user, id, body);
        return ok(data, 201);
      },
      { limit: 30 }
    )
  )
);

// POST /api/chat/messages/:id/correct
router.post(
  "/messages/:id/correct",
  toExpressHandler(
    withAuth(
      async (_request, { params, user }) => {
        const { id } = await params;
        const data = await correctExistingMessage(user, id);
        return ok(data);
      },
      { limit: 25 }
    )
  )
);

export default router;
