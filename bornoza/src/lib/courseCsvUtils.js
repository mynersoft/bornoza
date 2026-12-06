import {
  CONTENT_BLOCK_TYPES,
  COURSE_LEVELS,
  generateBlockId,
  normalizeContentBlocks,
  normalizeCourseLevel,
  normalizeLessonPayload,
  sanitizeRichText,
  slugifyCourseText,
  validateExternalMediaUrl,
} from "./courseUtils.js";
import {
  canonicalCsvHeaderKey,
  parseCsvBoolean,
  parseCsvInteger,
  parseCsvWithAliases,
} from "./csvUtils.js";

export const COURSE_CSV_MAX_BYTES = 2_500_000;
export const COURSE_CSV_MAX_ROWS = 500;

const COURSE_CSV_HEADER_ALIASES = {
  // Generic shared headers (resolved contextually per row)
  title: "title",
  subtitle: "subtitle",
  description: "description",
  slug: "slug",
  order: "order",
  ispublished: "isPublished",
  published: "isPublished",
  status: "isPublished",
  ispremium: "isPremium",
  premium: "isPremium",

  // Explicit Course headers (Course.js)
  courseid: "courseId",
  coursetitle: "courseTitle",
  coursename: "courseTitle",
  course: "courseTitle",
  courseslug: "courseSlug",
  coursesubtitle: "courseSubtitle",
  coursedescription: "courseDescription",
  coursedesc: "courseDescription",
  level: "level",
  courselevel: "level",
  difficulty: "level",
  category: "category",
  coursecategory: "category",
  topic: "category",
  durationdays: "durationDays",
  days: "durationDays",
  duration: "durationDays",
  price: "price",
  courseprice: "price",
  thumbnailurl: "thumbnailUrl",
  thumbnail: "thumbnailUrl",
  coverimageurl: "thumbnailUrl",
  coverimage: "thumbnailUrl",
  coverurl: "thumbnailUrl",
  courseispremium: "courseIsPremium",
  coursepremium: "courseIsPremium",
  courseispublished: "courseIsPublished",
  coursepublished: "courseIsPublished",

  // Module headers (Module.js)
  moduleid: "moduleId",
  moduletitle: "moduleTitle",
  modulename: "moduleTitle",
  module: "moduleTitle",
  moduledescription: "moduleDescription",
  moduledesc: "moduleDescription",
  moduleorder: "moduleOrder",
  moduleispublished: "moduleIsPublished",
  modulepublished: "moduleIsPublished",

  // Lesson headers (Lesson.js)
  lessonid: "lessonId",
  lessontitle: "lessonTitle",
  lessonname: "lessonTitle",
  lesson: "lessonTitle",
  lessonsubtitle: "lessonSubtitle",
  lessondescription: "lessonDescription",
  lessondesc: "lessonDescription",
  lessonorder: "lessonOrder",
  estimateddurationminutes: "estimatedDurationMinutes",
  durationminutes: "estimatedDurationMinutes",
  estimatedminutes: "estimatedDurationMinutes",
  minutes: "estimatedDurationMinutes",
  lessonispremium: "lessonIsPremium",
  lessonpremium: "lessonIsPremium",
  isfreepreview: "isFreePreview",
  freepreview: "isFreePreview",
  lessonispublished: "lessonIsPublished",
  lessonpublished: "lessonIsPublished",

  // Content Block headers (lessonContentBlockSchema)
  content: "content",
  contentblocks: "content",
  blocks: "content",
  blocktype: "blockType",
  contenttype: "blockType",
  type: "blockType",
  blocktitle: "blockTitle",
  blockdescription: "blockDescription",
  blockdesc: "blockDescription",
  blockurl: "blockUrl",
  mediaurl: "blockUrl",
  url: "blockUrl",
  blocktext: "blockText",
  blockalt: "blockAlt",
  alt: "blockAlt",
  blockdurationseconds: "blockDurationSeconds",
  durationseconds: "blockDurationSeconds",
  blockorder: "blockOrder",
  blockisdownloadable: "blockIsDownloadable",
  isdownloadable: "blockIsDownloadable",
  downloadable: "blockIsDownloadable",

  // Flat convenience media/text columns
  textcontent: "textContent",
  lessontext: "textContent",
  text: "textContent",
  notes: "textContent",
  texttitle: "textTitle",
  videourl: "videoUrl",
  video: "videoUrl",
  videotitle: "videoTitle",
  videodescription: "videoDescription",
  videodurationseconds: "videoDurationSeconds",
  videoduration: "videoDurationSeconds",
  videodownloadable: "videoDownloadable",
  pdfurl: "pdfUrl",
  pdf: "pdfUrl",
  pdftitle: "pdfTitle",
  pdfdescription: "pdfDescription",
  pdfdownloadable: "pdfDownloadable",
  imageurl: "imageUrl",
  image: "imageUrl",
  imagetitle: "imageTitle",
  imagedescription: "imageDescription",
  imagealt: "imageAlt",
};

