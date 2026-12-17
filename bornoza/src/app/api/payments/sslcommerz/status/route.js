import { hasStudentPremiumAccess } from "@/lib/courseUtils";
import { AppError } from "@/lib/errors";
import { formatPurchaseDoc } from "@/lib/paymentHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CoursePurchase from "@/models/CoursePurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getSslCommerzPurchaseStatus({ userDoc, tranId }) {
  const cleanTranId = String(tranId || "").trim();
  if (!cleanTranId) {
    throw new AppError(400, "INVALID_TRAN_ID", "tranId query parameter is required.");
  }

  const purchase = await CoursePurchase.findOne({
    tranId: cleanTranId,
    userId: userDoc.firebaseUid,
  }).lean();

  if (!purchase) {
    throw new AppError(404, "PURCHASE_NOT_FOUND", "Course purchase record not found.");
  }

  const hasAccess = purchase.status === "paid" || hasStudentPremiumAccess(userDoc);
  const message =
    purchase.status === "paid"
      ? "Payment verified! Course is unlocked."
      : purchase.status === "cancelled"
        ? "Payment was cancelled."
        : purchase.status === "failed" || purchase.status === "validation_failed"
          ? purchase.failureReason || "Payment could not be completed."
          : "Payment is still pending verification.";

  return {
    ...formatPurchaseDoc(purchase),
    hasAccess,
    message,
  };
}

export async function GET(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(req.url);
    const tranId = searchParams.get("tranId") || searchParams.get("tran_id") || "";
    const data = await getSslCommerzPurchaseStatus({
      userDoc: user,
      tranId,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/payments/sslcommerz/status ERROR:", error, "Request failed.");
  }
}
