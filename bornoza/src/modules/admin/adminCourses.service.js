import crypto from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import {
  normalizeCoursePayload,
  normalizeLessonPayload,
  slugifyCourseTitle,
} from "../../lib/courseUtils.js";
import {
  COURSE_CSV_MAX_BYTES,
  COURSE_CSV_MAX_ROWS,
  normalizeDailyLessonCsvRecord,
  parseDailyLessonCsv,
} from "../../lib/courseCsvUtils.js";
import Course from "../../models/Course.js";
import CourseLesson from "../../models/CourseLesson.js";

function escapeRegex(value) {
  return String(value || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function assertObjectId(id, label = "ID") {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
}

function mapCourseSummary(course, stats = {}) {
  return {
    id: String(course._id),
    title: course.title,
    slug: course.slug,
    subtitle: course.subtitle || "",
    description: course.description || "",
    level: course.level || "beginner",
    durationDays: Number(course.durationDays || 60),
    coverImageUrl: course.thumbnailUrl || course.coverImageUrl || null,
    isPremium: Boolean(course.isPremium),
    isPublished: Boolean(course.isPublished),
    sortOrder: Number(course.sortOrder || 0),
    lessonCount: Number(stats.lessonCount || 0),
    publishedLessonCount: Number(stats.publishedLessonCount || 0),
    daysCovered: Number(stats.daysCovered || 0),
    attachmentCount: Number(stats.attachmentCount || 0),
    quizQuestionCount: Number(stats.quizQuestionCount || 0),
    updatedAt: course.updatedAt ? new Date(course.updatedAt).toISOString() : "",
  };
}

function mapLessonSummary(l) {
  const attachments = Array.isArray(l.attachments) ? l.attachments : [];
  return {
    id: String(l._id),
    courseId: String(l.courseId),
    dayNumber: Number(l.dayNumber || 1),
    orderInDay: Number(l.orderInDay || 1),
    title: l.title,
    summary: l.summary || "",
    estimatedMinutes: Number(l.estimatedMinutes || 15),
    isFreePreview: Boolean(l.isFreePreview),
    isPublished: Boolean(l.isPublished),
    hasTextContent: Boolean(l.textContent && l.textContent.trim().length > 0),
    hasGrammar: Boolean(l.grammarTopic?.title || l.grammarTopic?.explanation),
    grammarTitle: l.grammarTopic?.title || "",
    vocabCount: Array.isArray(l.vocabularyItems) ? l.vocabularyItems.length : 0,
    quizCount: Array.isArray(l.quizQuestions) ? l.quizQuestions.length : 0,
    pdfCount: attachments.filter((a) => a.type === "pdf").length,
    videoCount: attachments.filter((a) => a.type === "video").length,
    imageCount: attachments.filter((a) => a.type === "image").length,
    audioCount: attachments.filter((a) => a.type === "audio").length,
    linkCount: attachments.filter((a) => a.type === "link").length,
    attachmentsCount: attachments.length,
    updatedAt: l.updatedAt ? new Date(l.updatedAt).toISOString() : "",
  };
}

function mapLessonDetail(l) {
  const grammar = l.grammarTopic || {};
  return {
    ...mapLessonSummary(l),
    textContent: l.textContent || "",
    grammarTopic: {
      title: grammar.title || "",
      formula: grammar.formula || "",
      explanation: grammar.explanation || "",
      examples: Array.isArray(grammar.examples)
        ? grammar.examples.map((ex) => ({
            en: ex.en || "",
            bn: ex.bn || "",
          }))
        : [],
    },
    vocabularyItems: Array.isArray(l.vocabularyItems)
      ? l.vocabularyItems.map((v) => ({
          word: v.word || "",
          meaningBn: v.meaningBn || "",
          pronunciation: v.pronunciation || "",
          partOfSpeech: v.partOfSpeech || "noun",
          exampleEn: v.exampleEn || "",
          exampleBn: v.exampleBn || "",
        }))
      : [],
    quizQuestions: Array.isArray(l.quizQuestions)
      ? l.quizQuestions.map((q) => ({
          questionId: q.questionId || "",
          type: q.type || "mcq",
          prompt: q.prompt || "",
          options: Array.isArray(q.options) ? q.options : [],
          correctAnswer: q.correctAnswer || "",
          explanationBn: q.explanationBn || "",
        }))
      : [],
    attachments: Array.isArray(l.attachments)
      ? l.attachments.map((a) => ({
          attachmentId: a.attachmentId || "",
          type: a.type || "link",
          title: a.title || "",
          url: a.url || "",
          publicId: a.publicId || null,
          mimeType: a.mimeType || "",
          sizeBytes: Number(a.sizeBytes || 0),
        }))
      : [],
  };
}

export async function adminListCourses({ search = "" } = {}) {
  const query = {};
  const trimmed = String(search || "").trim();
  if (trimmed) {
    const rx = new RegExp(escapeRegex(trimmed), "i");
    query.$or = [{ title: rx }, { subtitle: rx }, { level: rx }];
  }

  const courses = await Course.find(query)
    .sort({ sortOrder: 1, createdAt: -1 })
    .lean();

  const courseIds = courses.map((c) => c._id);
  const statsRows = courseIds.length
    ? await CourseLesson.aggregate([
        { $match: { courseId: { $in: courseIds } } },
        {
          $group: {
            _id: "$courseId",
            lessonCount: { $sum: 1 },
            publishedLessonCount: { $sum: { $cond: ["$isPublished", 1, 0] } },
            daysSet: { $addToSet: "$dayNumber" },
            attachmentCount: { $sum: { $size: { $ifNull: ["$attachments", []] } } },
            quizQuestionCount: { $sum: { $size: { $ifNull: ["$quizQuestions", []] } } },
          },
        },
      ])
    : [];

  const statsMap = new Map(
    statsRows.map((r) => [
      String(r._id),
      {
        lessonCount: r.lessonCount,
        publishedLessonCount: r.publishedLessonCount,
        daysCovered: Array.isArray(r.daysSet) ? r.daysSet.length : 0,
        attachmentCount: r.attachmentCount,
        quizQuestionCount: r.quizQuestionCount,
      },
    ])
  );

  return {
    items: courses.map((c) => mapCourseSummary(c, statsMap.get(String(c._id)) || {})),
  };
}

export async function adminCreateCourse({ body, adminUid }) {
  const { errors, data } = normalizeCoursePayload(body, { partial: false });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }

  let slug = slugifyCourseTitle(data.title);
  const existing = await Course.findOne({ slug }).select("_id").lean();
  if (existing) {
    slug = `${slug}-${crypto.randomBytes(2).toString("hex")}`;
  }

  const created = await Course.create({
    ...data,
    slug,
    createdByUid: adminUid || null,
  });

  return { course: mapCourseSummary(created) };
}

export async function adminGetCourseDetail({ courseId }) {
  assertObjectId(courseId, "courseId");
  const [course, lessons] = await Promise.all([
    Course.findById(courseId).lean(),
    CourseLesson.find({ courseId })
      .sort({ dayNumber: 1, orderInDay: 1, createdAt: 1 })
      .lean(),
  ]);

  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const daysSet = new Set(lessons.map((l) => l.dayNumber));
  const publishedCount = lessons.filter((l) => l.isPublished).length;
  const attachmentCount = lessons.reduce((acc, l) => acc + (l.attachments?.length || 0), 0);
  const quizQuestionCount = lessons.reduce((acc, l) => acc + (l.quizQuestions?.length || 0), 0);

  return {
    course: mapCourseSummary(course, {
      lessonCount: lessons.length,
      publishedLessonCount: publishedCount,
      daysCovered: daysSet.size,
      attachmentCount,
      quizQuestionCount,
    }),
    lessons: lessons.map(mapLessonSummary),
  };
}

export async function adminUpdateCourse({ courseId, body }) {
  assertObjectId(courseId, "courseId");
  const { errors, data } = normalizeCoursePayload(body, { partial: true });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }
  if (!Object.keys(data).length) {
    throw new AppError(400, "EMPTY_UPDATE", "No valid course fields provided.");
  }

  const updated = await Course.findByIdAndUpdate(
    courseId,
    { $set: data },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  return adminGetCourseDetail({ courseId });
}

export async function adminDeleteCourse({ courseId }) {
  assertObjectId(courseId, "courseId");
  const deleted = await Course.findByIdAndDelete(courseId).lean();
  if (!deleted) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }
  await CourseLesson.deleteMany({ courseId });
  return { deletedId: String(courseId) };
}

