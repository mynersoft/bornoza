import mongoose from "mongoose";
import { serializeAdminPurchase } from "./adminPurchaseUtils.js";
import { AppError } from "./errors.js";
import Course from "../models/Course.js";
import CoursePurchase from "../models/CoursePurchase.js";
import User from "../models/User.js";

export function assertObjectId(id, code = "INVALID_ID", label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, code, `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

export async function hydratePurchaseDocs(docs = []) {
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
