import mongoose from "mongoose";
import { withAdmin } from "../adminGuard.js";
import {
  createSignedCourseMediaUploadParams,
  deleteCourseMedia,
  fetchCoursePdfDocument,
  uploadCourseMedia,
} from "../cloudinaryMedia.js";
import { COURSE_CSV_MAX_BYTES } from "../courseCsvUtils.js";
import { AppError } from "../errors.js";
import { ok } from "../response.js";
import {
  CEFR_LEVELS,
  VOCAB_CSV_MAX_BYTES,
  VOCAB_CSV_MAX_ROWS,
  normalizeVerbForms,
  normalizeVocabularyPayload,
  parseVocabularyCsv,
  slugify,
} from "../vocabSrs.js";
import UserVocabularyProgress from "../../models/UserVocabularyProgress.js";
import Vocabulary from "../../models/Vocabulary.js";
import VocabularyCategory from "../../models/VocabularyCategory.js";
import {
  getAdminAiManagementOverview,
  resetAiConfig,
  updateAiConfig,
} from "../../modules/ai/aiConfig.service.js";
import {
  adminCreateCourse,
  adminCreateLesson,
  adminCreateModule,
  adminDeleteCourse,
  adminDeleteLesson,
  adminDeleteModule,
  adminDuplicateLesson,
  adminExportCourseCsv,
  adminGetCourseDetail,
  adminGetLesson,
  adminImportCoursesCsv,
  adminListCourses,
  adminListLessons,
  adminListModules,
  adminReorderLessons,
  adminReorderModules,
  adminUpdateCourse,
  adminUpdateLesson,
  adminUpdateModule,
} from "../../modules/courses/course.service.js";
import { assertObjectId } from "../../modules/vocabulary/vocabulary.service.js";
import { readJson } from "../../validators/auth.validator.js";

function parseOptionalBooleanFlag(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
  return fallback;
}

// --- AI management: /api/admin/ai ---
export const getAdminAi = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const windowDays = Number(searchParams.get("window") || 7);
  const overview = await getAdminAiManagementOverview({ windowDays });
  return ok(overview);
}, { limit: 60 });

export const patchAdminAi = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const windowDays = Number(body?.windowDays || 7);
  await updateAiConfig({ adminUid, body });
  const overview = await getAdminAiManagementOverview({ windowDays });
  return ok(overview);
}, { limit: 40 });

export const postAdminAi = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const action = String(body?.action || "reset").trim().toLowerCase();
  const windowDays = Number(body?.windowDays || 7);
  if (action === "reset") {
    await resetAiConfig({ adminUid, section: body?.section || "all" });
  }
  const overview = await getAdminAiManagementOverview({ windowDays });
  return ok(overview);
}, { limit: 30 });

// --- Courses: /api/admin/courses ---
export const getAdminCourses = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await adminListCourses({
    page: Number(searchParams.get("page")) || 1,
    limit: Number(searchParams.get("limit")) || 20,
    level: searchParams.get("level") || "ALL",
    category: searchParams.get("category") || "",
    published: searchParams.get("published") || "all",
    search: searchParams.get("search") || "",
  });
  return ok(data);
}, { limit: 60 });

export const postAdminCourse = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const data = await adminCreateCourse({ adminUid, body });
  return ok(data, 201);
}, { limit: 40 });

