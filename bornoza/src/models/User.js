import mongoose from "mongoose";

// Passwords are never stored here: Firebase handles credentials.
const userSchema = new mongoose.Schema(
  {
    firebaseUid: { type: String, required: true, unique: true },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    name: { type: String, required: true, trim: true, maxlength: 80 },
    username: {
      type: String,
      trim: true,
      lowercase: true,
      unique: true,
      sparse: true,
      maxlength: 30,
    },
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
      enum: ["free", "trial_weekly", "monthly", "half_yearly", "yearly", "lifetime"],
      default: "free",
    },
    subscriptionExpiresAt: { type: Date, default: null },
    hasUsedPaidTrial: { type: Boolean, default: false },
    learningLevel: { type: String, enum: ["beginner", "intermediate", "advanced", null], default: null },
    dailyGoalMinutes: { type: Number, default: 20, min: 5, max: 240 },
    communityXp: { type: Number, default: 0, min: 0 },
    communityStats: {
      postsCount: { type: Number, default: 0, min: 0 },
      commentsCount: { type: Number, default: 0, min: 0 },
      likesGivenCount: { type: Number, default: 0, min: 0 },
      likesReceivedCount: { type: Number, default: 0, min: 0 },
    },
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
userSchema.index({ status: 1, communityXp: -1, createdAt: 1 });
userSchema.index({ status: 1, randomSearchExpiresAt: 1 });

export default mongoose.models.User || mongoose.model("User", userSchema);
