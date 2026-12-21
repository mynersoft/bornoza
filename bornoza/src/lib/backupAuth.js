import crypto from "node:crypto";
import { connectDB } from "./connectDB.js";
import { clientIp } from "./rateLimit.js";
import { adminAuth, fail, requireRateLimit, resolveAdminCaller } from "./routeAuth.js";
import BackupAuditLog from "../models/BackupAuditLog.js";
import User from "../models/User.js";

function parseEmailList(raw) {
  return String(raw || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
}

export function getSuperAdminPolicySummary() {
  const superEmails = parseEmailList(process.env.SUPER_ADMIN_EMAILS);
  const adminEmails = parseEmailList(process.env.ADMIN_EMAILS);
  return {
    explicitSuperAdminConfigured: superEmails.length > 0,
    mode: superEmails.length > 0 ? "super_admin_emails" : "admin_role_fallback",
    superAdminCount: superEmails.length,
    adminEmailCount: adminEmails.length,
    cronSecretConfigured: Boolean(String(process.env.CRON_SECRET || "").trim()),
  };
}

export function safeSecretEqual(provided, expected) {
  const a = Buffer.from(String(provided || ""), "utf8");
  const b = Buffer.from(String(expected || ""), "utf8");
  if (a.length === 0 || b.length === 0 || a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

export async function recordBackupAudit({
  action,
  status = "ok",
  actorUid = "",
  actorEmail = "",
  ip = "",
  backupJobId = "",
  restoreMode = "",
  targetCollections = [],
  summary = "",
  details = null,
}) {
  try {
    await connectDB();
    await BackupAuditLog.create({
      action,
      status,
      actorUid: String(actorUid || "").slice(0, 128),
      actorEmail: String(actorEmail || "").slice(0, 160),
      ip: String(ip || "").slice(0, 64),
      backupJobId: String(backupJobId || "").slice(0, 64),
      restoreMode: String(restoreMode || "").slice(0, 40),
      targetCollections: Array.isArray(targetCollections)
        ? targetCollections.map((c) => String(c)).slice(0, 50)
        : [],
      summary: String(summary || "").slice(0, 600),
      details,
    });
  } catch (err) {
    console.warn("BackupAuditLog write skipped:", err?.message || err);
  }
}

async function resolveCallerEmail(req, callerUid) {
  if (callerUid === "admin-key") return "admin-key";
  try {
    const header = req.headers.get("authorization") || "";
    const match = header.match(/^Bearer (.+)$/i);
    if (match) {
      const decoded = await adminAuth().verifyIdToken(match[1], false);
      if (decoded?.email) return { email: String(decoded.email).toLowerCase(), decoded };
    }
  } catch {
    // Fallback to DB lookup below
  }
  try {
    await connectDB();
    const user = await User.findOne({ firebaseUid: callerUid }).select("email role status").lean();
    if (user?.email) {
      return { email: String(user.email).toLowerCase(), decoded: null, user };
    }
  } catch {
    // ignore
  }
  return { email: "", decoded: null };
}

/**
 * Enforces strict Super Admin access for all Backup & Recovery endpoints.
 * Reuses Bornoza's existing Firebase Admin + ADMIN_KEY + role authorization:
 * - If SUPER_ADMIN_EMAILS is configured, only those verified emails, decoded.superAdmin===true,
 *   or ADMIN_KEY are permitted.
 * - Otherwise falls back to existing verified Admin role / ADMIN_EMAILS so existing admins
 *   are not locked out while still logging every access attempt in BackupAuditLog.
 */
export async function requireSuperAdmin(req, { limit = 20, actionLabel = "backup_api" } = {}) {
  const limited = requireRateLimit(req, limit);
  if (limited) return { actor: null, error: limited };

  const ip = clientIp(req);
  const caller = await resolveAdminCaller(req, { rethrowServerErrors: true });

  if (!caller.authenticated) {
    return {
      actor: null,
      error: fail(401, "UNAUTHORIZED", "Missing or invalid authentication token."),
    };
  }

  if (!caller.isAdmin) {
    await recordBackupAudit({
      action: "access_denied",
      status: "warning",
      actorUid: caller.uid || "",
      ip,
      summary: `Non-admin blocked from ${actionLabel}.`,
    });
    return {
      actor: null,
      error: fail(403, "FORBIDDEN", "Super Admin access is required for Backup & Restore."),
    };
  }

  const emailInfo = await resolveCallerEmail(req, caller.uid);
  const actorEmail = typeof emailInfo === "string" ? emailInfo : emailInfo?.email || "";
  const decoded = typeof emailInfo === "object" ? emailInfo?.decoded : null;
  const superEmails = parseEmailList(process.env.SUPER_ADMIN_EMAILS);

  const isKeyCaller = caller.uid === "admin-key";
  const hasSuperClaim = decoded?.superAdmin === true;
  const emailInSuperList = Boolean(
    actorEmail &&
      (decoded ? decoded.email_verified !== false : true) &&
      superEmails.includes(actorEmail)
  );

  if (superEmails.length > 0 && !isKeyCaller && !hasSuperClaim && !emailInSuperList) {
    await recordBackupAudit({
      action: "access_denied",
      status: "warning",
      actorUid: caller.uid || "",
      actorEmail,
      ip,
      summary: `Admin without Super Admin privilege blocked from ${actionLabel}.`,
    });
    return {
      actor: null,
      error: fail(
        403,
        "SUPER_ADMIN_REQUIRED",
        "Only a Super Admin account listed in SUPER_ADMIN_EMAILS can perform backup or restore operations."
      ),
    };
  }

  return {
    actor: {
      uid: caller.uid || "",
      email: actorEmail,
      ip,
      isSuperAdmin: true,
      authSource: isKeyCaller ? "admin_key" : superEmails.length > 0 ? "super_admin" : "admin",
    },
    error: null,
  };
}

/**
 * Authorizes automatic backup cron invocations via timing-safe CRON_SECRET Bearer header
 * OR an interactive Super Admin session.
 */
export async function requireCronOrSuperAdmin(req) {
  const cronSecret = String(process.env.CRON_SECRET || "").trim();
  const authHeader = req.headers.get("authorization") || "";
  const match = authHeader.match(/^Bearer (.+)$/i);
  if (cronSecret && match && safeSecretEqual(match[1], cronSecret)) {
    return {
      actor: {
        uid: "cron-scheduler",
        email: "cron@system",
        ip: clientIp(req),
        isSuperAdmin: true,
        authSource: "cron_secret",
      },
      error: null,
    };
  }
  return requireSuperAdmin(req, { limit: 10, actionLabel: "backup_cron" });
}
