import crypto from "node:crypto";
import { AppError } from "@/lib/errors";
import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import { validateUploadFile } from "@/lib/courseUtils";
import { uploadCourseMediaBuffer } from "@/lib/mediaUpload";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export const POST = withAdmin(async (req) => {
  const form = await req.formData();
  const file = form.get("file");
  const kind = String(form.get("kind") || "").trim().toLowerCase();

  if (!file || typeof file === "string") {
    throw new AppError(400, "FILE_REQUIRED", "Please choose a file to upload.");
  }

  const buffer = Buffer.from(await file.arrayBuffer());
  const validated = validateUploadFile({
    kind,
    mimeType: file.type,
    fileName: file.name,
    sizeBytes: buffer.length,
  });

  if (validated.error) {
    throw new AppError(400, "INVALID_FILE", validated.error);
  }

  const uploaded = await uploadCourseMediaBuffer({
    buffer,
    kind: validated.kind,
    fileName: validated.fileName,
  });

  return ok({
    attachmentId: crypto.randomUUID().slice(0, 12),
    type: validated.kind,
    title: validated.fileName,
    url: uploaded.url,
    publicId: uploaded.publicId,
    mimeType: validated.mimeType,
    sizeBytes: uploaded.sizeBytes,
  }, 201);
}, { limit: 30 });
