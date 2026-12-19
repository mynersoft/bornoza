import crypto from "crypto";
import { cert, getApps, initializeApp } from "firebase-admin/app";
import { getAuth } from "firebase-admin/auth";
import { getMessaging } from "firebase-admin/messaging";
import { NextResponse } from "next/server";
import {
  buildStudentProfilePath,
  buildUsernameBaseCandidate,
  getCommunityLevelInfo,
  normalizeUsernameInput,
  validateUsernameFormat,
} from "./communityUtils.js";
import { connectDB } from "./connectDB.js";
import { normalizeApiError, sanitizeServerText } from "./errorMapper.js";
import { AppError } from "./errors.js";
import { clientIp, rateLimit } from "./rateLimit.js";
import { buildUserSubscriptionSummary } from "./subscriptionUtils.js";
import User from "../models/User.js";
import UserSettings from "../models/UserSettings.js";

export { normalizeApiError };

export const NO_STORE_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store",
});

// ===============================
// FIREBASE ADMIN
// ===============================
let cachedAuth = null;
let cachedMessaging = null;

function getPrivateKey() {
  const raw = process.env.FIREBASE_PRIVATE_KEY;
  if (!raw) return undefined;
  return raw.trim().replace(/^["']|["']$/g, "").replace(/\\n/g, "\n");
}

function getAdminApp() {
  const existing = getApps();
  if (existing.length) return existing[0];

  const projectId = process.env.FIREBASE_PROJECT_ID?.trim();
  const clientEmail = process.env.FIREBASE_CLIENT_EMAIL?.trim();
  const privateKey = getPrivateKey();
  if (!projectId || !clientEmail || !privateKey) {
    throw new Error(
      "Missing Firebase Admin env vars (FIREBASE_PROJECT_ID, FIREBASE_CLIENT_EMAIL, FIREBASE_PRIVATE_KEY)."
    );
  }
  return initializeApp({
    credential: cert({ projectId, clientEmail, privateKey }),
  });
}

export function adminAuth() {
  if (!cachedAuth) {
    cachedAuth = getAuth(getAdminApp());
  }
  return cachedAuth;
}

export function adminMessaging() {
  if (!cachedMessaging) {
    cachedMessaging = getMessaging(getAdminApp());
  }
  return cachedMessaging;
}

// ===============================
// RESPONSES & ERROR HANDLING
// ===============================
export function ok(data = null, status = 200, headers = undefined) {
  const mergedHeaders = new Headers(headers || undefined);
  if (!mergedHeaders.has("Cache-Control")) {
    mergedHeaders.set("Cache-Control", "private, no-store");
  }
  return NextResponse.json({ success: true, data, error: null }, { status, headers: mergedHeaders });
}

export function fail(status, code, message, headers = undefined) {
  const mergedHeaders = new Headers(headers || undefined);
  if (!mergedHeaders.has("Cache-Control")) {
    mergedHeaders.set("Cache-Control", "private, no-store");
  }
  const safeCode = code || "ERROR";
  return NextResponse.json(
    { success: false, code: safeCode, message, data: null, error: { code: safeCode, message } },
    { status, headers: mergedHeaders }
  );
}

export function requireRateLimit(req, limit = 30) {
  let pathname = "unknown";
  try {
    pathname = new URL(req.url).pathname;
  } catch {
    pathname = "unknown";
  }
  const key = `${pathname}:${clientIp(req)}`;
  if (!rateLimit(key, { limit })) {
    return fail(429, "RATE_LIMITED", "Too many requests. Please try again shortly.", {
      "Retry-After": "15",
    });
  }
  return null;
}

export function handleRouteError(label, error, fallbackMessage) {
  const mapped = normalizeApiError(
    error,
    fallbackMessage || "Something went wrong on the server. Please try again."
  );
  if (mapped.status >= 500) {
    const errorId = crypto.randomBytes(4).toString("hex");
    console.error(
      `${label || "API ERROR"} [${errorId}] (${error?.name || "Error"}):`,
      sanitizeServerText(error?.message),
      error?.stack || ""
    );
  }
  return fail(mapped.status, mapped.code, mapped.message, mapped.headers);
}

export function serverErrorResponse(label, error, fallbackMessage) {
  return handleRouteError(label, error, fallbackMessage);
}

// ===============================
// REQUEST PARSING & VALIDATION
// ===============================
export async function readJson(request) {
  let raw;
  try {
    raw = await request.text();
  } catch {
    throw new AppError(400, "INVALID_BODY", "Could not read request body.");
  }
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new AppError(400, "INVALID_JSON", "Request body must be a JSON object.");
    }
    return parsed;
  } catch (err) {
    if (err instanceof AppError) throw err;
    throw new AppError(400, "INVALID_JSON", "Invalid JSON request body.");
  }
}

