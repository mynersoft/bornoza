import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  APK_FIXED_FILENAME,
  APK_MAX_BYTES,
  DEFAULT_GITHUB_APK_URL,
  PUBLIC_APK_DOWNLOAD_PATH,
  buildPublicApkDownloadTarget,
  buildPublicAppReleasePayload,
  collectObsoleteApkTargets,
  isValidVercelBlobApkUrl,
  normalizeAndroidAppInfo,
  validateApkUploadMeta,
} from "../src/lib/apkReleaseUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("validateApkUploadMeta enforces .apk extension, size limit, and fixed bornoza.apk name", () => {
  const meta = validateApkUploadMeta({
    fileName: "bornoza-release-v2.4.apk",
    sizeBytes: 42 * 1024 * 1024,
    versionName: "2.4.0",
    versionCode: 24,
    releaseNotes: "Improved SRS sync",
  });

  assert.equal(meta.fileName, APK_FIXED_FILENAME);
  assert.equal(meta.fileName, "bornoza.apk");
  assert.equal(meta.versionName, "2.4.0");
  assert.equal(meta.versionCode, 24);
  assert.equal(meta.releaseNotes, "Improved SRS sync");

  assert.throws(
    () => validateApkUploadMeta({ fileName: "app.zip", sizeBytes: 1024 }),
    /valid Android \.apk/i
  );

  assert.throws(
    () => validateApkUploadMeta({ fileName: "bornoza.apk", sizeBytes: APK_MAX_BYTES + 1 }),
    /maximum allowed size/i
  );
});

test("isValidVercelBlobApkUrl accepts Vercel Blob HTTPS URLs and rejects untrusted URLs", () => {
  assert.equal(
    isValidVercelBlobApkUrl("https://abc123.public.blob.vercel-storage.com/bornoza.apk"),
    true
  );
  assert.equal(
    isValidVercelBlobApkUrl("http://abc123.public.blob.vercel-storage.com/bornoza.apk"),
    false
  );
  assert.equal(isValidVercelBlobApkUrl("https://evil.example.com/bornoza.apk"), false);
  assert.equal(isValidVercelBlobApkUrl("javascript:alert(1)"), false);
  assert.equal(isValidVercelBlobApkUrl(""), false);
});

test("normalizeAndroidAppInfo, buildPublicApkDownloadTarget, and buildPublicAppReleasePayload resolve Vercel Blob and GitHub fallback", () => {
  const fallbackInfo = normalizeAndroidAppInfo(null);
  assert.equal(fallbackInfo.fileName, "bornoza.apk");
  assert.equal(fallbackInfo.source, "github");
  assert.equal(fallbackInfo.hasVercelBlobApk, false);
  assert.equal(buildPublicApkDownloadTarget(null), DEFAULT_GITHUB_APK_URL);

  const fallbackPayload = buildPublicAppReleasePayload(null);
  assert.equal(fallbackPayload.downloadUrl, PUBLIC_APK_DOWNLOAD_PATH);
  assert.equal(fallbackPayload.directBlobUrl, null);
  assert.equal(fallbackPayload.source, "github");

  const blobDoc = {
    apkUrl: "https://xyz999.public.blob.vercel-storage.com/bornoza.apk",
    downloadUrl: "https://xyz999.public.blob.vercel-storage.com/bornoza.apk?download=1",
    blobPathname: "bornoza.apk",
    versionName: "2.1.0",
    versionCode: 21,
    fileSizeBytes: 38 * 1024 * 1024,
    releaseNotes: "Offline vocab decks",
    uploadedAt: "2026-12-03T10:00:00.000Z",
  };

  const blobInfo = normalizeAndroidAppInfo(blobDoc);
  assert.equal(blobInfo.source, "vercel_blob");
  assert.equal(blobInfo.hasVercelBlobApk, true);
  assert.equal(blobInfo.fileName, "bornoza.apk");
  assert.equal(blobInfo.fileSizeLabel, "38.0 MB");

  const target = buildPublicApkDownloadTarget(blobDoc);
  assert.match(target, /^https:\/\/xyz999\.public\.blob\.vercel-storage\.com\/bornoza\.apk\?download=1&v=21-/);

  const publicPayload = buildPublicAppReleasePayload(blobDoc);
  assert.equal(publicPayload.source, "vercel_blob");
  assert.equal(publicPayload.hasVercelBlobApk, true);
  assert.equal(publicPayload.fileName, "bornoza.apk");
  assert.equal(publicPayload.downloadUrl, PUBLIC_APK_DOWNLOAD_PATH);
  assert.equal(publicPayload.directBlobUrl, blobDoc.downloadUrl);
});

