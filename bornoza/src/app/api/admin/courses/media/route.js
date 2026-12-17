import {
  createSignedCourseMediaUploadParams,
  deleteCourseMedia,
  fetchCoursePdfDocument,
  uploadCourseMedia,
} from "@/lib/cloudinaryMedia";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const url = searchParams.get("url") || "";
    const publicId = searchParams.get("publicId") || "";
    const title = searchParams.get("title") || "lesson_document";

    const { buffer, fileName, contentType } = await fetchCoursePdfDocument({
      url,
      publicId,
      title,
    });

    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType,
        "Content-Disposition": `inline; filename="${fileName}"`,
        "Content-Length": String(buffer.length),
        "Cache-Control": "private, max-age=600",
        "X-Content-Type-Options": "nosniff",
      },
    });
  } catch (error) {
    return handleRouteError("GET /api/admin/courses/media ERROR:", error, "Request failed.");
  }
}

export async function POST(req) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    const contentType = String(req.headers.get("content-type") || "").toLowerCase();

    if (searchParams.get("mode") === "sign" || contentType.includes("application/json")) {
      const body = await readJson(req);
      const mediaType = body.mediaType || searchParams.get("mediaType") || "image";
      const signed = createSignedCourseMediaUploadParams({ mediaType });
      return ok(signed);
    }

    let formData;
    try {
      formData = await req.formData();
    } catch {
      throw new AppError(400, "INVALID_FORM_DATA", "Expected multipart/form-data file upload.");
    }

    const file = formData.get("file");
    const mediaType = String(formData.get("mediaType") || searchParams.get("mediaType") || "").trim();

    if (!file || typeof file.arrayBuffer !== "function") {
      throw new AppError(400, "MISSING_FILE", "A file field is required in multipart/form-data.");
    }

    const arrayBuffer = await file.arrayBuffer();
    const buffer = Buffer.from(arrayBuffer);
    const uploaded = await uploadCourseMedia({
      buffer,
      mediaType,
      mimeType: file.type || "",
      fileName: file.name || `${mediaType || "asset"}`,
    });

    return ok(uploaded, 201);
  } catch (error) {
    return handleRouteError("POST /api/admin/courses/media ERROR:", error, "Request failed.");
  }
}

export async function DELETE(req) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { searchParams } = new URL(req.url);
    let publicId = searchParams.get("publicId") || "";
    let mediaType = searchParams.get("mediaType") || "image";

    if (!publicId) {
      const body = await readJson(req);
      publicId = String(body.publicId || "").trim();
      mediaType = String(body.mediaType || mediaType).trim();
    }

    if (!publicId) {
      throw new AppError(400, "VALIDATION_ERROR", "publicId is required to delete media.");
    }

    await deleteCourseMedia(publicId, mediaType);
    return ok({ deleted: true, publicId });
  } catch (error) {
    return handleRouteError("DELETE /api/admin/courses/media ERROR:", error, "Request failed.");
  }
}