export async function readJsonBody(req) {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { body: null, error: fail(400, "INVALID_JSON", "Invalid JSON request body.") };
    }
    return { body, error: null };
  } catch {
    return { body: null, error: fail(400, "INVALID_JSON", "Invalid JSON request body.") };
  }
}

export function validateRegister(body) {
  const name = typeof body?.name === "string" ? body.name.trim().replace(/\s+/g, " ") : "";
  if (name.length < 2 || name.length > 60) {
    throw new AppError(400, "VALIDATION_ERROR", "Name must be between 2 and 60 characters.");
  }
  return { name };
}

// ===============================
// TOKEN VERIFICATION & GUARDS
// ===============================
export function extractBearerToken(request) {
  const header = request.headers.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) throw new AppError(401, "UNAUTHORIZED", "Missing authentication token.");
  return match[1];
}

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
        "Firebase project mismatch between website config and server config. Ensure NEXT_PUBLIC_FIREBASE_* and FIREBASE_PROJECT_ID use the same Firebase project and redeploy."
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

export async function resolveAdminCaller(req, { rethrowServerErrors = false } = {}) {
  const adminKey = process.env.ADMIN_KEY;
  if (adminKey && req.headers.get("x-admin-key") === adminKey) {
    return { isAdmin: true, authenticated: true, uid: "admin-key" };
  }

  const header = req.headers.get("authorization") || "";
  const match = header.match(/^Bearer (.+)$/i);
  if (!match) return { isAdmin: false, authenticated: false, uid: null };

  let authClient;
  try {
    authClient = adminAuth();
  } catch (err) {
    console.error("Admin guard Firebase Admin config error:", err?.message);
    if (rethrowServerErrors) {
      throw new AppError(
        500,
        "FIREBASE_ADMIN_MISCONFIGURED",
        err?.message || "Firebase Admin SDK is not configured on the server."
      );
    }
    return { isAdmin: false, authenticated: false, uid: null };
  }

  let decoded;
  try {
    decoded = await authClient.verifyIdToken(match[1], false);
  } catch (err) {
    const rawMsg = String(err?.message || "");
    if (rethrowServerErrors && /incorrect\s+"?(aud|iss)"?/i.test(rawMsg)) {
      throw new AppError(
        401,
        "FIREBASE_PROJECT_MISMATCH",
        "Firebase project mismatch between website config and server config."
      );
    }
    return { isAdmin: false, authenticated: false, uid: null };
  }

  if (decoded.admin === true) {
    return { isAdmin: true, authenticated: true, uid: decoded.uid };
  }

  const allowedEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (
    decoded.email &&
    decoded.email_verified &&
    allowedEmails.includes(decoded.email.toLowerCase())
  ) {
    return { isAdmin: true, authenticated: true, uid: decoded.uid };
  }

  try {
    await connectDB();
    const user = await User.findOne({ firebaseUid: decoded.uid }).select("status role").lean();
    const allowed = Boolean(user && user.status === "active" && user.role === "admin");
    return { isAdmin: allowed, authenticated: true, uid: decoded.uid };
  } catch (err) {
    console.error("Admin guard DB lookup error:", err?.message || err);
    if (rethrowServerErrors) throw err;
    return { isAdmin: false, authenticated: true, uid: decoded.uid };
  }
}

