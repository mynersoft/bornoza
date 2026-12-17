import { validateAdminPurchaseActionInput } from "@/lib/adminPurchaseUtils";
import { assertObjectId, hydratePurchaseDocs } from "@/lib/adminPurchases";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { createCoursePurchaseNotification } from "@/lib/notificationHelpers";
import { verifyAndFinalizePaidOrder } from "@/lib/paymentHelpers";
import { handleRouteError, ok, requireAdmin } from "@/lib/routeAuth";
import CoursePurchase from "@/models/CoursePurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function adminUpdatePurchaseStatus({
  purchaseId,
  body = {},
  adminUid = "",
} = {}) {
  const oid = assertObjectId(purchaseId, "INVALID_PURCHASE_ID", "purchase ID");
  const parsed = validateAdminPurchaseActionInput(body);
  if (!parsed.ok) {
    throw new AppError(400, parsed.code, parsed.message);
  }

  const existing = await CoursePurchase.findById(oid).lean();
  if (!existing) {
    throw new AppError(404, "PURCHASE_NOT_FOUND", "Purchase record not found.");
  }

  if (parsed.action === "reverify") {
    if (existing.status === "paid") {
      const [hydrated] = await hydratePurchaseDocs([existing]);
      return { purchase: hydrated, message: "Order is already verified and paid." };
    }
    if (!existing.valId) {
      throw new AppError(
        400,
        "MISSING_VAL_ID",
        "No SSLCOMMERZ val_id is recorded on this order. Use Mark as Paid if you verified payment manually."
      );
    }
    const verified = await verifyAndFinalizePaidOrder(existing, existing.valId);
    const [hydrated] = await hydratePurchaseDocs([verified]);
    const message =
      verified?.status === "paid"
        ? "Payment verified with SSLCOMMERZ and course access unlocked."
        : verified?.failureReason || "SSLCOMMERZ verification did not confirm payment.";
    return { purchase: hydrated, message };
  }

  const now = new Date();
  if (parsed.action === "mark_paid") {
    const updated = await CoursePurchase.findByIdAndUpdate(
      oid,
      {
        $set: {
          status: "paid",
          paidAt: existing.paidAt || now,
          validatedAt: now,
          failureReason: "",
          bankTranId: parsed.bankTranId || existing.bankTranId || "",
          cardIssuer: existing.cardIssuer || (existing.gateway === "manual" ? "Admin Grant" : "Admin Verified"),
          adminNote: parsed.note || existing.adminNote || "Approved by admin",
          updatedByAdminUid: String(adminUid || ""),
        },
      },
      { new: true }
    ).lean();
    try {
      await createCoursePurchaseNotification({
        userId: updated?.userId || existing.userId,
        courseId: updated?.courseId || existing.courseId,
        courseTitle: updated?.courseTitle || existing.courseTitle,
        amount: updated?.amount ?? existing.amount,
        currency: updated?.currency || existing.currency || "BDT",
        tranId: updated?.tranId || existing.tranId,
        manual: true,
      });
    } catch {
      // Non-blocking notification safeguard
    }
    const [hydrated] = await hydratePurchaseDocs([updated]);
    return {
      purchase: hydrated,
      message: "Order marked as paid and course access unlocked.",
    };
  }

  if (existing.status === "paid") {
    throw new AppError(
      409,
      "CANNOT_CANCEL_PAID_ORDER",
      "Paid orders cannot be cancelled directly from here."
    );
  }

  const updated = await CoursePurchase.findByIdAndUpdate(
    oid,
    {
      $set: {
        status: "cancelled",
        adminNote: parsed.note || existing.adminNote || "Cancelled by admin",
        failureReason: parsed.note || existing.failureReason || "Cancelled by administrator.",
        updatedByAdminUid: String(adminUid || ""),
      },
    },
    { new: true }
  ).lean();
  const [hydrated] = await hydratePurchaseDocs([updated]);
  return {
    purchase: hydrated,
    message: "Order marked as cancelled.",
  };
}

export async function PATCH(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { params, adminUid } = { ...(context || {}), adminUid: auth.adminUid };
      const resolved = await params;
      const body = await req.json().catch(() => ({}));
      const data = await adminUpdatePurchaseStatus({
        purchaseId: resolved?.id,
        body,
        adminUid: adminUid || "",
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/purchases/[id] ERROR:", error, "Request failed.");
  }
}
