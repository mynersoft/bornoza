import crypto from "node:crypto";
import { handleUpload } from "@vercel/blob/client";
import { Router } from "express";
import { isAdmin, resolveAdminCaller, withAdmin } from "../lib/adminGuard.js";
import { apiHandler } from "../lib/apiHandler.js";
import {
  APK_ALLOWED_CONTENT_TYPES,
  APK_FIXED_FILENAME,
  APK_MAX_BYTES,
  validateApkUploadMeta,
} from "../lib/apkReleaseUtils.js";
import { validateUploadFile } from "../lib/courseUtils.js";
import { AppError } from "../lib/errors.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { uploadCourseMediaBuffer } from "../lib/mediaUpload.js";
import { READING_CSV_MAX_BYTES } from "../lib/readingCsvUtils.js";
import { ok } from "../lib/response.js";
import {
  deleteAdminApkRelease,
  finalizeApkRelease,
  getAdminApkStatus,
  getBlobReadWriteToken,
} from "../modules/admin/adminApk.service.js";
import {
  adminCreateCourse,
  adminCreateLesson,
  adminDeleteCourse,
  adminDeleteLesson,
  adminGetCourseDetail,
  adminGetLessonDetail,
  adminImportDailyLessonsCsv,
  adminListCourses,
  adminSeedCourseSyllabus,
  adminUpdateCourse,
  adminUpdateLesson,
} from "../modules/admin/adminCourses.service.js";
import { COURSE_CSV_MAX_BYTES } from "../lib/courseCsvUtils.js";
import { getAdminDashboardOverview } from "../modules/admin/adminDashboard.service.js";
import {
  adminCreateManualPurchase,
  adminListPurchases,
  adminUpdatePurchaseStatus,
} from "../modules/admin/adminPurchases.service.js";
import { getAdminAnalytics } from "../modules/admin/adminAnalytics.service.js";
import {
  getAdminSiteSettings,
  updateAdminSiteSettings,
} from "../modules/admin/adminSettings.service.js";
import {
  adminGetStudentDetail,
  adminListStudents,
  adminUpdateStudentAccountStatus,
  adminUpdateStudentRole,
  adminUpdateStudentSubscription,
} from "../modules/admin/adminStudents.service.js";
import {
  adminDeletePassage,
  adminDeleteReadingCategory,
  adminImportPassagesCsv,
  adminListPassages,
  adminListReadingCategories,
  adminSavePassage,
  adminSaveReadingCategory,
  getReadingPassageDetail,
} from "../modules/reading/reading.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "draft"].includes(normalized)) return false;
  if (["true", "1", "yes", "published"].includes(normalized)) return true;
  return fallback;
}

// GET /api/v1/admin/me
router.get(
  "/me",
  toExpressHandler(
    apiHandler(async (req) => {
      const admin = await isAdmin(req);
      return Response.json(
        { admin },
        { headers: { "Cache-Control": "no-store" } }
      );
    }, { limit: 60 })
  )
);

// GET /api/v1/admin/dashboard
router.get(
  "/dashboard",
  toExpressHandler(
    withAdmin(async () => {
      const dashboard = await getAdminDashboardOverview();
      return ok(dashboard);
    }, { limit: 60 })
  )
);

// --- v1 Admin Courses ---
router.get(
  "/courses",
  toExpressHandler(
    withAdmin(async (req) => {
      const { searchParams } = new URL(req.url);
      const data = await adminListCourses({
        search: searchParams.get("search") || "",
      });
      return ok(data);
    }, { limit: 60 })
  )
);

router.post(
  "/courses",
  toExpressHandler(
    withAdmin(async (req, { adminUid }) => {
      const body = await readJson(req);
      const data = await adminCreateCourse({ body, adminUid });
      return ok(data, 201);
    }, { limit: 40 })
  )
);

// IMPORTANT: /courses/upload BEFORE /courses/:id
router.post(
  "/courses/upload",
  toExpressHandler(
    withAdmin(async (req) => {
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
    }, { limit: 30 })
  )
);

router.get(
  "/courses/:id",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id } = await params;
      const data = await adminGetCourseDetail({ courseId: id });
      return ok(data);
    }, { limit: 60 })
  )
);