export async function isAdmin(req) {
  const res = await resolveAdminCaller(req);
  return res.isAdmin;
}

export async function requireStudent(req, { limit = 60, roles, checkRevoked = false } = {}) {
  const limited = requireRateLimit(req, limit);
  if (limited) return { user: null, decoded: null, error: limited };

  try {
    const decoded = await verifyRequestToken(req, { checkRevoked });
    await connectDB();

    let user = await User.findOne({ firebaseUid: decoded.uid }).select("-fcmTokens").lean();
    if (!user) {
      ({ user } = await upsertUserFromToken(decoded));
    }
    if (user.status !== "active") {
      return {
        user: null,
        decoded: null,
        error: fail(403, "ACCOUNT_DISABLED", "This account is deactivated."),
      };
    }
    if (roles && !roles.includes(user.role)) {
      return {
        user: null,
        decoded: null,
        error: fail(403, "FORBIDDEN", "You do not have access."),
      };
    }

    const nowMs = Date.now();
    const lastActiveMs = user.lastActiveAt ? new Date(user.lastActiveAt).getTime() : 0;
    if (!lastActiveMs || nowMs - lastActiveMs > 60_000) {
      void User.updateOne({ _id: user._id }, { $set: { lastActiveAt: new Date(nowMs) } }).catch(
        () => {}
      );
    }

    return { user, decoded, error: null };
  } catch (error) {
    return {
      user: null,
      decoded: null,
      error: handleRouteError("REQUIRE STUDENT ERROR:", error, "Authentication check failed."),
    };
  }
}

export async function resolveOptionalStudent(req) {
  const authHeader = req?.headers?.get?.("authorization") || req?.headers?.get?.("Authorization") || "";
  if (!authHeader.startsWith("Bearer ") || authHeader.length <= 10) {
    return { user: null, decoded: null };
  }
  try {
    const decoded = await verifyRequestToken(req, { checkRevoked: false });
    await connectDB();
    const user = await User.findOne({ firebaseUid: decoded.uid }).select("-fcmTokens").lean();
    if (!user || user.status !== "active") {
      return { user: null, decoded };
    }
    return { user, decoded };
  } catch {
    return { user: null, decoded: null };
  }
}

export async function requireAdmin(req, { limit = 40 } = {}) {
  const limited = requireRateLimit(req, limit);
  if (limited) return { adminUid: null, error: limited };

  try {
    const caller = await resolveAdminCaller(req, { rethrowServerErrors: true });
    if (!caller.authenticated) {
      return {
        adminUid: null,
        error: fail(401, "UNAUTHORIZED", "Missing or invalid authentication token."),
      };
    }
    if (!caller.isAdmin) {
      return {
        adminUid: null,
        error: fail(403, "FORBIDDEN", "Admin access is required."),
      };
    }
    return { adminUid: caller.uid || "", error: null };
  } catch (error) {
    return {
      adminUid: null,
      error: handleRouteError("REQUIRE ADMIN ERROR:", error, "Admin verification failed."),
    };
  }
}

