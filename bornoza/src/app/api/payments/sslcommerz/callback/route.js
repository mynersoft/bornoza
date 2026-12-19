import { connectDB } from "@/lib/connectDB";
import { formatPurchaseDoc, verifyAndFinalizePaidOrder } from "@/lib/paymentHelpers";
import { handleRouteError, requireRateLimit } from "@/lib/routeAuth";
import { escapeHtml } from "@/lib/sslcommerz";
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

async function processSslCommerzCallback({ outcome, tranId, valId, errorMessage = "" }) {
  const cleanTranId = String(tranId || "").trim();
  if (!cleanTranId) {
    return { status: "invalid", message: "Missing transaction reference.", purchase: null };
  }

  if (isSubscriptionTranId(cleanTranId)) {
    const subPurchase = await SubscriptionPurchase.findOne({ tranId: cleanTranId }).lean();
    if (!subPurchase) {
      return { status: "not_found", message: "Subscription order not found.", purchase: null, isSubscription: true };
    }
    if (subPurchase.status === "paid") {
      return {
        status: "paid",
        message: "Payment verified! Your Bornoza subscription is active.",
        purchase: formatSubscriptionPurchaseDoc(subPurchase),
        isSubscription: true,
      };
    }
    const normSubOutcome = String(outcome || "").trim().toLowerCase();
    if (normSubOutcome === "success") {
      const updated = await verifyAndFinalizeSubscriptionOrder(subPurchase, valId);
      if (updated?.status === "paid") {
        return {
          status: "paid",
          message: "Payment verified! Your Bornoza subscription is now active.",
          purchase: formatSubscriptionPurchaseDoc(updated),
          isSubscription: true,
        };
      }
      return {
        status: updated?.status || "validation_failed",
        message: updated?.failureReason || "Could not validate payment with SSLCOMMERZ.",
        purchase: formatSubscriptionPurchaseDoc(updated),
        isSubscription: true,
      };
    }
    if (normSubOutcome === "cancel") {
      await SubscriptionPurchase.updateOne(
        { _id: subPurchase._id, status: "pending" },
        { $set: { status: "cancelled", failureReason: "Payment cancelled by student." } }
      );
      const updated = await SubscriptionPurchase.findById(subPurchase._id).lean();
      return {
        status: "cancelled",
        message: "Payment was cancelled.",
        purchase: formatSubscriptionPurchaseDoc(updated),
        isSubscription: true,
      };
    }
    const reason = String(errorMessage || "Payment failed at gateway.").slice(0, 350);
    await SubscriptionPurchase.updateOne(
      { _id: subPurchase._id, status: "pending" },
      { $set: { status: "failed", failureReason: reason } }
    );
    const updated = await SubscriptionPurchase.findById(subPurchase._id).lean();
    return {
      status: "failed",
      message: reason,
      purchase: formatSubscriptionPurchaseDoc(updated),
      isSubscription: true,
    };
  }

  const purchase = await CoursePurchase.findOne({ tranId: cleanTranId }).lean();
  if (!purchase) {
    return { status: "not_found", message: "Order not found.", purchase: null };
  }

  if (purchase.status === "paid") {
    return { status: "paid", message: "Payment verified! Course unlocked.", purchase: formatPurchaseDoc(purchase) };
  }

  const normalizedOutcome = String(outcome || "").trim().toLowerCase();
  if (normalizedOutcome === "success") {
    const updated = await verifyAndFinalizePaidOrder(purchase, valId);
    if (updated?.status === "paid") {
      return {
        status: "paid",
        message: "Payment verified! Your premium course is now unlocked.",
        purchase: formatPurchaseDoc(updated),
      };
    }
    return {
      status: updated?.status || "validation_failed",
      message: updated?.failureReason || "Could not validate payment with SSLCOMMERZ.",
      purchase: formatPurchaseDoc(updated),
    };
  }

  if (normalizedOutcome === "cancel") {
    await CoursePurchase.updateOne(
      { _id: purchase._id, status: "pending" },
      { $set: { status: "cancelled", failureReason: "Payment cancelled by student." } }
    );
    const updated = await CoursePurchase.findById(purchase._id).lean();
    return { status: "cancelled", message: "Payment was cancelled.", purchase: formatPurchaseDoc(updated) };
  }

  const reason = String(errorMessage || "Payment failed at gateway.").slice(0, 350);
  await CoursePurchase.updateOne(
    { _id: purchase._id, status: "pending" },
    { $set: { status: "failed", failureReason: reason } }
  );
  const updated = await CoursePurchase.findById(purchase._id).lean();
  return { status: "failed", message: reason, purchase: formatPurchaseDoc(updated) };
}