export const postAdminCoursesImport = withAdmin(async (req, { adminUid }) => {
  const contentType = String(req.headers.get("content-type") || "").toLowerCase();
  let csvText = "";
  let targetCourseId = "";
  let defaultLevel = "Beginner";
  let defaultCategory = "General";
  let defaultIsPublished = false;
  let forcePublishAll = false;
  let defaultIsPremium = false;
  let updateExisting = false;
  let pruneMissing = false;

  if (contentType.includes("multipart/form-data")) {
    const formData = await req.formData();
    const file = formData.get("file");
    const rawText = formData.get("csv") ?? formData.get("csvText");
    targetCourseId = String(formData.get("targetCourseId") || "").trim();
    defaultLevel = String(formData.get("defaultLevel") || "Beginner").trim() || "Beginner";
    defaultCategory = String(formData.get("defaultCategory") || "General").trim() || "General";
    defaultIsPublished = parseOptionalBooleanFlag(formData.get("defaultIsPublished"), false);
    forcePublishAll = parseOptionalBooleanFlag(formData.get("forcePublishAll"), false);
    defaultIsPremium = parseOptionalBooleanFlag(formData.get("defaultIsPremium"), false);
    updateExisting = parseOptionalBooleanFlag(formData.get("updateExisting"), false);
    pruneMissing = parseOptionalBooleanFlag(formData.get("pruneMissing"), false);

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
    targetCourseId = String(body?.targetCourseId || "").trim();
    defaultLevel = String(body?.defaultLevel || "Beginner").trim() || "Beginner";
    defaultCategory = String(body?.defaultCategory || "General").trim() || "General";
    defaultIsPublished = parseOptionalBooleanFlag(body?.defaultIsPublished, false);
    forcePublishAll = parseOptionalBooleanFlag(body?.forcePublishAll, false);
    defaultIsPremium = parseOptionalBooleanFlag(body?.defaultIsPremium, false);
    updateExisting = parseOptionalBooleanFlag(body?.updateExisting, false);
    pruneMissing = parseOptionalBooleanFlag(body?.pruneMissing, false);
  }

  const summary = await adminImportCoursesCsv({
    csvText,
    targetCourseId,
    defaultLevel,
    defaultCategory,
    defaultIsPublished,
    forcePublishAll,
    defaultIsPremium,
    updateExisting,
    pruneMissing,
    adminUid,
  });
  return ok(summary);
}, { limit: 15 });

export const getAdminCourseExportCsv = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminExportCourseCsv(id);
  return ok(data);
}, { limit: 30 });

export const getAdminCourseMedia = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const url = searchParams.get("url") || "";
  const publicId = searchParams.get("publicId") || "";
  const title = searchParams.get("title") || "lesson_document";

  const { buffer, fileName, contentType } = await fetchCoursePdfDocument({
    url,
    publicId,
    title,
  });

  return new Response(buffer, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Disposition": `inline; filename="${fileName}"`,
      "Content-Length": String(buffer.length),
      "Cache-Control": "private, max-age=600",
      "X-Content-Type-Options": "nosniff",
    },
  });
}, { limit: 60 });

export const postAdminCourseMedia = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const contentType = String(req.headers.get("content-type") || "").toLowerCase();

  if (searchParams.get("mode") === "sign" || contentType.includes("application/json")) {
    const body = await readJson(req);
    const mediaType = body.mediaType || searchParams.get("mediaType") || "image";
    const signed = createSignedCourseMediaUploadParams({ mediaType });
    return ok(signed);
  }

  let formData;
  try {
    formData = await req.formData();
  } catch {
    throw new AppError(400, "INVALID_FORM_DATA", "Expected multipart/form-data file upload.");
  }

  const file = formData.get("file");
  const mediaType = String(formData.get("mediaType") || searchParams.get("mediaType") || "").trim();

  if (!file || typeof file.arrayBuffer !== "function") {
    throw new AppError(400, "MISSING_FILE", "A file field is required in multipart/form-data.");
  }

  const arrayBuffer = await file.arrayBuffer();
  const buffer = Buffer.from(arrayBuffer);
  const uploaded = await uploadCourseMedia({
    buffer,
    mediaType,
    mimeType: file.type || "",
    fileName: file.name || `${mediaType || "asset"}`,
  });

  return ok(uploaded, 201);
}, { limit: 30 });

export const deleteAdminCourseMedia = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  let publicId = searchParams.get("publicId") || "";
  let mediaType = searchParams.get("mediaType") || "image";

  if (!publicId) {
    const body = await readJson(req);
    publicId = String(body.publicId || "").trim();
    mediaType = String(body.mediaType || mediaType).trim();
  }

  if (!publicId) {
    throw new AppError(400, "VALIDATION_ERROR", "publicId is required to delete media.");
  }

  await deleteCourseMedia(publicId, mediaType);
  return ok({ deleted: true, publicId });
}, { limit: 30 });

