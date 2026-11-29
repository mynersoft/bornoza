import Pattern from "@/models/Pattern";
import { AppError } from "@/lib/errors";
import { ok } from "@/lib/response";
import { withAdmin } from "@/lib/adminGuard";
import {
  PATTERN_CSV_MAX_BYTES,
  PATTERN_CSV_MAX_ROWS,
  normalizePatternCsvPayload,
  normalizePatternTitleKey,
  parsePatternCsv,
} from "@/lib/patternCsvUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function parseOptionalBoolean(val, fallback) {
  if (typeof val === "boolean") return val;
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "n", "free"].includes(normalized)) return false;
  if (["true", "1", "yes", "y", "premium"].includes(normalized)) return true;
  return fallback;
}

// POST /api/v1/patterns/import
// Accepts either JSON ({ csv / csvText, defaultCategoryName, defaultIsPremium })
// or multipart/form-data (.csv file field + optional defaultCategoryName, defaultIsPremium).
export const POST = withAdmin(async (req) => {
  const contentType = String(req.headers.get("content-type") || "").toLowerCase();
  let csvText = "";
  let defaultCategoryName = "All";
  let defaultIsPremium = false;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file");
    const rawText = formData.get("csv") ?? formData.get("csvText");
    defaultCategoryName = String(formData.get("defaultCategoryName") || "").trim() || "All";
    defaultIsPremium = parseOptionalBoolean(formData.get("defaultIsPremium"), false);

    if (file && typeof file === "object" && typeof file.text === "function") {
      const fileName = String(file.name || "").toLowerCase();
      if (fileName && !fileName.endsWith(".csv") && !fileName.endsWith(".txt")) {
        throw new AppError(400, "INVALID_FILE_TYPE", "Please upload a .csv file.");
      }
      if (typeof file.size === "number" && file.size > PATTERN_CSV_MAX_BYTES) {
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
    defaultCategoryName = String(body?.defaultCategoryName || "").trim() || "All";
    defaultIsPremium = parseOptionalBoolean(body?.defaultIsPremium, false);
  }

  const cleanCsv = String(csvText || "").trim();
  if (!cleanCsv) {
    throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
  }
  if (Buffer.byteLength(cleanCsv, "utf8") > PATTERN_CSV_MAX_BYTES) {
    throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
  }

  const { records } = parsePatternCsv(cleanCsv);
  if (records.length === 0) {
    throw new AppError(400, "EMPTY_CSV", "No sentence pattern rows found in CSV.");
  }
  if (records.length > PATTERN_CSV_MAX_ROWS) {
    throw new AppError(
      400,
      "CSV_TOO_MANY_ROWS",
      `Maximum ${PATTERN_CSV_MAX_ROWS} pattern rows per import.`
    );
  }

  const existingPatterns = await Pattern.find().select("title").lean();
  const existingTitles = new Set(
    existingPatterns.map((p) => normalizePatternTitleKey(p.title)).filter(Boolean)
  );
  const batchTitles = new Set();

  const toInsert = [];
  const errors = [];
  let duplicates = 0;

  for (const rec of records) {
    const rowNum = rec._rowNumber;
    const norm = normalizePatternCsvPayload(rec, {
      defaultCategoryName,
      defaultIsPremium,
    });

    if (!norm.title || !norm.meaning) {
      errors.push(
        `Row ${rowNum}${norm.title ? ` (${norm.title})` : ""}: title and meaning are required.`
      );
      continue;
    }

    const titleKey = normalizePatternTitleKey(norm.title);
    if (existingTitles.has(titleKey) || batchTitles.has(titleKey)) {
      duplicates += 1;
      continue;
    }

    batchTitles.add(titleKey);
    toInsert.push({
      title: norm.title,
      meaning: norm.meaning,
      categoryName: norm.categoryName,
      explanation: norm.explanation || undefined,
      isPremium: norm.isPremium,
      order: norm.order,
      examples: norm.examples,
    });
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const docs = await Pattern.insertMany(toInsert, { ordered: false });
    inserted = docs.length;
  }

  return ok({
    totalRows: records.length,
    inserted,
    duplicates,
    errors,
  });
}, { limit: 15 });
