import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function walkFiles(dir, ignoreDirs = new Set(["node_modules", ".next", ".git"])) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, ignoreDirs));
    } else {
      results.push(full);
    }
  }
  return results;
}

const EXPECTED_API_ROUTES = [
  ["src/app/ads.txt/route.js", ["GET"]],
  ["src/app/bornoza.apk/route.js", ["GET"]],
  ["src/app/api/v1/health/route.js", ["GET"]],
  ["src/app/api/v1/public/app-release/route.js", ["GET"]],
  ["src/app/api/v1/public/catalog/route.js", ["GET"]],
  ["src/app/api/v1/public/download/bornoza.apk/route.js", ["GET"]],
  ["src/app/api/v1/site-settings/route.js", ["GET"]],
  ["src/app/api/v1/auth/sync/route.js", ["POST"]],
  ["src/app/api/v1/auth/me/route.js", ["GET"]],
  ["src/app/api/v1/auth/google/route.js", ["POST"]],
  ["src/app/api/v1/auth/email/login/route.js", ["POST"]],
  ["src/app/api/v1/auth/email/register/route.js", ["POST"]],
  ["src/app/api/v1/auth/logout/route.js", ["POST"]],
  ["src/app/api/v1/auth/account/route.js", ["DELETE"]],
  ["src/app/api/v1/student/dashboard/route.js", ["GET"]],
  ["src/app/api/v1/student/activity/route.js", ["POST"]],
  ["src/app/api/v1/student/avatar/route.js", ["POST", "DELETE"]],
  ["src/app/api/v1/student/sync/route.js", ["GET", "PUT", "POST"]],
  ["src/app/api/v1/student/cefr/route.js", ["GET", "PUT"]],
  ["src/app/api/v1/student/placement/route.js", ["GET", "POST"]],
  ["src/app/api/v1/student/daily-plan/route.js", ["GET", "POST"]],
  ["src/app/api/v1/student/mistakes/route.js", ["GET", "POST"]],
  ["src/app/api/v1/notifications/route.js", ["GET", "PATCH"]],
  ["src/app/api/v1/notifications/[id]/route.js", ["PATCH", "DELETE"]],
  ["src/app/api/v1/ai/speaking/turn/route.js", ["POST"]],
  ["src/app/api/v1/patterns/route.js", ["GET", "POST"]],
  ["src/app/api/v1/patterns/import/route.js", ["POST"]],
  ["src/app/api/v1/patterns/[id]/route.js", ["GET", "PUT", "DELETE"]],
  ["src/app/api/v1/patterns/[id]/progress/route.js", ["POST"]],
  ["src/app/api/v1/reading/dashboard/route.js", ["GET"]],
  ["src/app/api/v1/reading/passages/route.js", ["GET"]],
  ["src/app/api/v1/reading/passages/[id]/route.js", ["GET"]],
  ["src/app/api/v1/reading/passages/[id]/progress/route.js", ["POST"]],
  ["src/app/api/v1/reading/passages/[id]/attempt/route.js", ["POST"]],
  ["src/app/api/v1/reading/passages/[id]/sentences/translate/route.js", ["POST"]],
  ["src/app/api/v1/reading/word-lookup/route.js", ["GET"]],
  ["src/app/api/v1/reading/vocabulary/save/route.js", ["POST"]],
  ["src/app/api/v1/reading/settings/route.js", ["GET", "PUT"]],
  ["src/app/api/courses/route.js", ["GET"]],
  ["src/app/api/courses/[id]/route.js", ["GET"]],
  ["src/app/api/lessons/[id]/route.js", ["GET"]],
  ["src/app/api/lessons/[id]/pdf/route.js", ["GET"]],
  ["src/app/api/lessons/[id]/progress/route.js", ["GET", "POST"]],
  ["src/app/api/payments/courses/route.js", ["GET"]],
  ["src/app/api/payments/sslcommerz/init/route.js", ["POST"]],
  ["src/app/api/payments/sslcommerz/status/route.js", ["GET"]],
  ["src/app/api/payments/sslcommerz/callback/route.js", ["GET", "POST"]],
  ["src/app/api/payments/sslcommerz/ipn/route.js", ["POST"]],
  ["src/app/api/chat/rooms/route.js", ["GET", "POST"]],
  ["src/app/api/chat/rooms/[id]/join/route.js", ["POST"]],
  ["src/app/api/chat/rooms/[id]/messages/route.js", ["GET", "POST"]],
  ["src/app/api/chat/messages/[id]/correct/route.js", ["POST"]],
  ["src/app/api/chat/students/route.js", ["GET"]],
  ["src/app/api/chat/notifications/route.js", ["GET"]],
  ["src/app/api/chat/push-token/route.js", ["POST", "DELETE"]],
  ["src/app/api/chat/ocr/route.js", ["POST"]],
  ["src/app/api/calls/config/route.js", ["GET"]],
  ["src/app/api/calls/invites/route.js", ["GET"]],
  ["src/app/api/calls/random/route.js", ["POST"]],
  ["src/app/api/calls/rooms/route.js", ["GET", "POST"]],
  ["src/app/api/calls/rooms/join-by-code/route.js", ["POST"]],
  ["src/app/api/calls/rooms/[id]/route.js", ["GET"]],
  ["src/app/api/calls/rooms/[id]/join/route.js", ["POST"]],
  ["src/app/api/calls/rooms/[id]/leave/route.js", ["POST"]],
  ["src/app/api/calls/rooms/[id]/respond/route.js", ["POST"]],
  ["src/app/api/calls/rooms/[id]/signal/route.js", ["POST"]],
  ["src/app/api/vocabulary/dashboard/route.js", ["GET"]],
  ["src/app/api/vocabulary/daily/route.js", ["GET"]],
  ["src/app/api/vocabulary/learn/route.js", ["POST"]],
  ["src/app/api/vocabulary/review/route.js", ["POST"]],
  ["src/app/api/vocabulary/review/due/route.js", ["GET"]],
  ["src/app/api/vocabulary/quiz/route.js", ["GET", "POST"]],
  ["src/app/api/vocabulary/speaking/route.js", ["GET", "POST"]],
  ["src/app/api/vocabulary/sentence-check/route.js", ["POST"]],
  ["src/app/api/vocabulary/word-of-the-day/route.js", ["GET"]],
  ["src/app/api/vocabulary/favorites/route.js", ["GET", "POST"]],
  ["src/app/api/vocabulary/history/route.js", ["GET"]],
  ["src/app/api/vocabulary/progress/route.js", ["GET"]],
  ["src/app/api/vocabulary/settings/route.js", ["GET", "PUT"]],
  ["src/app/api/vocabulary/categories/route.js", ["GET"]],
  ["src/app/api/vocabulary/words/route.js", ["GET"]],
  ["src/app/api/vocabulary/words/[id]/route.js", ["GET"]],
  ["src/app/api/admin/ai/route.js", ["GET", "PATCH", "POST"]],
  ["src/app/api/admin/courses/route.js", ["GET", "POST"]],
  ["src/app/api/admin/courses/import/route.js", ["POST"]],
  ["src/app/api/admin/courses/media/route.js", ["GET", "POST", "DELETE"]],
  ["src/app/api/admin/courses/[id]/route.js", ["GET", "PATCH", "DELETE"]],
  ["src/app/api/admin/modules/route.js", ["GET", "POST", "PATCH"]],
  ["src/app/api/admin/modules/[id]/route.js", ["PATCH", "DELETE"]],
  ["src/app/api/admin/lessons/route.js", ["GET", "POST", "PATCH"]],
  ["src/app/api/admin/lessons/[id]/route.js", ["GET", "PATCH", "DELETE"]],
  ["src/app/api/admin/lessons/[id]/duplicate/route.js", ["POST"]],
  ["src/app/api/admin/vocabulary/categories/route.js", ["GET", "POST"]],
  ["src/app/api/admin/vocabulary/categories/[id]/route.js", ["PUT", "DELETE"]],
  ["src/app/api/admin/vocabulary/import/route.js", ["POST"]],
  ["src/app/api/admin/vocabulary/words/route.js", ["GET", "POST"]],
  ["src/app/api/admin/vocabulary/words/[id]/route.js", ["PUT", "DELETE"]],
  ["src/app/api/v1/admin/me/route.js", ["GET"]],
  ["src/app/api/v1/admin/dashboard/route.js", ["GET"]],
  ["src/app/api/v1/admin/courses/route.js", ["GET", "POST"]],
  ["src/app/api/v1/admin/courses/upload/route.js", ["POST"]],
  ["src/app/api/v1/admin/courses/[id]/route.js", ["GET", "PATCH", "DELETE"]],
  ["src/app/api/v1/admin/courses/[id]/lessons/route.js", ["POST"]],
  ["src/app/api/v1/admin/courses/[id]/lessons/import/route.js", ["POST"]],
  ["src/app/api/v1/admin/courses/[id]/lessons/[lessonId]/route.js", ["GET", "PATCH", "DELETE"]],
  ["src/app/api/v1/admin/purchases/route.js", ["GET", "POST"]],
  ["src/app/api/v1/admin/purchases/[id]/route.js", ["PATCH"]],
  ["src/app/api/v1/admin/students/route.js", ["GET"]],
  ["src/app/api/v1/admin/students/[id]/route.js", ["GET"]],
  ["src/app/api/v1/admin/students/[id]/status/route.js", ["PATCH"]],
  ["src/app/api/v1/admin/students/[id]/subscription/route.js", ["PATCH"]],
  ["src/app/api/v1/admin/students/[id]/role/route.js", ["PATCH"]],
  ["src/app/api/v1/admin/analytics/route.js", ["GET"]],
  ["src/app/api/v1/admin/settings/route.js", ["GET", "PATCH"]],
  ["src/app/api/v1/admin/apk/route.js", ["GET", "DELETE"]],
  ["src/app/api/v1/admin/apk/upload/route.js", ["POST"]],
  ["src/app/api/v1/admin/apk/finalize/route.js", ["POST"]],
  ["src/app/api/v1/admin/notifications/route.js", ["GET", "POST"]],
  ["src/app/api/v1/admin/notifications/[id]/route.js", ["DELETE"]],
  ["src/app/api/v1/admin/reading/categories/route.js", ["GET", "POST"]],
  ["src/app/api/v1/admin/reading/categories/[id]/route.js", ["PUT", "DELETE"]],
  ["src/app/api/v1/admin/reading/passages/route.js", ["GET", "POST"]],
  ["src/app/api/v1/admin/reading/passages/import/route.js", ["POST"]],
  ["src/app/api/v1/admin/reading/passages/[id]/route.js", ["GET", "PUT", "DELETE"]],
  ["src/app/api/tts/route.js", ["POST"]],
  ["src/app/api/upload/route.js", ["POST"]],
  ["src/app/api/vocab/route.js", ["GET", "POST"]],
  ["src/app/api/vocab/[id]/route.js", ["GET", "PUT", "DELETE"]],
];