function canonicalCourseCsvHeader(rawHeader = "") {
  const trimmed = String(rawHeader || "").replace(/^\uFEFF/, "").trim();
  const key = canonicalCsvHeaderKey(trimmed);
  return COURSE_CSV_HEADER_ALIASES[key] || trimmed;
}

export function parseCourseCsv(csvText) {
  return parseCsvWithAliases(csvText, canonicalCourseCsvHeader);
}

function parseJsonContentBlocks(rawContent) {
  if (Array.isArray(rawContent)) return rawContent;
  const trimmed = String(rawContent || "").trim();
  if (!trimmed) return [];
  let parsed;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("content column must be a valid JSON array of content blocks.");
  }
  if (!Array.isArray(parsed)) {
    throw new Error("content column must be a JSON array.");
  }
  return parsed;
}

function validateOptionalUrl(rawUrl, label) {
  const clean = String(rawUrl || "").trim();
  if (!clean) return "";
  const checked = validateExternalMediaUrl(clean);
  if (checked.error) {
    throw new Error(`${label}: ${checked.error}`);
  }
  return checked.url;
}

export function buildLessonBlocksFromCsvRecord(rec = {}) {
  const blocks = [];

  // 1. Optional JSON array in `content`
  if (rec.content !== undefined && String(rec.content || "").trim() !== "") {
    const jsonBlocks = parseJsonContentBlocks(rec.content);
    for (const blk of jsonBlocks) {
      if (blk && typeof blk === "object") {
        const type = String(blk.type || "").trim().toLowerCase();
        if (type !== "text" && blk.url) {
          validateOptionalUrl(blk.url, `${type.toUpperCase()} block URL`);
        }
        blocks.push(blk);
      }
    }
  }

  // 2. Explicit single-block columns (`blockType`, `blockUrl`, `blockText`, etc.)
  const rawBlockType = String(rec.blockType || "").trim().toLowerCase();
  const hasExplicitBlockData = Boolean(
    rawBlockType ||
      String(rec.blockUrl || "").trim() ||
      String(rec.blockText || "").trim() ||
      String(rec.blockTitle || "").trim()
  );

  if (hasExplicitBlockData) {
    const inferredType = rawBlockType || (String(rec.blockUrl || "").trim() ? "video" : "text");
    if (!CONTENT_BLOCK_TYPES.includes(inferredType)) {
      throw new Error(
        `Unsupported blockType "${inferredType}". Expected one of: ${CONTENT_BLOCK_TYPES.join(", ")}.`
      );
    }
    const blockUrl =
      inferredType === "text"
        ? ""
        : validateOptionalUrl(rec.blockUrl, `${inferredType.toUpperCase()} blockUrl`);

    blocks.push({
      id: generateBlockId(),
      type: inferredType,
      title: String(rec.blockTitle || "").trim(),
      description: String(rec.blockDescription || "").trim(),
      url: blockUrl,
      text: String(rec.blockText || "").trim(),
      alt: inferredType === "image" ? String(rec.blockAlt || rec.alt || "").trim() : "",
      durationSeconds:
        inferredType === "video"
          ? Math.max(0, parseCsvInteger(rec.blockDurationSeconds, 0))
          : 0,
      order: parseCsvInteger(rec.blockOrder, blocks.length + 1),
      isDownloadable: parseCsvBoolean(rec.blockIsDownloadable, inferredType === "pdf"),
    });
  }

  // 3. Flat convenience columns so one row can carry video + pdf + text + image together
  const videoUrl = validateOptionalUrl(rec.videoUrl, "videoUrl");
  if (videoUrl) {
    blocks.push({
      id: generateBlockId(),
      type: "video",
      title: String(rec.videoTitle || "Lesson Video").trim(),
      description: String(rec.videoDescription || "").trim(),
      url: videoUrl,
      text: "",
      alt: "",
      durationSeconds: Math.max(
        0,
        parseCsvInteger(rec.videoDurationSeconds ?? rec.blockDurationSeconds, 0)
      ),
      order: blocks.length + 1,
      isDownloadable: parseCsvBoolean(rec.videoDownloadable ?? rec.isDownloadable, false),
    });
  }

  const pdfUrl = validateOptionalUrl(rec.pdfUrl, "pdfUrl");
  if (pdfUrl) {
    blocks.push({
      id: generateBlockId(),
      type: "pdf",
      title: String(rec.pdfTitle || "Lesson PDF").trim(),
      description: String(rec.pdfDescription || "").trim(),
      url: pdfUrl,
      text: "",
      alt: "",
      durationSeconds: 0,
      order: blocks.length + 1,
      isDownloadable: parseCsvBoolean(rec.pdfDownloadable ?? rec.isDownloadable, true),
    });
  }

  const imageUrl = validateOptionalUrl(rec.imageUrl, "imageUrl");
  if (imageUrl) {
    blocks.push({
      id: generateBlockId(),
      type: "image",
      title: String(rec.imageTitle || "Lesson Image").trim(),
      description: String(rec.imageDescription || "").trim(),
      url: imageUrl,
      text: "",
      alt: String(rec.imageAlt || rec.alt || rec.imageTitle || "").trim(),
      durationSeconds: 0,
      order: blocks.length + 1,
      isDownloadable: false,
    });
  }

  const textContent = sanitizeRichText(rec.textContent || "");
  if (textContent) {
    blocks.push({
      id: generateBlockId(),
      type: "text",
      title: String(rec.textTitle || "Lesson Notes").trim(),
      description: "",
      url: "",
      text: textContent,
      alt: "",
      durationSeconds: 0,
      order: blocks.length + 1,
      isDownloadable: false,
    });
  }

  if (blocks.length === 0) return [];
  return normalizeContentBlocks(blocks);
}

