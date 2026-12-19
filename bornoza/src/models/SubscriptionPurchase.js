import mongoose from "mongoose";

const subscriptionPurchaseSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, index: true }, // Firebase UID
    userObjectId: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, index: true },
    planId: {
      type: String,
      enum: ["trial_weekly", "monthly", "half_yearly", "yearly"],
      required: true,
      index: true,
    },
    planLabel: { type: String, required: true, trim: true, maxlength: 80 },
    durationDays: { type: Number, required: true, min: 1, max: 730 },
    tranId: { type: String, required: true, unique: true, trim: true },
    gateway: { type: String, enum: ["sslcommerz", "manual"], default: "sslcommerz" },
    status: {
      type: String,
      enum: ["pending", "paid", "failed", "cancelled", "validation_failed"],
      default: "pending",
      index: true,
    },
    amount: { type: Number, required: true, min: 10 },
    currency: { type: String, default: "BDT", uppercase: true, trim: true },
    sessionKey: { type: String, default: "" },
    gatewayUrl: { type: String, default: "" },
    valId: { type: String, default: "" },
    bankTranId: { type: String, default: "" },
    cardType: { type: String, default: "" },
    cardIssuer: { type: String, default: "" },
    storeAmount: { type: Number, default: 0 },
    failureReason: { type: String, default: "" },
    paidAt: { type: Date, default: null },
    validatedAt: { type: Date, default: null },
    expiresAtGranted: { type: Date, default: null },
  },
  { timestamps: true }
);

subscriptionPurchaseSchema.index({ userId: 1, status: 1, createdAt: -1 });
subscriptionPurchaseSchema.index({ planId: 1, status: 1 });

export default mongoose.models.SubscriptionPurchase ||
  mongoose.model("SubscriptionPurchase", subscriptionPurchaseSchema);
