import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  COURSE_LEVELS,
  CONTENT_BLOCK_TYPES,
  buildSignedUploadParams,
  calculateCourseCompletionPercent,
  hasStudentPremiumAccess,
  isLessonLockedForStudent,
  isValidMediaUrl,
  normalizeContentBlocks,
  normalizeCourseLevel,
  resolvePrevNextLessons,
  sanitizeRichText,
  slugifyCourseText,
  validateMediaUpload,
} from "../src/lib/courseUtils.js";
import {
  buildLessonBlocksFromCsvRecord,
  normalizeCourseCsvRecord,
  parseCourseCsv,
  serializeCourseToCsv,
} from "../src/lib/courseCsvUtils.js";

test("normalizeCourseLevel handles case-insensitive input and fallback", () => {
  assert.deepEqual(COURSE_LEVELS, ["Beginner", "Intermediate", "Advanced"]);
  assert.equal(normalizeCourseLevel("beginner"), "Beginner");
  assert.equal(normalizeCourseLevel("INTERMEDIATE"), "Intermediate");
  assert.equal(normalizeCourseLevel("Advanced"), "Advanced");
  assert.equal(normalizeCourseLevel("unknown", "Intermediate"), "Intermediate");
});

test("slugifyCourseText normalizes titles safely", () => {
  assert.equal(slugifyCourseText("Business English: Speaking 101!"), "business-english-speaking-101");
  assert.equal(slugifyCourseText("   "), "course");
});

test("isValidMediaUrl validates http/https URLs", () => {
  assert.equal(isValidMediaUrl("https://res.cloudinary.com/demo/video/upload/v1/sample.mp4", { allowEmpty: false }), true);
  assert.equal(isValidMediaUrl("javascript:alert(1)", { allowEmpty: false }), false);
  assert.equal(isValidMediaUrl("", { allowEmpty: true }), true);
  assert.equal(isValidMediaUrl("", { allowEmpty: false }), false);
});

test("sanitizeRichText strips script/iframe/inline handlers while preserving formatted HTML & Markdown", () => {
  const dirty = `<h1>Lesson</h1><p><strong>Hello</strong> world</p><script>alert("xss")</script><a href="https://example.com" onclick="evil()">Link</a>`;
  const clean = sanitizeRichText(dirty);
  assert.equal(clean.includes("<script"), false);
  assert.equal(clean.includes("onclick"), false);
  assert.equal(clean.includes("<h1>Lesson</h1>"), true);
  assert.equal(clean.includes("<strong>Hello</strong>"), true);
});

test("normalizeContentBlocks validates types, enforces ordering, and generates block IDs", () => {
  assert.deepEqual(CONTENT_BLOCK_TYPES, ["video", "pdf", "text", "image"]);

  const blocks = normalizeContentBlocks([
    { type: "image", title: "Diagram", url: "https://cdn.example.com/a.png", alt: "Grammar chart", order: 3 },
    { type: "text", title: "Intro", text: "## Heading\n\n**Bold** text", order: 1 },
    { type: "video", title: "Lecture", url: "https://cdn.example.com/v.mp4", durationSeconds: 185.4, isDownloadable: true, order: 2 },
    { type: "pdf", title: "Slides", url: "https://cdn.example.com/s.pdf", isDownloadable: false, order: 4 },
  ]);

  assert.equal(blocks.length, 4);
  assert.deepEqual(blocks.map((b) => b.type), ["text", "video", "image", "pdf"]);
  assert.deepEqual(blocks.map((b) => b.order), [1, 2, 3, 4]);
  assert.equal(blocks[1].durationSeconds, 185);
  assert.equal(blocks[1].isDownloadable, true);
  assert.equal(blocks[2].isDownloadable, false);
  assert.equal(blocks[3].isDownloadable, false);
  assert.ok(blocks.every((b) => b.id.startsWith("blk_")));

  assert.throws(
    () => normalizeContentBlocks([{ type: "audio", url: "https://cdn.example.com/a.mp3" }]),
    /unsupported type/i
  );
  assert.throws(
    () => normalizeContentBlocks([{ type: "text", text: "" }]),
    /cannot be empty/i
  );
  assert.throws(
    () => normalizeContentBlocks([{ type: "video", url: "ftp://invalid.com/v.mp4" }]),
    /valid http\/https URL/i
  );
});

