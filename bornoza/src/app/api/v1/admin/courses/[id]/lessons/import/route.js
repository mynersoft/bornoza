import { assertObjectId } from "@/lib/adminCourses";
import { connectDB } from "@/lib/connectDB";
import {
  COURSE_CSV_MAX_BYTES,
  COURSE_CSV_MAX_ROWS,
  normalizeDailyLessonCsvRecord,
  parseDailyLessonCsv,
} from "@/lib/courseCsvUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import CourseLesson from "@/models/CourseLesson";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminImportDailyLessonsCsv({
  courseId,
  csvText,
  defaultIsPublished = false,
  adminUid = null,
}) {
  assertObjectId(courseId, "courseId");

  const cleanCsv = String(csvText || "").trim();
  if (!cleanCsv) {
    throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
  }
  if (Buffer.byteLength(cleanCsv, "utf8") > COURSE_CSV_MAX_BYTES) {
    throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
  }

  const course = await Course.findById(courseId).select("durationDays title").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const { records } = parseDailyLessonCsv(cleanCsv);
  if (records.length === 0) {
    throw new AppError(400, "EMPTY_CSV", "No daily lesson rows found in CSV.");
  }
  if (records.length > COURSE_CSV_MAX_ROWS) {
    throw new AppError(
      400,
      "CSV_TOO_MANY_ROWS",
      `Maximum ${COURSE_CSV_MAX_ROWS} rows per import.`
    );
  }

  const maxDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const existingLessons = await CourseLesson.find({ courseId })
    .select("dayNumber orderInDay title")
    .lean();

  const existingKeys = new Set(
    existingLessons.map((l) => `${Number(l.dayNumber || 1)}:${Number(l.orderInDay || 1)}`)
  );
  const batchKeys = new Set();

  const toInsert = [];
  const errors = [];
  let duplicates = 0;

  for (const rec of records) {
    const rowNum = rec._rowNumber;
    const { errors: rowErrors, data } = normalizeDailyLessonCsvRecord(rec, {
      maxDays,
      defaultIsPublished,
    });
    if (rowErrors.length > 0) {
      errors.push(`Row ${rowNum}: ${rowErrors[0]}`);
      continue;
    }

    const key = `${data.dayNumber}:${data.orderInDay || 1}`;
    if (existingKeys.has(key) || batchKeys.has(key)) {
      duplicates += 1;
      continue;
    }

    batchKeys.add(key);
    toInsert.push({
      ...data,
      courseId,
      createdByUid: adminUid || null,
    });
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const created = await CourseLesson.insertMany(toInsert, { ordered: false });
    inserted = created.length;
  }

  return {
    totalRows: records.length,
    inserted,
    duplicates,
    createdLessons: inserted,
    errors,
  };
}

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "draft"].includes(normalized)) return false;
  if (["true", "1", "yes", "published"].includes(normalized)) return true;
  return fallback;
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 15 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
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
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/courses/[id]/lessons/import ERROR:", error, "Request failed.");
  }
}
