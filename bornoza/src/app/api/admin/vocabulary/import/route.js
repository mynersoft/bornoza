import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import {
  VOCAB_CSV_MAX_BYTES,
  VOCAB_CSV_MAX_ROWS,
  normalizeVocabularyPayload,
  parseVocabularyCsv,
  slugify,
} from "@/lib/vocabSrs";
import Vocabulary from "@/models/Vocabulary";
import VocabularyCategory from "@/models/VocabularyCategory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function parseOptionalBooleanFlag(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  return fallback;
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request, { limit: 15 });
    if (auth.error) return auth.error;
    await connectDB();
    const contentType = String(request.headers.get("content-type") || "").toLowerCase();
    let csvText = "";
    let defaultCategoryId = "";
    let defaultIsPublished = true;

    if (contentType.includes("multipart/form-data")) {
      const formData = await request.formData();
      const file = formData.get("file");
      const rawText = formData.get("csv") ?? formData.get("csvText");
      defaultCategoryId = String(formData.get("defaultCategoryId") || "").trim();
      defaultIsPublished = parseOptionalBooleanFlag(formData.get("defaultIsPublished"), true);

      if (file && typeof file === "object" && typeof file.text === "function") {
        const fileName = String(file.name || "").toLowerCase();
        if (fileName && !fileName.endsWith(".csv") && !fileName.endsWith(".txt")) {
          throw new AppError(400, "INVALID_FILE_TYPE", "Please upload a .csv file.");
        }
        if (typeof file.size === "number" && file.size > VOCAB_CSV_MAX_BYTES) {
          throw new AppError(400, "CSV_TOO_LARGE", "CSV file is too large (max 2.5 MB).");
        }
        csvText = await file.text();
      } else if (typeof rawText === "string") {
        csvText = rawText;
      }
    } else {
      const body = await readJson(request);
      csvText = String(body?.csv ?? body?.csvText ?? "");
      defaultCategoryId = String(body?.defaultCategoryId || "").trim();
      defaultIsPublished = parseOptionalBooleanFlag(body?.defaultIsPublished, true);
    }

    const cleanCsv = String(csvText || "").trim();
    if (!cleanCsv) {
      throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
    }
    if (Buffer.byteLength(cleanCsv, "utf8") > VOCAB_CSV_MAX_BYTES) {
      throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
    }

    const { headers, records } = parseVocabularyCsv(cleanCsv);
    if (records.length === 0) {
      throw new AppError(400, "EMPTY_CSV", "No data rows found in CSV.");
    }
    if (records.length > VOCAB_CSV_MAX_ROWS) {
      throw new AppError(
        400,
        "CSV_TOO_MANY_ROWS",
        `Maximum ${VOCAB_CSV_MAX_ROWS} rows per import.`
      );
    }

    const [existingCategories, existingWords] = await Promise.all([
      VocabularyCategory.find().select("_id name slug").lean(),
      Vocabulary.find().select("_id slug categoryId verbForms").lean(),
    ]);

    const catById = new Map();
    const catByKey = new Map();
    for (const c of existingCategories) {
      catById.set(String(c._id), c._id);
      if (c.slug) catByKey.set(c.slug.toLowerCase(), c._id);
      if (c.name) catByKey.set(c.name.trim().toLowerCase(), c._id);
    }
    let resolvedDefaultCatId = null;
    if (defaultCategoryId && mongoose.Types.ObjectId.isValid(defaultCategoryId)) {
      resolvedDefaultCatId = catById.get(defaultCategoryId) || null;
    }

    const existingBySlug = new Map();
    for (const w of existingWords) {
      if (w.slug) existingBySlug.set(String(w.slug).toLowerCase(), w);
    }

    const headerSet = new Set((headers || []).filter(Boolean));
    const toInsertBySlug = new Map();
    const toUpdateBySlug = new Map();
    const errors = [];
    let createdCategories = 0;

    async function getOrCreateVocabCategory(rawName) {
      const cleanName = String(rawName || "").trim().slice(0, 60) || "Daily Life";
      const catKey = cleanName.toLowerCase();
      const slugKey = slugify(cleanName);
      const existing = catByKey.get(catKey) || (slugKey ? catByKey.get(slugKey) : null);
      if (existing) return existing;
      if (!slugKey) return null;

      try {
        const createdCat = await VocabularyCategory.create({
          name: cleanName,
          slug: slugKey,
        });
        createdCategories += 1;
        catById.set(String(createdCat._id), createdCat._id);
        catByKey.set(createdCat.slug.toLowerCase(), createdCat._id);
        catByKey.set(createdCat.name.trim().toLowerCase(), createdCat._id);
        return createdCat._id;
      } catch {
        const retry = await VocabularyCategory.findOne({ slug: slugKey }).select("_id name slug").lean();
        if (retry) {
          catById.set(String(retry._id), retry._id);
          catByKey.set(String(retry.slug).toLowerCase(), retry._id);
          catByKey.set(String(retry.name).trim().toLowerCase(), retry._id);
          return retry._id;
        }
        return null;
      }
    }

    for (const rec of records) {
      const rowNum = rec._rowNumber;
      const norm = normalizeVocabularyPayload(rec, { defaultIsPublished });
      if (!norm.word || !norm.meaning) {
        errors.push(`Row ${rowNum}: word and meaning are required.`);
        continue;
      }
      if (!norm.level) {
        errors.push(`Row ${rowNum} (${norm.word}): invalid CEFR level.`);
        continue;
      }
      if (!norm.slug) {
        errors.push(`Row ${rowNum} (${norm.word}): could not generate valid word slug.`);
        continue;
      }

      let explicitCatId = null;
      if (norm.categoryId && mongoose.Types.ObjectId.isValid(norm.categoryId)) {
        explicitCatId = catById.get(norm.categoryId) || null;
      }
      if (!explicitCatId && norm.category) {
        explicitCatId = await getOrCreateVocabCategory(norm.category);
      }

      const existingDoc = existingBySlug.get(norm.slug);
      if (existingDoc) {
        const prevUpdate = toUpdateBySlug.get(norm.slug)?.fields || {};
        const updateFields = {
          ...prevUpdate,
          word: norm.word,
          slug: norm.slug,
          meaning: norm.meaning,
        };
        const resolvedCatId = explicitCatId || resolvedDefaultCatId;
        if (resolvedCatId) {
          updateFields.categoryId = resolvedCatId;
        } else if (!existingDoc.categoryId) {
          const fallbackCat = await getOrCreateVocabCategory("Daily Life");
          if (fallbackCat) updateFields.categoryId = fallbackCat;
        }
        if (headerSet.has("partOfSpeech") && String(rec.partOfSpeech || "").trim()) {
          updateFields.partOfSpeech = norm.partOfSpeech;
        }
        const hasCsvVerbForms =
          headerSet.has("verbForms") ||
          headerSet.has("v1") ||
          headerSet.has("v2") ||
          headerSet.has("v3");
        if (hasCsvVerbForms && (norm.verbForms.v1 || norm.verbForms.v2 || norm.verbForms.v3)) {
          const baseVf = prevUpdate.verbForms || existingDoc.verbForms || {};
          updateFields.verbForms = {
            v1: norm.verbForms.v1 || baseVf.v1 || "",
            v2: norm.verbForms.v2 || baseVf.v2 || "",
            v3: norm.verbForms.v3 || baseVf.v3 || "",
          };
        }
        if (headerSet.has("level") && String(rec.level || "").trim()) {
          updateFields.level = norm.level;
        }
        if (headerSet.has("pronunciation") && String(rec.pronunciation || "").trim()) {
          updateFields.pronunciation = norm.pronunciation;
        }
        if (headerSet.has("imageUrl") && String(rec.imageUrl || "").trim()) {
          updateFields.imageUrl = norm.imageUrl;
        }
        if (norm.examples.length > 0) {
          updateFields.examples = norm.examples;
        }
        if (headerSet.has("synonyms") && norm.synonyms.length > 0) {
          updateFields.synonyms = norm.synonyms;
        }
        if (headerSet.has("antonyms") && norm.antonyms.length > 0) {
          updateFields.antonyms = norm.antonyms;
        }
        if (headerSet.has("tags") && norm.tags.length > 0) {
          updateFields.tags = norm.tags;
        }
        if (headerSet.has("difficulty") && String(rec.difficulty || "").trim()) {
          updateFields.difficulty = norm.difficulty;
        }
        if (headerSet.has("isPublished") && String(rec.isPublished || "").trim()) {
          updateFields.isPublished = norm.isPublished;
        }
        if (headerSet.has("sortOrder") && String(rec.sortOrder || "").trim()) {
          updateFields.sortOrder = norm.sortOrder;
        }
        toUpdateBySlug.set(norm.slug, { id: existingDoc._id, fields: updateFields });
        continue;
      }

      let catId = explicitCatId || resolvedDefaultCatId;
      if (!catId) {
        catId = await getOrCreateVocabCategory("Daily Life");
      }
      if (!catId) {
        errors.push(`Row ${rowNum} (${norm.word}): category not found.`);
        continue;
      }

      const prevInsert = toInsertBySlug.get(norm.slug);
      const hasNewVerbForms = Boolean(norm.verbForms.v1 || norm.verbForms.v2 || norm.verbForms.v3);
      toInsertBySlug.set(norm.slug, {
        ...(prevInsert || {}),
        word: norm.word,
        slug: norm.slug,
        meaning: norm.meaning,
        pronunciation: norm.pronunciation || prevInsert?.pronunciation || "",
        imageUrl: norm.imageUrl || prevInsert?.imageUrl || null,
        partOfSpeech: norm.partOfSpeech,
        verbForms: hasNewVerbForms
          ? norm.verbForms
          : prevInsert?.verbForms || { v1: "", v2: "", v3: "" },
        level: norm.level,
        categoryId: catId,
        examples: norm.examples.length > 0 ? norm.examples : prevInsert?.examples || [],
        synonyms: norm.synonyms.length > 0 ? norm.synonyms : prevInsert?.synonyms || [],
        antonyms: norm.antonyms.length > 0 ? norm.antonyms : prevInsert?.antonyms || [],
        tags: norm.tags.length > 0 ? norm.tags : prevInsert?.tags || [],
        difficulty: norm.difficulty,
        isPublished: norm.isPublished,
        sortOrder: norm.sortOrder,
      });
    }

    let inserted = 0;
    const toInsert = Array.from(toInsertBySlug.values());
    if (toInsert.length > 0) {
      const res = await Vocabulary.insertMany(toInsert, { ordered: false });
      inserted = res.length;
    }

    let updated = 0;
    const bulkUpdates = Array.from(toUpdateBySlug.values()).map(({ id, fields }) => ({
      updateOne: {
        filter: { _id: id },
        update: { $set: fields },
      },
    }));
    if (bulkUpdates.length > 0) {
      const bulkRes = await Vocabulary.bulkWrite(bulkUpdates, { ordered: false });
      updated = bulkRes.matchedCount ?? bulkRes.modifiedCount ?? bulkUpdates.length;
    }

    return ok({
      totalRows: records.length,
      inserted,
      updated,
      duplicates: 0,
      createdCategories,
      errors,
    });
  } catch (error) {
    return handleRouteError("POST /api/admin/vocabulary/import ERROR:", error, "Request failed.");
  }
}