test("All Next.js App Router API routes exist, export expected HTTP methods, and specify Node runtime", async () => {
  for (const [relPath, methods] of EXPECTED_API_ROUTES) {
    const absPath = path.join(rootDir, relPath);
    assert.ok(fs.existsSync(absPath), `Missing App Router handler: ${relPath}`);
    const src = fs.readFileSync(absPath, "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/, `${relPath} must use nodejs runtime`);
    for (const method of methods) {
      const methodPattern = new RegExp(
        `(?:export\\s+(?:const|(?:async\\s+)?function)\\s+${method}\\b|export\\s*\\{[^}]*\\bas\\s+${method}\\b[^}]*\\})`
      );
      assert.match(src, methodPattern, `${relPath} must export ${method}`);
    }
  }
});

test("Health route handler executes and returns backward-compatible payload", async () => {
  const healthRouteSrc = fs.readFileSync(
    path.join(rootDir, "src/app/api/v1/health/route.js"),
    "utf8"
  );
  assert.match(
    healthRouteSrc,
    /(?:export\s+const\s+GET\s*=\s*getHealth\b|export\s*\{\s*getHealth\s+as\s+GET\s*\})/
  );

  const { getHealth } = await import("../src/lib/handlers/health.handlers.js");
  const req = new Request("http://localhost/api/v1/health");
  const res = await getHealth(req);
  const json = await res.json();
  assert.equal(typeof json.ok, "boolean");
  assert.equal(res.status, json.ok ? 200 : 503);
  assert.ok("mongodb" in json);
  assert.ok("firebaseAdmin" in json);
  assert.ok("firebaseProjectId" in json);
  assert.ok("region" in json);
});

test("Bornoza contains zero TypeScript files and zero obsolete Vite/Express artifacts", () => {
  const files = walkFiles(rootDir);
  const tsFiles = files.filter((f) => /\.(ts|tsx|mts|cts)$/i.test(f));
  assert.deepEqual(tsFiles, [], `Unexpected TypeScript files found: ${tsFiles.join(", ")}`);

  const obsoletePaths = [
    "client",
    "index.html",
    "vite.config.ts",
    "tsconfig.json",
    "tsconfig.tsbuildinfo",
    "api",
    "src/app.js",
    "src/server.js",
    "src/routes",
    "src/lib/expressAdapter.js",
    "scripts/dev.mjs",
    "public/robots.txt",
    "public/sitemap.xml",
  ];
  for (const rel of obsoletePaths) {
    assert.equal(
      fs.existsSync(path.join(rootDir, rel)),
      false,
      `Obsolete Vite/Express artifact should be removed: ${rel}`
    );
  }
});

test("Next.js frontend enforces dynamic Tiptap loading, lib/api wrapper, and route loading/error boundaries", () => {
  const apiJs = fs.readFileSync(path.join(rootDir, "src/lib/api.js"), "utf8");
  assert.match(apiJs, /export async function api\(/);

  for (const editorConsumer of [
    "src/components/admin/LessonContentBlocksEditor.jsx",
    "src/features/admin/AdminCoursesSection.jsx",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, editorConsumer), "utf8");
    assert.match(src, /from\s+["']next\/dynamic["']/, `${editorConsumer} should import next/dynamic`);
    assert.doesNotMatch(
      src,
      /^import\s+\{\s*TiptapRichTextEditor\s*\}\s+from/m,
      `${editorConsumer} should not statically import TiptapRichTextEditor`
    );
  }

  for (const rel of [
    "src/app/loading.js",
    "src/app/error.js",
    "src/app/global-error.js",
    "src/app/(auth)/loading.js",
    "src/app/(auth)/error.js",
    "src/app/(dashboard)/loading.js",
    "src/app/(dashboard)/error.js",
    "src/app/(website)/loading.js",
    "src/app/(website)/error.js",
    "src/app/admin/loading.js",
    "src/app/admin/error.js",
  ]) {
    assert.ok(fs.existsSync(path.join(rootDir, rel)), `Missing route UI boundary: ${rel}`);
  }
});

test("Every model in src/models uses Mongoose Schema with validation, timestamps, indexes, and mongoose.models reuse", () => {
  const modelsDir = path.join(rootDir, "src/models");
  const modelFiles = fs.readdirSync(modelsDir).filter((f) => f.endsWith(".js"));
  assert.ok(modelFiles.length >= 30, `Expected all domain models in src/models, found ${modelFiles.length}`);

  for (const file of modelFiles) {
    const modelName = path.basename(file, ".js");
    const src = fs.readFileSync(path.join(modelsDir, file), "utf8");
    assert.match(src, /new\s+mongoose\.Schema\(/, `${file} must define a mongoose.Schema`);
    assert.match(src, /timestamps\s*:/, `${file} must configure timestamps`);
    assert.match(
      src,
      /(?:\.index\(|index\s*:\s*true|unique\s*:\s*true)/,
      `${file} must define indexes`
    );
    assert.match(
      src,
      new RegExp(`mongoose\\.models\\.${modelName}\\s*\\|\\|\\s*mongoose\\.model\\(\\s*["']${modelName}["']`),
      `${file} must export mongoose.models.${modelName} || mongoose.model("${modelName}", ...)`
    );
  }
});


