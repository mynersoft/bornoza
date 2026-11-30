import { Router } from "express";
import { resolveAdminCaller } from "../lib/adminGuard.js";
import { apiHandler } from "../lib/apiHandler.js";
import { fetchCoursePdfDocument } from "../lib/cloudinaryMedia.js";
import { connectDB } from "../lib/db.js";
import { AppError } from "../lib/errors.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { ok } from "../lib/response.js";
import { withAuth } from "../middleware/auth.js";
import {
  adminGetLesson,
  getLessonProgress,
  studentGetCourseDetail,
  studentGetLessonDetail,
  studentListCourses,
  upsertLessonProgress,
} from "../modules/courses/course.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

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

const handleStudentLessonGet = withAuth(async (_req, { params, user }) => {
  const { id } = await params;
  const data = await studentGetLessonDetail({ lessonId: id, userDoc: user });
  return ok(data);
}, { limit: 60 });

const handleAdminPreviewLessonGet = apiHandler(async (req, { params }) => {
  const [caller] = await Promise.all([resolveAdminCaller(req), connectDB()]);
  if (!caller.authenticated) {
    throw new AppError(401, "UNAUTHORIZED", "Missing or invalid authentication token.");
  }
  if (!caller.isAdmin) {
    throw new AppError(403, "FORBIDDEN", "Admin access is required to preview unpublished lessons.");
  }
  const { id } = await params;
  const data = await adminGetLesson(id);
  return ok(data);
}, { limit: 60 });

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

// GET /api/courses
router.get(
  "/courses",
  toExpressHandler(
    withAuth(async (req, { user }) => {
      const { searchParams } = new URL(req.url);
      const data = await studentListCourses({
        userDoc: user,
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 20,
        level: searchParams.get("level") || "ALL",
        category: searchParams.get("category") || "",
        search: searchParams.get("search") || "",
        updatedAfter: searchParams.get("updatedAfter") || null,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/courses/:id
router.get(
  "/courses/:id",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      const { searchParams } = new URL(req.url);
      const includeContent = searchParams.get("includeContent") === "true";
      const updatedAfter = searchParams.get("updatedAfter") || null;

      const data = await studentGetCourseDetail({
        courseId: id,
        userDoc: user,
        includeContent,
        updatedAfter,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/lessons/:id
router.get(
  "/lessons/:id",
  toExpressHandler(async (req, context) => {
    const { searchParams } = new URL(req.url);
    if (searchParams.get("preview") === "true") {
      return handleAdminPreviewLessonGet(req, context);
    }
    return handleStudentLessonGet(req, context);
  })
);

// GET /api/lessons/:id/pdf
router.get(
  "/lessons/:id/pdf",
  toExpressHandler(async (req, context) => {
    const { searchParams } = new URL(req.url);
    if (searchParams.get("preview") === "true") {
      return handleAdminPreviewPdfGet(req, context);
    }
    return handleStudentPdfGet(req, context);
  })
);

// GET /api/lessons/:id/progress
router.get(
  "/lessons/:id/progress",
  toExpressHandler(
    withAuth(async (_req, { params, user }) => {
      const { id } = await params;
      const data = await getLessonProgress({ lessonId: id, userDoc: user });
      return ok(data);
    }, { limit: 60 })
  )
);

// POST /api/lessons/:id/progress
router.post(
  "/lessons/:id/progress",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await upsertLessonProgress({
        lessonId: id,
        userDoc: user,
        body,
      });
      return ok(data);
    }, { limit: 90 })
  )
);

export default router;
