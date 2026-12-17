import { buildAdminStudentSearchFilter, serializeAdminStudentSummary } from "@/lib/adminStudentUtils";
import { connectDB } from "@/lib/connectDB";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import User from "@/models/User";
import UserPatternProgress from "@/models/UserPatternProgress";
import UserReadingProgress from "@/models/UserReadingProgress";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListStudents({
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

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
      const { searchParams } = new URL(req.url);
      const data = await adminListStudents({
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 20,
        search: searchParams.get("search") || "",
        accountStatus: searchParams.get("status") || "all",
        subscriptionStatus: searchParams.get("subscriptionStatus") || "all",
        role: searchParams.get("role") || "student",
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/admin/students ERROR:", error, "Request failed.");
  }
}