// ===============================
// USER PROFILE & ACCOUNT HELPERS
// ===============================
export function toPublicUser(user) {
  const xp = Math.max(0, Number(user?.communityXp || 0));
  const username = normalizeUsernameInput(user?.username || "") || null;
  const sub = buildUserSubscriptionSummary(user);
  return {
    id: user._id.toString(),
    name: user.name,
    username,
    profileUrl: buildStudentProfilePath(username),
    email: user.email,
    photoUrl: user.photoUrl,
    role: user.role,
    status: user.status,
    learningLevel: user.learningLevel,
    dailyGoalMinutes: user.dailyGoalMinutes,
    subscriptionStatus: sub.status,
    subscriptionPlan: sub.plan,
    subscriptionPlanLabel: sub.planLabel,
    subscriptionExpiresAt: sub.expiresAt,
    hasActiveSubscription: sub.hasActiveSubscription,
    hasUsedPaidTrial: sub.hasUsedPaidTrial,
    communityXp: xp,
    communityLevel: getCommunityLevelInfo(xp),
    communityStats: {
      postsCount: Math.max(0, Number(user?.communityStats?.postsCount || 0)),
      commentsCount: Math.max(0, Number(user?.communityStats?.commentsCount || 0)),
      likesGivenCount: Math.max(0, Number(user?.communityStats?.likesGivenCount || 0)),
      likesReceivedCount: Math.max(0, Number(user?.communityStats?.likesReceivedCount || 0)),
    },
    createdAt: user.createdAt,
  };
}

export async function generateAvailableUsername({ name = "", email = "" } = {}) {
  const base = buildUsernameBaseCandidate({ name, email });
  const candidates = [base];
  for (let i = 2; i <= 8; i += 1) {
    candidates.push(`${base.slice(0, 20)}_${i}`);
  }
  const existing = await User.find({ username: { $in: candidates } })
    .select("username")
    .lean();
  const taken = new Set(existing.map((u) => String(u.username || "").toLowerCase()));
  for (const cand of candidates) {
    if (!taken.has(cand)) return cand;
  }
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const suffix = crypto.randomBytes(2).toString("hex");
    const cand = `${base.slice(0, 19)}_${suffix}`;
    const exists = await User.exists({ username: cand });
    if (!exists) return cand;
  }
  return `learner_${crypto.randomBytes(4).toString("hex")}`;
}

export async function ensureUserUsername(userDoc) {
  if (!userDoc?._id) return null;
  const existingUsername = normalizeUsernameInput(userDoc.username || "");
  if (existingUsername) return existingUsername;

  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = await generateAvailableUsername({
      name: userDoc.name,
      email: userDoc.email,
    });
    try {
      const updated = await User.findOneAndUpdate(
        {
          _id: userDoc._id,
          $or: [{ username: null }, { username: "" }, { username: { $exists: false } }],
        },
        { $set: { username: candidate } },
        { new: true }
      )
        .select("username")
        .lean();
      if (updated?.username) return updated.username;
      const current = await User.findById(userDoc._id).select("username").lean();
      if (current?.username) return current.username;
    } catch (err) {
      if (err?.code !== 11000) throw err;
    }
  }
  return null;
}

export async function updateStudentProfile({ userDoc, name, username }) {
  const updates = {};
  if (name !== undefined) {
    const cleanName = String(name || "").trim().replace(/\s+/g, " ");
    if (!cleanName || cleanName.length > 80) {
      throw new AppError(
        400,
        "INVALID_NAME",
        "Display name must be between 1 and 80 characters."
      );
    }
    updates.name = cleanName;
  }

  if (username !== undefined) {
    const cleanUsername = validateUsernameFormat(username);
    const taken = await User.exists({
      username: cleanUsername,
      _id: { $ne: userDoc._id },
    });
    if (taken) {
      throw new AppError(
        409,
        "USERNAME_TAKEN",
        "This username is already taken. Please choose another."
      );
    }
    updates.username = cleanUsername;
  }

  let updatedUser = userDoc;
  if (Object.keys(updates).length > 0) {
    try {
      updatedUser = await User.findByIdAndUpdate(
        userDoc._id,
        { $set: updates },
        { new: true }
      )
        .select("-fcmTokens")
        .lean();
    } catch (err) {
      if (err?.code === 11000) {
        throw new AppError(
          409,
          "USERNAME_TAKEN",
          "This username is already taken. Please choose another."
        );
      }
      throw err;
    }
  }

  if (updatedUser && !updatedUser.username) {
    const ensured = await ensureUserUsername(updatedUser);
    if (ensured) updatedUser = { ...updatedUser, username: ensured };
  }

  return toPublicUser(updatedUser);
}

