import { AppError } from "./errors.js";

export const APK_FIXED_FILENAME = "bornoza.apk";
export const APK_MAX_BYTES = 250 * 1024 * 1024; // 250 MB
export const DEFAULT_GITHUB_APK_URL =
  "https://github.com/mynersoft/bornoza/releases/latest/download/bornoza.apk";
export const DEFAULT_GITHUB_RELEASES_URL =
  "https://github.com/mynersoft/bornoza/releases";
export const PUBLIC_APK_DOWNLOAD_PATH = "/api/v1/public/download/bornoza.apk";

export const APK_ALLOWED_CONTENT_TYPES = [
  "application/vnd.android.package-archive",
  "application/octet-stream",
  "application/zip",
  "application/x-zip-compressed",
];

export function formatApkBytes(bytes) {
  const n = Number(bytes || 0);
  if (!Number.isFinite(n) || n <= 0) return "";
  const mb = n / (1024 * 1024);
  if (mb >= 1) {
    return `${mb.toFixed(1)} MB`;
  }
  const kb = Math.max(1, Math.round(n / 1024));
  return `${kb} KB`;
}

export function cleanApkText(raw, maxLen, fallback = "") {
  if (raw === undefined || raw === null) return fallback;
  return String(raw)
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function validateApkUploadMeta({
  fileName = APK_FIXED_FILENAME,
  sizeBytes = 0,
  versionName = "1.0.0",
  versionCode = 1,
  releaseNotes = "",
} = {}) {
  const cleanName = String(fileName || "").trim().toLowerCase();
  if (!cleanName.endsWith(".apk")) {
    throw new AppError(400, "INVALID_APK_FILE", "Please select a valid Android .apk file.");
  }

  const bytes = Number(sizeBytes || 0);
  if (bytes < 0 || !Number.isFinite(bytes)) {
    throw new AppError(400, "INVALID_APK_SIZE", "APK file size is invalid.");
  }
  if (bytes > APK_MAX_BYTES) {
    throw new AppError(
      400,
      "APK_TOO_LARGE",
      `APK exceeds the maximum allowed size (${Math.round(APK_MAX_BYTES / (1024 * 1024))} MB).`
    );
  }

  const cleanVersion = cleanApkText(versionName, 40, "1.0.0") || "1.0.0";
  const parsedCode = Math.round(Number(versionCode || 1));
  const safeCode = Number.isFinite(parsedCode) && parsedCode >= 1 ? Math.min(9999999, parsedCode) : 1;
  const cleanNotes = cleanApkText(releaseNotes, 1000, "");

  return {
    fileName: APK_FIXED_FILENAME,
    sizeBytes: Math.round(bytes),
    versionName: cleanVersion,
    versionCode: safeCode,
    releaseNotes: cleanNotes,
  };
}

export function isValidVercelBlobApkUrl(rawUrl) {
  const clean = String(rawUrl || "").trim();
  if (!clean) return false;
  try {
    const parsed = new URL(clean);
    if (parsed.protocol === "https:") {
      return parsed.hostname.endsWith(".blob.vercel-storage.com");
    }
    if (
      parsed.protocol === "http:" &&
      (parsed.hostname === "localhost" || parsed.hostname === "127.0.0.1") &&
      process.env.VERCEL_BLOB_API_URL
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export function normalizeAndroidAppInfo(raw) {
  const src = raw || {};
  const apkUrl = isValidVercelBlobApkUrl(src.apkUrl) ? String(src.apkUrl).trim() : "";
  const downloadUrl = isValidVercelBlobApkUrl(src.downloadUrl)
    ? String(src.downloadUrl).trim()
    : apkUrl;
  const hasVercelBlobApk = Boolean(apkUrl);
  const fileSizeBytes = hasVercelBlobApk ? Math.max(0, Number(src.fileSizeBytes || 0)) : 0;

  return {
    fileName: APK_FIXED_FILENAME,
    apkUrl,
    downloadUrl,
    blobPathname: hasVercelBlobApk ? String(src.blobPathname || APK_FIXED_FILENAME) : "",
    versionName: cleanApkText(src.versionName, 40, "1.0.0") || "1.0.0",
    versionCode: Math.max(1, Math.round(Number(src.versionCode || 1) || 1)),
    fileSizeBytes,
    fileSizeLabel: fileSizeBytes > 0 ? formatApkBytes(fileSizeBytes) : "45 MB",
    releaseNotes: cleanApkText(src.releaseNotes, 1000, ""),
    source: hasVercelBlobApk ? "vercel_blob" : "github",
    hasVercelBlobApk,
    uploadedBy: String(src.uploadedBy || ""),
    uploadedAt: src.uploadedAt ? new Date(src.uploadedAt).toISOString() : null,
  };
}

export function buildPublicApkDownloadTarget(androidApp) {
  const info = normalizeAndroidAppInfo(androidApp);
  if (info.hasVercelBlobApk && info.downloadUrl) {
    const cacheTag = info.uploadedAt
      ? `${info.versionCode}-${new Date(info.uploadedAt).getTime()}`
      : String(info.versionCode);
    const sep = info.downloadUrl.includes("?") ? "&" : "?";
    return `${info.downloadUrl}${sep}v=${encodeURIComponent(cacheTag)}`;
  }
  return DEFAULT_GITHUB_APK_URL;
}

export function buildPublicAppReleasePayload(androidApp) {
  const info = normalizeAndroidAppInfo(androidApp);
  return {
    fileName: APK_FIXED_FILENAME,
    versionName: info.versionName,
    versionCode: info.versionCode,
    fileSizeBytes: info.fileSizeBytes,
    fileSizeLabel: info.fileSizeLabel,
    releaseNotes: info.releaseNotes,
    source: info.source,
    hasVercelBlobApk: info.hasVercelBlobApk,
    uploadedAt: info.uploadedAt,
    downloadUrl: PUBLIC_APK_DOWNLOAD_PATH,
    directBlobUrl: info.hasVercelBlobApk ? info.downloadUrl : null,
    fallbackGithubUrl: DEFAULT_GITHUB_APK_URL,
    releasesUrl: DEFAULT_GITHUB_RELEASES_URL,
  };
}

export function collectObsoleteApkTargets({
  blobs = [],
  previousUrl = "",
  keepUrl = "",
  keepPathname = APK_FIXED_FILENAME,
} = {}) {
  const targets = new Set();

  if (previousUrl && previousUrl !== keepUrl && isValidVercelBlobApkUrl(previousUrl)) {
    targets.add(previousUrl);
  }

  for (const blob of Array.isArray(blobs) ? blobs : []) {
    const url = String(blob?.url || "").trim();
    const pathname = String(blob?.pathname || "").trim();
    if (!url) continue;
    const isApk = pathname.toLowerCase().endsWith(".apk") || url.toLowerCase().includes(".apk");
    if (!isApk) continue;
    if (url !== keepUrl && pathname !== keepPathname) {
      targets.add(url);
    }
  }

  return Array.from(targets);
}
