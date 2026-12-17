import { handleUpload } from "@vercel/blob/client";
import { finalizeApkRelease, getBlobReadWriteToken } from "@/lib/apkRelease";
import {
  APK_ALLOWED_CONTENT_TYPES,
  APK_FIXED_FILENAME,
  APK_MAX_BYTES,
  validateApkUploadMeta,
} from "@/lib/apkReleaseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  readJson,
  requireRateLimit,
  resolveAdminCaller,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req) {
  try {
    const limited = requireRateLimit(req, 30);
    if (limited) return limited;
    const body = await readJson(req);
    const token = getBlobReadWriteToken();
    if (!token) {
      throw new AppError(
        503,
        "BLOB_NOT_CONFIGURED",
        "Vercel Blob storage is not configured. Connect a Vercel Blob Store (BLOB_READ_WRITE_TOKEN) in your Vercel project settings."
      );
    }

    let adminUid = "";
    if (body?.type !== "blob.upload-completed") {
      const caller = await resolveAdminCaller(req, { rethrowServerErrors: true });
      if (!caller.authenticated) {
        throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
      }
      if (!caller.isAdmin) {
        throw new AppError(403, "FORBIDDEN", "Admin access is required.");
      }
      adminUid = caller.uid || "";
    }

    const jsonResponse = await handleUpload({
      token,
      body,
      request: req,
      onBeforeGenerateToken: async (pathname, clientPayload) => {
        if (pathname !== APK_FIXED_FILENAME) {
          throw new AppError(400, "INVALID_APK_NAME", "Uploaded file must be named bornoza.apk.");
        }

        let parsedClientMeta = {};
        if (clientPayload) {
          try {
            parsedClientMeta = JSON.parse(clientPayload);
          } catch {
            parsedClientMeta = {};
          }
        }

        const meta = validateApkUploadMeta({
          fileName: parsedClientMeta.originalFileName || pathname,
          sizeBytes: parsedClientMeta.fileSizeBytes || 0,
          versionName: parsedClientMeta.versionName || "1.0.0",
          versionCode: parsedClientMeta.versionCode || 1,
          releaseNotes: parsedClientMeta.releaseNotes || "",
        });

        return {
          allowedContentTypes: APK_ALLOWED_CONTENT_TYPES,
          maximumSizeInBytes: APK_MAX_BYTES,
          addRandomSuffix: false,
          allowOverwrite: true,
          cacheControlMaxAge: 60,
          tokenPayload: JSON.stringify({
            adminUid,
            versionName: meta.versionName,
            versionCode: meta.versionCode,
            releaseNotes: meta.releaseNotes,
            fileSizeBytes: meta.sizeBytes,
          }),
        };
      },
      onUploadCompleted: async ({ blob, tokenPayload }) => {
        let meta = {};
        if (tokenPayload) {
          try {
            meta = JSON.parse(tokenPayload);
          } catch {
            meta = {};
          }
        }
        await finalizeApkRelease({
          adminUid: meta.adminUid || "",
          blobUrl: blob.url,
          downloadUrl: blob.downloadUrl,
          pathname: blob.pathname || APK_FIXED_FILENAME,
          versionName: meta.versionName || "1.0.0",
          versionCode: meta.versionCode || 1,
          releaseNotes: meta.releaseNotes || "",
          fileSizeBytes: meta.fileSizeBytes || 0,
        });
      },
    });

    return Response.json(jsonResponse, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/apk/upload ERROR:", error, "Request failed.");
  }
}
