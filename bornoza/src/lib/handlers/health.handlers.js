import mongoose from "mongoose";
import { buildPublicApkDownloadTarget } from "../apkReleaseUtils.js";
import { connectDB, getDbDiagnostics } from "../db.js";
import { sanitizeServerText } from "../errorMapper.js";
import { adminAuth } from "../firebaseAdmin.js";
import { getPublicAppRelease, getStoredAndroidAppDoc } from "../../modules/admin/adminApk.service.js";
import { getPublicSiteSettings } from "../../modules/admin/adminSettings.service.js";
import { getServerPublicCatalog } from "../../modules/public/publicCatalog.service.js";

export async function getHealth() {
  const status = {
    ok: true,
    firebaseAdmin: "ready",
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
    mongodb: "connected",
    mongoPingMs: null,
    dbDiagnostics: null,
    region: process.env.VERCEL_REGION || "local",
  };

  try {
    adminAuth();
  } catch (err) {
    status.ok = false;
    status.firebaseAdmin = sanitizeServerText(err?.message || "misconfigured");
  }

  try {
    const start = Date.now();
    await connectDB();
    if (mongoose.connection?.db) {
      await mongoose.connection.db.admin().ping();
    }
    status.mongoPingMs = Date.now() - start;
  } catch (err) {
    status.ok = false;
    status.mongodb = sanitizeServerText(err?.message || "connection failed");
  }

  status.dbDiagnostics = getDbDiagnostics();

  return Response.json(status, {
    status: status.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}

export async function getSiteSettingsHandler() {
  const settings = await getPublicSiteSettings();
  return Response.json(
    { success: true, data: settings },
    {
      headers: {
        "Cache-Control": "public, max-age=30, s-maxage=60, stale-while-revalidate=120",
      },
    }
  );
}

export async function getPublicAppReleaseHandler() {
  const release = await getPublicAppRelease();
  return Response.json(
    { success: true, data: release },
    {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    }
  );
}

export async function downloadPublicApk() {
  let target = buildPublicApkDownloadTarget(null);
  try {
    const info = await getStoredAndroidAppDoc();
    target = buildPublicApkDownloadTarget(info);
  } catch {
    // Fallback cleanly to official GitHub release if DB is unreachable
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
    },
  });
}

export async function getPublicCatalog() {
  const data = await getServerPublicCatalog();
  return Response.json(
    {
      success: true,
      data,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
