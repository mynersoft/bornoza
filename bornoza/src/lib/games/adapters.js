/**
 * Bornoza Games Integration Adapters
 * ----------------------------------
 * Single place connecting Bornoza Games to Bornoza's existing DB connection,
 * Firebase/Mongo authentication, admin guard, response envelope, rate limiter,
 * and safe learner profile lookups. Edit this file if any host convention changes.
 */

import { connectDB } from "../db.js";
import { withAuth, verifyRequestToken } from "../../middleware/auth.js";
import { withAdmin, isAdmin, resolveAdminCaller } from "../adminGuard.js";
import { ok, fail } from "../response.js";
import { AppError } from "../errors.js";
import { clientIp, rateLimit } from "../rateLimit.js";
import User from "../../models/User.js";
import { getDhakaDateKey, getDhakaWeekKey } from "./constants.js";

export { AppError as GameAppError };

/** Connect to Bornoza's primary MongoDB Atlas connection. */
export async function connectGameDB() {
  return connectDB();
}

/** Protect a student/learner API route using Bornoza's Firebase token + active User guard. */
export function withGameAuth(handler, options = {}) {
  return withAuth(handler, options);
}

/** Protect an admin API route using Bornoza's existing adminGuard (role/ADMIN_EMAILS/ADMIN_KEY). */
export function withGameAdmin(handler, options = {}) {
  return withAdmin(handler, options);
}

export async function verifyGameRequestToken(request, options = {}) {
  return verifyRequestToken(request, options);
}

export async function isGameAdminCaller(request) {
  return isAdmin(request);
}

export async function resolveGameAdminCaller(request, options = {}) {
  return resolveAdminCaller(request, options);
}

/** Standard Bornoza JSON response helpers: { success, data, error }. */
export function gameOk(data = null, status = 200, headers = undefined) {
  return ok(data, status, headers);
}

export function gameFail(status, code, message, headers = undefined) {
  return fail(status, code, message, headers);
}

/** Per-user + IP rate limiter guard for sensitive routes (start, submit, report). */
export function enforceGameRateLimit(
  request,
  scope,
  { userId = null, limit = 20, windowMs = 60_000 } = {}
) {
  const actor = userId || clientIp(request);
  const key = `games:${scope}:${actor}`;
  const allowed = rateLimit(key, { limit, windowMs });
  if (!allowed) {
    throw new AppError(
      429,
      "GAME_RATE_LIMITED",
      "Too many game requests right now. Please wait a moment and try again.",
      { "Retry-After": "15" }
    );
  }
}

/** Extract the authoritative verified user ID (Firebase UID) from withGameAuth context. */
export function resolveGameUserId(authContext) {
  const uid = authContext?.user?.firebaseUid || authContext?.decoded?.uid;
  if (!uid) {
    throw new AppError(401, "UNAUTHORIZED", "Unable to resolve authenticated learner.");
  }
  return String(uid);
}

/**
 * Load only public, non-sensitive display metadata for leaderboard rows.
 * Never returns emails, tokens, payment/subscription status, or private fields.
 */
export async function loadPublicLearnerProfiles(userIds = []) {
  const cleanIds = Array.from(
    new Set(
      (Array.isArray(userIds) ? userIds : [])
        .map((id) => String(id || "").trim())
        .filter(Boolean)
    )
  );
  if (cleanIds.length === 0) return new Map();

  await connectGameDB();
  const docs = await User.find({ firebaseUid: { $in: cleanIds }, status: "active" })
    .select("firebaseUid name photoUrl learningLevel")
    .lean();

  const map = new Map();
  for (const doc of docs) {
    map.set(doc.firebaseUid, {
      displayName: doc.name || "Bornoza Learner",
      photoUrl: doc.photoUrl || null,
      learningLevel: doc.learningLevel || null,
    });
  }
  return map;
}

export function getGameTodayDateKey(now = new Date()) {
  return getDhakaDateKey(now);
}

export function getGameWeekKey(now = new Date()) {
  return getDhakaWeekKey(now);
}
