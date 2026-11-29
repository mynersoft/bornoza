import { v2 as cloudinary } from "cloudinary";
import { AppError } from "./errors.js";
import {
  AVATAR_FALLBACK_MAX_BYTES,
  MEDIA_UPLOAD_RULES,
  buildSignedUploadParams,
  validateMediaUpload,
  validateStudentAvatarUpload,
} from "./courseUtils.js";
import {
  buildSafePdfFilename,
  hasPdfMagicBytes,
  isSafeExternalPdfUrl,
  parseCloudinaryUrl,
} from "./coursePdfUtils.js";

export { validateMediaUpload, validateStudentAvatarUpload };

let cloudinaryConfigured = false;

function getCloudinaryCredentials() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "Cloudinary media storage is not configured on the server."
    );
  }
  return { cloudName, apiKey, apiSecret };
}

function ensureCloudinary() {
  const creds = getCloudinaryCredentials();
  if (!cloudinaryConfigured) {
    cloudinary.config({
      cloud_name: creds.cloudName,
      api_key: creds.apiKey,
      api_secret: creds.apiSecret,
      secure: true,
    });
    cloudinaryConfigured = true;
  }
  return creds;
}

export async function uploadCourseMedia({ buffer, mediaType, mimeType = "", fileName = "" }) {
  const { type, rule, ext } = validateMediaUpload({
    mediaType,
    mimeType,
    fileName,
    sizeBytes: buffer?.length || 0,
  });

  ensureCloudinary();

  const safeSlug =
    String(fileName || type)
      .replace(/\.[a-z0-9]+$/i, "")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 48) || type;

  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const publicId =
    type === "pdf"
      ? `${rule.folder}/${safeSlug}-${uniqueSuffix}${ext || ".pdf"}`
      : `${rule.folder}/${safeSlug}-${uniqueSuffix}`;

  const result = await new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: rule.resourceType,
        public_id: publicId,
        overwrite: false,
        use_filename: false,
      },
      (err, res) => (err ? reject(err) : resolve(res))
    );
    uploadStream.end(buffer);
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    mediaType: type,
    resourceType: rule.resourceType,
    bytes: Number(result.bytes || buffer.length || 0),
    durationSeconds: Math.max(0, Math.round(Number(result.duration || 0))),
  };
}

export function createSignedCourseMediaUploadParams({ mediaType }) {
  const { cloudName, apiKey, apiSecret } = getCloudinaryCredentials();
  return buildSignedUploadParams({
    mediaType,
    cloudName,
    apiKey,
    apiSecret,
  });
}

export async function deleteCourseMedia(publicId, mediaType = "image") {
  const cleanId = String(publicId || "").trim();
  if (!cleanId) return;
  try {
    ensureCloudinary();
  } catch {
    return;
  }
  const type = String(mediaType || "image").trim().toLowerCase();
  const resourceType = MEDIA_UPLOAD_RULES[type]?.resourceType || "image";
  try {
    await cloudinary.uploader.destroy(cleanId, {
      resource_type: resourceType,
      invalidate: true,
    });
  } catch (err) {
    console.error(`Cloudinary destroy failed for ${cleanId}:`, err?.message || err);
  }
}

export function hasCloudinaryConfig() {
  return Boolean(
    String(process.env.CLOUDINARY_CLOUD_NAME || "").trim() &&
      String(process.env.CLOUDINARY_API_KEY || "").trim() &&
      String(process.env.CLOUDINARY_API_SECRET || "").trim()
  );
}

