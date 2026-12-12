import { connectDB, runBounded } from "../../lib/db.js";
import {
  buildAnalyticsBuckets,
  formatUtcDateKey,
  formatUtcMonthKey,
  getUtcWeekStart,
} from "../../lib/adminSettingsUtils.js";
import User from "../../models/User.js";
import CoursePurchase from "../../models/CoursePurchase.js";
import AiUsageLog from "../../models/AiUsageLog.js";
import VocabularyDailyActivity from "../../models/VocabularyDailyActivity.js";
import ReadingDailyActivity from "../../models/ReadingDailyActivity.js";
import UserPatternProgress from "../../models/UserPatternProgress.js";
import VocabularySpeakingSession from "../../models/VocabularySpeakingSession.js";
import Course from "../../models/Course.js";
import Vocabulary from "../../models/Vocabulary.js";
import ReadingPassage from "../../models/ReadingPassage.js";
import Pattern from "../../models/Pattern.js";

function resolveBucketKey(dateValue, range) {
  const d = new Date(dateValue);
  if (Number.isNaN(d.getTime())) return null;
  if (range === "monthly") return formatUtcMonthKey(d);
  if (range === "weekly") return formatUtcDateKey(getUtcWeekStart(d));
  return formatUtcDateKey(d);
}

export async function getAdminAnalytics({ range = "daily", now = new Date() } = {}) {
  await connectDB();
  const { range: safeRange, buckets } = buildAnalyticsBuckets({ range, now });
  const rangeStart = buckets[0].start;
  const rangeStartDateKey = formatUtcDateKey(rangeStart);

  const [
    usersInWindow,
    paidPurchasesInWindow,
    aiLogsInWindow,
    vocabDailyRows,
    readingDailyRows,
    patternRows,
    speakingRows,
    totalStudents,
    activeStudents,
    premiumStudents,
    totalCourses,
    publishedWords,
    publishedPassages,
    totalPatterns,
    topCoursesAgg,
  ] = await runBounded([
    () => User.find({ role: "student", createdAt: { $gte: rangeStart } })
      .select("createdAt")
      .lean(),
    () => CoursePurchase.find({
      status: "paid",
      $or: [{ paidAt: { $gte: rangeStart } }, { createdAt: { $gte: rangeStart } }],
    })
      .select("amount paidAt createdAt")
      .lean(),
    () => AiUsageLog.find({ createdAt: { $gte: rangeStart } })
      .select("createdAt totalTokens estimatedCostUsd status")
      .lean(),
    () => VocabularyDailyActivity.find({ date: { $gte: rangeStartDateKey } })
      .select("userId date newWords reviewedWords quizCount")
      .lean(),
    () => ReadingDailyActivity.find({ date: { $gte: rangeStartDateKey } })
      .select("userId date readingSeconds")
      .lean(),
    () => UserPatternProgress.find({ updatedAt: { $gte: rangeStart }, isCompleted: true })
      .select("userId updatedAt")
      .lean(),
    () => VocabularySpeakingSession.find({ createdAt: { $gte: rangeStart } })
      .select("userId createdAt")
      .lean(),
    () => User.countDocuments({ role: "student" }),
    () => User.countDocuments({ role: "student", status: "active" }),
    () => User.countDocuments({ role: "student", subscriptionStatus: { $in: ["active", "trial"] } }),
    () => Course.countDocuments({ isPublished: true }),
    () => Vocabulary.countDocuments({ isPublished: true }),
    () => ReadingPassage.countDocuments({ isPublished: true }),
    () => Pattern.countDocuments(),
    () => CoursePurchase.aggregate([
      { $match: { status: "paid" } },
      {
        $group: {
          _id: "$courseId",
          courseTitle: { $first: "$courseTitle" },
          orders: { $sum: 1 },
          revenue: { $sum: { $ifNull: ["$amount", 0] } },
        },
      },
      { $sort: { revenue: -1, orders: -1 } },
      { $limit: 5 },
    ]),
  ], 3);

  const bucketMap = new Map(
    buckets.map((b) => [
      b.key,
      {
        key: b.key,
        label: b.label,
        newUsers: 0,
        activeSet: new Set(),
        paidOrders: 0,
        revenueBdt: 0,
        aiRequests: 0,
        aiTokens: 0,
        aiCostUsd: 0,
        lessonsOrWordsEngaged: 0,
      },
    ])
  );

  for (const u of usersInWindow) {
    const key = resolveBucketKey(u.createdAt, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) target.newUsers += 1;
  }

  for (const p of paidPurchasesInWindow) {
    const key = resolveBucketKey(p.paidAt || p.createdAt, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      target.paidOrders += 1;
      target.revenueBdt += Number(p.amount || 0);
    }
  }

  for (const log of aiLogsInWindow) {
    const key = resolveBucketKey(log.createdAt, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      target.aiRequests += 1;
      target.aiTokens += Number(log.totalTokens || 0);
      target.aiCostUsd += Number(log.estimatedCostUsd || 0);
    }
  }

  for (const row of vocabDailyRows) {
    const key = resolveBucketKey(`${row.date}T00:00:00Z`, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      if (row.userId) target.activeSet.add(String(row.userId));
      target.lessonsOrWordsEngaged +=
        Number(row.newWords || 0) + Number(row.reviewedWords || 0) + Number(row.quizCount || 0);
    }
  }

  for (const row of readingDailyRows) {
    const key = resolveBucketKey(`${row.date}T00:00:00Z`, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      if (row.userId) target.activeSet.add(String(row.userId));
      if (Number(row.readingSeconds || 0) > 0) target.lessonsOrWordsEngaged += 1;
    }
  }

  for (const row of patternRows) {
    const key = resolveBucketKey(row.updatedAt, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      if (row.userId) target.activeSet.add(String(row.userId));
      target.lessonsOrWordsEngaged += 1;
    }
  }

  for (const row of speakingRows) {
    const key = resolveBucketKey(row.createdAt, safeRange);
    const target = key ? bucketMap.get(key) : null;
    if (target) {
      if (row.userId) target.activeSet.add(String(row.userId));
      target.lessonsOrWordsEngaged += 1;
    }
  }

  const series = buckets.map((b) => {
    const row = bucketMap.get(b.key);
    return {
      key: row.key,
      label: row.label,
      newUsers: row.newUsers,
      activeLearners: row.activeSet.size,
      paidOrders: row.paidOrders,
      revenueBdt: Math.round(row.revenueBdt * 100) / 100,
      aiRequests: row.aiRequests,
      aiTokens: row.aiTokens,
      aiCostUsd: Number(row.aiCostUsd.toFixed(5)),
      learningEvents: row.lessonsOrWordsEngaged,
    };
  });

  const totals = series.reduce(
    (acc, item) => ({
      newUsers: acc.newUsers + item.newUsers,
      paidOrders: acc.paidOrders + item.paidOrders,
      revenueBdt: Math.round((acc.revenueBdt + item.revenueBdt) * 100) / 100,
      aiRequests: acc.aiRequests + item.aiRequests,
      aiTokens: acc.aiTokens + item.aiTokens,
      aiCostUsd: Number((acc.aiCostUsd + item.aiCostUsd).toFixed(5)),
      learningEvents: acc.learningEvents + item.learningEvents,
    }),
    {
      newUsers: 0,
      paidOrders: 0,
      revenueBdt: 0,
      aiRequests: 0,
      aiTokens: 0,
      aiCostUsd: 0,
      learningEvents: 0,
    }
  );

  return {
    generatedAt: now.toISOString(),
    range: safeRange,
    summary: {
      totalStudents,
      activeStudents,
      premiumStudents,
      publishedCourses: totalCourses,
      publishedWords,
      publishedPassages,
      totalPatterns,
      ...totals,
    },
    series,
    topCourses: topCoursesAgg.map((c) => ({
      courseId: String(c._id || ""),
      courseTitle: String(c.courseTitle || "Course"),
      orders: Number(c.orders || 0),
      revenueBdt: Math.round(Number(c.revenue || 0) * 100) / 100,
    })),
  };
}