router.patch(
  "/courses/:id",
  toExpressHandler(
    withAdmin(async (req, { params }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await adminUpdateCourse({ courseId: id, body });
      return ok(data);
    }, { limit: 40 })
  )
);

router.delete(
  "/courses/:id",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id } = await params;
      const data = await adminDeleteCourse({ courseId: id });
      return ok(data);
    }, { limit: 30 })
  )
);

router.post(
  "/courses/:id/lessons",
  toExpressHandler(
    withAdmin(async (req, { params, adminUid }) => {
      const { id } = await params;
      const body = await req.json().catch(() => ({}));
      if (body?.action === "seed_60_days") {
        const data = await adminSeedCourseSyllabus({ courseId: id, adminUid });
        return ok(data, 201);
      }
      const data = await adminCreateLesson({ courseId: id, body, adminUid });
      return ok(data, 201);
    }, { limit: 40 })
  )
);

router.post(
  "/courses/:id/lessons/import",
  toExpressHandler(
    withAdmin(async (req, { params, adminUid }) => {
      const { id } = await params;
      const contentType = String(req.headers.get("content-type") || "").toLowerCase();
      let csvText = "";
      let defaultIsPublished = false;

      if (contentType.includes("multipart/form-data")) {
        const formData = await req.formData();
        const file = formData.get("file");
        const rawText = formData.get("csv") ?? formData.get("csvText");
        defaultIsPublished = parseOptionalBoolean(formData.get("defaultIsPublished"), false);

        if (file && typeof file === "object" && typeof file.text === "function") {
          const fileName = String(file.name || "").toLowerCase();
          if (fileName && !fileName.endsWith(".csv") && !fileName.endsWith(".txt")) {
            throw new AppError(400, "INVALID_FILE_TYPE", "Please upload a .csv file.");
          }
          if (typeof file.size === "number" && file.size > COURSE_CSV_MAX_BYTES) {
            throw new AppError(400, "CSV_TOO_LARGE", "CSV file is too large (max 2.5 MB).");
          }
          csvText = await file.text();
        } else if (typeof rawText === "string") {
          csvText = rawText;
        }
      } else {
        const body = await readJson(req);
        csvText = String(body?.csv ?? body?.csvText ?? "");
        defaultIsPublished = parseOptionalBoolean(body?.defaultIsPublished, false);
      }

      const summary = await adminImportDailyLessonsCsv({
        courseId: id,
        csvText,
        defaultIsPublished,
        adminUid,
      });
      return ok(summary);
    }, { limit: 15 })
  )
);

router.get(
  "/courses/:id/lessons/:lessonId",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id, lessonId } = await params;
      const data = await adminGetLessonDetail({ courseId: id, lessonId });
      return ok(data);
    }, { limit: 60 })
  )
);

router.patch(
  "/courses/:id/lessons/:lessonId",
  toExpressHandler(
    withAdmin(async (req, { params }) => {
      const { id, lessonId } = await params;
      const body = await readJson(req);
      const data = await adminUpdateLesson({ courseId: id, lessonId, body });
      return ok(data);
    }, { limit: 40 })
  )
);

router.delete(
  "/courses/:id/lessons/:lessonId",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id, lessonId } = await params;
      const data = await adminDeleteLesson({ courseId: id, lessonId });
      return ok(data);
    }, { limit: 30 })
  )
);

