import { AppError } from "../lib/errors.js";
import { adminAuth } from "../lib/firebaseAdmin.js";
import { connectDB } from "../lib/db.js";
import { apiHandler } from "../lib/apiHandler.js";
import User from "../models/User.js";
import { upsertUserFromToken } from "../modules/auth/auth.service.js";

export function extractBearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) throw new AppError(401, "UNAUTHORIZED", "Missing authentication token.");
  return match[1];
}

/**
 * Verifies the Firebase ID token from "Authorization: Bearer <token>".
 * Uses fast local cryptographic verification by default (<1ms via cached Google keys).
 * Pass { checkRevoked: true } only for sensitive destructive operations (e.g. account deletion).
 */
export async function verifyRequestToken(request, { checkRevoked = false } = {}) {
  const token = extractBearerToken(request);
  let authClient;
  try {
    authClient = adminAuth();
  } catch (err) {
    console.error("Firebase Admin config error:", err?.message);
    throw new AppError(
      500,
      "FIREBASE_ADMIN_MISCONFIGURED",
      err?.message || "Firebase Admin SDK is not configured on the server."
    );
  }
  try {
    return await authClient.verifyIdToken(token, checkRevoked);
  } catch (err) {
    const rawMsg = String(err?.message || "");
    const code = String(err?.code || "");
    console.error("verifyIdToken failed:", code || rawMsg);

    if (/incorrect\s+"?(aud|iss)"?/i.test(rawMsg)) {
      throw new AppError(
        401,
        "FIREBASE_PROJECT_MISMATCH",
        "Firebase project mismatch between website config and server config. Ensure VITE_FIREBASE_* and FIREBASE_PROJECT_ID use the same Firebase project and redeploy."
      );
    }
    if (code === "auth/id-token-expired") {
      throw new AppError(401, "TOKEN_EXPIRED", "Your session expired. Please sign in again.");
    }
    if (code === "auth/id-token-revoked") {
      throw new AppError(401, "TOKEN_REVOKED", "Your session was revoked. Please sign in again.");
    }
    throw new AppError(401, "UNAUTHORIZED", "Invalid or expired token. Please log in again.");
  }
}

/**
 * Protects a route: valid token + existing/auto-synced active user (+ optional role check).
 * Runs token verification and MongoDB connection setup concurrently.
 */
export function withAuth(handler, { roles, limit, checkRevoked = false } = {}) {
  return apiHandler(async (request, context) => {
    const [decoded] = await Promise.all([
      verifyRequestToken(request, { checkRevoked }),
      connectDB(),
    ]);
    let user = await User.findOne({ firebaseUid: decoded.uid }).select("-fcmTokens").lean();
    if (!user) {
      ({ user } = await upsertUserFromToken(decoded));
    }
    if (user.status !== "active") throw new AppError(403, "ACCOUNT_DISABLED", "This account is deactivated.");
    if (roles && !roles.includes(user.role)) throw new AppError(403, "FORBIDDEN", "You do not have access.");
    const nowMs = Date.now();
    const lastActiveMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (!lastActiveMs || nowMs - lastActiveMs > 35_000) {
      void User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date(nowMs) } }).catch(() => {});
    }
    const response = await handler(request, { ...context, decoded, user });
    if (response instanceof Response && !response.headers.has("Cache-Control")) {
      try {
        response.headers.set("Cache-Control", "private, no-store");
      } catch {
        const headers = new Headers(response.headers);
        headers.set("Cache-Control", "private, no-store");
        return new Response(response.body, {
          status: response.status,
          statusText: response.statusText,
          headers,
        });
      }
    }
    return response;
  }, { limit });
}
