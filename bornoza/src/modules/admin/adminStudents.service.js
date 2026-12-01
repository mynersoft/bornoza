import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import {
  buildAdminStudentSearchFilter,
  normalizeAccountStatus,
  normalizeSubscriptionInput,
  normalizeUserRole,
  serializeAdminStudentSummary,
} from "../../lib/adminStudentUtils.js";
import { buildStudentDashboardData } from "../student/student.service.js";
import User from "../../models/User.js";
import UserVocabularyProgress from "../../models/UserVocabularyProgress.js";
import UserPatternProgress from "../../models/UserPatternProgress.js";
import UserReadingProgress from "../../models/UserReadingProgress.js";
import CoursePurchase from "../../models/CoursePurchase.js";

function assertStudentObjectId(id) {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", "Invalid student ID.");
  }
  return new mongoose.Types.ObjectId(String(id));
}

export async function adminListStudents({
  page = 1,
  limit = 20,
  search = "",
  accountStatus = "all",
  subscriptionStatus = "all",
  role = "student",
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  const filter = buildAdminStudentSearchFilter({
    search,
    accountStatus,
    subscriptionStatus,
    role,
  });

  const [students, total, statusCountsAgg, premiumActiveCount, adminCount] = await Promise.all([
    User.find(filter)
      .sort({ lastLoginAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    User.countDocuments(filter),
    User.aggregate([
      { $match: { role: "student" } },
      { $group: { _id: "$status", count: { $sum: 1 } } },
    ]),
    User.countDocuments({
      role: "student",
      subscriptionStatus: { $in: ["active", "trial"] },
    }),
    User.countDocuments({ role: "admin" }),
  ]);

  const counts = {
    totalStudents: 0,
    activeCount: 0,
    suspendedCount: 0,
    deactivatedCount: 0,
    premiumActiveCount,
    adminCount,
  };
  for (const row of statusCountsAgg) {
    const c = Number(row.count || 0);
    counts.totalStudents += c;
    if (row._id === "active") counts.activeCount = c;
    else if (row._id === "suspended") counts.suspendedCount = c;
    else if (row._id === "deactivated") counts.deactivatedCount = c;
  }

  const uids = students.map((u) => u.firebaseUid).filter(Boolean);
  let vocabByUid = new Map();
  let patternByUid = new Map();
  let readingByUid = new Map();

  if (uids.length > 0) {
    const [vocabAgg, patternAgg, readingAgg] = await Promise.all([
      UserVocabularyProgress.aggregate([
        { $match: { userId: { $in: uids }, learnedAt: { $ne: null } } },
        { $group: { _id: "$userId", count: { $sum: 1 } } },
      ]),
      UserPatternProgress.aggregate([
        { $match: { userId: { $in: uids }, isCompleted: true } },
        { $group: { _id: "$userId", count: { $sum: 1 } } },
      ]),
      UserReadingProgress.aggregate([
        { $match: { userId: { $in: uids } } },
        {
          $group: {
            _id: "$userId",
            completedCount: {
              $sum: { $cond: [{ $eq: ["$status", "completed"] }, 1, 0] },
            },
            totalSeconds: { $sum: { $ifNull: ["$totalSeconds", 0] } },
          },
        },
      ]),
    ]);

    vocabByUid = new Map(vocabAgg.map((r) => [r._id, Number(r.count || 0)]));
    patternByUid = new Map(patternAgg.map((r) => [r._id, Number(r.count || 0)]));
    readingByUid = new Map(
      readingAgg.map((r) => [
        r._id,
        {
          completedCount: Number(r.completedCount || 0),
          minutes: Math.round(Number(r.totalSeconds || 0) / 60),
        },
      ])
    );
  }

  const items = students.map((u) => {
    const rd = readingByUid.get(u.firebaseUid);
    return serializeAdminStudentSummary(u, {
      vocabularyLearned: vocabByUid.get(u.firebaseUid) || 0,
      patternsPracticed: patternByUid.get(u.firebaseUid) || 0,
      readingCompleted: rd?.completedCount || 0,
      readingMinutes: rd?.minutes || 0,
    });
  });

  return {
    items,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    counts,
  };
}

export async function adminGetStudentDetail(studentId) {
  const objectId = assertStudentObjectId(studentId);
  const userDoc = await User.findById(objectId).lean();
  if (!userDoc) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found.");
  }

  const [dashboard, purchaseDocs] = await Promise.all([
    buildStudentDashboardData({ userDoc }),
    CoursePurchase.find({ userId: userDoc.firebaseUid })
      .sort({ createdAt: -1 })
      .limit(25)
      .lean(),
  ]);
  const summary = serializeAdminStudentSummary(userDoc, {
    vocabularyLearned: dashboard.stats?.vocabularyLearned || 0,
    patternsPracticed: dashboard.stats?.patternsPracticed || 0,
    readingCompleted: dashboard.stats?.readingPassagesCompleted || 0,
    readingMinutes: dashboard.stats?.readingMinutes || 0,
  });

  return {
    student: summary,
    stats: dashboard.stats,
    readingReport: dashboard.readingReport,
    courseReport: dashboard.courseReport,
    coursePurchases: purchaseDocs.map((doc) => ({
      purchaseId: String(doc._id),
      tranId: String(doc.tranId || ""),
      courseId: String(doc.courseId || ""),
      courseTitle: String(doc.courseTitle || "Course"),
      gateway: String(doc.gateway || "sslcommerz"),
      status: String(doc.status || "pending"),
      amount: Math.max(0, Number(doc.amount || 0)),
      currency: String(doc.currency || "BDT"),
      cardType: String(doc.cardType || ""),
      cardIssuer: String(doc.cardIssuer || ""),
      paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
      createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    })),
    streakCalendar: {
      currentStreak: dashboard.stats?.streakDays || 0,
      longestStreak: dashboard.streakCalendar?.longestStreak || 0,
      totalActiveDays: dashboard.streakCalendar?.totalActiveDays || 0,
    },
  };
}

export async function adminUpdateStudentAccountStatus({ studentId, status, adminUid }) {
  const objectId = assertStudentObjectId(studentId);
  const nextStatus = normalizeAccountStatus(status);
  if (!nextStatus) {
    throw new AppError(
      400,
      "INVALID_ACCOUNT_STATUS",
      "Account status must be active, suspended, or deactivated."
    );
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found.");
  }
  if (existing.role === "admin" || (adminUid && existing.firebaseUid === adminUid)) {
    throw new AppError(403, "CANNOT_MODIFY_ADMIN", "Administrator account status cannot be changed here.");
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    { $set: { status: nextStatus } },
    { new: true }
  ).lean();

  return {
    student: serializeAdminStudentSummary(updated),
  };
}

export async function adminUpdateStudentRole({ studentId, role, adminUid = "" }) {
  const objectId = assertStudentObjectId(studentId);
  const nextRole = normalizeUserRole(role);
  if (!nextRole) {
    throw new AppError(400, "INVALID_ROLE", "Role must be either student or admin.");
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "User not found.");
  }

  if (adminUid && existing.firebaseUid === adminUid && nextRole !== "admin") {
    throw new AppError(403, "CANNOT_DEMOTE_SELF", "You cannot remove your own admin access.");
  }

  const protectedAdminEmails = (process.env.ADMIN_EMAILS || "")
    .split(",")
    .map((e) => e.trim().toLowerCase())
    .filter(Boolean);
  if (
    nextRole !== "admin" &&
    existing.email &&
    protectedAdminEmails.includes(String(existing.email).toLowerCase())
  ) {
    throw new AppError(
      403,
      "PROTECTED_ADMIN_EMAIL",
      "Root ADMIN_EMAILS accounts cannot be demoted from the dashboard."
    );
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    { $set: { role: nextRole } },
    { new: true }
  ).lean();

  return {
    student: serializeAdminStudentSummary(updated),
  };
}

export async function adminUpdateStudentSubscription({ studentId, body = {} }) {
  const objectId = assertStudentObjectId(studentId);
  const parsed = normalizeSubscriptionInput(body);
  if (!parsed.ok) {
    throw new AppError(400, parsed.code, parsed.message);
  }

  const existing = await User.findById(objectId).lean();
  if (!existing) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student not found.");
  }

  const updated = await User.findByIdAndUpdate(
    objectId,
    {
      $set: {
        subscriptionStatus: parsed.subscriptionStatus,
        subscriptionPlan: parsed.subscriptionPlan,
        subscriptionExpiresAt: parsed.subscriptionExpiresAt,
      },
    },
    { new: true }
  ).lean();

  return {
    student: serializeAdminStudentSummary(updated),
  };
}
