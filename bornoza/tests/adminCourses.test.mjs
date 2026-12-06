import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  normalizeCoursePayload,
  normalizeLessonPayload,
  slugifyCourseTitle,
  validateExternalMediaUrl,
  validateUploadFile,
} from "../src/lib/courseUtils.js";
import {
  normalizeDailyLessonCsvRecord,
  parseDailyLessonCsv,
} from "../src/lib/courseCsvUtils.js";

test("slugifyCourseTitle creates clean lowercase URL slugs", () => {
  assert.equal(slugifyCourseTitle("60-Day Spoken English Mastery!"), "60-day-spoken-english-mastery");
});

test("validateExternalMediaUrl blocks unsafe schemes and private/loopback SSRF hosts", () => {
  assert.equal(validateExternalMediaUrl("https://cdn.example.com/lesson.pdf").url, "https://cdn.example.com/lesson.pdf");
  assert.ok(validateExternalMediaUrl("javascript:alert(1)").error);
  assert.ok(validateExternalMediaUrl("data:text/html,<script>").error);
  assert.ok(validateExternalMediaUrl("http://127.0.0.1/admin").error);
  assert.ok(validateExternalMediaUrl("http://192.168.1.10/secret").error);
  assert.ok(validateExternalMediaUrl("http://169.254.169.254/latest/meta-data").error);
});

test("validateUploadFile accepts valid pdf, video, image, audio and rejects invalid/oversized files", () => {
  const okPdf = validateUploadFile({
    kind: "pdf",
    mimeType: "application/pdf",
    fileName: "../day1_notes.pdf",
    sizeBytes: 1024 * 500,
  });
  assert.equal(okPdf.kind, "pdf");
  assert.equal(okPdf.fileName.includes(".."), false);
  assert.equal(okPdf.fileName.includes("/"), false);

  const okVideo = validateUploadFile({
    kind: "video",
    mimeType: "video/mp4",
    fileName: "intro.mp4",
    sizeBytes: 1024 * 1024 * 10,
  });
  assert.equal(okVideo.kind, "video");

  const okImage = validateUploadFile({
    kind: "image",
    mimeType: "image/png",
    fileName: "chart.png",
    sizeBytes: 1024 * 250,
  });
  assert.equal(okImage.kind, "image");

  const tooBigImg = validateUploadFile({
    kind: "image",
    mimeType: "image/png",
    fileName: "huge.png",
    sizeBytes: 12 * 1024 * 1024,
  });
  assert.ok(tooBigImg.error);

  const badKind = validateUploadFile({
    kind: "exe",
    mimeType: "application/octet-stream",
    fileName: "hack.exe",
    sizeBytes: 100,
  });
  assert.ok(badKind.error);
});

test("normalizeCoursePayload and normalizeLessonPayload validate syllabus day ranges, vocab, grammar & quiz", () => {
  const course = normalizeCoursePayload({
    title: "Complete 60-Day Spoken English",
    durationDays: 60,
    level: "beginner",
    isPublished: true,
  });
  assert.equal(course.errors.length, 0);
  assert.equal(course.data.durationDays, 60);

  const badDayLesson = normalizeLessonPayload(
    { title: "Day 61 Bonus", dayNumber: 61 },
    { maxDays: 60 }
  );
  assert.ok(badDayLesson.errors.length > 0);

  const goodLesson = normalizeLessonPayload(
    {
      title: "Day 1: Daily Greetings",
      dayNumber: 1,
      textContent: "Practice greeting people naturally in English.",
      grammarTopic: {
        title: "Present Simple Be-Verb",
        formula: "Subject + am/is/are + Complement",
        explanation: "Use am with I, is with singular subjects, are with plural/you.",
        examples: [{ en: "I am ready.", bn: "আমি প্রস্তুত।" }],
      },
      vocabularyItems: [
        { word: "Confident", meaningBn: "আত্মবিশ্বাসী", partOfSpeech: "adjective" },
      ],
      quizQuestions: [
        {
          type: "mcq",
          prompt: "Which verb fits: She ___ happy.",
          options: ["am", "is", "are"],
          correctAnswer: "is",
        },
      ],
      attachments: [
        { type: "pdf", title: "Day 1 Sheet", url: "https://res.cloudinary.com/demo/day1.pdf" },
      ],
      isPublished: true,
    },
    { maxDays: 60 }
  );
  assert.equal(goodLesson.errors.length, 0);
  assert.equal(goodLesson.data.vocabularyItems.length, 1);
  assert.equal(goodLesson.data.quizQuestions.length, 1);
  assert.equal(goodLesson.data.attachments.length, 1);
});