test("hasStudentPremiumAccess and isLessonLockedForStudent enforce access control", () => {
  const now = new Date("2026-11-27T12:00:00Z");
  const freeUser = { role: "student", subscriptionStatus: "free" };
  const expiredUser = { role: "student", subscriptionStatus: "active", subscriptionExpiresAt: "2026-10-01T00:00:00Z" };
  const activeUser = { role: "student", subscriptionStatus: "active", subscriptionExpiresAt: "2027-01-01T00:00:00Z" };
  const adminUser = { role: "admin", subscriptionStatus: "free" };

  assert.equal(hasStudentPremiumAccess(freeUser, now), false);
  assert.equal(hasStudentPremiumAccess(expiredUser, now), false);
  assert.equal(hasStudentPremiumAccess(activeUser, now), true);
  assert.equal(hasStudentPremiumAccess(adminUser, now), true);

  const premiumCourse = { isPremium: true };
  const freePreviewLesson = { isPremium: false };
  const paidLesson = { isPremium: true };

  assert.equal(isLessonLockedForStudent({ course: premiumCourse, lesson: freePreviewLesson, hasPremiumAccess: false }), false);
  assert.equal(isLessonLockedForStudent({ course: premiumCourse, lesson: paidLesson, hasPremiumAccess: false }), true);
  assert.equal(isLessonLockedForStudent({ course: premiumCourse, lesson: paidLesson, hasPremiumAccess: true }), false);
  assert.equal(isLessonLockedForStudent({ course: premiumCourse, lesson: paidLesson, hasPremiumAccess: false, hasPurchasedCourse: true }), false);
});

test("calculateCourseCompletionPercent and resolvePrevNextLessons compute accurately", () => {
  assert.equal(calculateCourseCompletionPercent(0, 0), 0);
  assert.equal(calculateCourseCompletionPercent(2, 5), 40);
  assert.equal(calculateCourseCompletionPercent(7, 5), 100);

  const lessons = [
    { _id: "l1", moduleId: "m1", title: "One", isPremium: false },
    { _id: "l2", moduleId: "m1", title: "Two", isPremium: true },
    { _id: "l3", moduleId: "m2", title: "Three", isPremium: false },
  ];

  const first = resolvePrevNextLessons(lessons, "l1");
  assert.equal(first.previousLesson, null);
  assert.equal(first.nextLesson.id, "l2");

  const middle = resolvePrevNextLessons(lessons, "l2");
  assert.equal(middle.previousLesson.id, "l1");
  assert.equal(middle.nextLesson.id, "l3");

  const last = resolvePrevNextLessons(lessons, "l3");
  assert.equal(last.previousLesson.id, "l2");
  assert.equal(last.nextLesson, null);
});

test("validateMediaUpload enforces file type and size limits, and signed upload params omit apiSecret", () => {
  assert.doesNotThrow(() =>
    validateMediaUpload({
      mediaType: "pdf",
      mimeType: "application/pdf",
      fileName: "worksheet.pdf",
      sizeBytes: 1024 * 500,
    })
  );
  assert.throws(
    () =>
      validateMediaUpload({
        mediaType: "image",
        mimeType: "application/pdf",
        fileName: "hack.pdf",
        sizeBytes: 1024,
      }),
    /Unsupported image file format/i
  );
  assert.throws(
    () =>
      validateMediaUpload({
        mediaType: "image",
        mimeType: "image/png",
        fileName: "huge.png",
        sizeBytes: 15 * 1024 * 1024,
      }),
    /exceeds the 10 MB limit/i
  );

  const signed = buildSignedUploadParams({
    mediaType: "video",
    cloudName: "demo-cloud",
    apiKey: "public-key-123",
    apiSecret: "top-secret-xyz",
    timestamp: 1700000000,
  });
  assert.equal(signed.cloudName, "demo-cloud");
  assert.equal(signed.apiKey, "public-key-123");
  assert.equal(signed.resourceType, "video");
  assert.ok(typeof signed.signature === "string" && signed.signature.length === 40);
  assert.equal(JSON.stringify(signed).includes("top-secret-xyz"), false);
});

