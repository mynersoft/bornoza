import crypto from "node:crypto";
import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import {
  buildAdminPurchaseFilter,
  escapeRegex,
  serializeAdminPurchase,
  validateAdminPurchaseActionInput,
  validateManualGrantInput,
} from "../../lib/adminPurchaseUtils.js";
import { verifyAndFinalizePaidOrder } from "../payments/sslcommerz.service.js";
import { createCoursePurchaseNotification } from "../notifications/notification.service.js";
import Course from "../../models/Course.js";
import CoursePurchase from "../../models/CoursePurchase.js";
import User from "../../models/User.js";

function assertObjectId(id, code = "INVALID_ID", label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, code, `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

async function hydratePurchaseDocs(docs = []) {
  if (!docs.length) return [];
  const userUids = [...new Set(docs.map((d) => String(d.userId || "")).filter(Boolean))];
  const userObjIds = [...new Set(docs.map((d) => d.userObjectId).filter(Boolean))];
  const courseIds = [...new Set(docs.map((d) => d.courseId).filter(Boolean))];

  const [users, courses] = await Promise.all([
    User.find({
      $or: [
        ...(userUids.length ? [{ firebaseUid: { $in: userUids } }] : []),
        ...(userObjIds.length ? [{ _id: { $in: userObjIds } }] : []),
      ],
    })
      .select("_id firebaseUid name email photoUrl")
      .lean(),
    courseIds.length
      ? Course.find({ _id: { $in: courseIds } })
          .select("_id title level price isPremium")
          .lean()
      : [],
  ]);

  const userMap = new Map();
  for (const u of users) {
    if (u.firebaseUid) userMap.set(String(u.firebaseUid), u);
    userMap.set(String(u._id), u);
  }
  const courseMap = new Map(courses.map((c) => [String(c._id), c]));

  return docs.map((d) => serializeAdminPurchase(d, userMap, courseMap));
}

export async function getAdminPurchasesSummary(now = new Date()) {
  const startOfToday = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const startOfMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));

  const [statusRows, revenueRows, topCoursesRows] = await Promise.all([
    CoursePurchase.aggregate([
      {
        $group: {
          _id: "$status",
          count: { $sum: 1 },
        },
      },
    ]),
    CoursePurchase.aggregate([
      { $match: { status: "paid" } },
      {
        $project: {
          amount: { $ifNull: ["$amount", 0] },
          effectiveDate: { $ifNull: ["$paidAt", "$createdAt"] },
        },
      },
      {
        $group: {
          _id: null,
          totalRevenue: { $sum: "$amount" },
          monthRevenue: {
            $sum: {
              $cond: [{ $gte: ["$effectiveDate", startOfMonth] }, "$amount", 0],
            },
          },
          todayRevenue: {
            $sum: {
              $cond: [{ $gte: ["$effectiveDate", startOfToday] }, "$amount", 0],
            },
          },
        },
      },
    ]),
    CoursePurchase.aggregate([
      { $match: { status: "paid" } },
      {
        $group: {
          _id: "$courseId",
          courseTitle: { $first: "$courseTitle" },
          salesCount: { $sum: 1 },
          revenue: { $sum: { $ifNull: ["$amount", 0] } },
        },
      },
      { $sort: { revenue: -1, salesCount: -1 } },
      { $limit: 5 },
    ]),
  ]);

  const statusMap = {};
  let totalOrders = 0;
  for (const row of statusRows) {
    const count = Number(row.count || 0);
    statusMap[String(row._id || "pending")] = count;
    totalOrders += count;
  }

  const rev = revenueRows[0] || {};

  return {
    totalRevenue: Math.round(Number(rev.totalRevenue || 0) * 100) / 100,
    monthRevenue: Math.round(Number(rev.monthRevenue || 0) * 100) / 100,
    todayRevenue: Math.round(Number(rev.todayRevenue || 0) * 100) / 100,
    totalOrders,
    paidCount: Number(statusMap.paid || 0),
    pendingCount: Number(statusMap.pending || 0),
    failedCount:
      Number(statusMap.failed || 0) + Number(statusMap.validation_failed || 0),
    cancelledCount: Number(statusMap.cancelled || 0),
    currency: "BDT",
    topCourses: topCoursesRows.map((c) => ({
      courseId: String(c._id || ""),
      courseTitle: String(c.courseTitle || "Course"),
      salesCount: Number(c.salesCount || 0),
      revenue: Math.round(Number(c.revenue || 0) * 100) / 100,
    })),
  };
}

export async function adminListPurchases({
  page = 1,
  limit = 20,
  search = "",
  status = "all",
  courseId = "",
} = {}) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 20));
  const skip = (safePage - 1) * safeLimit;

  let courseObjectId = "";
  const cleanCourseId = String(courseId || "").trim();
  if (cleanCourseId) {
    courseObjectId = assertObjectId(cleanCourseId, "INVALID_COURSE_ID", "course ID");
  }

  let matchedUserIds = [];
  const cleanSearch = typeof search === "string" ? search.trim() : "";
  if (cleanSearch) {
    const rx = new RegExp(escapeRegex(cleanSearch), "i");
    const matchedUsers = await User.find({
      $or: [{ name: rx }, { email: rx }, { firebaseUid: rx }],
    })
      .select("firebaseUid")
      .limit(100)
      .lean();
    matchedUserIds = matchedUsers.map((u) => u.firebaseUid).filter(Boolean);
  }

  const filter = buildAdminPurchaseFilter({
    search: cleanSearch,
    status,
    courseId: courseObjectId,
    matchedUserIds,
  });

  const [docs, total, summary, courses] = await Promise.all([
    CoursePurchase.find(filter)
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(safeLimit)
      .lean(),
    CoursePurchase.countDocuments(filter),
    getAdminPurchasesSummary(),
    Course.find({})
      .sort({ title: 1 })
      .select("_id title price isPremium isPublished level")
      .lean(),
  ]);

  const items = await hydratePurchaseDocs(docs);

  return {
    items,
    page: safePage,
    limit: safeLimit,
    total,
    totalPages: Math.max(1, Math.ceil(total / safeLimit)),
    summary,
    courses: courses.map((c) => ({
      id: String(c._id),
      title: String(c.title || "Course"),
      price: Number(c.price || 0),
      isPremium: Boolean(c.isPremium),
      isPublished: Boolean(c.isPublished),
      level: String(c.level || "Beginner"),
    })),
  };
}

export async function adminUpdatePurchaseStatus({
  purchaseId,
  body = {},
  adminUid = "",
} = {}) {
  const oid = assertObjectId(purchaseId, "INVALID_PURCHASE_ID", "purchase ID");
  const parsed = validateAdminPurchaseActionInput(body);
  if (!parsed.ok) {
    throw new AppError(400, parsed.code, parsed.message);
  }

  const existing = await CoursePurchase.findById(oid).lean();
  if (!existing) {
    throw new AppError(404, "PURCHASE_NOT_FOUND", "Purchase record not found.");
  }

  if (parsed.action === "reverify") {
    if (existing.status === "paid") {
      const [hydrated] = await hydratePurchaseDocs([existing]);
      return { purchase: hydrated, message: "Order is already verified and paid." };
    }
    if (!existing.valId) {
      throw new AppError(
        400,
        "MISSING_VAL_ID",
        "No SSLCOMMERZ val_id is recorded on this order. Use Mark as Paid if you verified payment manually."
      );
    }
    const verified = await verifyAndFinalizePaidOrder(existing, existing.valId);
    const [hydrated] = await hydratePurchaseDocs([verified]);
    const message =
      verified?.status === "paid"
        ? "Payment verified with SSLCOMMERZ and course access unlocked."
        : verified?.failureReason || "SSLCOMMERZ verification did not confirm payment.";
    return { purchase: hydrated, message };
  }

  const now = new Date();
  if (parsed.action === "mark_paid") {
    const updated = await CoursePurchase.findByIdAndUpdate(
      oid,
      {
        $set: {
          status: "paid",
          paidAt: existing.paidAt || now,
          validatedAt: now,
          failureReason: "",
          bankTranId: parsed.bankTranId || existing.bankTranId || "",
          cardIssuer: existing.cardIssuer || (existing.gateway === "manual" ? "Admin Grant" : "Admin Verified"),
          adminNote: parsed.note || existing.adminNote || "Approved by admin",
          updatedByAdminUid: String(adminUid || ""),
        },
      },
      { new: true }
    ).lean();
    try {
      await createCoursePurchaseNotification({
        userId: updated?.userId || existing.userId,
        courseId: updated?.courseId || existing.courseId,
        courseTitle: updated?.courseTitle || existing.courseTitle,
        amount: updated?.amount ?? existing.amount,
        currency: updated?.currency || existing.currency || "BDT",
        tranId: updated?.tranId || existing.tranId,
        manual: true,
      });
    } catch {
      // Non-blocking notification safeguard
    }
    const [hydrated] = await hydratePurchaseDocs([updated]);
    return {
      purchase: hydrated,
      message: "Order marked as paid and course access unlocked.",
    };
  }

  if (existing.status === "paid") {
    throw new AppError(
      409,
      "CANNOT_CANCEL_PAID_ORDER",
      "Paid orders cannot be cancelled directly from here."
    );
  }

  const updated = await CoursePurchase.findByIdAndUpdate(
    oid,
    {
      $set: {
        status: "cancelled",
        adminNote: parsed.note || existing.adminNote || "Cancelled by admin",
        failureReason: parsed.note || existing.failureReason || "Cancelled by administrator.",
        updatedByAdminUid: String(adminUid || ""),
      },
    },
    { new: true }
  ).lean();
  const [hydrated] = await hydratePurchaseDocs([updated]);
  return {
    purchase: hydrated,
    message: "Order marked as cancelled.",
  };
}

export async function adminCreateManualPurchase({ body = {}, adminUid = "" } = {}) {
  const parsed = validateManualGrantInput(body);
  if (!parsed.ok) {
    throw new AppError(400, parsed.code, parsed.message);
  }

  const courseOid = assertObjectId(parsed.courseId, "INVALID_COURSE_ID", "course ID");
  const identifier = parsed.studentIdentifier;

  const userQuery = mongoose.Types.ObjectId.isValid(identifier)
    ? { _id: new mongoose.Types.ObjectId(identifier) }
    : {
        $or: [
          { email: new RegExp(`^${escapeRegex(identifier)}$`, "i") },
          { firebaseUid: identifier },
        ],
      };

  const [student, course] = await Promise.all([
    User.findOne(userQuery).lean(),
    Course.findById(courseOid).lean(),
  ]);

  if (!student) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "No student found matching that email or ID.");
  }
  if (!course) {
    throw new AppError(404, "COURSE_NOT_FOUND", "Course not found.");
  }

  const existingPaid = await CoursePurchase.exists({
    userId: student.firebaseUid,
    courseId: course._id,
    status: "paid",
  });
  if (existingPaid) {
    throw new AppError(
      409,
      "ALREADY_PURCHASED",
      "This student already has a paid enrollment for this course."
    );
  }

  const now = new Date();
  const amount =
    parsed.amount !== null ? parsed.amount : Math.max(0, Number(course.price || 0));
  const tranId = `ADM_${Date.now().toString(36).toUpperCase()}_${crypto
    .randomBytes(3)
    .toString("hex")
    .toUpperCase()}`;

  const created = await CoursePurchase.create({
    userId: student.firebaseUid,
    userObjectId: student._id,
    courseId: course._id,
    courseTitle: course.title,
    tranId,
    gateway: "manual",
    status: "paid",
    amount,
    currency: "BDT",
    cardType: "MANUAL",
    cardIssuer: parsed.paymentMethod,
    storeAmount: amount,
    adminNote: parsed.note || "Manual admin enrollment",
    updatedByAdminUid: String(adminUid || ""),
    paidAt: now,
    validatedAt: now,
  });

  try {
    await createCoursePurchaseNotification({
      userId: student.firebaseUid,
      courseId: course._id,
      courseTitle: course.title,
      amount,
      currency: "BDT",
      tranId,
      manual: true,
    });
  } catch {
    // Non-blocking notification safeguard
  }

  const [hydrated] = await hydratePurchaseDocs([created.toObject()]);
  return {
    purchase: hydrated,
    message: `Course unlocked for ${student.name || student.email}.`,
  };
}
