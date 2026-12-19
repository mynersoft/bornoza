import { AppError } from "./errors.js";
import {
  getSslCommerzConfig,
  validateSslCommerzOrder,
  verifySslCommerzValidationPayload,
} from "./sslcommerz.js";
import { computeNextSubscriptionExpiry } from "./subscriptionUtils.js";
import SubscriptionPurchase from "../models/SubscriptionPurchase.js";
import User from "../models/User.js";

export function formatSubscriptionPurchaseDoc(doc) {
  if (!doc) return null;
  return {
    purchaseId: String(doc._id),
    tranId: doc.tranId,
    planId: doc.planId,
    planLabel: doc.planLabel || "",
    durationDays: Number(doc.durationDays || 0),
    gateway: doc.gateway || "sslcommerz",
    status: doc.status,
    amount: Number(doc.amount || 0),
    currency: doc.currency || "BDT",
    cardType: doc.cardType || "",
    cardIssuer: doc.cardIssuer || "",
    bankTranId: doc.bankTranId || "",
    failureReason: doc.failureReason || "",
    paidAt: doc.paidAt ? new Date(doc.paidAt).toISOString() : null,
    expiresAtGranted: doc.expiresAtGranted ? new Date(doc.expiresAtGranted).toISOString() : null,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
  };
}

export async function verifyAndFinalizeSubscriptionOrder(purchase, valId) {
  if (purchase.status === "paid") {
    return purchase;
  }

  const config = getSslCommerzConfig();
  if (!config.configured) {
    throw new AppError(
      503,
      "PAYMENT_GATEWAY_NOT_CONFIGURED",
      "SSLCOMMERZ credentials missing on server."
    );
  }

  if (!valId) {
    await SubscriptionPurchase.updateOne(
      { _id: purchase._id, status: { $ne: "paid" } },
      {
        $set: {
          status: "validation_failed",
          failureReason: "Missing val_id from SSLCOMMERZ callback.",
        },
      }
    );
    return SubscriptionPurchase.findById(purchase._id).lean();
  }

  const validationData = await validateSslCommerzOrder({ config, valId });
  const check = verifySslCommerzValidationPayload(validationData, purchase);

  if (!check.valid) {
    await SubscriptionPurchase.updateOne(
      { _id: purchase._id, status: { $ne: "paid" } },
      {
        $set: {
          status: "validation_failed",
          valId: String(valId),
          failureReason: check.reason.slice(0, 350),
        },
      }
    );
    return SubscriptionPurchase.findById(purchase._id).lean();
  }

  const now = new Date();
  // Atomic guard so concurrent callback + IPN requests only grant duration once.
  const locked = await SubscriptionPurchase.findOneAndUpdate(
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
    },
    { new: true }
  ).lean();

  if (!locked) {
    return SubscriptionPurchase.findById(purchase._id).lean();
  }

  const user = await User.findById(purchase.userObjectId)
    .select("subscriptionStatus subscriptionPlan subscriptionExpiresAt hasUsedPaidTrial")
    .lean();

  const nextExpiry = computeNextSubscriptionExpiry(
    user?.subscriptionExpiresAt || null,
    purchase.durationDays,
    now
  );
  const nextStatus = purchase.planId === "trial_weekly" ? "trial" : "active";
  const userSet = {
    subscriptionStatus: nextStatus,
    subscriptionPlan: purchase.planId,
    subscriptionExpiresAt: nextExpiry,
  };
  if (purchase.planId === "trial_weekly") {
    userSet.hasUsedPaidTrial = true;
  }

  await Promise.all([
    User.updateOne({ _id: purchase.userObjectId }, { $set: userSet }),
    SubscriptionPurchase.updateOne(
      { _id: purchase._id },
      { $set: { expiresAtGranted: nextExpiry } }
    ),
  ]);

  return SubscriptionPurchase.findById(purchase._id).lean();
}
