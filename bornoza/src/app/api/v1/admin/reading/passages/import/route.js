import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  READING_CSV_MAX_BYTES,
  READING_CSV_MAX_ROWS,
  normalizeReadingCsvPayload,
  parseReadingCsv,
} from "@/lib/readingCsvUtils";
import { slugifyReadingText } from "@/lib/readingUtils";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import ReadingCategory from "@/models/ReadingCategory";
import ReadingPassage from "@/models/ReadingPassage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminImportPassagesCsv({
  csvText,
  defaultCategoryId = "",
  defaultIsPublished = true,
  adminUid = null,
}) {
  const cleanCsv = String(csvText || "").trim();
  if (!cleanCsv) {
    throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
  }
  if (Buffer.byteLength(cleanCsv, "utf8") > READING_CSV_MAX_BYTES) {
    throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
  }

  const { records } = parseReadingCsv(cleanCsv);
  if (records.length === 0) {
    throw new AppError(400, "EMPTY_CSV", "No reading passage rows found in CSV.");
  }
  if (records.length > READING_CSV_MAX_ROWS) {
    throw new AppError(
      400,
      "CSV_TOO_MANY_ROWS",
      `Maximum ${READING_CSV_MAX_ROWS} passage rows per import.`
    );
  }

  const [existingCategories, existingPassages] = await Promise.all([
    ReadingCategory.find().select("_id name slug").lean(),
    ReadingPassage.find().select("slug").lean(),
  ]);

  const catById = new Map();
  const catByKey = new Map();
  for (const c of existingCategories) {
    catById.set(String(c._id), c._id);
    if (c.slug) catByKey.set(String(c.slug).toLowerCase(), c._id);
    if (c.name) catByKey.set(String(c.name).trim().toLowerCase(), c._id);
  }

  let resolvedDefaultCatId = null;
  if (defaultCategoryId && mongoose.Types.ObjectId.isValid(String(defaultCategoryId))) {
    resolvedDefaultCatId = catById.get(String(defaultCategoryId)) || null;
  }

  const existingSlugs = new Set(
    existingPassages.map((p) => String(p.slug || "").toLowerCase()).filter(Boolean)
  );
  const batchSlugs = new Set();

  let createdCategories = 0;
  async function getOrCreateCategoryByName(rawName) {
    const cleanName = String(rawName || "").trim().slice(0, 60) || "General";
    const key = cleanName.toLowerCase();
    const slugKey = slugifyReadingText(cleanName);
    let found = catByKey.get(key) || catByKey.get(slugKey);
    if (found) return found;

    try {
      const created = await ReadingCategory.create({
        name: cleanName,
        slug: slugKey,
        isActive: true,
      });
      createdCategories += 1;
      catById.set(String(created._id), created._id);
      catByKey.set(created.slug.toLowerCase(), created._id);
      catByKey.set(created.name.trim().toLowerCase(), created._id);
      return created._id;
    } catch {
      const retry = await ReadingCategory.findOne({ slug: slugKey }).select("_id name slug").lean();
      if (retry) {
        catById.set(String(retry._id), retry._id);
        catByKey.set(String(retry.slug).toLowerCase(), retry._id);
        catByKey.set(String(retry.name).trim().toLowerCase(), retry._id);
        return retry._id;
      }
      return null;
    }
  }

  const toInsert = [];
  const errors = [];
  let duplicates = 0;

  for (const rec of records) {
    const rowNum = rec._rowNumber;
    const norm = normalizeReadingCsvPayload(rec, { defaultIsPublished });

    if (!norm.title) {
      errors.push(`Row ${rowNum}: title is required.`);
      continue;
    }
    if (!norm.englishText || norm.sentences.length === 0) {
      errors.push(`Row ${rowNum} (${norm.title}): englishText is required.`);
      continue;
    }
    if (!norm.level) {
      errors.push(`Row ${rowNum} (${norm.title}): invalid CEFR level (use A1..C2).`);
      continue;
    }
    if (existingSlugs.has(norm.slug) || batchSlugs.has(norm.slug)) {
      duplicates += 1;
      continue;
    }

    let catId = null;
    if (norm.categoryId && mongoose.Types.ObjectId.isValid(norm.categoryId)) {
      catId = catById.get(norm.categoryId) || null;
    }
    if (!catId && norm.category) {
      catId = await getOrCreateCategoryByName(norm.category);
    }
    if (!catId) {
      catId = resolvedDefaultCatId || (await getOrCreateCategoryByName("General"));
    }
    if (!catId) {
      errors.push(`Row ${rowNum} (${norm.title}): could not resolve category.`);
      continue;
    }

    batchSlugs.add(norm.slug);
    toInsert.push({
      title: norm.title,
      slug: norm.slug,
      level: norm.level,
      categoryId: catId,
      englishText: norm.englishText,
      bengaliTranslation: norm.bengaliTranslation,
      estimatedMinutes: norm.estimatedMinutes,
      sentences: norm.sentences,
      vocabulary: norm.vocabulary,
      questions: norm.questions,
      isPublished: norm.isPublished,
      sortOrder: norm.sortOrder,
      createdByUid: adminUid || null,
    });
  }

  let inserted = 0;
  if (toInsert.length > 0) {
    const docs = await ReadingPassage.insertMany(toInsert, { ordered: false });
    inserted = docs.length;
  }

  return {
    totalRows: records.length,
    inserted,
    duplicates,
    createdCategories,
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
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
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
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/reading/passages/import ERROR:", error, "Request failed.");
  }
}