async function extractCallbackParams(req) {
  const { searchParams } = new URL(req.url);
  const params = {
    outcome: searchParams.get("outcome") || "",
    tran_id: searchParams.get("tran_id") || "",
    val_id: searchParams.get("val_id") || "",
    error: searchParams.get("error") || "",
  };

  if (req.method === "POST") {
    const contentType = String(req.headers.get("content-type") || "").toLowerCase();
    if (
      contentType.includes("application/x-www-form-urlencoded") ||
      contentType.includes("multipart/form-data")
    ) {
      const form = await req.formData().catch(() => null);
      if (form) {
        if (form.get("tran_id")) params.tran_id = String(form.get("tran_id"));
        if (form.get("val_id")) params.val_id = String(form.get("val_id"));
        if (form.get("error")) params.error = String(form.get("error"));
        if (!params.outcome && form.get("status")) {
          const st = String(form.get("status")).toUpperCase();
          if (st === "VALID" || st === "VALIDATED") params.outcome = "success";
          else if (st === "CANCELLED") params.outcome = "cancel";
          else params.outcome = "fail";
        }
      }
    } else {
      const body = await req.json().catch(() => null);
      if (body && typeof body === "object") {
        if (body.tran_id) params.tran_id = String(body.tran_id);
        if (body.val_id) params.val_id = String(body.val_id);
        if (body.error) params.error = String(body.error);
      }
    }
  }
  return params;
}

function renderStatusHtml(result) {
  const isPaid = result?.status === "paid";
  const isCancelled = result?.status === "cancelled";
  const heading = isPaid
    ? "Payment Verified"
    : isCancelled
      ? "Payment Cancelled"
      : "Payment Incomplete";
  const badgeColor = isPaid ? "#0E7A4D" : isCancelled ? "#B45309" : "#DC2626";
  const isSub = Boolean(result?.isSubscription);
  const safeMsg = escapeHtml(result?.message || (isSub ? "Returning to subscription..." : "Returning to course..."));
  const safeTran = escapeHtml(result?.purchase?.tranId || "");
  const safeTitle = escapeHtml(
    isSub
      ? result?.purchase?.planLabel || "Bornoza Subscription"
      : result?.purchase?.courseTitle || "Premium Course"
  );
  const returnHref = isSub
    ? `/subscription${safeTran ? `?tranId=${encodeURIComponent(result?.purchase?.tranId || "")}` : ""}`
    : "/courses";
  const returnLabel = isSub ? "Return to Subscription" : "Return to Courses";

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width,initial-scale=1" />
  <title>${heading}</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; background: #0B120F; color: #F8FAFC; display: flex; min-height: 100vh; align-items: center; justify-content: center; padding: 24px; }
    .card { width: 100%; max-width: 420px; background: #131E19; border: 1px solid #24352E; border-radius: 20px; padding: 24px; text-align: center; }
    .badge { display: inline-block; padding: 6px 14px; border-radius: 999px; background: ${badgeColor}; color: #fff; font-weight: 700; font-size: 13px; margin-bottom: 12px; }
    h1 { font-size: 22px; margin: 6px 0 10px; }
    p { font-size: 14px; color: #CBD5E1; line-height: 1.5; margin: 0 0 14px; }
    .meta { font-size: 12px; color: #94A3B8; word-break: break-all; margin-bottom: 16px; }
    .btn { display: inline-block; padding: 10px 18px; border-radius: 12px; background: #0E6B3B; color: #fff; text-decoration: none; font-weight: 700; font-size: 13px; }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">${heading}</div>
    <h1>${safeTitle}</h1>
    <p>${safeMsg}</p>
    ${safeTran ? `<div class="meta">Transaction: ${safeTran}</div>` : ""}
    <a class="btn" href="${returnHref}">${returnLabel}</a>
  </div>
</body>
</html>`;
}

async function handleSslcommerzCallback(req) {
  try {
    const limited = requireRateLimit(req, 60);
    if (limited) return limited;
    await connectDB();
    const params = await extractCallbackParams(req);
    const result = await processSslCommerzCallback({
      outcome: params.outcome,
      tranId: params.tran_id,
      valId: params.val_id,
      errorMessage: params.error,
    });

    return new Response(renderStatusHtml(result), {
      status: 200,
      headers: { "Content-Type": "text/html; charset=utf-8" },
    });
  } catch (error) {
    return handleRouteError("GET/POST /api/payments/sslcommerz/callback ERROR:", error, "Request failed.");
  }
}

export const GET = handleSslcommerzCallback;
export const POST = handleSslcommerzCallback;
