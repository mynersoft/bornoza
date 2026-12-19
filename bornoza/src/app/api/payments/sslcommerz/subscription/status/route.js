import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { formatSubscriptionPurchaseDoc } from "@/lib/subscriptionPaymentHelpers";
import { buildUserSubscriptionSummary } from "@/lib/subscriptionUtils";
import SubscriptionPurchase from "@/models/SubscriptionPurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const userDoc = auth.user;

    const { searchParams } = new URL(req.url);
    const tranId = String(searchParams.get("tranId") || searchParams.get("tran_id") || "").trim();
    if (!tranId) {
      throw new AppError(400, "INVALID_TRAN_ID", "tranId query parameter is required.");
    }

    const purchase = await SubscriptionPurchase.findOne({
      tranId,
      userId: userDoc.firebaseUid,
    }).lean();

    if (!purchase) {
      throw new AppError(404, "PURCHASE_NOT_FOUND", "Subscription order not found.");
    }

    const subscription = buildUserSubscriptionSummary(userDoc);
    const message =
      purchase.status === "paid"
        ? "Payment verified! Your premium subscription is active."
        : purchase.status === "cancelled"
          ? "Payment was cancelled."
          : purchase.status === "failed" || purchase.status === "validation_failed"
            ? purchase.failureReason || "Payment could not be completed."
            : "Payment is still pending verification.";

    return ok({
      ...formatSubscriptionPurchaseDoc(purchase),
      hasAccess: subscription.hasActiveSubscription,
      subscription,
      message,
    });
  } catch (error) {
    return handleRouteError(
      "GET /api/payments/sslcommerz/subscription/status ERROR:",
      error,
      "Failed to check subscription status."
    );
  }
}
