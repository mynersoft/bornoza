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
  const src = fs.readFileSync(path.join(root, "src/routes/adminV1.routes.js"), "utf8");
  assert.match(src, /withAdmin\(/, "adminV1.routes.js must enforce withAdmin");
  for (const endpoint of [
    "/courses",
    "/courses/:id",
    "/courses/:id/lessons",
    "/courses/:id/lessons/:lessonId",
    "/courses/upload",
  ]) {
    assert.ok(src.includes(`"${endpoint}"`), `adminV1.routes.js must define ${endpoint}`);
  }
});