export const getAdminCourseById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminGetCourseDetail(id);
  return ok(data);
}, { limit: 60 });

export const patchAdminCourseById = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const data = await adminUpdateCourse({ courseId: id, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminCourseById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteCourse(id);
  return ok(data);
}, { limit: 30 });

// --- Modules: /api/admin/modules ---
export const getAdminModules = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await adminListModules(searchParams.get("courseId") || "");
  return ok(data);
}, { limit: 60 });

export const postAdminModule = withAdmin(async (req) => {
  const body = await readJson(req);
  const data = await adminCreateModule({ courseId: body.courseId, body });
  return ok(data, 201);
}, { limit: 40 });

export const patchAdminModulesReorder = withAdmin(async (req) => {
  const body = await readJson(req);
  const data = await adminReorderModules({
    courseId: body.courseId,
    moduleIds: body.moduleIds,
  });
  return ok(data);
}, { limit: 40 });

export const patchAdminModuleById = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const data = await adminUpdateModule({ moduleId: id, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminModuleById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteModule(id);
  return ok(data);
}, { limit: 30 });

// --- Lessons: /api/admin/lessons ---
export const getAdminLessons = withAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const data = await adminListLessons({
    courseId: searchParams.get("courseId") || "",
    moduleId: searchParams.get("moduleId") || "",
  });
  return ok(data);
}, { limit: 60 });

export const postAdminLesson = withAdmin(async (req, { adminUid }) => {
  const body = await readJson(req);
  const data = await adminCreateLesson({ adminUid, body });
  return ok(data, 201);
}, { limit: 40 });

export const patchAdminLessonsReorder = withAdmin(async (req) => {
  const body = await readJson(req);
  const data = await adminReorderLessons({
    moduleId: body.moduleId,
    lessonIds: body.lessonIds,
  });
  return ok(data);
}, { limit: 40 });

export const getAdminLessonById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminGetLesson(id);
  return ok(data);
}, { limit: 60 });

export const patchAdminLessonById = withAdmin(async (req, { params }) => {
  const { id } = await params;
  const body = await readJson(req);
  const data = await adminUpdateLesson({ lessonId: id, body });
  return ok(data);
}, { limit: 40 });

export const deleteAdminLessonById = withAdmin(async (_req, { params }) => {
  const { id } = await params;
  const data = await adminDeleteLesson(id);
  return ok(data);
}, { limit: 30 });

export const postAdminDuplicateLesson = withAdmin(async (_req, { params, adminUid }) => {
  const { id } = await params;
  const data = await adminDuplicateLesson({ lessonId: id, adminUid });
  return ok(data, 201);
}, { limit: 30 });

// --- Vocabulary Admin: /api/admin/vocabulary ---
export const getAdminVocabCategories = withAdmin(async () => {
  const [cats, counts] = await Promise.all([
    VocabularyCategory.find().sort({ sortOrder: 1, name: 1 }).lean(),
    Vocabulary.aggregate([{ $group: { _id: "$categoryId", count: { $sum: 1 } } }]),
  ]);
  const countMap = new Map(counts.map((c) => [String(c._id), c.count]));
  return ok({
    categories: cats.map((c) => ({
      id: String(c._id),
      name: c.name,
      slug: c.slug,
      description: c.description || "",
      icon: c.icon || "menu_book",
      image: c.image || null,
      parentId: c.parentId ? String(c.parentId) : null,
      sortOrder: c.sortOrder || 0,
      isActive: c.isActive !== false,
      wordCount: countMap.get(String(c._id)) || 0,
    })),
  });
}, { limit: 60 });