export function assertProvider(decoded, expected) {
  const provider = decoded.firebase?.sign_in_provider;
  if (provider !== expected) {
    throw new AppError(400, "WRONG_PROVIDER", "This endpoint does not match the sign-in method used.");
  }
}

async function ensureUserSettings(userId) {
  try {
    await UserSettings.updateOne(
      { user: userId },
      { $setOnInsert: { user: userId } },
      { upsert: true }
    );
  } catch (err) {
    if (err?.code !== 11000) throw err;
  }
}

export async function upsertUserFromToken(decoded, { name, updateName = false } = {}) {
  const email = decoded.email?.toLowerCase();
  if (!email) throw new AppError(400, "EMAIL_REQUIRED", "Your account has no email address.");
  const provider = decoded.firebase?.sign_in_provider || "unknown";

  const allowedAdmins = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  const isAdminEmail = Boolean(
    decoded.admin === true || (decoded.email_verified && allowedAdmins.includes(email))
  );

  const rawName = (name || decoded.name || email.split("@")[0] || "Learner").trim();
  const safeName = (rawName.length >= 1 ? rawName : "Learner").slice(0, 80);

  const applyExistingUpdate = async (existingDoc) => {
    if (existingDoc.status !== "active") {
      throw new AppError(403, "ACCOUNT_DISABLED", "This account is deactivated.");
    }
    const setFields = {
      firebaseUid: decoded.uid,
      lastLoginAt: new Date(),
    };
    if (updateName && typeof name === "string" && name.trim()) {
      setFields.name = safeName;
    }
    if (decoded.picture && !existingDoc.photoUrl) setFields.photoUrl = decoded.picture;
    if (isAdminEmail && existingDoc.role !== "admin") setFields.role = "admin";
    let updated = await User.findByIdAndUpdate(
      existingDoc._id,
      {
        $set: setFields,
        $addToSet: { authProviders: provider },
      },
      { new: true }
    ).lean();
    if (updated && !updated.username) {
      const username = await ensureUserUsername(updated);
      if (username) updated = { ...updated, username };
    }
    return updated;
  };

  const existing = await User.findOne({
    $or: [{ firebaseUid: decoded.uid }, { email }],
  })
    .select("_id firebaseUid email name username photoUrl role status")
    .lean();

  let user;
  let isNewUser = false;

  if (existing) {
    user = await applyExistingUpdate(existing);
  } else {
    isNewUser = true;
    const setFields = { lastLoginAt: new Date() };
    if (isAdminEmail) setFields.role = "admin";
    const initialUsername = await generateAvailableUsername({ name: safeName, email });
    try {
      user = await User.findOneAndUpdate(
        { firebaseUid: decoded.uid },
        {
          $setOnInsert: {
            firebaseUid: decoded.uid,
            email,
            name: safeName,
            username: initialUsername,
            photoUrl: decoded.picture || null,
          },
          $set: setFields,
          $addToSet: { authProviders: provider },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } catch (err) {
      if (err?.code === 11000) {
        isNewUser = false;
        const winner = await User.findOne({
          $or: [{ firebaseUid: decoded.uid }, { email }],
        })
          .select("_id firebaseUid email name username photoUrl role status")
          .lean();
        if (!winner) throw err;
        user = await applyExistingUpdate(winner);
      } else {
        throw err;
      }
    }

    await ensureUserSettings(user._id);
  }

  return { user, isNewUser };
}

export async function deleteAccount(decoded) {
  const user = await User.findOne({ firebaseUid: decoded.uid }).select("_id").lean();
  if (user) {
    await Promise.all([
      UserSettings.deleteOne({ user: user._id }),
      User.deleteOne({ _id: user._id }),
    ]);
  }
  try {
    await adminAuth().deleteUser(decoded.uid);
  } catch (err) {
    if (err?.code !== "auth/user-not-found") throw err;
  }
}
