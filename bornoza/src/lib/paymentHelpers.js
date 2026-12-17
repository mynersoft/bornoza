import { AppError } from "./errors.js";
import { createCoursePurchaseNotification } from "./notificationHelpers.js";
import {
  getSslCommerzConfig,
  validateSslCommerzOrder,
  verifySslCommerzValidationPayload,
} from "./sslcommerz.js";
import CoursePurchase from "../models/CoursePurchase.js";

export function formatPurchaseDoc(doc) {
  if (!doc) return null;
  return {
    purchaseId: String(doc._id),
    tranId: doc.tranId,
    courseId: String(doc.courseId),
    courseTitle: doc.courseTitle || "",
    gateway: doc.gateway || "sslcommerz",
    status: doc.status,
    amount: Number(doc.amount || 0),
    currency: doc.currency || "BDT",
    cardType: doc.cardType || "",
    cardIssuer: doc.cardIssuer || "",
    bankTranId: doc.bankTranId || "",
    failureReason: doc.failureReason || "",
    paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

export async function verifyAndFinalizePaidOrder(purchase, valId) {
  if (purchase.status === "paid") {
    return purchase;
  }
  const config = getSslCommerzConfig();
  if (!config.configured) {
    throw new AppError(503, "PAYMENT_GATEWAY_NOT_CONFIGURED", "SSLCOMMERZ credentials missing on server.");
  }
  if (!valId) {
    await CoursePurchase.updateOne(
      { _id: purchase._id, status: { $ne: "paid" } },
      { $set: { status: "validation_failed", failureReason: "Missing val_id from SSLCOMMERZ callback." } }
    );
    return CoursePurchase.findById(purchase._id).lean();
  }

  const validationData = await validateSslCommerzOrder({ config, valId });
  const check = verifySslCommerzValidationPayload(validationData, purchase);

  if (!check.valid) {
    await CoursePurchase.updateOne(
      { _id: purchase._id, status: { $ne: "paid" } },
      {
        $set: {
          status: "validation_failed",
          valId: String(valId),
          failureReason: check.reason.slice(0, 350),
        },
      }
    );
    return CoursePurchase.findById(purchase._id).lean();
  }

  const now = new Date();
  await CoursePurchase.updateOne(
    { _id: purchase._id, status: { $ne: "paid" } },
    {
      $set: {
        status: "paid",
        valId: check.valId,
        bankTranId: check.bankTranId,
        cardType: check.cardType,
        cardIssuer: check.cardIssuer,
        storeAmount: check.storeAmount,
        failureReason: "",
        paidAt: now,
        validatedAt: now,
      },
    }
  );

  try {
    await createCoursePurchaseNotification({
      userId: purchase.userId,
      courseId: purchase.courseId,
      courseTitle: purchase.courseTitle,
      amount: purchase.amount,
      currency: purchase.currency || "BDT",
      tranId: purchase.tranId,
      manual: false,
    });
  } catch {
    // Non-blocking safeguard so notification creation never breaks payment callback
  }

  return CoursePurchase.findById(purchase._id).lean();
}