test("all course/module/lesson admin and student Next.js routes enforce auth & never trust client userId", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const adminRoutes = [
    ["src/app/api/admin/courses/route.js", 2],
    ["src/app/api/admin/courses/import/route.js", 1],
    ["src/app/api/admin/courses/[id]/route.js", 3],
    ["src/app/api/admin/modules/route.js", 3],
    ["src/app/api/admin/lessons/[id]/duplicate/route.js", 1],
  ];
  for (const [rel, expected] of adminRoutes) {
    const src = fs.readFileSync(path.join(root, rel), "utf8");
    assert.ok((src.match(/\bawait\s+requireAdmin\(/g) || []).length >= expected, `${rel} must guard with requireAdmin`);
  }
  const studentCourseRoutes = [
    "src/app/api/courses/route.js",
    "src/app/api/courses/[id]/route.js",
    "src/app/api/lessons/[id]/route.js",
    "src/app/api/lessons/[id]/pdf/route.js",
    "src/app/api/lessons/[id]/progress/route.js",
  ];
  const combinedStudent = studentCourseRoutes
    .map((rel) => fs.readFileSync(path.join(root, rel), "utf8"))
    .join("\n");
  assert.match(combinedStudent, /requireStudent/);
  assert.match(combinedStudent, /resolveAdminCaller\(/);
  assert.equal(combinedStudent.includes("body.userId"), false);
  const progressSrc = fs.readFileSync(path.join(root, "src/app/api/lessons/[id]/progress/route.js"), "utf8");
  assert.match(progressSrc, /userId:\s*userDoc\.firebaseUid/);
});

test("parseCourseCsv and normalizeCourseCsvRecord map Course, Module, Lesson, and content blocks", () => {
  const csv = [
    "\uFEFFcourseTitle,subtitle,level,category,durationDays,isPremium,price,isPublished,moduleOrder,moduleTitle,lessonOrder,lessonTitle,estimatedDurationMinutes,videoUrl,videoTitle,pdfUrl,pdfTitle,textContent,imageUrl,imageAlt",
    '"Spoken Mastery","Daily fluency",Intermediate,"Spoken English",45,true,990,true,1,"Module 1: Core",1,"Greetings",12,"https://example.com/v.mp4","Intro Video","https://example.com/s.pdf","Notes PDF","Hello **world**","https://example.com/chart.png","Chart"',
    '"Spoken Mastery","Daily fluency",Intermediate,"Spoken English",45,true,990,true,1,"Module 1: Core",2,"Part 2",,,,,,"Only notes text",,',
  ].join("\n");

  const { records } = parseCourseCsv(csv);
  assert.equal(records.length, 2);

  const r1 = normalizeCourseCsvRecord(records[0]);
  assert.equal(r1.course.title, "Spoken Mastery");
  assert.equal(r1.course.slug, "spoken-mastery");
  assert.equal(r1.course.level, "Intermediate");
  assert.equal(r1.course.durationDays, 45);
  assert.equal(r1.course.isPremium, true);
  assert.equal(r1.course.price, 990);
  assert.equal(r1.course.isPublished, true);
  assert.equal(r1.hasModule, true);
  assert.equal(r1.module.title, "Module 1: Core");
  assert.equal(r1.hasLesson, true);
  assert.equal(r1.lesson.title, "Greetings");
  assert.equal(r1.lesson.estimatedDurationMinutes, 12);
  assert.deepEqual(
    r1.lesson.content.map((b) => b.type),
    ["video", "pdf", "image", "text"]
  );
  assert.equal(r1.lesson.content[1].isDownloadable, true);

  const r2 = normalizeCourseCsvRecord(records[1]);
  assert.equal(r2.lesson.content.length, 1);
  assert.equal(r2.lesson.content[0].type, "text");

  assert.throws(
    () => buildLessonBlocksFromCsvRecord({ videoUrl: "http://127.0.0.1/secret.mp4" }),
    /Private, loopback/i
  );
  assert.throws(
    () => buildLessonBlocksFromCsvRecord({ blockType: "exe", blockUrl: "https://example.com/a" }),
    /Unsupported blockType/i
  );
});

test("normalizeCourseCsvRecord respects forcePublishAll over CSV isPublished=False", () => {
  const csv = [
    "courseTitle,subtitle,level,category,durationDays,isPremium,price,isPublished,moduleOrder,moduleTitle,lessonOrder,lessonTitle,estimatedDurationMinutes,videoUrl,videoTitle,pdfUrl,pdfTitle,textContent,imageUrl,imageAlt",
    '"Spoken English Foundation","Learn patterns",Beginner,"Spoken English",60,False,0,False,1,"Phase 1: Foundation",1,"Day 01: I am + noun",30,,,,,"<div class=""bornoza-lesson-content""><h1><span style=""font-size:30px""><strong>Day 01</strong></span></h1></div>",,',
  ].join("\n");

  const { records } = parseCourseCsv(csv);
  assert.equal(records.length, 1);

  const defaultRes = normalizeCourseCsvRecord(records[0], {
    defaultIsPublished: true,
    forcePublishAll: false,
  });
  assert.equal(defaultRes.course.isPublished, false);
  assert.equal(defaultRes.module.isPublished, false);
  assert.equal(defaultRes.lesson.isPublished, false);
  assert.equal(defaultRes.lesson.content.length, 1);
  assert.match(defaultRes.lesson.content[0].text, /font-size:\s*30px/);

  const forcedRes = normalizeCourseCsvRecord(records[0], {
    defaultIsPublished: true,
    forcePublishAll: true,
  });
  assert.equal(forcedRes.course.isPublished, true);
  assert.equal(forcedRes.module.isPublished, true);
  assert.equal(forcedRes.lesson.isPublished, true);
});

test("course service, admin UI, and student courses UI handle publishChildren and empty modules", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const courseByIdSrc = fs.readFileSync(path.join(root, "src/app/api/admin/courses/[id]/route.js"), "utf8");
  const adminCoursesSrc = fs.readFileSync(
    path.join(root, "src/features/admin/AdminCoursesSection.jsx"),
    "utf8"
  );
  const studentCoursesSrc = fs.readFileSync(
    path.join(root, "src/features/dashboard/CoursesPage.jsx"),
    "utf8"
  );

  assert.match(courseByIdSrc, /publishChildren/);
  assert.match(courseByIdSrc, /publishedModulesCount/);
  assert.match(adminCoursesSrc, /Publish All Modules & Lessons/);
  assert.match(adminCoursesSrc, /courseCsvForcePublishAll/);
  assert.match(studentCoursesSrc, /No published modules or lessons yet/);
});

