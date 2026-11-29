import { AppError } from "@/lib/errors";
import { apiHandler } from "@/lib/apiHandler";
import { connectDB } from "@/lib/db";
import { resolveAdminCaller } from "@/lib/adminGuard";
import { fetchCoursePdfDocument } from "@/lib/cloudinaryMedia";
import { withAuth } from "@/middleware/auth";
import { adminGetLesson, studentGetLessonDetail } from "@/modules/courses/course.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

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

const handleStudentPdfGet = withAuth(
  async (req, { params, user }) => {
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId") || "";
    const detail = await studentGetLessonDetail({ lessonId: id, userDoc: user });
    return streamLessonPdf(detail.lesson, blockId);
  },
  { limit: 60 }
);

const handleAdminPreviewPdfGet = apiHandler(
  async (req, { params }) => {
    const [caller] = await Promise.all([resolveAdminCaller(req), connectDB()]);
    if (!caller.authenticated) {
      throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
    }
    if (!caller.isAdmin) {
      throw new AppError(403, "FORBIDDEN", "Admin access is required to preview unpublished PDFs.");
    }
    const { id } = await params;
    const { searchParams } = new URL(req.url);
    const blockId = searchParams.get("blockId") || "";
    const detail = await adminGetLesson(id);
    return streamLessonPdf(detail.lesson, blockId);
  },
  { limit: 60 }
);

export async function GET(req, context) {
  const { searchParams } = new URL(req.url);
  if (searchParams.get("preview") === "true") {
    return handleAdminPreviewPdfGet(req, context);
  }
  return handleStudentPdfGet(req, context);
}