export const postAdminVocabCategory = withAdmin(async (request) => {
  const body = await readJson(request);
  const name = String(body?.name || "").trim();
  if (!name) throw new AppError(400, "VALIDATION_ERROR", "Category name is required.");
  const slug = slugify(body?.slug || name);
  const existing = await VocabularyCategory.findOne({ slug }).select("_id").lean();
  if (existing) {
    throw new AppError(409, "DUPLICATE_CATEGORY", `Category "${name}" already exists.`);
  }

  const parentId = body?.parentId ? assertObjectId(body.parentId, "parentId") : null;
  const created = await VocabularyCategory.create({
    name,
    slug,
    description: String(body?.description || "").trim(),
    icon: String(body?.icon || "menu_book").trim() || "menu_book",
    image: body?.image ? String(body.image).trim() : null,
    parentId,
    sortOrder: Number.isFinite(Number(body?.sortOrder)) ? Number(body.sortOrder) : 0,
    isActive: body?.isActive !== false,
  });

  return ok({ id: String(created._id), name: created.name, slug: created.slug }, 201);
}, { limit: 40 });

export const putAdminVocabCategory = withAdmin(async (request, { params }) => {
  const { id } = await params;
  const catId = assertObjectId(id, "categoryId");
  const body = await readJson(request);

  const cat = await VocabularyCategory.findById(catId);
  if (!cat) throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found.");

  if (body.name !== undefined) {
    const clean = String(body.name).trim();
    if (!clean) throw new AppError(400, "VALIDATION_ERROR", "name cannot be empty.");
    const nextSlug = slugify(body.slug || clean);
    const conflict = await VocabularyCategory.findOne({ slug: nextSlug, _id: { $ne: catId } })
      .select("_id")
      .lean();
    if (conflict) {
      throw new AppError(409, "DUPLICATE_CATEGORY", `Category "${clean}" already exists.`);
    }
    cat.name = clean;
    cat.slug = nextSlug;
  }
  if (body.description !== undefined) cat.description = String(body.description || "").trim();
  if (body.icon !== undefined) cat.icon = String(body.icon || "menu_book").trim();
  if (body.image !== undefined) cat.image = body.image ? String(body.image).trim() : null;
  if (body.parentId !== undefined) {
    if (!body.parentId) {
      cat.parentId = null;
    } else {
      const pid = assertObjectId(body.parentId, "parentId");
      if (String(pid) === String(catId)) {
        throw new AppError(400, "INVALID_PARENT", "A category cannot be its own parent.");
      }
      cat.parentId = pid;
    }
  }
  if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
    cat.sortOrder = Number(body.sortOrder);
  }
  if (body.isActive !== undefined) cat.isActive = Boolean(body.isActive);

  await cat.save();
  return ok({ id: String(cat._id), isActive: cat.isActive });
}, { limit: 40 });

export const deleteAdminVocabCategory = withAdmin(async (_request, { params }) => {
  const { id } = await params;
  const catId = assertObjectId(id, "categoryId");
  const [wordCount, childCount] = await Promise.all([
    Vocabulary.countDocuments({ categoryId: catId }),
    VocabularyCategory.countDocuments({ parentId: catId }),
  ]);
  if (wordCount > 0 || childCount > 0) {
    throw new AppError(
      409,
      "CATEGORY_IN_USE",
      "Cannot delete category with existing words or subcategories. Deactivate it instead."
    );
  }
  const deleted = await VocabularyCategory.findByIdAndDelete(catId).lean();
  if (!deleted) throw new AppError(404, "CATEGORY_NOT_FOUND", "Category not found.");
  return ok({ deleted: true });
}, { limit: 40 });

export const postAdminVocabImport = withAdmin(async (request) => {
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
}, { limit: 15 });

