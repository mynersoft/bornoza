import { Router } from "express";
import { apiHandler } from "../lib/apiHandler.js";
import { connectDB } from "../lib/db.js";
import { ok } from "../lib/response.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { verifyRequestToken, withAuth } from "../middleware/auth.js";
import {
  assertProvider,
  deleteAccount,
  toPublicUser,
  upsertUserFromToken,
} from "../modules/auth/auth.service.js";
import { readJson, validateRegister } from "../validators/auth.validator.js";

const router = Router();

// POST /api/v1/auth/google
router.post(
  "/google",
  toExpressHandler(
    apiHandler(async (request) => {
      const [decoded] = await Promise.all([verifyRequestToken(request), connectDB()]);
      assertProvider(decoded, "google.com");
      const { user, isNewUser } = await upsertUserFromToken(decoded);
      return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
    })
  )
);

// POST /api/v1/auth/email/login
router.post(
  "/email/login",
  toExpressHandler(
    apiHandler(async (request) => {
      const [decoded] = await Promise.all([verifyRequestToken(request), connectDB()]);
      assertProvider(decoded, "password");
      const { user } = await upsertUserFromToken(decoded);
      return ok({ user: toPublicUser(user) });
    }, { limit: 20 })
  )
);

// POST /api/v1/auth/email/register
router.post(
  "/email/register",
  toExpressHandler(
    apiHandler(async (request) => {
      const [decoded, body] = await Promise.all([
        verifyRequestToken(request),
        readJson(request),
        connectDB(),
      ]);
      assertProvider(decoded, "password");
      const { name } = validateRegister(body);
      const { user, isNewUser } = await upsertUserFromToken(decoded, { name });
      return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
    }, { limit: 10 })
  )
);

// POST /api/v1/auth/sync
router.post(
  "/sync",
  toExpressHandler(
    apiHandler(async (request) => {
      const [decoded, body] = await Promise.all([
        verifyRequestToken(request),
        readJson(request),
        connectDB(),
      ]);
      const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : undefined;
      const { user, isNewUser } = await upsertUserFromToken(decoded, { name });
      return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
    }, { limit: 30 })
  )
);

// GET /api/v1/auth/me
router.get(
  "/me",
  toExpressHandler(
    withAuth(async (_request, { user }) => ok({ user: toPublicUser(user) }), { limit: 60 })
  )
);

// POST /api/v1/auth/logout
router.post(
  "/logout",
  toExpressHandler(withAuth(async () => ok({ loggedOut: true })))
);

// DELETE /api/v1/auth/account
router.delete(
  "/account",
  toExpressHandler(
    apiHandler(async (request) => {
      const [decoded] = await Promise.all([
        verifyRequestToken(request, { checkRevoked: true }),
        connectDB(),
      ]);
      await deleteAccount(decoded);
      return ok({ deleted: true });
    }, { limit: 5 })
  )
);

export default router;
