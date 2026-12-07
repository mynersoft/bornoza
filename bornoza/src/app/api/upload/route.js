import { put } from "@vercel/blob";
import { apiHandler } from "@/lib/apiHandler";
import { AppError } from "@/lib/errors";
import { uploadCourseMediaBuffer } from "@/lib/mediaUpload";
import { ok } from "@/lib/response";
import { withAuth } from "@/middleware/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const ALLOWED_KINDS = new Set(["image", "audio", "pdf", "video"]);
const MAX_UPLOAD_BYTES = 25 * 1024 * 1024;

function inferKindFromMime(mimeType = "", fileName = "") {
  const mime = String(mimeType || "").toLowerCase();
  const name = String(fileName || "").toLowerCase();
  if (mime.startsWith("image/") || /\.(png|jpe?g|webp|gif|svg)$/i.test(name)) return "image";
  if (mime.startsWith("audio/") || /\.(mp3|wav|ogg|m4a|webm)$/i.test(name)) return "audio";
  if (mime === "application/pdf" || name.endsWith(".pdf")) return "pdf";
  if (mime.startsWith("video/") || /\.(mp4|webm|mov)$/i.test(name)) return "video";
  return "";
}

export const POST = apiHandler(
  withAuth(async (req, { user }) => {
    const formData = await req.formData();
    const file = formData.get("file");
    if (!file || typeof file === "string") {
      throw new AppError(400, "FILE_REQUIRED", "Please attach a file to upload.");
    }

    const requestedKind = String(formData.get("kind") || "").trim().toLowerCase();
    const kind = ALLOWED_KINDS.has(requestedKind)
      ? requestedKind
      : inferKindFromMime(file.type, file.name);
    if (!kind) {
      throw new AppError(400, "UNSUPPORTED_FILE_TYPE", "Unsupported upload file type.");
    }

    const buffer = Buffer.from(await file.arrayBuffer());
    if (buffer.length === 0) {
      throw new AppError(400, "EMPTY_FILE", "Uploaded file is empty.");
    }
    if (buffer.length > MAX_UPLOAD_BYTES) {
      throw new AppError(400, "FILE_TOO_LARGE", "File exceeds the 25 MB upload limit.");
    }

    const storagePref = String(formData.get("storage") || "").trim().toLowerCase();
    const blobToken = String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();

    if (blobToken && (storagePref === "blob" || !process.env.CLOUDINARY_CLOUD_NAME)) {
      const safeName = String(file.name || `${kind}.bin`)
        .replace(/[^a-zA-Z0-9._-]+/g, "-")
        .slice(0, 64);
      const pathname = `uploads/${user?.uid || "user"}/${Date.now()}-${safeName}`;
      const blob = await put(pathname, buffer, {
        access: "public",
        contentType: file.type || "application/octet-stream",
        addRandomSuffix: true,
        token: blobToken,
      });
      return ok(
        {
          url: blob.url,
          publicId: blob.pathname || pathname,
          kind,
          mimeType: file.type || "application/octet-stream",
          sizeBytes: buffer.length,
          provider: "vercel_blob",
        },
        201
      );
    }

    const uploaded = await uploadCourseMediaBuffer({
      buffer,
      kind,
      fileName: file.name || `${kind}-upload`,
    });

    return ok(
      {
        url: uploaded.url,
        publicId: uploaded.publicId || "",
        kind,
        mimeType: file.type || "application/octet-stream",
        sizeBytes: uploaded.sizeBytes || buffer.length,
        provider: "cloudinary",
      },
      201
    );
  }),
  { limit: 30 }
);
