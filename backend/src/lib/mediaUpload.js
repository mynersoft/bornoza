import crypto from "node:crypto";
import { v2 as cloudinary } from "cloudinary";
import { AppError } from "@/lib/errors";
import { UPLOAD_RULES } from "@/lib/courseUtils";

let cloudinaryReady = false;

function ensureCloudinaryConfigured() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();

  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      500,
      "MEDIA_NOT_CONFIGURED",
      "Cloud storage is not configured on the server. Set Cloudinary secrets or attach a direct https:// media URL."
    );
  }

  if (!cloudinaryReady) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
    });
    cloudinaryReady = true;
  }
}

export function uploadCourseMediaBuffer({ buffer, kind, fileName }) {
  ensureCloudinaryConfigured();
  const rule = UPLOAD_RULES[kind];
  if (!rule) {
    throw new AppError(400, "INVALID_UPLOAD_KIND", "Unsupported media kind.");
  }

  const uniqueSuffix = `${Date.now()}-${crypto.randomBytes(4).toString("hex")}`;
  const safeBase = String(fileName || "media")
    .replace(/\.[^/.]+$/, "")
    .replace(/[^a-zA-Z0-9_-]/g, "_")
    .slice(0, 40) || "asset";

  const publicId =
    kind === "pdf"
      ? `${safeBase}-${uniqueSuffix}.pdf`
      : `${safeBase}-${uniqueSuffix}`;

  return new Promise((resolve, reject) => {
    const stream = cloudinary.uploader.upload_stream(
      {
        resource_type: rule.resourceType,
        folder: rule.folder,
        public_id: publicId,
        overwrite: false,
      },
      (err, result) => {
        if (err || !result?.secure_url) {
          reject(
            new AppError(
              502,
              "MEDIA_UPLOAD_FAILED",
              "Could not upload media file to storage. Please try again."
            )
          );
          return;
        }
        resolve({
          url: result.secure_url,
          publicId: result.public_id,
          sizeBytes: Number(result.bytes || buffer.length || 0),
        });
      }
    );
    stream.end(buffer);
  });
}