function resolveCourseLevelStrict(raw, fallback = "Beginner") {
  const s = String(raw || "").trim();
  if (!s) return normalizeCourseLevel(fallback, "Beginner");
  const lower = s.toLowerCase();
  if (lower === "beginner") return "Beginner";
  if (lower === "intermediate") return "Intermediate";
  if (lower === "advanced") return "Advanced";
  if (COURSE_LEVELS.includes(s)) return s;
  return null;
}

export function normalizeCourseCsvRecord(rec = {}, options = {}) {
  const hasTargetCourse = Boolean(options.hasTargetCourse);
  const defaultLevel = normalizeCourseLevel(options.defaultLevel || "Beginner", "Beginner");
  const defaultCategory = String(options.defaultCategory || "General").trim() || "General";
  const defaultIsPublished =
    typeof options.defaultIsPublished === "boolean" ? options.defaultIsPublished : false;
  const forcePublishAll = Boolean(options.forcePublishAll);
  const defaultIsPremium =
    typeof options.defaultIsPremium === "boolean" ? options.defaultIsPremium : false;

  const explicitCourseId = String(rec.courseId || "").trim();
  const explicitModuleId = String(rec.moduleId || "").trim();
  const explicitLessonId = String(rec.lessonId || "").trim();
  const explicitCourseTitle = String(rec.courseTitle || "").trim();
  const explicitLessonTitle = String(rec.lessonTitle || "").trim();
  const explicitModuleTitle = String(rec.moduleTitle || "").trim();
  const genericTitle = String(rec.title || "").trim();

  let courseTitle = explicitCourseTitle;
  let lessonTitle = explicitLessonTitle;

  if (!hasTargetCourse) {
    if (!courseTitle) {
      if (genericTitle) {
        courseTitle = genericTitle;
      }
    } else if (!lessonTitle && genericTitle && genericTitle !== courseTitle) {
      lessonTitle = genericTitle;
    }
  } else if (!lessonTitle && genericTitle && genericTitle !== courseTitle) {
    lessonTitle = genericTitle;
  }

  courseTitle = courseTitle.slice(0, 160);
  lessonTitle = lessonTitle.slice(0, 160);
  const moduleTitle = explicitModuleTitle.slice(0, 160);

  const courseSlugSource = String(rec.courseSlug || rec.slug || courseTitle || "").trim();
  const courseSlug = courseSlugSource ? slugifyCourseText(courseSlugSource) : "";

  const level = resolveCourseLevelStrict(rec.level, defaultLevel);
  const category = String(rec.category || defaultCategory).trim().slice(0, 80) || defaultCategory;

  const durationRaw =
    rec.durationDays !== undefined && String(rec.durationDays).trim() !== ""
      ? Number(rec.durationDays)
      : 30;
  const durationDays = Number.isFinite(durationRaw)
    ? Math.min(365, Math.max(1, Math.round(durationRaw)))
    : 30;

  const hasExplicitCourseColumns = Boolean(explicitCourseTitle || explicitCourseId);
  const rawCourseIsPremium =
    rec.courseIsPremium ?? (!hasTargetCourse || hasExplicitCourseColumns ? rec.isPremium : undefined);
  const rawPrice = Number(rec.price ?? 0);
  const courseIsPremium = parseCsvBoolean(
    rawCourseIsPremium,
    Number.isFinite(rawPrice) && rawPrice > 0 ? true : defaultIsPremium
  );
  const price = courseIsPremium ? Math.max(0, Number.isFinite(rawPrice) ? Math.round(rawPrice) : 0) : 0;

  const courseIsPublished = forcePublishAll
    ? true
    : parseCsvBoolean(rec.courseIsPublished ?? rec.isPublished, defaultIsPublished);

  const thumbnailUrl = validateOptionalUrl(rec.thumbnailUrl, "thumbnailUrl");

  const useSharedSubtitleForCourse = Boolean(
    rec.courseSubtitle === undefined && (!lessonTitle || hasExplicitCourseColumns)
  );
  const useSharedDescForCourse = Boolean(
    rec.courseDescription === undefined && (!lessonTitle || hasExplicitCourseColumns)
  );

  const courseSubtitle = String(
    rec.courseSubtitle ?? (useSharedSubtitleForCourse ? rec.subtitle : "") ?? ""
  )
    .trim()
    .slice(0, 240);
  const courseDescription = String(
    rec.courseDescription ?? (useSharedDescForCourse ? rec.description : "") ?? ""
  )
    .trim()
    .slice(0, 4000);

  const hasLessonOrBlock = Boolean(
    lessonTitle ||
      explicitLessonId ||
      String(rec.blockType || "").trim() ||
      String(rec.blockUrl || "").trim() ||
      String(rec.blockText || "").trim() ||
      String(rec.videoUrl || "").trim() ||
      String(rec.pdfUrl || "").trim() ||
      String(rec.imageUrl || "").trim() ||
      String(rec.textContent || "").trim() ||
      String(rec.content || "").trim()
  );

  const contentBlocks = hasLessonOrBlock ? buildLessonBlocksFromCsvRecord(rec) : [];

  const resolvedModuleTitle =
    moduleTitle || (hasLessonOrBlock ? "Module 1: Course Lessons" : "");
  const moduleOrder =
    rec.moduleOrder !== undefined && String(rec.moduleOrder).trim() !== ""
      ? Math.max(1, parseCsvInteger(rec.moduleOrder, 1))
      : 1;
  const moduleDescription = String(rec.moduleDescription || "").trim().slice(0, 1500);
  const moduleIsPublished = forcePublishAll
    ? true
    : parseCsvBoolean(rec.moduleIsPublished ?? rec.isPublished, courseIsPublished);

  const resolvedLessonTitle =
    lessonTitle || (hasLessonOrBlock ? "Lesson 1" : "");
  const lessonOrder =
    rec.lessonOrder !== undefined && String(rec.lessonOrder).trim() !== ""
      ? Math.max(1, parseCsvInteger(rec.lessonOrder, 1))
      : rec.order !== undefined && String(rec.order).trim() !== ""
        ? Math.max(1, parseCsvInteger(rec.order, 1))
        : null;
  const lessonSubtitle = String(
    rec.lessonSubtitle ?? (lessonTitle && !hasExplicitCourseColumns ? rec.subtitle : "") ?? ""
  )
    .trim()
    .slice(0, 240);
  const lessonDescription = String(
    rec.lessonDescription ?? (lessonTitle && !hasExplicitCourseColumns ? rec.description : "") ?? ""
  )
    .trim()
    .slice(0, 3000);
  const estimatedDurationMinutes = Math.min(
    600,
    Math.max(1, parseCsvInteger(rec.estimatedDurationMinutes, 10) || 10)
  );

  let lessonIsPremium = false;
  if (rec.lessonIsPremium !== undefined && String(rec.lessonIsPremium).trim() !== "") {
    lessonIsPremium = parseCsvBoolean(rec.lessonIsPremium, false);
  } else if (rec.isFreePreview !== undefined && String(rec.isFreePreview).trim() !== "") {
    lessonIsPremium = !parseCsvBoolean(rec.isFreePreview, true);
  } else if (hasTargetCourse && !hasExplicitCourseColumns && rec.isPremium !== undefined && String(rec.isPremium).trim() !== "") {
    lessonIsPremium = parseCsvBoolean(rec.isPremium, false);
  }

  const lessonIsPublished = forcePublishAll
    ? true
    : parseCsvBoolean(rec.lessonIsPublished ?? rec.isPublished, courseIsPublished);

  const provided = {
    courseId: Boolean(explicitCourseId),
    courseTitle: Boolean(courseTitle),
    courseSlug: Boolean(String(rec.courseSlug || rec.slug || "").trim()),
    courseSubtitle:
      rec.courseSubtitle !== undefined ||
      (useSharedSubtitleForCourse && rec.subtitle !== undefined),
    courseDescription:
      rec.courseDescription !== undefined ||
      (useSharedDescForCourse && rec.description !== undefined),
    thumbnailUrl: Boolean(thumbnailUrl),
    level: Boolean(String(rec.level || "").trim()),
    category: Boolean(String(rec.category || "").trim()),
    durationDays: rec.durationDays !== undefined && String(rec.durationDays).trim() !== "",
    courseIsPremium:
      (rec.courseIsPremium !== undefined && String(rec.courseIsPremium).trim() !== "") ||
      ((!hasTargetCourse || hasExplicitCourseColumns) &&
        rec.isPremium !== undefined &&
        String(rec.isPremium).trim() !== "") ||
      (rec.price !== undefined && String(rec.price).trim() !== ""),
    price: rec.price !== undefined && String(rec.price).trim() !== "",
    courseIsPublished:
      forcePublishAll ||
      (rec.courseIsPublished !== undefined && String(rec.courseIsPublished).trim() !== "") ||
      (rec.isPublished !== undefined && String(rec.isPublished).trim() !== ""),
    moduleId: Boolean(explicitModuleId),
    moduleTitle: Boolean(moduleTitle),
    moduleDescription: rec.moduleDescription !== undefined,
    moduleOrder: rec.moduleOrder !== undefined && String(rec.moduleOrder).trim() !== "",
    moduleIsPublished:
      forcePublishAll ||
      (rec.moduleIsPublished !== undefined && String(rec.moduleIsPublished).trim() !== "") ||
      (rec.isPublished !== undefined && String(rec.isPublished).trim() !== ""),
    lessonId: Boolean(explicitLessonId),
    lessonSubtitle:
      rec.lessonSubtitle !== undefined ||
      (Boolean(lessonTitle) && !hasExplicitCourseColumns && rec.subtitle !== undefined),
    lessonDescription:
      rec.lessonDescription !== undefined ||
      (Boolean(lessonTitle) && !hasExplicitCourseColumns && rec.description !== undefined),
    lessonOrder: lessonOrder !== null,
    estimatedDurationMinutes:
      rec.estimatedDurationMinutes !== undefined &&
      String(rec.estimatedDurationMinutes).trim() !== "",
    lessonIsPremium:
      (rec.lessonIsPremium !== undefined && String(rec.lessonIsPremium).trim() !== "") ||
      (rec.isFreePreview !== undefined && String(rec.isFreePreview).trim() !== "") ||
      (hasTargetCourse &&
        !hasExplicitCourseColumns &&
        rec.isPremium !== undefined &&
        String(rec.isPremium).trim() !== ""),
    lessonIsPublished:
      forcePublishAll ||
      (rec.lessonIsPublished !== undefined && String(rec.lessonIsPublished).trim() !== "") ||
      (rec.isPublished !== undefined && String(rec.isPublished).trim() !== ""),
    hasContentBlocks: contentBlocks.length > 0,
  };

  return {
    rowNumber: rec._rowNumber || 0,
    courseId: explicitCourseId,
    moduleId: explicitModuleId,
    lessonId: explicitLessonId,
    provided,
    course: {
      id: explicitCourseId,
      title: courseTitle,
      slug: courseSlug,
      subtitle: courseSubtitle,
      description: courseDescription,
      thumbnailUrl,
      level,
      category,
      durationDays,
      isPremium: courseIsPremium,
      price,
      isPublished: courseIsPublished,
    },
    hasModule: Boolean(resolvedModuleTitle),
    module: {
      id: explicitModuleId,
      title: resolvedModuleTitle,
      description: moduleDescription,
      order: moduleOrder,
      isPublished: moduleIsPublished,
    },
    hasLesson: hasLessonOrBlock,
    lesson: {
      id: explicitLessonId,
      title: resolvedLessonTitle,
      subtitle: lessonSubtitle,
      description: lessonDescription,
      order: lessonOrder,
      estimatedDurationMinutes,
      isPremium: lessonIsPremium,
      isPublished: lessonIsPublished,
      content: contentBlocks,
    },
  };
}

