import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { formatPurchaseDoc, verifyAndFinalizePaidOrder } from "@/lib/paymentHelpers";
import { handleRouteError, ok, requireRateLimit } from "@/lib/routeAuth";
import {
  formatSubscriptionPurchaseDoc,
  verifyAndFinalizeSubscriptionOrder,
} from "@/lib/subscriptionPaymentHelpers";
import { isSubscriptionTranId } from "@/lib/subscriptionUtils";
import CoursePurchase from "@/models/CoursePurchase";
import SubscriptionPurchase from "@/models/SubscriptionPurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function processSslCommerzIpn({ params = {} }) {
  const tranId = String(params.tran_id || "").trim();
  const valId = String(params.val_id || "").trim();
  const ipnStatus = String(params.status || "").trim().toUpperCase();

  if (!tranId) {
    throw new AppError(400, "INVALID_IPN", "Missing tran_id in IPN payload.");
  }

  if (isSubscriptionTranId(tranId)) {
    const subPurchase = await SubscriptionPurchase.findOne({ tranId }).lean();
    if (!subPurchase) {
      throw new AppError(404, "ORDER_NOT_FOUND", "Subscription purchase record not found.");
    }
    if (ipnStatus === "VALID" || ipnStatus === "VALIDATED") {
      const updated = await verifyAndFinalizeSubscriptionOrder(subPurchase, valId);
      return { received: true, purchase: formatSubscriptionPurchaseDoc(updated) };
    }
    if (ipnStatus === "CANCELLED" && subPurchase.status === "pending") {
      await SubscriptionPurchase.updateOne(
        { _id: subPurchase._id, status: "pending" },
        { $set: { status: "cancelled", failureReason: "Cancelled via SSLCOMMERZ IPN." } }
      );
    } else if (ipnStatus === "FAILED" && subPurchase.status === "pending") {
      await SubscriptionPurchase.updateOne(
        { _id: subPurchase._id, status: "pending" },
        { $set: { status: "failed", failureReason: String(params.error || "Failed via SSLCOMMERZ IPN.").slice(0, 350) } }
      );
    }
    const latest = await SubscriptionPurchase.findById(subPurchase._id).lean();
    return { received: true, purchase: formatSubscriptionPurchaseDoc(latest) };
  }

  const purchase = await CoursePurchase.findOne({ tranId }).lean();
  if (!purchase) {
    throw new AppError(404, "ORDER_NOT_FOUND", "Purchase record not found.");
  }

  if (ipnStatus === "VALID" || ipnStatus === "VALIDATED") {
    const updated = await verifyAndFinalizePaidOrder(purchase, valId);
    return { received: true, purchase: formatPurchaseDoc(updated) };
  }

  if (ipnStatus === "CANCELLED" && purchase.status === "pending") {
    await CoursePurchase.updateOne(
      { _id: purchase._id, status: "pending" },
      { $set: { status: "cancelled", failureReason: "Cancelled via SSLCOMMERZ IPN." } }
    );
  } else if (ipnStatus === "FAILED" && purchase.status === "pending") {
    await CoursePurchase.updateOne(
      { _id: purchase._id, status: "pending" },
      { $set: { status: "failed", failureReason: String(params.error || "Failed via SSLCOMMERZ IPN.").slice(0, 350) } }
    );
  }

  const latest = await CoursePurchase.findById(purchase._id).lean();
  return { received: true, purchase: formatPurchaseDoc(latest) };
}

export async function POST(req) {
  try {
    const limited = requireRateLimit(req, 60);
    if (limited) return limited;
    await connectDB();
    const params = {};
    const contentType = String(req.headers.get("content-type") || "").toLowerCase();

    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await req.formData().catch(() => null);
      if (form) {
        for (const [k, v] of form.entries()) {
          params[k] = typeof v === "string" ? v : "";
        }
      }
    } else {
      const json = await req.json().catch(() => null);
      if (json && typeof json === "object") {
        Object.assign(params, json);
      }
    }

    const data = await processSslCommerzIpn({ params });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/payments/sslcommerz/ipn ERROR:", error, "Request failed.");
  }
}
