import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("ProgressPage removes Activity Log tab and Recent Activity Timeline section", () => {
  const progressSrc = readSrc("src/features/dashboard/ProgressPage.jsx");
  assert.doesNotMatch(progressSrc, /Activity Log/);
  assert.doesNotMatch(progressSrc, /Recent Activity Timeline/);
});

test("AppShell removes header streak button and mounts NotificationBellButton", () => {
  const appShellSrc = readSrc("src/components/layout/AppShell.jsx");
  assert.match(appShellSrc, /import \{ NotificationBellButton \} from/);
  assert.match(appShellSrc, /<NotificationBellButton \/>/);
  assert.doesNotMatch(appShellSrc, /\{streakDays\}d\s*<\/button>/);
});

test("Course purchase flows emit student purchase notifications", () => {
  const paymentSrc = readSrc("src/lib/paymentHelpers.js");
  assert.match(paymentSrc, /createCoursePurchaseNotification\(/);

  const adminPurchasesSrc = readSrc("src/app/api/v1/admin/purchases/route.js");
  const adminPurchaseByIdSrc = readSrc("src/app/api/v1/admin/purchases/[id]/route.js");
  assert.match(adminPurchasesSrc, /createCoursePurchaseNotification\(/);
  assert.match(adminPurchaseByIdSrc, /createCoursePurchaseNotification\(/);
});

test("Notification routes enforce requireStudent/requireAdmin and AdminDashboardPage renders AdminNotificationsSection", () => {
  const studentList = readSrc("src/app/api/v1/notifications/route.js");
  const studentById = readSrc("src/app/api/v1/notifications/[id]/route.js");
  const adminList = readSrc("src/app/api/v1/admin/notifications/route.js");
  const adminById = readSrc("src/app/api/v1/admin/notifications/[id]/route.js");
  assert.ok((studentList.match(/\bawait\s+requireStudent\(/g) || []).length >= 2);
  assert.ok((studentById.match(/\bawait\s+requireStudent\(/g) || []).length >= 2);
  assert.ok((adminList.match(/\bawait\s+requireAdmin\(/g) || []).length >= 2);
  assert.match(adminById, /\bawait\s+requireAdmin\(/);

  const adminDashSrc = readSrc("src/features/admin/AdminDashboardPage.jsx");
  assert.match(adminDashSrc, /AdminNotificationsSection/);
  assert.match(adminDashSrc, /id:\s*"notifications"/);
});
