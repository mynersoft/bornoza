import { NextResponse } from "next/server";
import { resolveAdminCaller } from "./adminGuard.js";
import { connectDB } from "./connectDB.js";
import { sanitizeServerText } from "./errorMapper.js";
import { AppError } from "./errors.js";
import { clientIp, rateLimit } from "./rateLimit.js";
import { verifyRequestToken } from "../middleware/auth.js";
import User from "../models/User.js";
import { upsertUserFromToken } from "../modules/auth/auth.service.js";

export const NO_STORE_HEADERS = Object.freeze({
  "Cache-Control": "private, no-store",
});

function errorResponse(message, status, { code, headers } = {}) {
  const payload = code ? { success: false, code, message } : { success: false, message };
  return NextResponse.json(payload, {
    status,
    headers: { ...NO_STORE_HEADERS, ...headers },
  });
}

function isTransientDbError(error) {
  const name = String(error?.name || "");
  return (
    name === "MongoServerSelectionError" ||
    name === "MongoTopologyClosedError" ||
    name === "MongoNetworkError"
  );
}

function checkRateLimit(req, limit) {
  let pathname = "unknown";
  try {
    pathname = new URL(req.url).pathname;
  } catch {
    pathname = "unknown";
  }
  const key = `${pathname}:${clientIp(req)}`;
  if (!rateLimit(key, { limit })) {
    return errorResponse("Too many requests. Please try again shortly.", 429, {
      code: "RATE_LIMITED",
      headers: { "Retry-After": "15" },
    });
  }
  return null;
}

/**
 * Verifies a signed-in, active student using the verified Firebase ID token.
 * Always use `auth.user.firebaseUid` as the owner ID — never trust a client-sent userId.
 */
export async function requireStudent(req, { limit = 60 } = {}) {
  const limited = checkRateLimit(req, limit);
  if (limited) return { user: null, decoded: null, error: limited };

  try {
    const decoded = await verifyRequestToken(req);
    await connectDB();

    let user = await User.findOne({ firebaseUid: decoded.uid }).select("-fcmTokens").lean();
    if (!user) {
      ({ user } = await upsertUserFromToken(decoded));
    }
    if (user.status !== "active") {
      return {
        user: null,
        decoded: null,
        error: errorResponse("This account is deactivated.", 403, { code: "ACCOUNT_DISABLED" }),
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
    if (error instanceof AppError) {
      return {
        user: null,
        decoded: null,
        error: errorResponse(error.message, error.status, {
          code: error.code,
          headers: error.headers || undefined,
        }),
      };
    }
    if (isTransientDbError(error)) {
      return {
        user: null,
        decoded: null,
        error: errorResponse("Database is temporarily unavailable. Please try again.", 503, {
          code: "SERVICE_UNAVAILABLE",
          headers: { "Retry-After": "3" },
        }),
      };
    }
    console.error(
      "REQUIRE STUDENT ERROR:",
      error?.name || "Error",
      sanitizeServerText(error?.message)
    );
    return {
      user: null,
      decoded: null,
      error: errorResponse("Authentication check failed.", 500),
    };
  }
}

/**
 * Verifies an authenticated administrator using Bornoza's server-side admin guard.
 */
export async function requireAdmin(req, { limit = 40 } = {}) {
  const limited = checkRateLimit(req, limit);
  if (limited) return { adminUid: null, error: limited };

  try {
    const caller = await resolveAdminCaller(req, { rethrowServerErrors: true });
    if (!caller.authenticated) {
      return {
        adminUid: null,
        error: errorResponse("Missing or invalid authentication token.", 401, {
          code: "UNAUTHORIZED",
        }),
      };
    }
    if (!caller.isAdmin) {
      return {
        adminUid: null,
        error: errorResponse("Admin access is required.", 403, { code: "FORBIDDEN" }),
      };
    }
    return { adminUid: caller.uid || "", error: null };
  } catch (error) {
    if (error instanceof AppError) {
      return {
        adminUid: null,
        error: errorResponse(error.message, error.status, { code: error.code }),
      };
    }
    if (isTransientDbError(error)) {
      return {
        adminUid: null,
        error: errorResponse("Database is temporarily unavailable. Please try again.", 503, {
          code: "SERVICE_UNAVAILABLE",
          headers: { "Retry-After": "3" },
        }),
      };
    }
    console.error("REQUIRE ADMIN ERROR:", error?.name || "Error", sanitizeServerText(error?.message));
    return {
      adminUid: null,
      error: errorResponse("Admin verification failed.", 500),
    };
  }
}

/**
 * Safely parses a JSON object request body, returning a 400 NextResponse on invalid JSON.
 */
export async function readJsonBody(req) {
  try {
    const body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return { body: null, error: errorResponse("Invalid JSON request body.", 400) };
    }
    return { body, error: null };
  } catch {
    return { body: null, error: errorResponse("Invalid JSON request body.", 400) };
  }
}

export function serverErrorResponse(label, error, fallbackMessage) {
  if (isTransientDbError(error)) {
    return errorResponse("Database is temporarily unavailable. Please try again.", 503, {
      code: "SERVICE_UNAVAILABLE",
      headers: { "Retry-After": "3" },
    });
  }
  console.error(label, error?.name || "Error", error?.code || "", sanitizeServerText(error?.message));
  return errorResponse(fallbackMessage, 500);
}