export const getAdminVocabWords = withAdmin(async (request) => {
  const { searchParams } = new URL(request.url);
  const page = Math.max(1, Number(searchParams.get("page")) || 1);
  const limit = Math.max(1, Math.min(50, Number(searchParams.get("limit")) || 20));
  const search = (searchParams.get("search") || "").trim();
  const level = (searchParams.get("level") || "").trim().toUpperCase();
  const categoryId = (searchParams.get("categoryId") || "").trim();
  const published = (searchParams.get("published") || "all").trim().toLowerCase();

  const query = {};
  if (level && level !== "ALL" && CEFR_LEVELS.includes(level)) {
    query.level = level;
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    query.categoryId = new mongoose.Types.ObjectId(categoryId);
  }
  if (published === "true" || published === "published") query.isPublished = true;
  if (published === "false" || published === "unpublished") query.isPublished = false;
  if (search) {
    const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const rx = new RegExp(escaped, "i");
    query.$or = [{ word: rx }, { meaning: rx }, { tags: rx }];
  }

  const skip = (page - 1) * limit;
  const [words, total] = await Promise.all([
    Vocabulary.find(query)
      .sort({ sortOrder: 1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .populate("categoryId", "name")
      .lean(),
    Vocabulary.countDocuments(query),
  ]);

  return ok({
    items: words.map((w) => ({
      id: String(w._id),
      word: w.word,
      slug: w.slug,
      meaning: w.meaning,
      pronunciation: w.pronunciation || "",
      imageUrl: w.imageUrl || null,
      partOfSpeech: w.partOfSpeech || "noun",
      verbForms: normalizeVerbForms(w),
      level: w.level || "A1",
      categoryId: w.categoryId ? String(w.categoryId._id || w.categoryId) : "",
      categoryName: w.categoryId?.name || "",
      examples: (w.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
      synonyms: w.synonyms || [],
      antonyms: w.antonyms || [],
      tags: w.tags || [],
      difficulty: w.difficulty || 1,
      isPublished: w.isPublished !== false,
      sortOrder: w.sortOrder || 0,
    })),
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}, { limit: 60 });

export const postAdminVocabWord = withAdmin(async (request) => {
  const body = await readJson(request);
  const payload = normalizeVocabularyPayload(body);

  if (!payload.word || !payload.meaning) {
    throw new AppError(400, "VALIDATION_ERROR", "word and meaning are required.");
  }
  if (!payload.level) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "level must be one of A1, A2, B1, B2, C1, C2."
    );
  }

  let catObjId;
  if (payload.categoryId) {
    catObjId = assertObjectId(payload.categoryId, "categoryId");
  } else {
    const fallbackName = payload.category || "Daily Life";
    const escapedName = fallbackName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const catSlug = slugify(fallbackName) || "daily-life";
    let cat = await VocabularyCategory.findOne({
      $or: [{ slug: catSlug }, { name: new RegExp(`^${escapedName}$`, "i") }],
    })
      .select("_id")
      .lean();
    if (!cat) {
      cat = await VocabularyCategory.create({
        name: fallbackName,
        slug: catSlug,
        isActive: true,
      });
    }
    catObjId = cat._id;
  }

  const existing = await Vocabulary.findOne({ slug: payload.slug }).select("_id").lean();
  if (existing) {
    throw new AppError(409, "DUPLICATE_WORD", `Word "${payload.word}" already exists.`);
  }

  const created = await Vocabulary.create({
    word: payload.word,
    slug: payload.slug,
    meaning: payload.meaning,
    pronunciation: payload.pronunciation,
    imageUrl: payload.imageUrl,
    partOfSpeech: payload.partOfSpeech,
    verbForms: payload.verbForms,
    level: payload.level,
    categoryId: catObjId,
    examples: payload.examples,
    synonyms: payload.synonyms,
    antonyms: payload.antonyms,
    tags: payload.tags,
    difficulty: payload.difficulty,
    isPublished: payload.isPublished,
    sortOrder: payload.sortOrder,
  });

  return ok({ id: String(created._id), word: created.word }, 201);
}, { limit: 40 });

export const putAdminVocabWord = withAdmin(async (request, { params }) => {
  const { id } = await params;
  const vocabId = assertObjectId(id, "wordId");
  const body = await readJson(request);

  const wordDoc = await Vocabulary.findById(vocabId);
  if (!wordDoc) throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");

  if (body.word !== undefined) {
    const clean = String(body.word).trim();
    if (!clean) throw new AppError(400, "VALIDATION_ERROR", "word cannot be empty.");
    const nextSlug = slugify(body.slug || clean);
    const conflict = await Vocabulary.findOne({ slug: nextSlug, _id: { $ne: vocabId } })
      .select("_id")
      .lean();
    if (conflict) {
      throw new AppError(409, "DUPLICATE_WORD", `Word "${clean}" already exists.`);
    }
    wordDoc.word = clean;
    wordDoc.slug = nextSlug;
  }
  if (body.meaning !== undefined) {
    const cleanMeaning = String(body.meaning).trim();
    if (!cleanMeaning) throw new AppError(400, "VALIDATION_ERROR", "meaning cannot be empty.");
    wordDoc.meaning = cleanMeaning;
  }
  if (body.pronunciation !== undefined) {
    wordDoc.pronunciation = String(body.pronunciation || "").trim();
  }
  if (body.imageUrl !== undefined) {
    wordDoc.imageUrl = body.imageUrl ? String(body.imageUrl).trim() : null;
  }
  if (body.partOfSpeech !== undefined) {
    wordDoc.partOfSpeech = String(body.partOfSpeech || "noun").trim().toLowerCase();
  }
  if (
    body.verbForms !== undefined ||
    body.v1 !== undefined ||
    body.v2 !== undefined ||
    body.v3 !== undefined
  ) {
    const existingVf = normalizeVerbForms(wordDoc);
    const mergedInput =
      body.verbForms !== undefined
        ? body
        : {
            v1: body.v1 !== undefined ? body.v1 : existingVf.v1,
            v2: body.v2 !== undefined ? body.v2 : existingVf.v2,
            v3: body.v3 !== undefined ? body.v3 : existingVf.v3,
          };
    wordDoc.verbForms = normalizeVerbForms(mergedInput);
  }
  if (body.level !== undefined) {
    const lvl = String(body.level || "").trim().toUpperCase();
    if (!CEFR_LEVELS.includes(lvl)) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid CEFR level.");
    }
    wordDoc.level = lvl;
  }
  if (body.categoryId !== undefined && String(body.categoryId).trim()) {
    wordDoc.categoryId = assertObjectId(body.categoryId, "categoryId");
  }
  if (Array.isArray(body.examples)) {
    wordDoc.examples = body.examples
      .map((e) => ({ en: String(e?.en || "").trim(), bn: String(e?.bn || "").trim() }))
      .filter((e) => e.en || e.bn);
  }
  if (Array.isArray(body.synonyms)) {
    wordDoc.synonyms = body.synonyms.map((s) => String(s).trim()).filter(Boolean);
  }
  if (Array.isArray(body.antonyms)) {
    wordDoc.antonyms = body.antonyms.map((s) => String(s).trim()).filter(Boolean);
  }
  if (Array.isArray(body.tags)) {
    wordDoc.tags = body.tags.map((s) => String(s).trim()).filter(Boolean);
  }
  if (body.difficulty !== undefined) {
    const d = Number(body.difficulty);
    if (Number.isFinite(d)) wordDoc.difficulty = Math.max(1, Math.min(5, Math.round(d)));
  }
  if (body.isPublished !== undefined) wordDoc.isPublished = Boolean(body.isPublished);
  if (body.sortOrder !== undefined && Number.isFinite(Number(body.sortOrder))) {
    wordDoc.sortOrder = Number(body.sortOrder);
  }

  await wordDoc.save();
  return ok({ id: String(wordDoc._id), isPublished: wordDoc.isPublished });
}, { limit: 40 });

export const deleteAdminVocabWord = withAdmin(async (_request, { params }) => {
  const { id } = await params;
  const vocabId = assertObjectId(id, "wordId");
  const deleted = await Vocabulary.findByIdAndDelete(vocabId).lean();
  if (!deleted) throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
  await UserVocabularyProgress.deleteMany({ vocabularyId: vocabId });
  return ok({ deleted: true });
}, { limit: 40 });