export async function uploadStudentAvatar({ buffer, mimeType = "", fileName = "", userId = "" }) {
  const { mimeType: resolvedMime, bytes } = validateStudentAvatarUpload({
    mimeType,
    fileName,
    sizeBytes: buffer?.length || 0,
  });

  if (!hasCloudinaryConfig()) {
    if (bytes <= AVATAR_FALLBACK_MAX_BYTES) {
      const base64 = buffer.toString("base64");
      return {
        url: `data:${resolvedMime};base64,${base64}`,
        publicId: "",
        storage: "inline",
        bytes,
      };
    }
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "Cloudinary media storage is not configured on the server."
    );
  }

  ensureCloudinary();

  const safeUid =
    String(userId || "student")
      .toLowerCase()
      .replace(/[^a-z0-9_-]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || "student";
  const uniqueSuffix = `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const publicId = `english-ai/avatars/${safeUid}-${uniqueSuffix}`;

  const result = await new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "image",
        public_id: publicId,
        overwrite: false,
        use_filename: false,
        transformation: [
          { width: 512, height: 512, crop: "limit", quality: "auto:good" },
        ],
      },
      (err, res) => (err ? reject(err) : resolve(res))
    );
    uploadStream.end(buffer);
  });

  return {
    url: result.secure_url,
    publicId: result.public_id,
    storage: "cloudinary",
    bytes: Number(result.bytes || bytes),
  };
}

const MAX_PDF_PROXY_BYTES = 30 * 1024 * 1024;

export async function fetchCoursePdfDocument({
  url = "",
  publicId = "",
  title = "lesson_document",
} = {}) {
  const cleanUrl = String(url || "").trim();
  const cleanPublicId = String(publicId || "").trim();
  const parsedCloudinary = parseCloudinaryUrl(cleanUrl);
  const candidates = [];

  if (hasCloudinaryConfig() && (cleanPublicId || parsedCloudinary)) {
    ensureCloudinary();
    const targetPublicId = cleanPublicId || parsedCloudinary?.publicId || "";
    const resourceType = parsedCloudinary?.resourceType || "raw";
    const deliveryType = parsedCloudinary?.deliveryType || "upload";
    const format =
      resourceType === "raw"
        ? ""
        : parsedCloudinary?.format || "pdf";

    if (targetPublicId) {
      const expiresAt = Math.floor(Date.now() / 1000) + 300;
      const privateDownloadUrl = cloudinary.utils.private_download_url(
        targetPublicId,
        format,
        {
          resource_type: resourceType,
          type: deliveryType,
          expires_at: expiresAt,
        }
      );
      if (privateDownloadUrl) {
        candidates.push(privateDownloadUrl);
      }

      const signedDeliveryUrl = cloudinary.url(targetPublicId, {
        resource_type: resourceType,
        type: deliveryType,
        ...(format ? { format } : {}),
        sign_url: true,
        secure: true,
      });
      if (signedDeliveryUrl) {
        candidates.push(signedDeliveryUrl);
      }
    }
  }

  if (cleanUrl && isSafeExternalPdfUrl(cleanUrl)) {
    candidates.push(cleanUrl);
  }

  const uniqueCandidates = Array.from(new Set(candidates.filter(Boolean)));
  if (!uniqueCandidates.length) {
    throw new AppError(400, "INVALID_PDF_SOURCE", "No valid PDF source URL is available.");
  }

  let lastStatus = 0;
  let lastError = "Unable to retrieve PDF document.";

  for (const candidateUrl of uniqueCandidates) {
    try {
      const response = await fetch(candidateUrl, {
        method: "GET",
        redirect: "follow",
        signal: AbortSignal.timeout(25000),
      });
      if (!response.ok) {
        lastStatus = response.status;
        lastError = `Upstream storage returned HTTP ${response.status}.`;
        continue;
      }

      const arrayBuf = await response.arrayBuffer();
      const buffer = Buffer.from(arrayBuf);
      if (buffer.length === 0) {
        lastError = "Upstream PDF response was empty.";
        continue;
      }
      if (buffer.length > MAX_PDF_PROXY_BYTES) {
        throw new AppError(413, "PDF_TOO_LARGE", "PDF exceeds the maximum supported size.");
      }

      const contentType = String(response.headers.get("content-type") || "").toLowerCase();
      if (!hasPdfMagicBytes(buffer) && !contentType.includes("application/pdf")) {
        lastError = "Upstream resource is not a valid PDF document.";
        continue;
      }

      return {
        buffer,
        fileName: buildSafePdfFilename(title),
        contentType: "application/pdf",
      };
    } catch (err) {
      if (err instanceof AppError) throw err;
      lastError = err?.message || "Failed to fetch PDF resource.";
    }
  }

  throw new AppError(
    lastStatus === 404 ? 404 : 502,
    "PDF_FETCH_FAILED",
    lastError
  );
}
