import { AppError } from "@/lib/errors";
import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import { READING_CSV_MAX_BYTES } from "@/lib/readingCsvUtils";
import { adminImportPassagesCsv } from "@/modules/reading/reading.service";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "draft"].includes(normalized)) return false;
  if (["true", "1", "yes", "published"].includes(normalized)) return true;
  return fallback;
}

// POST /api/v1/admin/reading/passages/import
// Accepts either JSON ({ csv / csvText, defaultCategoryId, defaultIsPublished })
// or multipart/form-data (.csv file field + optional defaultCategoryId, defaultIsPublished).
export const POST = withAdmin(async (req, { adminUid }) => {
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
