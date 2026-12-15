import mongoose from "mongoose";

// Passwords are never stored here: Firebase handles credentials.
const userSchema = new mongoose.Schema(
  {
    firebaseUid: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    photoUrl: { type: String, default: null },
    authProviders: { type: [String], default: [] }, // "password", "google.com"
    role: { type: String, enum: ["student", "admin"], default: "student" },
    status: { type: String, enum: ["active", "suspended", "deactivated"], default: "active", index: true },
    subscriptionStatus: {
      type: String,
      enum: ["free", "trial", "active", "expired", "cancelled"],
      default: "free",
      index: true,
    },
    subscriptionPlan: {
      type: String,
      enum: ["free", "monthly", "yearly", "lifetime"],
      default: "free",
    },
    subscriptionExpiresAt: { type: Date, default: null },
    learningLevel: { type: String, enum: ["beginner", "intermediate", "advanced", null], default: null },
    dailyGoalMinutes: { type: Number, default: 20, min: 5, max: 240 },
    lastLoginAt: { type: Date, default: null },
    lastActiveAt: { type: Date, default: null, index: true },
    randomSearchExpiresAt: { type: Date, default: null },
    fcmTokens: { type: [String], default: [] },
  },
  { timestamps: true }
);

userSchema.index({ status: 1, lastLoginAt: -1, createdAt: -1 });
userSchema.index({ status: 1, lastActiveAt: -1 });
userSchema.index({ role: 1, status: 1, lastLoginAt: -1, createdAt: -1 });
userSchema.index({ role: 1, subscriptionStatus: 1 });
userSchema.index({ status: 1, randomSearchExpiresAt: 1 });

export default mongoose.models.User || mongoose.model("User", userSchema);
