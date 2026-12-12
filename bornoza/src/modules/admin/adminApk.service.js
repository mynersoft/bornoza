import { del, getDownloadUrl, list } from "@vercel/blob";
import {
  APK_FIXED_FILENAME,
  buildPublicAppReleasePayload,
  collectObsoleteApkTargets,
  isValidVercelBlobApkUrl,
  normalizeAndroidAppInfo,
  validateApkUploadMeta,
} from "../../lib/apkReleaseUtils.js";
import { connectDB, getOrSetServerCache, invalidateServerCache } from "../../lib/db.js";
import { AppError } from "../../lib/errors.js";
import SiteSettings from "../../models/SiteSettings.js";

export function getBlobReadWriteToken() {
  return String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();
}

export function hasVercelBlobConfigured() {
  return Boolean(getBlobReadWriteToken());
}

export async function getStoredAndroidAppDoc() {
  return getOrSetServerCache("public:android-app", 60_000, async () => {
    await connectDB();
    const doc = await SiteSettings.findOne({ key: "default" })
      .select("androidApp")
      .lean();
    return normalizeAndroidAppInfo(doc?.androidApp);
  });
}

export async function getPublicAppRelease() {
  try {
    const info = await getStoredAndroidAppDoc();
    return buildPublicAppReleasePayload(info);
  } catch {
    return buildPublicAppReleasePayload(null);
  }
}

export async function getAdminApkStatus() {
  const release = await getStoredAndroidAppDoc();
  return {
    blobConfigured: hasVercelBlobConfigured(),
    release,
    publicInfo: buildPublicAppReleasePayload(release),
  };
}

async function cleanupOtherApkBlobs({ keepUrl, keepPathname, previousUrl }) {
  const token = getBlobReadWriteToken();
  if (!token) return 0;

  let listedBlobs = [];
  try {
    const res = await list({ token, limit: 100 });
    listedBlobs = Array.isArray(res?.blobs) ? res.blobs : [];
  } catch (err) {
    console.warn("Vercel Blob list() skipped during APK cleanup:", err?.message || err);
  }

  const toDelete = collectObsoleteApkTargets({
    blobs: listedBlobs,
    previousUrl,
    keepUrl,
    keepPathname,
  });

  if (toDelete.length === 0) return 0;

  try {
    await del(toDelete, { token });
    return toDelete.length;
  } catch (err) {
    console.error("Failed to delete old APK blob(s):", err?.message || err);
    return 0;
  }
}

export async function finalizeApkRelease({
  adminUid = "",
  blobUrl = "",
  downloadUrl = "",
  pathname = APK_FIXED_FILENAME,
  versionName = "1.0.0",
  versionCode = 1,
  releaseNotes = "",
  fileSizeBytes = 0,
} = {}) {
  const cleanUrl = String(blobUrl || "").trim();
  if (!isValidVercelBlobApkUrl(cleanUrl)) {
    throw new AppError(
      400,
      "INVALID_BLOB_URL",
      "Uploaded APK URL must belong to the configured Vercel Blob store."
    );
  }

  const meta = validateApkUploadMeta({
    fileName: APK_FIXED_FILENAME,
    sizeBytes: fileSizeBytes,
    versionName,
    versionCode,
    releaseNotes,
  });

  await connectDB();
  const existing = await SiteSettings.findOne({ key: "default" })
    .select("androidApp")
    .lean();
  const previousUrl = String(existing?.androidApp?.apkUrl || "").trim();

  const resolvedDownloadUrl = isValidVercelBlobApkUrl(downloadUrl)
    ? String(downloadUrl).trim()
    : getDownloadUrl(cleanUrl);

  const now = new Date();
  const nextAndroidApp = {
    fileName: APK_FIXED_FILENAME,
    apkUrl: cleanUrl,
    downloadUrl: resolvedDownloadUrl,
    blobPathname: String(pathname || APK_FIXED_FILENAME).trim() || APK_FIXED_FILENAME,
    versionName: meta.versionName,
    versionCode: meta.versionCode,
    fileSizeBytes: meta.sizeBytes,
    releaseNotes: meta.releaseNotes,
    source: "vercel_blob",
    uploadedBy: String(adminUid || ""),
    uploadedAt: now,
  };

  await SiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        androidApp: nextAndroidApp,
        updatedBy: String(adminUid || ""),
      },
      $setOnInsert: { key: "default" },
    },
    { upsert: true, new: true, lean: true }
  );

  const deletedOldCount = await cleanupOtherApkBlobs({
    keepUrl: cleanUrl,
    keepPathname: nextAndroidApp.blobPathname,
    previousUrl,
  });

  invalidateServerCache("public:android-app");
  invalidateServerCache("public:site-settings");

  return {
    deletedOldCount,
    ...(await getAdminApkStatus()),
  };
}

export async function deleteAdminApkRelease({ adminUid = "" } = {}) {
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
