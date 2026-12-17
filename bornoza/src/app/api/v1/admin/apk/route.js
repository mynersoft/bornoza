import { del, list } from "@vercel/blob";
import { getAdminApkStatus, getBlobReadWriteToken } from "@/lib/apkRelease";
import {
  APK_FIXED_FILENAME,
  isValidVercelBlobApkUrl,
  normalizeAndroidAppInfo,
} from "@/lib/apkReleaseUtils";
import { connectDB, invalidateServerCache } from "@/lib/connectDB";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import SiteSettings from "@/models/SiteSettings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function deleteAdminApkRelease({ adminUid = "" } = {}) {
  await connectDB();
  const existing = await SiteSettings.findOne({ key: "default" })
    .select("androidApp")
    .lean();
  const current = normalizeAndroidAppInfo(existing?.androidApp);

  const token = getBlobReadWriteToken();
  let deletedCount = 0;

  if (token) {
    const deleteSet = new Set();
    if (current.apkUrl && isValidVercelBlobApkUrl(current.apkUrl)) {
      deleteSet.add(current.apkUrl);
    }
    try {
      const res = await list({ token, limit: 100 });
      for (const blob of res?.blobs || []) {
        const pathname = String(blob?.pathname || "").toLowerCase();
        if (pathname.endsWith(".apk") && blob?.url) {
          deleteSet.add(blob.url);
        }
      }
    } catch (err) {
      console.warn("Vercel Blob list() failed while deleting APK:", err?.message || err);
    }

    const urls = Array.from(deleteSet);
    if (urls.length > 0) {
      await del(urls, { token });
      deletedCount = urls.length;
    }
  }

  await SiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        androidApp: {
          fileName: APK_FIXED_FILENAME,
          apkUrl: "",
          downloadUrl: "",
          blobPathname: "",
          versionName: current.versionName || "1.0.0",
          versionCode: current.versionCode || 1,
          fileSizeBytes: 0,
          releaseNotes: "",
          source: "github",
          uploadedBy: String(adminUid || ""),
          uploadedAt: null,
        },
        updatedBy: String(adminUid || ""),
      },
      $setOnInsert: { key: "default" },
    },
    { upsert: true, new: true, lean: true }
  );

  invalidateServerCache("public:android-app");
  invalidateServerCache("public:site-settings");

  return {
    deletedCount,
    ...(await getAdminApkStatus()),
  };
}

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const data = await getAdminApkStatus();
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/apk ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 20 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const data = await deleteAdminApkRelease({ adminUid });
    return ok(data);
  } catch (error) {
    return handleRouteError("DELETE /api/v1/admin/apk ERROR:", error, "Request failed.");
  }
}