test("serializeCourseToCsv round-trips courseId, moduleId, lessonId, metadata, and overflow content blocks", () => {
  const csv = serializeCourseToCsv({
    course: {
      id: "67521abc0000000000000001",
      title: "Spoken English Foundation",
      slug: "spoken-english-foundation",
      subtitle: "Speak fluently in 60 days",
      description: "Full course description",
      level: "Beginner",
      category: "Spoken English",
      durationDays: 60,
      isPremium: true,
      price: 1200,
      isPublished: true,
      thumbnailUrl: "https://cdn.example.com/cover.jpg",
    },
    modules: [
      {
        id: "67521abc0000000000000011",
        order: 1,
        title: "Phase 1: Foundation",
        description: "Core patterns",
        isPublished: true,
      },
    ],
    lessons: [
      {
        id: "67521abc0000000000000101",
        moduleId: "67521abc0000000000000011",
        order: 1,
        title: "Day 01: I am + noun",
        subtitle: "First lesson",
        description: "Intro description",
        estimatedDurationMinutes: 30,
        isPremium: false,
        isPublished: true,
        content: [
          { type: "video", title: "Part 1", url: "https://cdn.example.com/v1.mp4", order: 1 },
          { type: "text", title: "Notes", text: "<p><strong>I am</strong> + noun</p>", order: 2 },
          { type: "video", title: "Part 2", url: "https://cdn.example.com/v2.mp4", order: 3 },
        ],
      },
    ],
  });

  const { records } = parseCourseCsv(csv);
  assert.equal(records.length, 2);

  const r1 = normalizeCourseCsvRecord(records[0]);
  assert.equal(r1.courseId, "67521abc0000000000000001");
  assert.equal(r1.moduleId, "67521abc0000000000000011");
  assert.equal(r1.lessonId, "67521abc0000000000000101");
  assert.equal(r1.course.subtitle, "Speak fluently in 60 days");
  assert.equal(r1.course.price, 1200);
  assert.equal(r1.lesson.subtitle, "First lesson");
  assert.equal(r1.lesson.content.length, 2);

  const r2 = normalizeCourseCsvRecord(records[1]);
  assert.equal(r2.lessonId, "67521abc0000000000000101");
  assert.equal(r2.lesson.content.length, 1);
  assert.equal(r2.lesson.content[0].type, "video");
  assert.equal(r2.lesson.content[0].url, "https://cdn.example.com/v2.mp4");
});

test("course import/export backend and UI wire updateExisting, pruneMissing, and id preservation", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const importSrc = fs.readFileSync(path.join(root, "src/app/api/admin/courses/import/route.js"), "utf8");
  const exportSrc = fs.readFileSync(path.join(root, "src/app/api/admin/courses/[id]/export/route.js"), "utf8");
  const modalSrc = fs.readFileSync(path.join(root, "src/components/admin/CsvImportModal.jsx"), "utf8");

  assert.match(exportSrc, /serializeCourseToCsv/);
  assert.match(exportSrc, /\bawait\s+requireAdmin\(/);
  assert.match(importSrc, /syncCourseGroupContent/);
  assert.match(importSrc, /updateExisting\s*=\s*false/);
  assert.match(importSrc, /pruneMissing\s*=\s*false/);
  assert.match(importSrc, /updatedCourses/);
  assert.match(importSrc, /updatedLessons/);
  assert.match(modalSrc, /updatedCourses/);
  assert.match(modalSrc, /updatedLessons/);
});



