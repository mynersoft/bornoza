import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  buildAdminPurchaseFilter,
  normalizePurchaseStatusFilter,
  serializeAdminPurchase,
  summarizePurchasesRevenue,
  validateAdminPurchaseActionInput,
  validateManualGrantInput,
} from "../src/lib/adminPurchaseUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("normalizePurchaseStatusFilter and buildAdminPurchaseFilter prevent injection and handle search", () => {
  assert.equal(normalizePurchaseStatusFilter("PAID"), "paid");
  assert.equal(normalizePurchaseStatusFilter("validation_failed"), "validation_failed");
  assert.equal(normalizePurchaseStatusFilter("unknown_status"), "all");

  const filter = buildAdminPurchaseFilter({
    search: "EAI_123+test",
    status: "paid",
    courseId: "65f0a1b2c3d4e5f6a7b8c9d0",
    matchedUserIds: ["uid-1", "uid-2"],
  });
  assert.equal(filter.status, "paid");
  assert.equal(filter.courseId, "65f0a1b2c3d4e5f6a7b8c9d0");
  assert.ok(Array.isArray(filter.$or));
  assert.ok(filter.$or.some((clause) => clause.userId && Array.isArray(clause.userId.$in)));
});

test("summarizePurchasesRevenue computes non-negative totals, windows, and top courses", () => {
  const now = new Date("2026-11-28T10:00:00Z");
  const summary = summarizePurchasesRevenue({
    now,
    rows: [
      {
        courseId: "c1",
        courseTitle: "Spoken English Mastery",
        status: "paid",
        amount: 990,
        paidAt: "2026-11-28T05:00:00Z",
      },
      {
        courseId: "c1",
        courseTitle: "Spoken English Mastery",
        status: "paid",
        amount: 990,
        paidAt: "2026-11-10T05:00:00Z",
      },
      {
        courseId: "c2",
        courseTitle: "IELTS Speaking Bootcamp",
        status: "paid",
        amount: 1490,
        paidAt: "2026-10-15T05:00:00Z",
      },
      {
        courseId: "c2",
        courseTitle: "IELTS Speaking Bootcamp",
        status: "pending",
        amount: 1490,
        createdAt: "2026-11-28T09:00:00Z",
      },
      {
        courseId: "c2",
        courseTitle: "IELTS Speaking Bootcamp",
        status: "validation_failed",
        amount: 1490,
        createdAt: "2026-11-27T09:00:00Z",
      },
      {
        courseId: "c1",
        courseTitle: "Spoken English Mastery",
        status: "cancelled",
        amount: 990,
        createdAt: "2026-11-26T09:00:00Z",
      },
    ],
  });

  assert.equal(summary.totalRevenue, 3470);
  assert.equal(summary.monthRevenue, 1980);
  assert.equal(summary.todayRevenue, 990);
  assert.equal(summary.totalOrders, 6);
  assert.equal(summary.paidCount, 3);
  assert.equal(summary.pendingCount, 1);
  assert.equal(summary.failedCount, 1);
  assert.equal(summary.cancelledCount, 1);
  assert.equal(summary.topCourses[0].courseId, "c1");
  assert.equal(summary.topCourses[0].revenue, 1980);
  assert.equal(summary.topCourses[0].salesCount, 2);
});

test("serializeAdminPurchase hydrates user and course without leaking gatewayUrl or sessionKey", () => {
  const userMap = new Map([
    [
      "uid-abc",
      {
        _id: "u1",
        firebaseUid: "uid-abc",
        name: "Mahir Hasan",
        email: "mahir@example.com",
        photoUrl: "https://cdn.example.com/a.jpg",
      },
    ],
  ]);
  const courseMap = new Map([
    ["c1", { _id: "c1", title: "Spoken English Mastery", level: "Beginner", price: 990 }],
  ]);

  const serialized = serializeAdminPurchase(
    {
      _id: "p1",
      userId: "uid-abc",
      userObjectId: "u1",
      courseId: "c1",
      courseTitle: "Spoken English Mastery",
      tranId: "EAI_1234",
      gateway: "sslcommerz",
      status: "paid",
      amount: 990,
      currency: "bdt",
      sessionKey: "SECRET_SESSION_KEY",
      gatewayUrl: "https://sandbox.sslcommerz.com/secret",
      cardIssuer: "bKash",
    },
    userMap,
    courseMap
  );

  assert.equal(serialized.studentName, "Mahir Hasan");
  assert.equal(serialized.studentEmail, "mahir@example.com");
  assert.equal(serialized.currency, "BDT");
  assert.equal("sessionKey" in serialized, false);
  assert.equal("gatewayUrl" in serialized, false);
});

test("validateAdminPurchaseActionInput and validateManualGrantInput enforce allowlists and bounds", () => {
  assert.equal(validateAdminPurchaseActionInput({ action: "mark_paid" }).ok, true);
  assert.equal(validateAdminPurchaseActionInput({ action: "reverify" }).ok, true);
  assert.equal(validateAdminPurchaseActionInput({ action: "delete_all" }).ok, false);

  assert.equal(
    validateManualGrantInput({ studentEmail: "a@b.com", courseId: "c1", amount: 500 }).ok,
    true
  );
  assert.equal(validateManualGrantInput({ studentEmail: "", courseId: "c1" }).ok, false);
  assert.equal(validateManualGrantInput({ studentEmail: "a@b.com", courseId: "c1", amount: -10 }).ok, false);
});

test("Admin purchase API routes enforce withAdmin authentication", () => {
  const adminV1Src = fs.readFileSync(
    path.join(__dirname, "../src/lib/handlers/adminV1.handlers.js"),
    "utf8"
  );
  assert.match(adminV1Src, /export const getAdminV1Purchases = withAdmin\(/);
  assert.match(adminV1Src, /export const postAdminV1Purchase = withAdmin\(/);
  assert.match(adminV1Src, /export const patchAdminV1PurchaseById = withAdmin\(/);
  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/v1/admin/purchases/route.js")));
  assert.ok(fs.existsSync(path.join(__dirname, "../src/app/api/v1/admin/purchases/[id]/route.js")));
});