function escapeCsvCell(value) {
  const str = value === null || value === undefined ? "" : String(value);
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

const COURSE_EXPORT_HEADERS = [
  "courseId",
  "courseTitle",
  "courseSlug",
  "subtitle",
  "courseDescription",
  "level",
  "category",
  "durationDays",
  "isPremium",
  "price",
  "isPublished",
  "thumbnailUrl",
  "moduleId",
  "moduleOrder",
  "moduleTitle",
  "moduleDescription",
  "moduleIsPublished",
  "lessonId",
  "lessonOrder",
  "lessonTitle",
  "lessonSubtitle",
  "lessonDescription",
  "estimatedDurationMinutes",
  "lessonIsPremium",
  "lessonIsPublished",
  "videoUrl",
  "videoTitle",
  "pdfUrl",
  "pdfTitle",
  "imageUrl",
  "imageAlt",
  "textContent",
  "blockType",
  "blockTitle",
  "blockUrl",
  "blockText",
];

export function serializeCourseToCsv({ course, modules = [], lessons = [] } = {}) {
  if (!course) return "";
  const courseId = String(course.id || course._id || "");
  const sortedModules = [...modules].sort(
    (a, b) => Number(a.order || 0) - Number(b.order || 0)
  );
  const lessonsByModule = new Map();
  for (const lesson of lessons) {
    const mid = String(lesson.moduleId || "");
    if (!lessonsByModule.has(mid)) lessonsByModule.set(mid, []);
    lessonsByModule.get(mid).push(lesson);
  }
  for (const list of lessonsByModule.values()) {
    list.sort((a, b) => Number(a.order || 0) - Number(b.order || 0));
  }

  const baseCourseFields = {
    courseId,
    courseTitle: course.title || "",
    courseSlug: course.slug || "",
    subtitle: course.subtitle || "",
    courseDescription: course.description || "",
    level: course.level || "Beginner",
    category: course.category || "General",
    durationDays: Number(course.durationDays || 60),
    isPremium: Boolean(course.isPremium),
    price: Number(course.price || 0),
    isPublished: Boolean(course.isPublished),
    thumbnailUrl: course.thumbnailUrl || "",
  };

  const rows = [];
  const pushRow = (rowObj) => {
    rows.push(COURSE_EXPORT_HEADERS.map((key) => escapeCsvCell(rowObj[key] ?? "")).join(","));
  };

  if (sortedModules.length === 0) {
    pushRow(baseCourseFields);
  } else {
    for (const mod of sortedModules) {
      const modId = String(mod.id || mod._id || "");
      const modFields = {
        ...baseCourseFields,
        moduleId: modId,
        moduleOrder: Number(mod.order || 1),
        moduleTitle: mod.title || "",
        moduleDescription: mod.description || "",
        moduleIsPublished: Boolean(mod.isPublished),
      };
      const modLessons = lessonsByModule.get(modId) || [];
      if (modLessons.length === 0) {
        pushRow(modFields);
        continue;
      }

      for (const lesson of modLessons) {
        const blocks = Array.isArray(lesson.content)
          ? [...lesson.content].sort((a, b) => Number(a.order || 0) - Number(b.order || 0))
          : [];
        const baseLessonFields = {
          ...modFields,
          lessonId: String(lesson.id || lesson._id || ""),
          lessonOrder: Number(lesson.order || 1),
          lessonTitle: lesson.title || "",
          lessonSubtitle: lesson.subtitle || "",
          lessonDescription: lesson.description || "",
          estimatedDurationMinutes: Number(lesson.estimatedDurationMinutes || 15),
          lessonIsPremium: Boolean(lesson.isPremium),
          lessonIsPublished: Boolean(lesson.isPublished),
        };

        const primaryRow = { ...baseLessonFields };
        const overflowBlocks = [];
        for (const blk of blocks) {
          if (!blk || typeof blk !== "object") continue;
          if (blk.type === "video" && !primaryRow.videoUrl) {
            primaryRow.videoUrl = blk.url || "";
            primaryRow.videoTitle = blk.title || "";
          } else if (blk.type === "pdf" && !primaryRow.pdfUrl) {
            primaryRow.pdfUrl = blk.url || "";
            primaryRow.pdfTitle = blk.title || "";
          } else if (blk.type === "image" && !primaryRow.imageUrl) {
            primaryRow.imageUrl = blk.url || "";
            primaryRow.imageAlt = blk.alt || blk.title || "";
          } else if (blk.type === "text" && !primaryRow.textContent) {
            primaryRow.textContent = blk.text || "";
          } else {
            overflowBlocks.push(blk);
          }
        }
        pushRow(primaryRow);

        for (const extra of overflowBlocks) {
          pushRow({
            ...baseLessonFields,
            blockType: extra.type || "text",
            blockTitle: extra.title || "",
            blockUrl: extra.type === "text" ? "" : extra.url || "",
            blockText: extra.type === "text" ? extra.text || "" : "",
          });
        }
      }
    }
  }

  return [COURSE_EXPORT_HEADERS.join(","), ...rows].join("\n");
}

/* ============================================================================
 * DAILY SYLLABUS CSV HELPERS (CourseLesson.js model)
 * ========================================================================== */

const DAILY_LESSON_CSV_HEADER_ALIASES = {
  daynumber: "dayNumber",
  day: "dayNumber",
  orderinday: "orderInDay",
  order: "orderInDay",
  title: "title",
  lessontitle: "title",
  summary: "summary",
  subtitle: "summary",
  description: "summary",
  textcontent: "textContent",
  content: "textContent",
  text: "textContent",
  notes: "textContent",
  estimatedminutes: "estimatedMinutes",
  minutes: "estimatedMinutes",
  durationminutes: "estimatedMinutes",
  isfreepreview: "isFreePreview",
  freepreview: "isFreePreview",
  free: "isFreePreview",
  ispublished: "isPublished",
  published: "isPublished",
  status: "isPublished",
  grammartitle: "grammarTitle",
  grammar: "grammarTitle",
  grammarformula: "grammarFormula",
  formula: "grammarFormula",
  grammarexplanation: "grammarExplanation",
  grammarexamples: "grammarExamples",
  vocabularyitems: "vocabularyItems",
  vocabulary: "vocabularyItems",
  vocab: "vocabularyItems",
  quizquestions: "quizQuestions",
  questions: "quizQuestions",
  quiz: "quizQuestions",
  attachments: "attachments",
  pdfurl: "pdfUrl",
  pdftitle: "pdfTitle",
  videourl: "videoUrl",
  videotitle: "videoTitle",
  imageurl: "imageUrl",
  imagetitle: "imageTitle",
  audiourl: "audioUrl",
  audiotitle: "audioTitle",
  linkurl: "linkUrl",
  linktitle: "linkTitle",
};

function canonicalDailyLessonCsvHeader(rawHeader = "") {
  const trimmed = String(rawHeader || "").replace(/^\uFEFF/, "").trim();
  const key = canonicalCsvHeaderKey(trimmed);
  return DAILY_LESSON_CSV_HEADER_ALIASES[key] || trimmed;
}

export function parseDailyLessonCsv(csvText) {
  return parseCsvWithAliases(csvText, canonicalDailyLessonCsvHeader);
}

function parseGrammarExamplesField(raw) {
  if (Array.isArray(raw)) return raw;
  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
  }
  return text
    .split(/\s*;;\s*/)
    .map((chunk) => {
      const idx = chunk.indexOf("|");
      if (idx <= 0) return { en: chunk.trim(), bn: "" };
      return { en: chunk.slice(0, idx).trim(), bn: chunk.slice(idx + 1).trim() };
    })
    .filter((ex) => ex.en);
}

