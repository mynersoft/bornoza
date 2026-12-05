import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildSafePdfFilename,
  hasPdfMagicBytes,
  isSafeExternalPdfUrl,
  parseCloudinaryUrl,
} from "../src/lib/coursePdfUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("parseCloudinaryUrl extracts resource type, delivery type, and publicId for raw and image PDFs", () => {
  const rawPdf = parseCloudinaryUrl(
    "https://res.cloudinary.com/demo-cloud/raw/upload/v1732700000/english-ai/courses/pdfs/syllabus-abc.pdf"
  );
  assert.equal(rawPdf.cloudName, "demo-cloud");
  assert.equal(rawPdf.resourceType, "raw");
  assert.equal(rawPdf.deliveryType, "upload");
  assert.equal(rawPdf.publicId, "english-ai/courses/pdfs/syllabus-abc.pdf");
  assert.equal(rawPdf.format, "");

  const imagePdf = parseCloudinaryUrl(
    "https://res.cloudinary.com/demo-cloud/image/upload/v1732700000/docs/guide.pdf"
  );
  assert.equal(imagePdf.resourceType, "image");
  assert.equal(imagePdf.publicId, "docs/guide");
  assert.equal(imagePdf.format, "pdf");

  assert.equal(parseCloudinaryUrl("https://example.com/file.pdf"), null);
});

test("isSafeExternalPdfUrl blocks localhost, private IPs, and non-HTTP schemes", () => {
  assert.equal(isSafeExternalPdfUrl("https://res.cloudinary.com/demo/raw/upload/doc.pdf"), true);
  assert.equal(isSafeExternalPdfUrl("https://cdn.example.org/syllabus.pdf"), true);
  assert.equal(isSafeExternalPdfUrl("http://127.0.0.1:3000/secret.pdf"), false);
  assert.equal(isSafeExternalPdfUrl("http://localhost/secret.pdf"), false);
  assert.equal(isSafeExternalPdfUrl("http://169.254.169.254/latest/meta-data"), false);
  assert.equal(isSafeExternalPdfUrl("http://10.0.0.1/internal.pdf"), false);
  assert.equal(isSafeExternalPdfUrl("http://192.168.1.5/internal.pdf"), false);
  assert.equal(isSafeExternalPdfUrl("file:///etc/passwd"), false);
});

test("hasPdfMagicBytes and buildSafePdfFilename validate PDF headers and sanitize filenames", () => {
  assert.equal(hasPdfMagicBytes(Buffer.from("%PDF-1.7\n...")), true);
  assert.equal(hasPdfMagicBytes(Buffer.from("   %PDF-1.4\n...")), true);
  assert.equal(hasPdfMagicBytes(Buffer.from("<html>401 Unauthorized</html>")), false);
  assert.equal(hasPdfMagicBytes(Buffer.from("")), false);

  assert.equal(buildSafePdfFilename("Spoken English Syllabus!"), "spoken_english_syllabus.pdf");
  assert.equal(buildSafePdfFilename("unit-1.pdf"), "unit-1.pdf");
  assert.equal(buildSafePdfFilename(""), "lesson_document.pdf");
});

test("PDF streaming endpoints enforce authentication and course access guards", () => {
  const lessonPdfHandler = fs.readFileSync(
    path.join(__dirname, "../src/lib/handlers/courses.handlers.js"),
    "utf8"
  );
  const adminMediaHandler = fs.readFileSync(
    path.join(__dirname, "../src/lib/handlers/admin.handlers.js"),
    "utf8"
  );

  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/lessons/[id]/pdf/route.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/admin/courses/media/route.js")));
  assert.match(lessonPdfHandler, /withAuth\(/);
  assert.match(lessonPdfHandler, /studentGetLessonDetail/);
  assert.match(lessonPdfHandler, /resolveAdminCaller/);
  assert.match(adminMediaHandler, /postAdminCourseMedia = withAdmin\(/);
});
