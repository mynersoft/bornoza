import { AppError } from "./errors.js";
import { apiHandler } from "./apiHandler.js";
import { connectDB } from "./db.js";
import { adminAuth } from "./firebaseAdmin.js";
import User from "../models/User.js";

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
  if (decoded.email && decoded.email_verified && allowedEmails.includes(decoded.email.toLowerCase())) {
    return { isAdmin: true, authenticated: true, uid: decoded.uid };
  }

  try {
    await connectDB();
    const user = await User.findOne({ firebaseUid: decoded.uid })
      .select("status role")
      .lean();
    const ok = Boolean(user && user.status === "active" && user.role === "admin");
    return { isAdmin: ok, authenticated: true, uid: decoded.uid };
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

export function withAdmin(handler, { limit = 40 } = {}) {
  return apiHandler(async (request, context) => {
    const [caller] = await Promise.all([
      resolveAdminCaller(request, { rethrowServerErrors: true }),
      connectDB(),
    ]);
    if (!caller.authenticated) {
      throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
    }
    if (!caller.isAdmin) {
      throw new AppError(403, "FORBIDDEN", "Admin access is required.");
    }
    const response = await handler(request, { ...context, adminUid: caller.uid });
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