function parseDailyVocabularyField(raw) {
  if (Array.isArray(raw)) return raw;
  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
  }
  // Format: "word:meaningBn|partOfSpeech|pronunciation|exampleEn|exampleBn ;; ..."
  return text
    .split(/\s*;;\s*/)
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const colonIdx = entry.indexOf(":");
      if (colonIdx <= 0) return null;
      const word = entry.slice(0, colonIdx).trim();
      const rest = entry.slice(colonIdx + 1).split("|").map((s) => s.trim());
      if (!word || !rest[0]) return null;
      return {
        word,
        meaningBn: rest[0],
        partOfSpeech: rest[1] || "noun",
        pronunciation: rest[2] || "",
        exampleEn: rest[3] || "",
        exampleBn: rest[4] || "",
      };
    })
    .filter(Boolean);
}

function parseDailyQuizField(raw) {
  if (Array.isArray(raw)) return raw;
  const text = String(raw || "").trim();
  if (!text) return [];
  if (text.startsWith("[")) {
    try {
      const parsed = JSON.parse(text);
      if (Array.isArray(parsed)) return parsed;
    } catch {
      // fall through
    }
  }
  // Format: "mcq|Prompt|Opt1;Opt2;Opt3|Correct|ExplanationBn ;; ..."
  return text
    .split(/\s*;;\s*/)
    .map((chunk) => chunk.split("|").map((p) => p.trim()))
    .filter((parts) => parts.length >= 4 && parts[1] && parts[3])
    .map((parts) => {
      const rawType = parts[0].toLowerCase();
      const type = ["mcq", "true_false", "short_answer"].includes(rawType) ? rawType : "mcq";
      return {
        type,
        prompt: parts[1],
        options:
          type === "true_false"
            ? ["True", "False"]
            : (parts[2] || "").split(";").map((o) => o.trim()).filter(Boolean),
        correctAnswer: parts[3],
        explanationBn: parts[4] || "",
      };
    });
}

