import { serializeAdminStudentSummary } from "@/lib/adminStudentUtils";
import { assertStudentObjectId } from "@/lib/adminStudents";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import { buildStudentDashboardData } from "@/lib/studentHelpers";
import CoursePurchase from "@/models/CoursePurchase";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminGetStudentDetail(studentId) {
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

export async function GET(_req, context) {
  try {
    const auth = await requireAdmin(_req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const data = await adminGetStudentDetail(resolved?.id);
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/admin/students/[id] ERROR:", error, "Request failed.");
  }
}
