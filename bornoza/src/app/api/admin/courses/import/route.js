import { connectDB } from "@/lib/connectDB";
import {
  COURSE_CSV_MAX_BYTES,
  COURSE_CSV_MAX_ROWS,
  normalizeCourseCsvRecord,
  parseCourseCsv,
} from "@/lib/courseCsvUtils";
import {
  assertCourseObjectId,
  cleanupUnreferencedLessonMedia,
  ensureUniqueCourseSlug,
  recalculateCourseCounts,
} from "@/lib/courseHelpers";
import { normalizeContentBlocks } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import Course from "@/models/Course";
import Lesson from "@/models/Lesson";
import LessonProgress from "@/models/LessonProgress";
import Module from "@/models/Module";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function mergeProvidedFlags(target = {}, incoming = {}) {
  for (const [k, v] of Object.entries(incoming || {})) {
    if (v) target[k] = true;
  }
  return target;
}

async function syncCourseGroupContent({
  courseDoc,
  cGroup,
  isNewCourse = false,
  updateExisting = false,
  pruneMissing = false,
  allowCourseUpdate = false,
  allowTitleUpdate = false,
  adminUid = null,
}) {
  const courseOid = courseDoc._id;
  let courseUpdated = false;
  let createdModules = 0;
  let updatedModules = 0;
  let deletedModules = 0;
  let createdLessons = 0;
  let updatedLessons = 0;
  let deletedLessons = 0;
  let duplicates = 0;
  let insertedRows = 0;

  if (!isNewCourse && updateExisting && allowCourseUpdate) {
    const p = cGroup.providedCourse || {};
    if (allowTitleUpdate && p.courseTitle && cGroup.course.title.length >= 2) {
      courseDoc.title = cGroup.course.title;
    }
    if (p.courseSubtitle) {
      courseDoc.subtitle = cGroup.course.subtitle;
    }
    if (p.courseDescription) {
      courseDoc.description = cGroup.course.description;
    }
    if (p.thumbnailUrl && cGroup.course.thumbnailUrl) {
      if (courseDoc.thumbnailUrl !== cGroup.course.thumbnailUrl) {
        courseDoc.thumbnailPublicId = "";
      }
      courseDoc.thumbnailUrl = cGroup.course.thumbnailUrl;
    }
    if (p.level && cGroup.course.level) {
      courseDoc.level = cGroup.course.level;
    }
    if (p.category) {
      courseDoc.category = cGroup.course.category;
    }
    if (p.durationDays) {
      courseDoc.durationDays = cGroup.course.durationDays;
    }
    if (p.courseIsPremium) {
      courseDoc.isPremium = Boolean(cGroup.course.isPremium);
    }
    if (p.price) {
      courseDoc.price = courseDoc.isPremium ? cGroup.course.price : 0;
    } else if (!courseDoc.isPremium) {
      courseDoc.price = 0;
    }
    if (p.courseIsPublished) {
      courseDoc.isPublished = Boolean(cGroup.course.isPublished);
    }
    if (courseDoc.isModified()) {
      await courseDoc.save();
      courseUpdated = true;
    }
  }

  const [existingModules, existingLessons] = isNewCourse
    ? [[], []]
    : await Promise.all([
        Module.find({ courseId: courseOid }).sort({ order: 1, createdAt: 1 }),
        Lesson.find({ courseId: courseOid }).sort({ order: 1, createdAt: 1 }),
      ]);

  const moduleById = new Map();
  const moduleByTitle = new Map();
  let maxModuleOrder = 0;
  for (const mod of existingModules) {
    moduleById.set(String(mod._id), mod);
    moduleByTitle.set(String(mod.title || "").trim().toLowerCase(), mod);
    maxModuleOrder = Math.max(maxModuleOrder, Number(mod.order || 0));
  }

  const lessonById = new Map();
  const lessonsByModuleTitle = new Map();
  const maxLessonOrderByModule = new Map();
  for (const lesson of existingLessons) {
    const lid = String(lesson._id);
    const mid = String(lesson.moduleId);
    lessonById.set(lid, lesson);
    if (!lessonsByModuleTitle.has(mid)) lessonsByModuleTitle.set(mid, new Map());
    lessonsByModuleTitle
      .get(mid)
      .set(String(lesson.title || "").trim().toLowerCase(), lesson);
    maxLessonOrderByModule.set(
      mid,
      Math.max(maxLessonOrderByModule.get(mid) || 0, Number(lesson.order || 0))
    );
  }

  const touchedModuleIds = new Set();
  const touchedLessonIds = new Set();

  const sortedModules = Array.from(cGroup.modules.values()).sort(
    (a, b) => Number(a.order || 0) - Number(b.order || 0)
  );

  for (let mIdx = 0; mIdx < sortedModules.length; mIdx += 1) {
    const mData = sortedModules[mIdx];
    const modTitleKey = String(mData.title || "").trim().toLowerCase();
    let modDoc =
      (mData.moduleId && moduleById.get(mData.moduleId)) ||
      moduleByTitle.get(modTitleKey) ||
      null;

    if (modDoc) {
      if (updateExisting) {
        const pm = mData.provided || {};
        if (pm.moduleTitle && mData.title) {
          modDoc.title = mData.title;
        }
        if (pm.moduleDescription) {
          modDoc.description = mData.description;
        }
        if (pm.moduleOrder) {
          modDoc.order = mData.order;
        }
        if (pm.moduleIsPublished) {
          modDoc.isPublished = Boolean(mData.isPublished);
        }
        if (modDoc.isModified()) {
          await modDoc.save();
          updatedModules += 1;
        }
      }
    } else {
      maxModuleOrder += 1;
      modDoc = await Module.create({
        courseId: courseOid,
        title: mData.title,
        description: mData.description,
        order: mData.provided?.moduleOrder ? mData.order : maxModuleOrder,
        isPublished: mData.isPublished,
      });
      createdModules += 1;
      moduleById.set(String(modDoc._id), modDoc);
      moduleByTitle.set(modTitleKey, modDoc);
    }

    const modIdStr = String(modDoc._id);
    touchedModuleIds.add(modIdStr);
    if (!lessonsByModuleTitle.has(modIdStr)) {
      lessonsByModuleTitle.set(modIdStr, new Map());
    }
    const modLessonMap = lessonsByModuleTitle.get(modIdStr);
    let nextLessonOrder = maxLessonOrderByModule.get(modIdStr) || 0;

    const sortedLessons = Array.from(mData.lessons.values()).sort(
      (a, b) => Number(a.order || 0) - Number(b.order || 0)
    );

    for (const lData of sortedLessons) {
      const lTitleKey = String(lData.title || "").trim().toLowerCase();
      let lessonDoc =
        (lData.lessonId && lessonById.get(lData.lessonId)) ||
        modLessonMap.get(lTitleKey) ||
        null;

      if (lessonDoc) {
        touchedLessonIds.add(String(lessonDoc._id));
        if (!updateExisting) {
          duplicates += 1;
          continue;
        }
        const pl = lData.provided || {};
        if (String(lessonDoc.moduleId) !== modIdStr) {
          lessonDoc.moduleId = modDoc._id;
        }
        lessonDoc.title = lData.title;
        if (pl.lessonSubtitle) {
          lessonDoc.subtitle = lData.subtitle;
        }
        if (pl.lessonDescription) {
          lessonDoc.description = lData.description;
        }
        if (pl.lessonOrder && lData.order) {
          lessonDoc.order = lData.order;
        }
        if (pl.estimatedDurationMinutes) {
          lessonDoc.estimatedDurationMinutes = lData.estimatedDurationMinutes;
        }
        if (pl.lessonIsPremium) {
          lessonDoc.isPremium = Boolean(lData.isPremium);
        }
        if (pl.lessonIsPublished) {
          lessonDoc.isPublished = Boolean(lData.isPublished);
        }
        if (pl.hasContentBlocks) {
          lessonDoc.content = normalizeContentBlocks(lData.content || []);
        }
        await lessonDoc.save();
        updatedLessons += 1;
        modLessonMap.set(lTitleKey, lessonDoc);
      } else {
        nextLessonOrder += 1;
        lessonDoc = await Lesson.create({
          courseId: courseOid,
          moduleId: modDoc._id,
          title: lData.title,
          subtitle: lData.subtitle,
          description: lData.description,
          order: lData.order || nextLessonOrder,
          estimatedDurationMinutes: lData.estimatedDurationMinutes,
          isPremium: lData.isPremium,
          isPublished: lData.isPublished,
          content: normalizeContentBlocks(lData.content || []),
          createdByUid: adminUid || null,
        });
        createdLessons += 1;
        lessonById.set(String(lessonDoc._id), lessonDoc);
        modLessonMap.set(lTitleKey, lessonDoc);
        touchedLessonIds.add(String(lessonDoc._id));
      }
    }

    insertedRows += mData.rowCount;
  }

  if (sortedModules.length === 0 && cGroup.rowCount > 0) {
    insertedRows += cGroup.rowCount;
  }

  if (!isNewCourse && updateExisting && pruneMissing) {
    const removedLessons = existingLessons.filter(
      (l) => !touchedLessonIds.has(String(l._id))
    );
    if (removedLessons.length > 0) {
      const removedLessonIds = removedLessons.map((l) => l._id);
      await Promise.all([
        LessonProgress.deleteMany({ lessonId: { $in: removedLessonIds } }),
        Lesson.deleteMany({ _id: { $in: removedLessonIds } }),
      ]);
      await cleanupUnreferencedLessonMedia(removedLessons, removedLessonIds);
      deletedLessons = removedLessons.length;
    }

    const removedModuleIds = existingModules
      .filter((m) => !touchedModuleIds.has(String(m._id)))
      .map((m) => m._id);
    if (removedModuleIds.length > 0) {
      await Module.deleteMany({ _id: { $in: removedModuleIds } });
      deletedModules = removedModuleIds.length;
    }
  }

  if (
    isNewCourse ||
    createdModules > 0 ||
    updatedModules > 0 ||
    deletedModules > 0 ||
    createdLessons > 0 ||
    updatedLessons > 0 ||
    deletedLessons > 0
  ) {
    await recalculateCourseCounts(courseOid);
  }

  return {
    insertedRows,
    duplicates,
    courseUpdated,
    createdModules,
    updatedModules,
    deletedModules,
    createdLessons,
    updatedLessons,
    deletedLessons,
  };
}