function parseDailyAttachmentsField(rec = {}) {
  const attachments = [];
  const raw = String(rec.attachments || "").trim();
  if (raw) {
    if (raw.startsWith("[")) {
      try {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) attachments.push(...parsed);
      } catch {
        // ignore and fall back
      }
    }
    if (attachments.length === 0) {
      for (const chunk of raw.split(/\s*;;\s*/).filter(Boolean)) {
        const parts = chunk.split("|").map((p) => p.trim());
        if (parts.length >= 2 && parts[1]) {
          attachments.push({ type: parts[0] || "link", url: parts[1], title: parts[2] || "" });
        }
      }
    }
  }

  for (const [kind, urlField, titleField, defaultTitle] of [
    ["pdf", "pdfUrl", "pdfTitle", "Lesson PDF"],
    ["video", "videoUrl", "videoTitle", "Lesson Video"],
    ["image", "imageUrl", "imageTitle", "Lesson Image"],
    ["audio", "audioUrl", "audioTitle", "Lesson Audio"],
    ["link", "linkUrl", "linkTitle", "Reference Link"],
  ]) {
    const url = String(rec[urlField] || "").trim();
    if (url) {
      attachments.push({
        type: kind,
        url,
        title: String(rec[titleField] || defaultTitle).trim(),
      });
    }
  }
  return attachments;
}

