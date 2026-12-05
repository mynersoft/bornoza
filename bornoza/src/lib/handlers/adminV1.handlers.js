import crypto from "node:crypto";
import { handleUpload } from "@vercel/blob/client";
import { isAdmin, resolveAdminCaller, withAdmin } from "../adminGuard.js";
import { apiHandler } from "../apiHandler.js";
import {
  APK_ALLOWED_CONTENT_TYPES,
  APK_FIXED_FILENAME,
  APK_MAX_BYTES,
  validateApkUploadMeta,
} from "../apkReleaseUtils.js";
import { COURSE_CSV_MAX_BYTES } from "../courseCsvUtils.js";
import { validateUploadFile } from "../courseUtils.js";
import { AppError } from "../errors.js";
import { uploadCourseMediaBuffer } from "../mediaUpload.js";
import { READING_CSV_MAX_BYTES } from "../readingCsvUtils.js";
import { ok } from "../response.js";
import { getAdminAnalytics } from "../../modules/admin/adminAnalytics.service.js";
import {
  deleteAdminApkRelease,
  finalizeApkRelease,
  getAdminApkStatus,
  getBlobReadWriteToken,
} from "../../modules/admin/adminApk.service.js";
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
} from "../../modules/admin/adminCourses.service.js";
import { getAdminDashboardOverview } from "../../modules/admin/adminDashboard.service.js";
import {
  adminCreateManualPurchase,
  adminListPurchases,
  adminUpdatePurchaseStatus,
} from "../../modules/admin/adminPurchases.service.js";
import {
  getAdminSiteSettings,
  updateAdminSiteSettings,
} from "../../modules/admin/adminSettings.service.js";
import {
  adminGetStudentDetail,
  adminListStudents,
  adminUpdateStudentAccountStatus,
  adminUpdateStudentRole,
  adminUpdateStudentSubscription,
} from "../../modules/admin/adminStudents.service.js";
import {
  adminDeletePassage,
  adminDeleteReadingCategory,
  adminImportPassagesCsv,
  adminListPassages,
  adminListReadingCategories,
  adminSavePassage,
  adminSaveReadingCategory,
  getReadingPassageDetail,
} from "../../modules/reading/reading.service.js";
import { readJson } from "../../validators/auth.validator.js";

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "draft"].includes(normalized)) return false;
  if (["true", "1", "yes", "published"].includes(normalized)) return true;
  return fallback;
}

export const getAdminV1Me = apiHandler(async (req) => {
  const admin = await isAdmin(req);
  return Response.json(
    { admin },
    { headers: { "Cache-Control": "no-store" } }
  );
}, { limit: 60 });

export const getAdminV1Dashboard = withAdmin(async () => {
  const dashboard = await getAdminDashboardOverview();
  return ok(dashboard);
}, { limit: 60 });

// --- v1 Admin Courses ---
export const getAdminV1Courses = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await adminListCourses({
    search: searchParams.get("search") || "",
  });
  return ok(data);
}, { limit: 60 });

export const postAdminV1Course = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const data = await adminCreateCourse({ body, adminUid });
  return ok(data, 201);
}, { limit: 40 });

export const postAdminV1CourseUpload = withAdmin(async (req) => {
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

export const getAdminV1CourseById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminGetCourseDetail({ courseId: id });
  return ok(data);
}, { limit: 60 });

export const patchAdminV1CourseById = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const data = await adminUpdateCourse({ courseId: id, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminV1CourseById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteCourse({ courseId: id });
  return ok(data);
}, { limit: 30 });

export const postAdminV1CourseLessons = withAdmin(async (req, { params, adminUid }) => {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  if (body?.action === "seed_60_days") {
    const data = await adminSeedCourseSyllabus({ courseId: id, adminUid });
    return ok(data, 201);
  }
  const data = await adminCreateLesson({ courseId: id, body, adminUid });
  return ok(data, 201);
}, { limit: 40 });

export const postAdminV1CourseLessonsImport = withAdmin(async (req, { params, adminUid }) => {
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
}, { limit: 15 });

export const getAdminV1LessonById = withAdmin(async (_req, { params }) => {
  const { id, lessonId } = await params;
  const data = await adminGetLessonDetail({ courseId: id, lessonId });
  return ok(data);
}, { limit: 60 });