export async function adminSeedCourseSyllabus({ courseId, adminUid }) {
  assertObjectId(courseId, "courseId");
  const course = await Course.findById(courseId).select("durationDays title").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const totalDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const existingDays = await CourseLesson.distinct("dayNumber", { courseId });
  const existingSet = new Set(existingDays.map(Number));

  const docsToInsert = [];
  for (let day = 1; day <= totalDays; day += 1) {
    if (!existingSet.has(day)) {
      docsToInsert.push({
        courseId,
        dayNumber: day,
        orderInDay: 1,
        title: `Day ${day}: English Practice & Speaking`,
        summary: `Structured lesson outline for Day ${day} of the ${totalDays}-day syllabus.`,
        estimatedMinutes: 20,
        isPublished: false,
        isFreePreview: day === 1,
        createdByUid: adminUid || null,
      });
    }
  }

  if (docsToInsert.length > 0) {
    await CourseLesson.insertMany(docsToInsert);
  }

  const detail = await adminGetCourseDetail({ courseId });
  return {
    ...detail,
    createdCount: docsToInsert.length,
  };
}

export async function adminCreateLesson({ courseId, body, adminUid }) {
  assertObjectId(courseId, "courseId");
  const course = await Course.findById(courseId).select("durationDays").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const maxDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const { errors, data } = normalizeLessonPayload(body, { partial: false, maxDays });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }

  const created = await CourseLesson.create({
    ...data,
    courseId,
    createdByUid: adminUid || null,
  });

  return { lesson: mapLessonDetail(created) };
}