export function normalizeDailyLessonCsvRecord(rec = {}, options = {}) {
  const maxDays = Math.max(1, Math.min(365, Number(options.maxDays || 60)));
  const defaultIsPublished =
    typeof options.defaultIsPublished === "boolean" ? options.defaultIsPublished : false;

  const payload = {
    dayNumber: rec.dayNumber !== undefined && String(rec.dayNumber).trim() !== ""
      ? Number(rec.dayNumber)
      : NaN,
    orderInDay: parseCsvInteger(rec.orderInDay, 1) || 1,
    title: String(rec.title || "").trim(),
    summary: String(rec.summary || "").trim(),
    textContent: String(rec.textContent || ""),
    estimatedMinutes: parseCsvInteger(rec.estimatedMinutes, 15) || 15,
    isFreePreview: parseCsvBoolean(rec.isFreePreview, false),
    isPublished: parseCsvBoolean(rec.isPublished, defaultIsPublished),
    grammarTopic: {
      title: String(rec.grammarTitle || "").trim(),
      formula: String(rec.grammarFormula || "").trim(),
      explanation: String(rec.grammarExplanation || "").trim(),
      examples: parseGrammarExamplesField(rec.grammarExamples),
    },
    vocabularyItems: parseDailyVocabularyField(rec.vocabularyItems),
    quizQuestions: parseDailyQuizField(rec.quizQuestions),
    attachments: parseDailyAttachmentsField(rec),
  };

  return normalizeLessonPayload(payload, { partial: false, maxDays });
}