test("All admin course & lesson routes enforce withAdmin guard", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const src = fs.readFileSync(path.join(root, "src/lib/handlers/adminV1.handlers.js"), "utf8");
  for (const handlerName of [
    "getAdminV1Courses",
    "postAdminV1Course",
    "postAdminV1CourseUpload",
    "getAdminV1CourseById",
    "postAdminV1CourseLessons",
    "postAdminV1CourseLessonsImport",
    "getAdminV1LessonById",
  ]) {
    const idx = src.indexOf(handlerName);
    assert.notEqual(idx, -1, `adminV1.handlers.js must define ${handlerName}`);
    assert.match(src.slice(idx, idx + 120), /withAdmin\(/, `${handlerName} must use withAdmin`);
  }
  for (const routeFile of [
    "src/app/api/v1/admin/courses/route.js",
    "src/app/api/v1/admin/courses/[id]/route.js",
    "src/app/api/v1/admin/courses/[id]/lessons/route.js",
    "src/app/api/v1/admin/courses/[id]/lessons/import/route.js",
    "src/app/api/v1/admin/courses/[id]/lessons/[lessonId]/route.js",
    "src/app/api/v1/admin/courses/upload/route.js",
  ]) {
    assert.ok(fs.existsSync(path.join(root, routeFile)), `Missing route ${routeFile}`);
  }
});

test("parseDailyLessonCsv and normalizeDailyLessonCsvRecord validate CourseLesson CSV rows", () => {
  const csv = [
    "dayNumber,orderInDay,title,summary,estimatedMinutes,isFreePreview,isPublished,textContent,grammarTitle,grammarFormula,grammarExplanation,grammarExamples,vocabularyItems,quizQuestions,pdfUrl,videoUrl",
    '1,1,"Day 1: Greetings","Polite replies",20,true,true,"Practice daily.","Be Verb","S + am/is/are","Present tense.","I am here.|আমি এখানে।","Ready:প্রস্তুত|adjective|/ˈredi/|I am ready.|আমি প্রস্তুত।","mcq|Pick one|am;is|is|Singular subject","https://example.com/d1.pdf","https://example.com/d1.mp4"',
  ].join("\n");

  const { records } = parseDailyLessonCsv(csv);
  assert.equal(records.length, 1);

  const res = normalizeDailyLessonCsvRecord(records[0], { maxDays: 60 });
  assert.equal(res.errors.length, 0);
  assert.equal(res.data.dayNumber, 1);
  assert.equal(res.data.title, "Day 1: Greetings");
  assert.equal(res.data.isFreePreview, true);
  assert.equal(res.data.isPublished, true);
  assert.equal(res.data.grammarTopic.title, "Be Verb");
  assert.equal(res.data.grammarTopic.examples.length, 1);
  assert.equal(res.data.vocabularyItems.length, 1);
  assert.equal(res.data.quizQuestions.length, 1);
  assert.equal(res.data.attachments.length, 2);

  const outOfRange = normalizeDailyLessonCsvRecord(
    { dayNumber: "90", title: "Too Late" },
    { maxDays: 60 }
  );
  assert.ok(outOfRange.errors.length > 0);
});

test("Admin course thumbnail and vocabulary image uploads provide loading indicator and live preview", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const coursesSrc = fs.readFileSync(
    path.join(root, "src/features/admin/AdminCoursesSection.jsx"),
    "utf8"
  );
  assert.match(coursesSrc, /uploadingThumbnail/);
  assert.match(coursesSrc, /URL\.createObjectURL/);
  assert.match(coursesSrc, /Thumbnail Preview/);
  assert.match(coursesSrc, /Uploading thumbnail\.\.\./);
  assert.match(coursesSrc, /disabled=\{savingCourse \|\| uploadingThumbnail\}/);
  assert.match(coursesSrc, /Publish All Modules & Lessons/);
  assert.match(coursesSrc, /handleToggleModulePublish/);
  assert.match(coursesSrc, /handleToggleLessonPublish/);
  assert.match(coursesSrc, /Export Course CSV/);
  assert.match(coursesSrc, /courseCsvUpdateExisting/);
  assert.match(coursesSrc, /courseCsvPruneMissing/);

  const exportRoutePath = path.join(root, "src/app/api/admin/courses/[id]/export/route.js");
  assert.ok(fs.existsSync(exportRoutePath), "Missing /api/admin/courses/[id]/export route");

  const vocabSrc = fs.readFileSync(
    path.join(root, "src/features/admin/AdminVocabularySection.jsx"),
    "utf8"
  );
  assert.match(vocabSrc, /uploadingWordImage/);
  assert.match(vocabSrc, /URL\.createObjectURL/);
  assert.match(vocabSrc, /Image Preview/);
  assert.match(vocabSrc, /Uploading image\.\.\./);
});

