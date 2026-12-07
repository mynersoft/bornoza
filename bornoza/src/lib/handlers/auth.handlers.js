import { apiHandler } from "../apiHandler.js";
import { connectDB } from "../db.js";
import { ok } from "../response.js";
import { verifyRequestToken, withAuth } from "../../middleware/auth.js";
import {
  assertProvider,
  deleteAccount,
  toPublicUser,
  upsertUserFromToken,
} from "../../modules/auth/auth.service.js";
import {
  checkAndCreateIrregularStreakNotification,
  createNotification,
  getUnreadNotificationCount,
} from "../../modules/notifications/notification.service.js";
import { readJson, validateRegister } from "../../validators/auth.validator.js";

export const postGoogleAuth = apiHandler(async (request) => {
  const [decoded] = await Promise.all([verifyRequestToken(request), connectDB()]);
  assertProvider(decoded, "google.com");
  const { user, isNewUser } = await upsertUserFromToken(decoded);
  return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
});

export const postEmailLogin = apiHandler(async (request) => {
  const [decoded] = await Promise.all([verifyRequestToken(request), connectDB()]);
  assertProvider(decoded, "password");
  const { user } = await upsertUserFromToken(decoded);
  return ok({ user: toPublicUser(user) });
}, { limit: 20 });

export const postEmailRegister = apiHandler(async (request) => {
  const [decoded, body] = await Promise.all([
    verifyRequestToken(request),
    readJson(request),
    connectDB(),
  ]);
  assertProvider(decoded, "password");
  const { name } = validateRegister(body);
  const { user, isNewUser } = await upsertUserFromToken(decoded, { name });
  return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
}, { limit: 10 });

export const postAuthSync = apiHandler(async (request) => {
  const [decoded, body] = await Promise.all([
    verifyRequestToken(request),
    readJson(request),
    connectDB(),
  ]);
  const name = typeof body?.name === "string" ? body.name.trim().slice(0, 60) : undefined;
  const { user, isNewUser } = await upsertUserFromToken(decoded, { name });
  let unreadNotificationsCount = 0;
  try {
    if (isNewUser) {
      await createNotification({
        userId: user.firebaseUid,
        type: "announcement",
        title: "Welcome to Bornoza!",
        message: "Start your 60-day English mastery journey with daily words, spoken patterns, and reading practice.",
        actionRoute: "/vocabulary",
        actionLabel: "Start Learning",
        source: "system",
        campaignKey: `welcome:${user.firebaseUid}`,
      });
    } else {
      await checkAndCreateIrregularStreakNotification(user);
    }
    unreadNotificationsCount = await getUnreadNotificationCount(user.firebaseUid);
  } catch {
    unreadNotificationsCount = 0;
  }
  return ok(
    { user: { ...toPublicUser(user), unreadNotificationsCount }, isNewUser },
    isNewUser ? 201 : 200
  );
}, { limit: 30 });

export const getAuthMe = withAuth(
  async (_request, { user }) => {
    let unreadNotificationsCount = 0;
    try {
      unreadNotificationsCount = await getUnreadNotificationCount(user.firebaseUid);
    } catch {
      unreadNotificationsCount = 0;
    }
    return ok({ user: { ...toPublicUser(user), unreadNotificationsCount } });
  },
  { limit: 60 }
);

export const postAuthLogout = withAuth(async () => ok({ loggedOut: true }));

export const deleteAuthAccount = apiHandler(async (request) => {
  const [decoded] = await Promise.all([
    verifyRequestToken(request, { checkRevoked: true }),
    connectDB(),
  ]);
  await deleteAccount(decoded);
  return ok({ deleted: true });
}, { limit: 5 });
