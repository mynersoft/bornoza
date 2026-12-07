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
  const sslSrc = readSrc("src/modules/payments/sslcommerz.service.js");
  assert.match(sslSrc, /createCoursePurchaseNotification\(/);

  const adminPurchasesSrc = readSrc("src/modules/admin/adminPurchases.service.js");
  assert.match(adminPurchasesSrc, /createCoursePurchaseNotification\(/);
});

test("Notification handlers enforce withAuth/withAdmin and AdminDashboardPage renders AdminNotificationsSection", () => {
  const handlerSrc = readSrc("src/lib/handlers/notification.handlers.js");
  assert.match(handlerSrc, /getStudentNotifications\s*=\s*withAuth\(/);
  assert.match(handlerSrc, /patchStudentNotificationsReadAll\s*=\s*withAuth\(/);
  assert.match(handlerSrc, /getAdminV1Notifications\s*=\s*withAdmin\(/);
  assert.match(handlerSrc, /postAdminV1Notifications\s*=\s*withAdmin\(/);
  assert.match(handlerSrc, /deleteAdminV1NotificationById\s*=\s*withAdmin\(/);

  const adminDashSrc = readSrc("src/features/admin/AdminDashboardPage.jsx");
  assert.match(adminDashSrc, /AdminNotificationsSection/);
  assert.match(adminDashSrc, /id:\s*"notifications"/);
});
