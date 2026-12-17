import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildMonthCalendar,
  buildWeekWindow,
  computeStreaksFromActiveDates,
} from "../src/lib/studentStats.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("buildWeekWindow builds 7-day Sun-Sat week with today marker and English range", () => {
  // 2026-11-25 is Wednesday
  const res = buildWeekWindow("2026-11-25");
  assert.equal(res.weekRangeLabel, "Nov 22 - Nov 28");
  assert.equal(res.days.length, 7);
  assert.equal(res.days[0].dayShort, "Sun");
  assert.equal(res.days[0].dayNumber, "22");
  assert.equal(res.days[3].dayShort, "Wed");
  assert.equal(res.days[3].isToday, true);
  assert.equal(res.days[6].dayShort, "Sat");
  assert.equal(res.days[6].dayNumber, "28");
});

test("computeStreaksFromActiveDates calculates current and longest streaks accurately", () => {
  const active = new Set(["2026-11-18", "2026-11-19", "2026-11-20", "2026-11-24", "2026-11-25"]);
  const res = computeStreaksFromActiveDates(active, "2026-11-25");
  assert.equal(res.currentStreak, 2);
  assert.equal(res.longestStreak, 3);

  const empty = computeStreaksFromActiveDates(new Set(), "2026-11-25");
  assert.equal(empty.currentStreak, 0);
  assert.equal(empty.longestStreak, 0);
});

test("buildMonthCalendar extracts active days for current month", () => {
  const active = new Set(["2026-10-31", "2026-11-05", "2026-11-25"]);
  const cal = buildMonthCalendar("2026-11-25", active);
  assert.equal(cal.monthLabel, "November 2026");
  assert.equal(cal.daysInMonth, 30);
  assert.equal(cal.todayDay, 25);
  assert.deepEqual(cal.activeDaysOfMonth, [5, 25]);
});

test("Student dashboard, activity, avatar & pattern progress Next.js routes enforce requireStudent", () => {
  const routes = [
    ["../src/app/api/v1/student/dashboard/route.js", 1],
    ["../src/app/api/v1/student/activity/route.js", 1],
    ["../src/app/api/v1/student/avatar/route.js", 2],
    ["../src/app/api/v1/patterns/[id]/progress/route.js", 1],
  ];
  for (const [rel, expected] of routes) {
    const src = fs.readFileSync(path.join(__dirname, rel), "utf8");
    assert.ok((src.match(/\bawait\s+requireStudent\(/g) || []).length >= expected, `${rel} must use requireStudent`);
    assert.ok(!/body\.userId|searchParams\.get\(["']userId/.test(src), `${rel} must not trust client userId`);
  }
});

test("validateStudentAvatarUpload enforces image MIME/extension and file size limits", async () => {
  const { validateStudentAvatarUpload } = await import("../src/lib/courseUtils.js");
  const valid = validateStudentAvatarUpload({
    mimeType: "image/jpeg",
    fileName: "selfie.jpg",
    sizeBytes: 1024 * 40,
  });
  assert.equal(valid.mimeType, "image/jpeg");
  assert.equal(valid.bytes, 1024 * 40);

  assert.throws(
    () => validateStudentAvatarUpload({ mimeType: "application/pdf", fileName: "doc.pdf", sizeBytes: 1024 }),
    (err) => err.code === "UNSUPPORTED_FILE_TYPE"
  );
  assert.throws(
    () => validateStudentAvatarUpload({ mimeType: "image/png", fileName: "empty.png", sizeBytes: 0 }),
    (err) => err.code === "EMPTY_FILE"
  );
  assert.throws(
    () => validateStudentAvatarUpload({ mimeType: "image/png", fileName: "huge.png", sizeBytes: 6 * 1024 * 1024 }),
    (err) => err.code === "FILE_TOO_LARGE"
  );
});

test("Student dashboard helper computes readingReport, recentActivities, videoCalls, and modules", () => {
  const src = fs.readFileSync(path.join(__dirname, "../src/lib/studentHelpers.js"), "utf8");
  assert.match(src, /readingReport\s*:/);
  assert.match(src, /readingActive\s*:/);
  assert.match(src, /videoCallActive\s*:/);
  assert.match(src, /recentActivities,/);
  assert.match(src, /key:\s*"reading"/);
  assert.match(src, /key:\s*"video_calls"/);
  assert.match(src, /ReadingPassage/);
  assert.match(src, /CallRoom/);
  assert.match(src, /LessonProgress/);
  assert.match(src, /getCachedOrSyncUserLevelProgress/);
});

test("Performance architecture: non-blocking auth, lazy Firestore, DB reconnect pool, and SSR public views", () => {
  const dbSrc = fs.readFileSync(path.join(__dirname, "../src/lib/connectDB.js"), "utf8");
  assert.match(dbSrc, /readyState !== 1 && .*readyState !== 2/);
  assert.match(dbSrc, /maxPoolSize:\s*3/);
  assert.match(dbSrc, /minPoolSize:\s*0/);
  assert.match(dbSrc, /family:\s*4/);

  const fbClientSrc = fs.readFileSync(path.join(__dirname, "../src/lib/firebase/client.js"), "utf8");
  assert.ok(!/^import\s+.*firebase\/firestore/m.test(fbClientSrc), "firebase/client.js must lazy-load Firestore");
  assert.match(fbClientSrc, /import\("firebase\/firestore"\)/);

  const authCtxSrc = fs.readFileSync(path.join(__dirname, "../src/components/providers/AuthContext.jsx"), "utf8");
  assert.ok(!/^import\s+.*firebase\/firestore/m.test(authCtxSrc), "AuthContext.jsx must lazy-load Firestore");
  assert.ok(!/await\s+syncWithBackendAndFirestore\(user\)/.test(authCtxSrc), "onAuthStateChanged must not block initializing on server sync");

  const dualSrc = fs.readFileSync(path.join(__dirname, "../src/features/website/DualRouteViews.jsx"), "utf8");
  assert.match(dualSrc, /if\s*\(initializing\)\s*\{[\s\S]*?<PublicHomePage/);
  assert.match(dualSrc, /if\s*\(!firebaseUser\)\s*\{\s*return\s*<PublicHomePage/);
  assert.match(dualSrc, /if\s*\(initializing\)\s*\{[\s\S]*?<PublicCoursesCatalogPage/);
  assert.match(dualSrc, /if\s*\(!firebaseUser\)\s*\{\s*return\s*<PublicCoursesCatalogPage/);

  const nextCfgSrc = fs.readFileSync(path.join(__dirname, "../next.config.mjs"), "utf8");
  assert.match(nextCfgSrc, /compress:\s*true/);
  assert.match(nextCfgSrc, /optimizePackageImports:\s*\[\s*["']lucide-react["']\s*\]/);
});
