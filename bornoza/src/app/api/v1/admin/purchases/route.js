import mongoose from "mongoose";
import crypto from "node:crypto";
import { buildAdminPurchaseFilter, escapeRegex, validateManualGrantInput } from "@/lib/adminPurchaseUtils";
import { assertObjectId, getAdminPurchasesSummary, hydratePurchaseDocs } from "@/lib/adminPurchases";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { createCoursePurchaseNotification } from "@/lib/notificationHelpers";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import Course from "@/models/Course";
import CoursePurchase from "@/models/CoursePurchase";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminListPurchases({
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

async function adminCreateManualPurchase({ body = {}, adminUid = "" } = {}) {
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

export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;
    await connectDB();
      const { searchParams } = new URL(req.url);
      const data = await adminListPurchases({
        page: Number(searchParams.get("page")) || 1,
        limit: Number(searchParams.get("limit")) || 20,
        search: searchParams.get("search") || "",
        status: searchParams.get("status") || "all",
        courseId: searchParams.get("courseId") || "",
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/admin/purchases ERROR:", error, "Request failed.");
  }
}

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
      const body = await req.json().catch(() => ({}));
      const data = await adminCreateManualPurchase({
        body,
        adminUid: adminUid || "",
      });
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/v1/admin/purchases ERROR:", error, "Request failed.");
  }
}
