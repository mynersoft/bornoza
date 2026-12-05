import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAdminStudentSearchFilter,
  normalizeUserRole,
} from "../src/lib/adminStudentUtils.js";
import {
  DEFAULT_SITE_SETTINGS,
  buildAnalyticsBuckets,
  isValidAssetOrHttpUrl,
  normalizeAnalyticsRange,
  normalizeSiteSettingsPatch,
} from "../src/lib/adminSettingsUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("normalizeUserRole strictly allows student or admin only", () => {
  assert.equal(normalizeUserRole("admin"), "admin");
  assert.equal(normalizeUserRole("STUDENT"), "student");
  assert.equal(normalizeUserRole("  Admin  "), "admin");
  assert.equal(normalizeUserRole("superuser"), null);
  assert.equal(normalizeUserRole(""), null);
});

test("buildAdminStudentSearchFilter handles student, admin, and all role filters", () => {
  const defaultFilter = buildAdminStudentSearchFilter({});
  assert.equal(defaultFilter.role, "student");

  const adminFilter = buildAdminStudentSearchFilter({ role: "admin", search: "owner" });
  assert.equal(adminFilter.role, "admin");
  assert.equal(adminFilter.$and.length, 1);

  const allFilter = buildAdminStudentSearchFilter({ role: "all" });
  assert.equal("role" in allFilter, false);
});

test("normalizeSiteSettingsPatch validates SEO fields, supportEmail, ogImageUrl, and features", () => {
  const updated = normalizeSiteSettingsPatch(DEFAULT_SITE_SETTINGS, {
    siteName: "Bornoza Academy",
    seoTitle: "Bornoza — Spoken English & IELTS",
    supportEmail: "team@bornoza.com",
    ogImageUrl: "/og-image.png",
    maintenanceMode: true,
    registrationEnabled: false,
    features: {
      coursesEnabled: false,
      aiSpeakingEnabled: true,
      unknownKeyShouldBeIgnored: true,
    },
  });

  assert.equal(updated.siteName, "Bornoza Academy");
  assert.equal(updated.seoTitle, "Bornoza — Spoken English & IELTS");
  assert.equal(updated.supportEmail, "team@bornoza.com");
  assert.equal(updated.ogImageUrl, "/og-image.png");
  assert.equal(updated.maintenanceMode, true);
  assert.equal(updated.registrationEnabled, false);
  assert.equal(updated.features.coursesEnabled, false);
  assert.equal(updated.features.aiSpeakingEnabled, true);
  assert.equal("unknownKeyShouldBeIgnored" in updated.features, false);

  assert.throws(
    () => normalizeSiteSettingsPatch(DEFAULT_SITE_SETTINGS, { supportEmail: "not-an-email" }),
    /valid email address/i
  );

  assert.throws(
    () => normalizeSiteSettingsPatch(DEFAULT_SITE_SETTINGS, { ogImageUrl: "javascript:alert(1)" }),
    /OG image URL/i
  );

  assert.throws(
    () => normalizeSiteSettingsPatch(DEFAULT_SITE_SETTINGS, { siteName: { $ne: "" } }),
    /Invalid string field value/i
  );

  assert.equal(isValidAssetOrHttpUrl("https://cdn.bornoza.com/banner.png").ok, true);
  assert.equal(isValidAssetOrHttpUrl("//evil.example.com/a.png").ok, false);
  assert.equal(isValidAssetOrHttpUrl("/../etc/passwd").ok, false);
});

test("buildAnalyticsBuckets builds 14 daily, 8 weekly, and 6 monthly buckets", () => {
  const fixedNow = new Date("2026-06-15T12:00:00Z");

  assert.equal(normalizeAnalyticsRange("WEEKLY"), "weekly");
  assert.equal(normalizeAnalyticsRange("invalid"), "daily");

  const daily = buildAnalyticsBuckets({ range: "daily", now: fixedNow });
  assert.equal(daily.range, "daily");
  assert.equal(daily.buckets.length, 14);
  assert.equal(daily.buckets[13].key, "2026-06-15");

  const weekly = buildAnalyticsBuckets({ range: "weekly", now: fixedNow });
  assert.equal(weekly.range, "weekly");
  assert.equal(weekly.buckets.length, 8);
  assert.equal(weekly.buckets[7].key, "2026-06-15");

  const monthly = buildAnalyticsBuckets({ range: "monthly", now: fixedNow });
  assert.equal(monthly.range, "monthly");
  assert.equal(monthly.buckets.length, 6);
  assert.equal(monthly.buckets[5].key, "2026-06");
});

test("Admin role, analytics, and settings routes are protected by withAdmin", () => {
  const src = fs.readFileSync(path.join(__dirname, "../src/lib/handlers/adminV1.handlers.js"), "utf8");
  for (const handlerName of [
    "patchAdminV1StudentRole",
    "getAdminV1Analytics",
    "getAdminV1Settings",
    "patchAdminV1Settings",
  ]) {
    const idx = src.indexOf(handlerName);
    assert.notEqual(idx, -1, `Expected handler ${handlerName} in adminV1.handlers.js`);
    const slice = src.slice(idx, idx + 220);
    assert.match(slice, /withAdmin\(/, `Handler ${handlerName} must enforce withAdmin`);
  }
});

test("Auth middleware classifies project mismatch, expired, and revoked tokens cleanly", () => {
  const authSrc = fs.readFileSync(path.join(__dirname, "../src/middleware/auth.js"), "utf8");
  assert.match(authSrc, /FIREBASE_PROJECT_MISMATCH/);
  assert.match(authSrc, /TOKEN_EXPIRED/);
  assert.match(authSrc, /TOKEN_REVOKED/);

  const healthSrc = fs.readFileSync(path.join(__dirname, "../src/lib/handlers/health.handlers.js"), "utf8");
  assert.match(healthSrc, /firebaseProjectId/);
});