async function adminImportCoursesCsv({
  csvText,
  targetCourseId = "",
  defaultLevel = "Beginner",
  defaultCategory = "General",
  defaultIsPublished = false,
  forcePublishAll = false,
  defaultIsPremium = false,
  updateExisting = false,
  pruneMissing = false,
  adminUid = null,
} = {}) {
  const cleanCsv = String(csvText || "").trim();
  if (!cleanCsv) {
    throw new AppError(400, "CSV_REQUIRED", "CSV content is required.");
  }
  if (Buffer.byteLength(cleanCsv, "utf8") > COURSE_CSV_MAX_BYTES) {
    throw new AppError(400, "CSV_TOO_LARGE", "CSV content exceeds the 2.5 MB limit.");
  }

  const { records } = parseCourseCsv(cleanCsv);
  if (records.length === 0) {
    throw new AppError(400, "EMPTY_CSV", "No course or lesson rows found in CSV.");
  }
  if (records.length > COURSE_CSV_MAX_ROWS) {
    throw new AppError(
      400,
      "CSV_TOO_MANY_ROWS",
      `Maximum ${COURSE_CSV_MAX_ROWS} rows per import.`
    );
  }

  const hasTargetCourse = Boolean(String(targetCourseId || "").trim());
  const errors = [];
  let duplicates = 0;
  let insertedRows = 0;
  let createdCourses = 0;
  let updatedCourses = 0;
  let createdModules = 0;
  let updatedModules = 0;
  let deletedModules = 0;
  let createdLessons = 0;
  let updatedLessons = 0;
  let deletedLessons = 0;
  const matchedCourseIds = new Set();

  if (hasTargetCourse) {
    const courseOid = assertCourseObjectId(targetCourseId, "targetCourseId");
    const targetCourseDoc = await Course.findById(courseOid);
    if (!targetCourseDoc) {
      throw new AppError(404, "COURSE_NOT_FOUND", "Target course not found.");
    }

    const cGroup = {
      course: {},
      providedCourse: {},
      modules: new Map(),
      rowCount: 0,
      hasExplicitCourseInfo: false,
    };

    for (const rec of records) {
      const rowNum = rec._rowNumber;
      let norm;
      try {
        norm = normalizeCourseCsvRecord(rec, {
          hasTargetCourse: true,
          defaultLevel,
          defaultCategory,
          defaultIsPublished,
          forcePublishAll,
          defaultIsPremium,
        });
      } catch (err) {
        errors.push(`Row ${rowNum}: ${err.message}`);
        continue;
      }

      if (!norm.hasModule && !norm.hasLesson) {
        if (norm.provided.courseTitle) {
          cGroup.hasExplicitCourseInfo = true;
          cGroup.course = { ...cGroup.course, ...norm.course };
          mergeProvidedFlags(cGroup.providedCourse, norm.provided);
          cGroup.rowCount += 1;
          continue;
        }
        errors.push(`Row ${rowNum}: moduleTitle or lessonTitle is required.`);
        continue;
      }

      if (norm.provided.courseTitle || norm.provided.courseId) {
        cGroup.hasExplicitCourseInfo = true;
        cGroup.course = {
          ...norm.course,
          ...(cGroup.course.thumbnailUrl && !norm.course.thumbnailUrl
            ? { thumbnailUrl: cGroup.course.thumbnailUrl }
            : {}),
        };
        mergeProvidedFlags(cGroup.providedCourse, norm.provided);
      }
      cGroup.rowCount += 1;

      const modTitleKey = norm.module.title.trim().toLowerCase();
      const modGroupKey = norm.moduleId ? `id:${norm.moduleId}` : `title:${modTitleKey}`;
      let modGroup = cGroup.modules.get(modGroupKey);
      if (!modGroup) {
        modGroup = {
          moduleId: norm.moduleId || "",
          title: norm.module.title,
          description: norm.module.description,
          order: norm.module.order,
          isPublished: norm.module.isPublished,
          provided: { ...norm.provided },
          lessons: new Map(),
          rowCount: 0,
        };
        cGroup.modules.set(modGroupKey, modGroup);
      } else {
        mergeProvidedFlags(modGroup.provided, norm.provided);
        if (norm.provided.moduleDescription && norm.module.description) {
          modGroup.description = norm.module.description;
        }
      }
      modGroup.rowCount += 1;

      if (norm.hasLesson) {
        const lTitleKey = norm.lesson.title.trim().toLowerCase();
        const lKey = norm.lessonId
          ? `id:${norm.lessonId}`
          : `${norm.lesson.order ?? ""}:${lTitleKey}`;
        let lessonGroup = modGroup.lessons.get(lKey);
        if (!lessonGroup) {
          lessonGroup = {
            ...norm.lesson,
            lessonId: norm.lessonId || "",
            provided: { ...norm.provided },
            content: [...norm.lesson.content],
          };
          modGroup.lessons.set(lKey, lessonGroup);
        } else {
          mergeProvidedFlags(lessonGroup.provided, norm.provided);
          if (norm.lesson.content.length > 0) {
            lessonGroup.content = normalizeContentBlocks([
              ...lessonGroup.content,
              ...norm.lesson.content,
            ]);
            lessonGroup.provided.hasContentBlocks = true;
          }
        }
      }
    }

    if (cGroup.modules.size > 0 || cGroup.hasExplicitCourseInfo) {
      const syncRes = await syncCourseGroupContent({
        courseDoc: targetCourseDoc,
        cGroup,
        isNewCourse: false,
        updateExisting,
        pruneMissing,
        allowCourseUpdate: Boolean(updateExisting && cGroup.hasExplicitCourseInfo),
        allowTitleUpdate: Boolean(updateExisting && cGroup.hasExplicitCourseInfo),
        adminUid,
      });
      insertedRows += syncRes.insertedRows;
      duplicates += syncRes.duplicates;
      if (syncRes.courseUpdated) updatedCourses += 1;
      createdModules += syncRes.createdModules;
      updatedModules += syncRes.updatedModules;
      deletedModules += syncRes.deletedModules;
      createdLessons += syncRes.createdLessons;
      updatedLessons += syncRes.updatedLessons;
      deletedLessons += syncRes.deletedLessons;
      matchedCourseIds.add(String(targetCourseDoc._id));
    }

    return {
      totalRows: records.length,
      inserted: insertedRows,
      duplicates,
      createdCourses,
      updatedCourses,
      createdModules,
      updatedModules,
      deletedModules,
      createdLessons,
      updatedLessons,
      deletedLessons,
      matchedCourseIds: Array.from(matchedCourseIds),
      errors,
    };
  }

  // Full course CSV import (create new or update existing matching course keeping its _id!)
  const existingCourses = await Course.find();
  const courseByIdMap = new Map();
  const courseBySlugMap = new Map();
  const courseByTitleMap = new Map();
  for (const c of existingCourses) {
    courseByIdMap.set(String(c._id), c);
    if (c.slug) courseBySlugMap.set(String(c.slug).toLowerCase(), c);
    if (c.title) courseByTitleMap.set(String(c.title).trim().toLowerCase(), c);
  }

  const courseGroups = new Map();

  for (const rec of records) {
    const rowNum = rec._rowNumber;
    let norm;
    try {
      norm = normalizeCourseCsvRecord(rec, {
        hasTargetCourse: false,
        defaultLevel,
        defaultCategory,
        defaultIsPublished,
        forcePublishAll,
        defaultIsPremium,
      });
    } catch (err) {
      errors.push(`Row ${rowNum}: ${err.message}`);
      continue;
    }

    const matchedExisting =
      (norm.courseId && courseByIdMap.get(norm.courseId)) ||
      (norm.course.slug && courseBySlugMap.get(norm.course.slug.toLowerCase())) ||
      (norm.course.title && courseByTitleMap.get(norm.course.title.trim().toLowerCase())) ||
      null;

    if (!matchedExisting) {
      if (!norm.course.title || norm.course.title.length < 2) {
        errors.push(`Row ${rowNum}: courseTitle (at least 2 characters) is required.`);
        continue;
      }
      if (!norm.course.level) {
        errors.push(
          `Row ${rowNum} (${norm.course.title}): invalid level. Use Beginner, Intermediate, or Advanced.`
        );
        continue;
      }
      if (!norm.course.slug) {
        errors.push(`Row ${rowNum} (${norm.course.title}): could not generate valid course slug.`);
        continue;
      }
    } else if (!updateExisting) {
      duplicates += 1;
      continue;
    }

    const courseKey = matchedExisting
      ? `existing:${String(matchedExisting._id)}`
      : `new:${norm.course.slug}`;

    let cGroup = courseGroups.get(courseKey);
    if (!cGroup) {
      cGroup = {
        existingCourse: matchedExisting,
        matchedById: Boolean(matchedExisting && norm.courseId && String(matchedExisting._id) === norm.courseId),
        course: norm.course,
        providedCourse: { ...norm.provided },
        modules: new Map(),
        rowCount: 0,
      };
      courseGroups.set(courseKey, cGroup);
    } else {
      mergeProvidedFlags(cGroup.providedCourse, norm.provided);
      if (!cGroup.course.thumbnailUrl && norm.course.thumbnailUrl) {
        cGroup.course.thumbnailUrl = norm.course.thumbnailUrl;
      }
    }
    cGroup.rowCount += 1;

    if (norm.hasModule || norm.hasLesson) {
      const modKey = norm.moduleId
        ? `id:${norm.moduleId}`
        : `title:${norm.module.title.trim().toLowerCase()}`;
      let modGroup = cGroup.modules.get(modKey);
      if (!modGroup) {
        modGroup = {
          moduleId: norm.moduleId || "",
          title: norm.module.title,
          description: norm.module.description,
          order: norm.module.order || cGroup.modules.size + 1,
          isPublished: norm.module.isPublished,
          provided: { ...norm.provided },
          lessons: new Map(),
          rowCount: 0,
        };
        cGroup.modules.set(modKey, modGroup);
      } else {
        mergeProvidedFlags(modGroup.provided, norm.provided);
      }
      modGroup.rowCount += 1;

      if (norm.hasLesson) {
        const lTitleKey = norm.lesson.title.trim().toLowerCase();
        const lKey = norm.lessonId
          ? `id:${norm.lessonId}`
          : `${norm.lesson.order ?? ""}:${lTitleKey}`;
        let lessonGroup = modGroup.lessons.get(lKey);
        if (!lessonGroup) {
          lessonGroup = {
            ...norm.lesson,
            lessonId: norm.lessonId || "",
            order: norm.lesson.order || modGroup.lessons.size + 1,
            provided: { ...norm.provided },
            content: [...norm.lesson.content],
          };
          modGroup.lessons.set(lKey, lessonGroup);
        } else {
          mergeProvidedFlags(lessonGroup.provided, norm.provided);
          if (norm.lesson.content.length > 0) {
            lessonGroup.content = normalizeContentBlocks([
              ...lessonGroup.content,
              ...norm.lesson.content,
            ]);
            lessonGroup.provided.hasContentBlocks = true;
          }
        }
      }
    }
  }

  for (const cGroup of courseGroups.values()) {
    let courseDoc = cGroup.existingCourse;
    let isNewCourse = false;

    if (!courseDoc) {
      const uniqueSlug = await ensureUniqueCourseSlug(cGroup.course.slug || cGroup.course.title);
      courseDoc = await Course.create({
        title: cGroup.course.title,
        slug: uniqueSlug,
        subtitle: cGroup.course.subtitle,
        description: cGroup.course.description,
        thumbnailUrl: cGroup.course.thumbnailUrl,
        thumbnailPublicId: "",
        level: cGroup.course.level,
        category: cGroup.course.category,
        durationDays: cGroup.course.durationDays,
        isPremium: cGroup.course.isPremium,
        price: cGroup.course.price,
        isPublished: cGroup.course.isPublished,
        totalModules: 0,
        totalLessons: 0,
        createdByUid: adminUid || null,
      });
      isNewCourse = true;
      createdCourses += 1;
      courseByIdMap.set(String(courseDoc._id), courseDoc);
      courseBySlugMap.set(uniqueSlug.toLowerCase(), courseDoc);
      courseByTitleMap.set(cGroup.course.title.trim().toLowerCase(), courseDoc);
    }

    const syncRes = await syncCourseGroupContent({
      courseDoc,
      cGroup,
      isNewCourse,
      updateExisting: isNewCourse ? true : updateExisting,
      pruneMissing: isNewCourse ? false : pruneMissing,
      allowCourseUpdate: !isNewCourse && updateExisting,
      allowTitleUpdate: !isNewCourse && updateExisting && cGroup.matchedById,
      adminUid,
    });

    insertedRows += syncRes.insertedRows;
    duplicates += syncRes.duplicates;
    if (syncRes.courseUpdated) updatedCourses += 1;
    createdModules += syncRes.createdModules;
    updatedModules += syncRes.updatedModules;
    deletedModules += syncRes.deletedModules;
    createdLessons += syncRes.createdLessons;
    updatedLessons += syncRes.updatedLessons;
    deletedLessons += syncRes.deletedLessons;
    matchedCourseIds.add(String(courseDoc._id));
  }

  return {
    totalRows: records.length,
    inserted: insertedRows,
    duplicates,
    createdCourses,
    updatedCourses,
    createdModules,
    updatedModules,
    deletedModules,
    createdLessons,
    updatedLessons,
    deletedLessons,
    matchedCourseIds: Array.from(matchedCourseIds),
    errors,
  };
}

function parseOptionalBooleanFlag(val, fallback) {
  if (val === undefined || val === null || String(val).trim() === "") return fallback;
  const normalized = String(val).trim().toLowerCase();
  if (["false", "0", "no", "off"].includes(normalized)) return false;
  if (["true", "1", "yes", "on"].includes(normalized)) return true;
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
  } catch (error) {
    return handleRouteError("POST /api/admin/courses/import ERROR:", error, "Request failed.");
  }
}
