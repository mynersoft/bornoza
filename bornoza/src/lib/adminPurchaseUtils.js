export const PURCHASE_STATUSES = [
  "paid",
  "pending",
  "failed",
  "cancelled",
  "validation_failed",
];

export const PURCHASE_FILTER_STATUSES = ["all", ...PURCHASE_STATUSES];

export const PURCHASE_ADMIN_ACTIONS = ["mark_paid", "mark_cancelled", "reverify"];

export function escapeRegex(raw) {
  return String(raw || "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function normalizePurchaseStatusFilter(raw) {
  const val = String(raw || "all").trim().toLowerCase();
  if (PURCHASE_FILTER_STATUSES.includes(val)) {
    return val;
  }
  return "all";
}

export function buildAdminPurchaseFilter({
  search = "",
  status = "all",
  courseId = "",
  matchedUserIds = [],
} = {}) {
  const query = {};
  const normStatus = normalizePurchaseStatusFilter(status);
  if (normStatus !== "all") {
    query.status = normStatus;
  }

  const cleanCourseId = String(courseId || "").trim();
  if (cleanCourseId) {
    query.courseId = cleanCourseId;
  }

  const cleanSearch = typeof search === "string" ? search.trim() : "";
  if (cleanSearch) {
    const rx = new RegExp(escapeRegex(cleanSearch), "i");
    const orClauses = [
      { tranId: rx },
      { courseTitle: rx },
      { bankTranId: rx },
      { valId: rx },
      { cardIssuer: rx },
      { cardType: rx },
      { userId: rx },
    ];
    if (Array.isArray(matchedUserIds) && matchedUserIds.length > 0) {
      orClauses.push({ userId: { $in: matchedUserIds } });
    }
    query.$or = orClauses;
  }

  return query;
}

export function serializeAdminPurchase(doc, userMap = new Map(), courseMap = new Map()) {
  if (!doc) return null;
  const userKey = String(doc.userId || "");
  const userObjKey = doc.userObjectId ? String(doc.userObjectId) : "";
  const user = userMap.get(userKey) || (userObjKey ? userMap.get(userObjKey) : null) || null;

  const courseKey = doc.courseId ? String(doc.courseId) : "";
  const course = courseMap.get(courseKey) || null;

  return {
    purchaseId: String(doc._id),
    tranId: String(doc.tranId || ""),
    userId: userKey,
    userObjectId: userObjKey,
    studentName: String(user?.name || "Student"),
    studentEmail: String(user?.email || ""),
    studentPhotoUrl: user?.photoUrl || null,
    courseId: courseKey,
    courseTitle: String(doc.courseTitle || course?.title || "Course"),
    courseLevel: String(course?.level || ""),
    coursePrice: Number(course?.price || 0),
    gateway: String(doc.gateway || "sslcommerz"),
    status: String(doc.status || "pending"),
    amount: Math.max(0, Number(doc.amount || 0)),
    storeAmount: Math.max(0, Number(doc.storeAmount || 0)),
    currency: String(doc.currency || "BDT").toUpperCase(),
    cardType: String(doc.cardType || ""),
    cardIssuer: String(doc.cardIssuer || ""),
    bankTranId: String(doc.bankTranId || ""),
    valId: String(doc.valId || ""),
    failureReason: String(doc.failureReason || ""),
    adminNote: String(doc.adminNote || ""),
    paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
    validatedAt: doc.validatedAt ? new Date(doc.validatedAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

export function validateAdminPurchaseActionInput(body = {}) {
  const action = String(body.action || "").trim().toLowerCase();
  if (!PURCHASE_ADMIN_ACTIONS.includes(action)) {
    return {
      ok: false,
      code: "INVALID_ACTION",
      message: `action must be one of: ${PURCHASE_ADMIN_ACTIONS.join(", ")}.`,
    };
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";
  const bankTranId =
    typeof body.bankTranId === "string" ? body.bankTranId.trim().slice(0, 100) : "";
  return { ok: true, action, note, bankTranId };
}

export function validateManualGrantInput(body = {}) {
  const studentIdentifier = String(
    body.studentEmail || body.studentId || body.userId || ""
  ).trim();
  if (!studentIdentifier) {
    return {
      ok: false,
      code: "MISSING_STUDENT",
      message: "studentEmail or studentId is required.",
    };
  }

  const courseId = String(body.courseId || "").trim();
  if (!courseId) {
    return {
      ok: false,
      code: "MISSING_COURSE_ID",
      message: "courseId is required.",
    };
  }

  let amount = null;
  if (body.amount !== undefined && body.amount !== null && String(body.amount).trim() !== "") {
    const parsed = Number(body.amount);
    if (!Number.isFinite(parsed) || parsed < 0 || parsed > 1000000) {
      return {
        ok: false,
        code: "INVALID_AMOUNT",
        message: "amount must be a valid number between 0 and 1,000,000.",
      };
    }
    amount = Math.round(parsed * 100) / 100;
  }

  const paymentMethod = String(body.paymentMethod || body.cardIssuer || "Admin Grant")
    .trim()
    .slice(0, 80);
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 300) : "";

  return {
    ok: true,
    studentIdentifier,
    courseId,
    amount,
    paymentMethod: paymentMethod || "Admin Grant",
    note,
  };
}

export function summarizePurchasesRevenue({ rows = [], now = new Date() } = {}) {
  const todayStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const monthStartMs = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1);

  let totalRevenue = 0;
  let monthRevenue = 0;
  let todayRevenue = 0;
  let totalOrders = 0;
  let paidCount = 0;
  let pendingCount = 0;
  let failedCount = 0;
  let cancelledCount = 0;
  const courseMap = new Map();

  for (const row of rows) {
    if (!row) continue;
    totalOrders += 1;
    const status = String(row.status || "pending").toLowerCase();
    const amount = Math.max(0, Number(row.amount || 0));

    if (status === "paid") {
      paidCount += 1;
      totalRevenue += amount;
      const paidDate = row.paidAt ? new Date(row.paidAt) : row.createdAt ? new Date(row.createdAt) : null;
      const paidMs = paidDate && !Number.isNaN(paidDate.getTime()) ? paidDate.getTime() : 0;
      if (paidMs >= monthStartMs) monthRevenue += amount;
      if (paidMs >= todayStartMs) todayRevenue += amount;

      const cid = String(row.courseId || "");
      if (cid) {
        const prev = courseMap.get(cid) || {
          courseId: cid,
          courseTitle: String(row.courseTitle || "Course"),
          salesCount: 0,
          revenue: 0,
        };
        prev.salesCount += 1;
        prev.revenue += amount;
        courseMap.set(cid, prev);
      }
    } else if (status === "pending") {
      pendingCount += 1;
    } else if (status === "cancelled") {
      cancelledCount += 1;
    } else {
      failedCount += 1;
    }
  }

  const topCourses = Array.from(courseMap.values())
    .sort((a, b) => b.revenue - a.revenue || b.salesCount - a.salesCount)
    .slice(0, 5);

  return {
    totalRevenue: Math.round(totalRevenue * 100) / 100,
    monthRevenue: Math.round(monthRevenue * 100) / 100,
    todayRevenue: Math.round(todayRevenue * 100) / 100,
    totalOrders,
    paidCount,
    pendingCount,
    failedCount,
    cancelledCount,
    currency: "BDT",
    topCourses,
  };
}