export const patchAdminV1LessonById = withAdmin(async (req, { params }) => {
  const { id, lessonId } = await params;
  const body = await readJson(req);
  const data = await adminUpdateLesson({ courseId: id, lessonId, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminV1LessonById = withAdmin(async (_req, { params }) => {
  const { id, lessonId } = await params;
  const data = await adminDeleteLesson({ courseId: id, lessonId });
  return ok(data);
}, { limit: 30 });

// --- v1 Admin Purchases ---
export const getAdminV1Purchases = withAdmin(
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
);

export const postAdminV1Purchase = withAdmin(
  async (req, { adminUid }) => {
    const body = await req.json().catch(() => ({}));
    const data = await adminCreateManualPurchase({
      body,
      adminUid: adminUid || "",
    });
    return ok(data, 201);
  },
  { limit: 30 }
);

export const patchAdminV1PurchaseById = withAdmin(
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
);

// --- v1 Admin Students ---
export const getAdminV1Students = withAdmin(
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
);

export const getAdminV1StudentById = withAdmin(
  async (_req, { params }) => {
    const resolved = await params;
    const data = await adminGetStudentDetail(resolved?.id);
    return ok(data);
  },
  { limit: 60 }
);

export const patchAdminV1StudentStatus = withAdmin(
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
);

export const patchAdminV1StudentSubscription = withAdmin(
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
);

export const patchAdminV1StudentRole = withAdmin(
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
);

// --- v1 Admin Analytics & Site Settings ---
export const getAdminV1Analytics = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await getAdminAnalytics({
    range: searchParams.get("range") || "daily",
  });
  return ok(data);
}, { limit: 60 });

export const getAdminV1Settings = withAdmin(async () => {
  const data = await getAdminSiteSettings();
  return ok(data);
}, { limit: 60 });

export const patchAdminV1Settings = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const data = await updateAdminSiteSettings({ adminUid, body });
  return ok(data);
}, { limit: 30 });

// --- v1 Admin Android APK (Vercel Blob) ---
export const getAdminV1Apk = withAdmin(async () => {
  const data = await getAdminApkStatus();
  return ok(data);
}, { limit: 60 });

export const postAdminV1ApkUpload = apiHandler(async (req) => {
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
}, { limit: 30 });

export const postAdminV1ApkFinalize = withAdmin(async (req, { adminUid }) => {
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
}, { limit: 30 });

export const deleteAdminV1Apk = withAdmin(async (_req, { adminUid }) => {
  const data = await deleteAdminApkRelease({ adminUid });
  return ok(data);
}, { limit: 20 });

// --- v1 Admin Reading ---
export const getAdminV1ReadingCategories = withAdmin(async () => {
  const categories = await adminListReadingCategories();
  return ok({ categories });
}, { limit: 60 });

export const postAdminV1ReadingCategory = withAdmin(async (req) => {
  const body = await readJson(req);
  const category = await adminSaveReadingCategory({ id: null, body });
  return ok({ category }, 201);
}, { limit: 30 });

export const putAdminV1ReadingCategory = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const category = await adminSaveReadingCategory({ id, body });
  return ok({ category });
}, { limit: 30 });

export const deleteAdminV1ReadingCategory = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteReadingCategory(id);
  return ok(data);
}, { limit: 30 });

export const getAdminV1ReadingPassages = withAdmin(async (req) => {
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
}, { limit: 60 });

export const postAdminV1ReadingPassage = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const data = await adminSavePassage({ id: null, adminUid, body });
  return ok(data, 201);
}, { limit: 40 });

export const postAdminV1ReadingPassagesImport = withAdmin(async (req, { adminUid }) => {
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
}, { limit: 15 });

export const getAdminV1ReadingPassageById = withAdmin(async (_req, { params, adminUid }) => {
  const { id } = await params;
  const data = await getReadingPassageDetail({
    userId: adminUid || "admin",
    passageId: id,
    includeUnpublished: true,
  });
  return ok(data);
}, { limit: 60 });

export const putAdminV1ReadingPassageById = withAdmin(async (req, { params, adminUid }) => {
  const { id } = await params;
  const body = await readJson(req);
  const data = await adminSavePassage({ id, adminUid, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminV1ReadingPassageById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeletePassage(id);
  return ok(data);
}, { limit: 30 });