test("collectObsoleteApkTargets marks previous and stale .apk blobs for deletion while keeping active bornoza.apk", () => {
  const keepUrl = "https://store1.public.blob.vercel-storage.com/bornoza.apk";
  const previousUrl = "https://store1.public.blob.vercel-storage.com/old-bornoza-123.apk";
  const staleUrl = "https://store1.public.blob.vercel-storage.com/releases/bornoza-v1.apk";
  const nonApkUrl = "https://store1.public.blob.vercel-storage.com/images/banner.png";

  const obsolete = collectObsoleteApkTargets({
    previousUrl,
    keepUrl,
    keepPathname: "bornoza.apk",
    blobs: [
      { url: keepUrl, pathname: "bornoza.apk" },
      { url: staleUrl, pathname: "releases/bornoza-v1.apk" },
      { url: nonApkUrl, pathname: "images/banner.png" },
    ],
  });

  assert.deepEqual(obsolete.sort(), [previousUrl, staleUrl].sort());
  assert.equal(obsolete.includes(keepUrl), false);
  assert.equal(obsolete.includes(nonApkUrl), false);
});

test("Admin APK routes enforce admin auth, fixed bornoza.apk pathname, and overwrite behavior", () => {
  const adminHandlersSrc = fs.readFileSync(
    path.join(__dirname, "../src/lib/handlers/adminV1.handlers.js"),
    "utf8"
  );

  for (const handlerName of ["getAdminV1Apk", "postAdminV1ApkFinalize", "deleteAdminV1Apk"]) {
    const idx = adminHandlersSrc.indexOf(handlerName);
    assert.notEqual(idx, -1, `Expected handler ${handlerName} in adminV1.handlers.js`);
    const slice = adminHandlersSrc.slice(idx, idx + 120);
    assert.match(slice, /withAdmin\(/, `Handler ${handlerName} must enforce withAdmin`);
  }

  const uploadIdx = adminHandlersSrc.indexOf("postAdminV1ApkUpload");
  const finalizeIdx = adminHandlersSrc.indexOf("postAdminV1ApkFinalize");
  assert.notEqual(uploadIdx, -1, "Expected postAdminV1ApkUpload in adminV1.handlers.js");
  assert.notEqual(finalizeIdx, -1, "Expected postAdminV1ApkFinalize in adminV1.handlers.js");
  const uploadSlice = adminHandlersSrc.slice(uploadIdx, finalizeIdx);
  assert.match(uploadSlice, /resolveAdminCaller\(/);
  assert.match(uploadSlice, /pathname !== APK_FIXED_FILENAME/);
  assert.match(uploadSlice, /addRandomSuffix:\s*false/);
  assert.match(uploadSlice, /allowOverwrite:\s*true/);

  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/v1/admin/apk/route.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/v1/admin/apk/upload/route.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/v1/admin/apk/finalize/route.js")));
  const apkRoutePath = path.join(__dirname, "../src/app/bornoza.apk/route.js");
  assert.ok(fs.existsSync(apkRoutePath));
  const apkRouteSrc = fs.readFileSync(apkRoutePath, "utf8");
  assert.match(apkRouteSrc, /export const maxDuration = 30;/);
});
