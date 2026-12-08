import React, { useCallback, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { upload } from "@vercel/blob/client";
import {
  AlertTriangle,
  CheckCircle2,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FileArchive,
  RefreshCw,
  Smartphone,
  Trash2,
} from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "../../components/common/UiPrimitives";
import { APP_DOWNLOAD_CONFIG } from "../../config/appDownload";
import { adminApi } from "../../lib/adminApi";
import { getBackendBaseUrl, getIdToken } from "../../lib/apiClient";
import { queryClient, queryKeys } from "../../lib/queryClient";
import type { AdminApkStatusResponse } from "../../types/admin";

const MAX_APK_BYTES = 250 * 1024 * 1024;

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 MB";
  const mb = bytes / (1024 * 1024);
  return mb >= 1 ? `${mb.toFixed(2)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export function AdminApkSection() {
  const [status, setStatus] = useState<AdminApkStatusResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [versionName, setVersionName] = useState("1.0.0");
  const [versionCode, setVersionCode] = useState("1");
  const [releaseNotes, setReleaseNotes] = useState("");

  const [uploading, setUploading] = useState(false);
  const [uploadProgress, setUploadProgress] = useState(0);
  const [deleting, setDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [copiedUrl, setCopiedUrl] = useState(false);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getApkStatus();
      setStatus(res);
      setVersionName(res.release.versionName || "1.0.0");
      setVersionCode(String(res.release.versionCode || 1));
      setReleaseNotes(res.release.releaseNotes || "");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load Android APK status.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
    return () => {
      abortControllerRef.current?.abort();
    };
  }, [load]);

  const handleFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    if (!file) return;
    if (!file.name.toLowerCase().endsWith(".apk")) {
      setBanner({ tone: "error", message: "Please select a valid Android .apk file." });
      return;
    }
    if (file.size <= 0 || file.size > MAX_APK_BYTES) {
      setBanner({
        tone: "error",
        message: "APK file must be non-empty and under 250 MB.",
      });
      return;
    }
    setSelectedFile(file);
    setBanner(null);
  };

  const handleUploadApk = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedFile) {
      setBanner({ tone: "error", message: "Choose a .apk file to upload first." });
      return;
    }
    if (!status?.blobConfigured) {
      setBanner({
        tone: "error",
        message:
          "Vercel Blob is not configured yet. Connect a Vercel Blob store (BLOB_READ_WRITE_TOKEN) in Vercel Dashboard first.",
      });
      return;
    }

    const parsedCode = Math.max(1, Math.round(Number(versionCode) || 1));
    const cleanVersion = versionName.trim() || "1.0.0";
    const cleanNotes = releaseNotes.trim();

    setUploading(true);
    setUploadProgress(0);
    setBanner(null);
    const controller = new AbortController();
    abortControllerRef.current = controller;

    try {
      const token = await getIdToken(true);
      const handleUploadUrl = `${getBackendBaseUrl()}/api/v1/admin/apk/upload`;

      const blob = await upload(APP_DOWNLOAD_CONFIG.fileName, selectedFile, {
        access: "public",
        contentType: "application/vnd.android.package-archive",
        handleUploadUrl,
        headers: token ? { Authorization: `Bearer ${token}` } : undefined,
        clientPayload: JSON.stringify({
          originalFileName: selectedFile.name,
          fileSizeBytes: selectedFile.size,
          versionName: cleanVersion,
          versionCode: parsedCode,
          releaseNotes: cleanNotes,
        }),
        multipart: selectedFile.size > 8 * 1024 * 1024,
        abortSignal: controller.signal,
        onUploadProgress: (evt) => {
          setUploadProgress(Math.min(100, Math.round(evt.percentage || 0)));
        },
      });

      const finalized = await adminApi.finalizeApkUpload({
        blobUrl: blob.url,
        downloadUrl: blob.downloadUrl,
        pathname: blob.pathname || APP_DOWNLOAD_CONFIG.fileName,
        versionName: cleanVersion,
        versionCode: parsedCode,
        releaseNotes: cleanNotes,
        fileSizeBytes: selectedFile.size,
      });

      setStatus(finalized);
      setSelectedFile(null);
      if (fileInputRef.current) fileInputRef.current.value = "";
      queryClient.invalidateQueries({ queryKey: queryKeys.publicAppRelease() });

      const cleanupNote =
        finalized.deletedOldCount && finalized.deletedOldCount > 0
          ? ` Removed ${finalized.deletedOldCount} previous APK file(s) from Vercel Blob.`
          : " Any previous bornoza.apk was overwritten cleanly.";

      setBanner({
        tone: "success",
        message: `Uploaded bornoza.apk (v${cleanVersion} • ${formatBytes(selectedFile.size)}) to Vercel Blob.${cleanupNote}`,
      });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to upload bornoza.apk to Vercel Blob.",
      });
    } finally {
      setUploading(false);
      abortControllerRef.current = null;
    }
  };

  const handleDeleteApk = async () => {
    setDeleting(true);
    setBanner(null);
    try {
      const res = await adminApi.deleteApkRelease();
      setStatus(res);
      setConfirmDelete(false);
      queryClient.invalidateQueries({ queryKey: queryKeys.publicAppRelease() });
      setBanner({
        tone: "success",
        message:
          "Deleted Vercel-hosted bornoza.apk. The /download page now falls back to GitHub Releases.",
      });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to delete APK.",
      });
    } finally {
      setDeleting(false);
    }
  };

  const copyDownloadLink = async () => {
    const fullUrl =
      typeof window !== "undefined"
        ? `${window.location.origin}${APP_DOWNLOAD_CONFIG.directRootApkPath}`
        : `https://bornoza.vercel.app${APP_DOWNLOAD_CONFIG.directRootApkPath}`;
    try {
      await navigator.clipboard.writeText(fullUrl);
      setCopiedUrl(true);
      window.setTimeout(() => setCopiedUrl(false), 2000);
    } catch {
      // ignore clipboard restrictions
    }
  };

  if (loading && !status) return <LoadingSkeleton rows={4} />;
  if (error && !status) return <ErrorCard message={error} onRetry={load} />;
  if (!status) return null;

  const { release, blobConfigured } = status;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Android App Release (bornoza.apk on Vercel)
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Upload a new Android APK directly to Vercel Blob storage as{" "}
            <span className="font-mono font-bold text-[#0E6B3B] dark:text-emerald-300">
              bornoza.apk
            </span>
            . Every new upload automatically replaces/deletes the previous APK.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Link
            to="/download"
            target="_blank"
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            Preview /download <ExternalLink className="h-3.5 w-3.5" />
          </Link>
          <button
            type="button"
            onClick={load}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>
        </div>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {!blobConfigured && (
        <div className="rounded-3xl border border-amber-200 bg-amber-50/80 p-5 text-xs text-amber-950 dark:border-amber-900/60 dark:bg-amber-950/30 dark:text-amber-100">
          <div className="flex items-start gap-3">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
            <div className="space-y-1.5">
              <p className="font-display text-sm font-extrabold">
                Vercel Blob Storage Token Not Detected (BLOB_READ_WRITE_TOKEN)
              </p>
              <p className="leading-relaxed">
                To upload large Android APKs directly on Vercel, open your Vercel project dashboard{" "}
                <strong>Storage → Create Database → Blob</strong> and connect it to this project.
                Vercel will automatically inject{" "}
                <code className="rounded bg-amber-100 px-1.5 py-0.5 font-mono font-bold dark:bg-amber-900/50">
                  BLOB_READ_WRITE_TOKEN
                </code>{" "}
                for production &amp; preview deployments. Until then,{" "}
                <span className="font-mono font-bold">/download</span> serves your GitHub Release
                fallback.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* Active APK Status Card */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-5 dark:border-slate-800">
          <div className="flex items-center gap-3.5">
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]">
              <Smartphone className="h-6 w-6" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                  {release.fileName}
                </h3>
                {release.hasVercelBlobApk ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    <CheckCircle2 className="h-3 w-3" /> Hosted on Vercel Blob
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-bold text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                    GitHub Releases Fallback
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Package: <span className="font-mono">{APP_DOWNLOAD_CONFIG.packageName}</span> •
                Version {release.versionName} (Build #{release.versionCode})
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={copyDownloadLink}
              className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200 dark:hover:bg-slate-800"
            >
              <Copy className="h-3.5 w-3.5" />
              {copiedUrl ? "Copied!" : "Copy /bornoza.apk URL"}
            </button>
            <a
              href={APP_DOWNLOAD_CONFIG.publicApkDownloadPath}
              download="bornoza.apk"
              className="inline-flex items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-3.5 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
            >
              <Download className="h-3.5 w-3.5" />
              Test Download
            </a>
          </div>
        </div>

        <div className="mt-5 grid gap-3 text-xs sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold text-slate-500">Served Filename</p>
            <p className="mt-1 font-mono font-extrabold text-slate-900 dark:text-white">
              {release.fileName}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold text-slate-500">File Size</p>
            <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
              {release.hasVercelBlobApk ? formatBytes(release.fileSizeBytes) : "~45 MB (GitHub)"}
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold text-slate-500">Version</p>
            <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
              v{release.versionName} ({release.versionCode})
            </p>
          </div>
          <div className="rounded-2xl border border-slate-100 bg-slate-50/70 p-3.5 dark:border-slate-800 dark:bg-slate-900/60">
            <p className="text-[11px] font-semibold text-slate-500">Last Uploaded</p>
            <p className="mt-1 font-extrabold text-slate-900 dark:text-white">
              {release.uploadedAt
                ? new Date(release.uploadedAt).toLocaleString()
                : "Not uploaded yet"}
            </p>
          </div>
        </div>

        {release.hasVercelBlobApk && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-100 bg-slate-50/60 px-4 py-3 text-xs dark:border-slate-800 dark:bg-slate-900/40">
            <div className="min-w-0 flex-1">
              <span className="font-bold text-slate-700 dark:text-slate-300">Blob URL: </span>
              <a
                href={release.downloadUrl || release.apkUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="break-all font-mono text-[11px] text-[#0E6B3B] hover:underline dark:text-emerald-300"
              >
                {release.apkUrl}
              </a>
            </div>

            {!confirmDelete ? (
              <button
                type="button"
                onClick={() => setConfirmDelete(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-rose-200 bg-rose-50 px-3 py-1.5 font-bold text-rose-700 hover:bg-rose-100 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-300"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Delete Old APK
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <span className="font-bold text-rose-600 dark:text-rose-400">
                  Remove from Vercel Blob?
                </span>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={handleDeleteApk}
                  className="rounded-xl bg-rose-600 px-3 py-1.5 font-bold text-white hover:bg-rose-700 disabled:opacity-50"
                >
                  {deleting ? "Deleting..." : "Confirm Delete"}
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(false)}
                  className="rounded-xl border border-slate-200 px-3 py-1.5 font-bold text-slate-600 dark:border-slate-700 dark:text-slate-300"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Upload Form */}
      <form
        onSubmit={handleUploadApk}
        className="rounded-3xl border border-slate-200 bg-white p-6 text-xs dark:border-slate-800 dark:bg-[#111827]"
      >
        <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
          <CloudUpload className="h-4 w-4 text-[#0E6B3B]" />
          Upload New bornoza.apk
        </h3>
        <p className="mt-1 text-slate-500 dark:text-slate-400">
          Any filename you select is saved and served cleanly as{" "}
          <span className="font-mono font-bold">bornoza.apk</span>. Uploading a new file replaces
          and deletes the old APK automatically.
        </p>

        <div className="mt-5 space-y-4">
          <label className="flex cursor-pointer flex-col items-center justify-center rounded-3xl border-2 border-dashed border-slate-300 bg-slate-50/70 px-6 py-8 text-center transition hover:border-[#0E6B3B] hover:bg-emerald-50/30 dark:border-slate-700 dark:bg-slate-900/50 dark:hover:border-emerald-500">
            <input
              ref={fileInputRef}
              type="file"
              accept=".apk,application/vnd.android.package-archive"
              onChange={handleFilePick}
              disabled={uploading}
              className="hidden"
            />
            <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#E6F4EC] text-[#0E6B3B] dark:bg-[#133A29] dark:text-[#34D399]">
              <FileArchive className="h-6 w-6" />
            </div>
            {selectedFile ? (
              <div className="mt-3 space-y-1">
                <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  {selectedFile.name} → will be saved as{" "}
                  <span className="font-mono text-[#0E6B3B] dark:text-emerald-300">
                    bornoza.apk
                  </span>
                </p>
                <p className="text-xs font-semibold text-slate-500">
                  Size: {formatBytes(selectedFile.size)} • Ready to upload to Vercel Blob
                </p>
              </div>
            ) : (
              <div className="mt-3 space-y-1">
                <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                  Click to choose an Android .apk file
                </p>
                <p className="text-xs text-slate-500">
                  Direct client-to-Vercel Blob multipart upload • Up to 250 MB
                </p>
              </div>
            )}
          </label>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1 block font-bold">Version Name</label>
              <input
                value={versionName}
                onChange={(e) => setVersionName(e.target.value)}
                placeholder="e.g. 1.2.0"
                maxLength={40}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Version Code (Build #)</label>
              <input
                type="number"
                min={1}
                value={versionCode}
                onChange={(e) => setVersionCode(e.target.value)}
                required
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div>
            <label className="mb-1 block font-bold">Release Notes (shown on /download)</label>
            <textarea
              rows={3}
              value={releaseNotes}
              onChange={(e) => setReleaseNotes(e.target.value)}
              maxLength={1000}
              placeholder="e.g. Improved AI speaking speed, updated offline vocabulary flashcards, and bug fixes."
              className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
            />
          </div>

          {uploading && (
            <div className="space-y-1.5 rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 dark:border-emerald-900/50 dark:bg-emerald-950/30">
              <div className="flex items-center justify-between font-bold text-[#0E6B3B] dark:text-emerald-300">
                <span>Uploading bornoza.apk to Vercel Blob...</span>
                <span>{uploadProgress}%</span>
              </div>
              <div className="h-2.5 w-full overflow-hidden rounded-full bg-emerald-100 dark:bg-slate-800">
                <div
                  className="h-full rounded-full bg-[#0E6B3B] transition-all duration-200 dark:bg-emerald-400"
                  style={{ width: `${uploadProgress}%` }}
                />
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-end gap-3 pt-1">
            {uploading && (
              <button
                type="button"
                onClick={() => abortControllerRef.current?.abort()}
                className="rounded-2xl border border-slate-200 px-4 py-2.5 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
              >
                Cancel Upload
              </button>
            )}
            <button
              type="submit"
              disabled={uploading || !selectedFile || !blobConfigured}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 font-bold text-white hover:bg-[#0B552F] disabled:cursor-not-allowed disabled:opacity-50"
            >
              <CloudUpload className="h-4 w-4" />
              {uploading ? `Uploading (${uploadProgress}%)...` : "Upload & Replace bornoza.apk"}
            </button>
          </div>
        </div>
      </form>
    </div>
  );
}
