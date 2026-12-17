import { fetchCoursePdfDocument } from "@/lib/cloudinaryMedia";
import { connectDB } from "@/lib/connectDB";
import { adminGetLesson, studentGetLessonDetail } from "@/lib/courseHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  requireRateLimit,
  requireStudent,
  resolveAdminCaller,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function selectPdfBlock(lesson, blockId) {
  const blocks = Array.isArray(lesson?.content) ? lesson.content : [];
  const cleanBlockId = String(blockId || "").trim();
  const block = cleanBlockId
    ? blocks.find((b) => String(b.id) === cleanBlockId && b.type === "pdf")
    : blocks.find((b) => b.type === "pdf");

  if (!block) {
    throw new AppError(404, "PDF_BLOCK_NOT_FOUND", "PDF resource not found in this lesson.");
  }
  return block;
}

async function streamLessonPdf(lesson, blockId) {
  const block = selectPdfBlock(lesson, blockId);
  const { buffer, fileName, contentType } = await fetchCoursePdfDocument({
    url: block.url,
    publicId: block.publicId,
    title: block.title || lesson.title || "lesson_document",
  });

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, max-age=1800",
      "X-Content-Type-Options": "nosniff",
    },
  });
}

async function handleStudentPdfGet(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const { searchParams } = new URL(req.url);
      const blockId = searchParams.get("blockId") || "";
      const detail = await studentGetLessonDetail({ lessonId: id, userDoc: user });
      return streamLessonPdf(detail.lesson, blockId);

  } catch (error) {
    return handleRouteError("handleStudentPdfGet /api/lessons/[id]/pdf ERROR:", error, "Request failed.");
  }
}

async function handleAdminPreviewPdfGet(req, context) {
  try {
    const limited = requireRateLimit(req, 60);
    if (limited) return limited;
    const { params } = context;
      const caller = await resolveAdminCaller(req);
      if (!caller.authenticated) {
        throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
      }
      if (!caller.isAdmin) {
        throw new AppError(403, "FORBIDDEN", "Admin access is required to preview unpublished PDFs.");
      }
      await connectDB();
      const { id } = await params;
      const { searchParams } = new URL(req.url);
      const blockId = searchParams.get("blockId") || "";
      const detail = await adminGetLesson(id);
      return streamLessonPdf(detail.lesson, blockId);

  } catch (error) {
    return handleRouteError("handleAdminPreviewPdfGet /api/lessons/[id]/pdf ERROR:", error, "Request failed.");
  }
}

export async function GET(req, context) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("preview") === "true") {
    return handleAdminPreviewPdfGet(req, context);
  }
  return handleStudentPdfGet(req, context);
}