// --- v1 Admin Purchases ---
router.get(
  "/purchases",
  toExpressHandler(
    withAdmin(
      async (req) => {
        const { searchParams } = new URL(req.url);
        const data = await adminListPurchases({
          page: Number(searchParams.get("page")) || 1,
          limit: Number(searchParams.get("limit")) || 20,
          search: searchParams.get("search") || "",
          status: searchParams.get("status") || "all",
          courseId: searchParams.get("courseId") || "",
        });
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

router.post(
  "/purchases",
  toExpressHandler(
    withAdmin(
      async (req, { adminUid }) => {
        const body = await req.json().catch(() => ({}));
        const data = await adminCreateManualPurchase({
          body,
          adminUid: adminUid || "",
        });
        return ok(data, 201);
      },
      { limit: 30 }
    )
  )
);

router.patch(
  "/purchases/:id",
  toExpressHandler(
    withAdmin(
      async (req, { params, adminUid }) => {
        const resolved = await params;
        const body = await req.json().catch(() => ({}));
        const data = await adminUpdatePurchaseStatus({
          purchaseId: resolved?.id,
          body,
          adminUid: adminUid || "",
        });
        return ok(data);
      },
      { limit: 30 }
    )
  )
);

// --- v1 Admin Students ---
router.get(
  "/students",
  toExpressHandler(
    withAdmin(
      async (req) => {
        const { searchParams } = new URL(req.url);
        const data = await adminListStudents({
          page: Number(searchParams.get("page")) || 1,
          limit: Number(searchParams.get("limit")) || 20,
          search: searchParams.get("search") || "",
          accountStatus: searchParams.get("status") || "all",
          subscriptionStatus: searchParams.get("subscriptionStatus") || "all",
          role: searchParams.get("role") || "student",
        });
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

router.get(
  "/students/:id",
  toExpressHandler(
    withAdmin(
      async (_req, { params }) => {
        const resolved = await params;
        const data = await adminGetStudentDetail(resolved?.id);
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

router.patch(
  "/students/:id/status",
  toExpressHandler(
    withAdmin(
      async (req, { params, adminUid }) => {
        const resolved = await params;
        const body = await readJson(req);
        const data = await adminUpdateStudentAccountStatus({
          studentId: resolved?.id,
          status: body?.status,
          adminUid,
        });
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

router.patch(
  "/students/:id/subscription",
  toExpressHandler(
    withAdmin(
      async (req, { params }) => {
        const resolved = await params;
        const body = await readJson(req);
        const data = await adminUpdateStudentSubscription({
          studentId: resolved?.id,
          body,
        });
        return ok(data);
      },
      { limit: 40 }
    )
  )
);

router.patch(
  "/students/:id/role",
  toExpressHandler(
    withAdmin(
      async (req, { params, adminUid }) => {
        const resolved = await params;
        const body = await readJson(req);
        const data = await adminUpdateStudentRole({
          studentId: resolved?.id,
          role: body?.role,
          adminUid,
        });
        return ok(data);
      },
      { limit: 30 }
    )
  )
);

// --- v1 Admin Analytics & Site Settings ---
router.get(
  "/analytics",
  toExpressHandler(
    withAdmin(async (req) => {
      const { searchParams } = new URL(req.url);
      const data = await getAdminAnalytics({
        range: searchParams.get("range") || "daily",
      });
      return ok(data);
    }, { limit: 60 })
  )
);

router.get(
  "/settings",
  toExpressHandler(
    withAdmin(async () => {
      const data = await getAdminSiteSettings();
      return ok(data);
    }, { limit: 60 })
  )
);

router.patch(
  "/settings",
  toExpressHandler(
    withAdmin(async (req, { adminUid }) => {
      const body = await readJson(req);
      const data = await updateAdminSiteSettings({ adminUid, body });
      return ok(data);
    }, { limit: 30 })
  )
);

// --- v1 Admin Android APK (Vercel Blob) ---
router.get(
  "/apk",
  toExpressHandler(
    withAdmin(async () => {
      const data = await getAdminApkStatus();
      return ok(data);
    }, { limit: 60 })
  )
);

router.post(
  "/apk/upload",
  toExpressHandler(
    apiHandler(async (req) => {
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
    }, { limit: 30 })
  )
);

router.post(
  "/apk/finalize",
  toExpressHandler(
    withAdmin(async (req, { adminUid }) => {
      const body = await readJson(req);
      const data = await finalizeApkRelease({
        adminUid,
        blobUrl: body?.blobUrl || body?.url,
        downloadUrl: body?.downloadUrl,
        pathname: body?.pathname || APK_FIXED_FILENAME,
        versionName: body?.versionName,
        versionCode: body?.versionCode,
        releaseNotes: body?.releaseNotes,
        fileSizeBytes: body?.fileSizeBytes,
      });
      return ok(data);
    }, { limit: 30 })
  )
);

router.delete(
  "/apk",
  toExpressHandler(
    withAdmin(async (_req, { adminUid }) => {
      const data = await deleteAdminApkRelease({ adminUid });
      return ok(data);
    }, { limit: 20 })
  )
);

// --- v1 Admin Reading ---
router.get(
  "/reading/categories",
  toExpressHandler(
    withAdmin(async () => {
      const categories = await adminListReadingCategories();
      return ok({ categories });
    }, { limit: 60 })
  )
);

router.post(
  "/reading/categories",
  toExpressHandler(
    withAdmin(async (req) => {
      const body = await readJson(req);
      const category = await adminSaveReadingCategory({ id: null, body });
      return ok({ category }, 201);
    }, { limit: 30 })
  )
);

router.put(
  "/reading/categories/:id",
  toExpressHandler(
    withAdmin(async (req, { params }) => {
      const { id } = await params;
      const body = await readJson(req);
      const category = await adminSaveReadingCategory({ id, body });
      return ok({ category });
    }, { limit: 30 })
  )
);

router.delete(
  "/reading/categories/:id",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id } = await params;
      const data = await adminDeleteReadingCategory(id);
      return ok(data);
    }, { limit: 30 })
  )
);

router.get(
  "/reading/passages",
  toExpressHandler(
    withAdmin(async (req) => {
      const { searchParams } = new URL(req.url);
      const data = await adminListPassages({
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 20,
        level: searchParams.get("level") || "ALL",
        categoryId: searchParams.get("categoryId") || "",
        published: searchParams.get("published") || "all",
        search: searchParams.get("search") || "",
      });
      return ok(data);
    }, { limit: 60 })
  )
);

router.post(
  "/reading/passages",
  toExpressHandler(
    withAdmin(async (req, { adminUid }) => {
      const body = await readJson(req);
      const data = await adminSavePassage({ id: null, adminUid, body });
      return ok(data, 201);
    }, { limit: 40 })
  )
);

// IMPORTANT: /reading/passages/import BEFORE /reading/passages/:id
router.post(
  "/reading/passages/import",
  toExpressHandler(
    withAdmin(async (req, { adminUid }) => {
      const contentType = String(req.headers.get("content-type") || "").toLowerCase();
      let csvText = "";
      let defaultCategoryId = "";
      let defaultIsPublished = true;

      if (contentType.includes("multipart/form-data")) {
        const formData = await req.formData();
        const file = formData.get("file");
        const rawText = formData.get("csv") ?? formData.get("csvText");
        defaultCategoryId = String(formData.get("defaultCategoryId") || "").trim();
        defaultIsPublished = parseOptionalBoolean(formData.get("defaultIsPublished"), true);

        if (file && typeof file === "object" && typeof file.text === "function") {
          const fileName = String(file.name || "").toLowerCase();
          if (fileName && !fileName.endsWith(".csv") && !fileName.endsWith(".txt")) {
            throw new AppError(400, "INVALID_FILE_TYPE", "Please upload a .csv file.");
          }
          if (typeof file.size === "number" && file.size > READING_CSV_MAX_BYTES) {
            throw new AppError(400, "CSV_TOO_LARGE", "CSV file is too large (max 2.5 MB).");
          }
          csvText = await file.text();
        } else if (typeof rawText === "string") {
          csvText = rawText;
        }
      } else {
        let body;
        try {
          body = await req.json();
        } catch {
          throw new AppError(400, "INVALID_JSON", "Request body must be valid JSON.");
        }
        csvText = String(body?.csv ?? body?.csvText ?? "");
        defaultCategoryId = String(body?.defaultCategoryId || "").trim();
        defaultIsPublished = parseOptionalBoolean(body?.defaultIsPublished, true);
      }

      const summary = await adminImportPassagesCsv({
        csvText,
        defaultCategoryId,
        defaultIsPublished,
        adminUid,
      });
      return ok(summary);
    }, { limit: 15 })
  )
);

router.get(
  "/reading/passages/:id",
  toExpressHandler(
    withAdmin(async (_req, { params, adminUid }) => {
      const { id } = await params;
      const data = await getReadingPassageDetail({
        userId: adminUid || "admin",
        passageId: id,
        includeUnpublished: true,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

router.put(
  "/reading/passages/:id",
  toExpressHandler(
    withAdmin(async (req, { params, adminUid }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await adminSavePassage({ id, adminUid, body });
      return ok(data);
    }, { limit: 40 })
  )
);

router.delete(
  "/reading/passages/:id",
  toExpressHandler(
    withAdmin(async (_req, { params }) => {
      const { id } = await params;
      const data = await adminDeletePassage(id);
      return ok(data);
    }, { limit: 30 })
  )
);

export default router;