export async function adminGetLessonDetail({ courseId, lessonId }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const lesson = await CourseLesson.findOne({ _id: lessonId, courseId }).lean();
  if (!lesson) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { lesson: mapLessonDetail(lesson) };
}

export async function adminUpdateLesson({ courseId, lessonId, body }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const course = await Course.findById(courseId).select("durationDays").lean();
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const maxDays = Math.max(1, Math.min(365, Number(course.durationDays || 60)));
  const { errors, data } = normalizeLessonPayload(body, { partial: true, maxDays });
  if (errors.length) {
    throw new AppError(400, "VALIDATION_ERROR", errors[0]);
  }
  if (!Object.keys(data).length) {
    throw new AppError(400, "EMPTY_UPDATE", "No valid lesson fields provided.");
  }

  const updated = await CourseLesson.findOneAndUpdate(
    { _id: lessonId, courseId },
    { $set: data },
    { new: true, runValidators: true }
  ).lean();

  if (!updated) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { lesson: mapLessonDetail(updated) };
}

export async function adminDeleteLesson({ courseId, lessonId }) {
  assertObjectId(courseId, "courseId");
  assertObjectId(lessonId, "lessonId");

  const deleted = await CourseLesson.findOneAndDelete({ _id: lessonId, courseId }).lean();
  if (!deleted) {
    throw new AppError(404, "LESSON_NOT_FOUND", "Lesson not found.");
  }
  return { deletedId: String(lessonId) };
}

export async function adminImportDailyLessonsCsv({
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
