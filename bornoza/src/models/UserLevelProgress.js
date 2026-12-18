import mongoose from "mongoose";

const CefrLevelProgressSchema = new mongoose.Schema(
  {
    level: { type: String, enum: ["A1", "A2", "B1", "B2", "C1", "C2"], required: true },
    total: { type: Number, default: 0 },
    completed: { type: Number, default: 0 },
    mastered: { type: Number, default: 0 },
    percent: { type: Number, default: 0 },
    tier: { type: String, default: "starter" },
    tierLabel: { type: String, default: "Starter" },
    designation: { type: String, default: "A1 Starter" },
    nextTier: { type: String, default: "bronze" },
    nextTierLabel: { type: String, default: "Bronze" },
    nextThresholdPercent: { type: Number, default: 10 },
    percentToNext: { type: Number, default: 10 },
  },
  { _id: false }
);

const ModuleLevelSummarySchema = new mongoose.Schema(
  {
    moduleKey: { type: String, required: true },
    title: { type: String, required: true },
    total: { type: Number, default: 0 },
    completed: { type: Number, default: 0 },
    mastered: { type: Number, default: 0 },
    percent: { type: Number, default: 0 },
    tier: { type: String, default: "starter" },
    tierLabel: { type: String, default: "Starter" },
    designation: { type: String, default: "Starter" },
    nextTier: { type: String, default: "bronze" },
    nextTierLabel: { type: String, default: "Bronze" },
    nextThresholdPercent: { type: Number, default: 10 },
    percentToNext: { type: Number, default: 10 },
    activeLevel: { type: String, default: "A1" },
    levels: { type: [CefrLevelProgressSchema], default: [] },
  },
  { _id: false }
);

const EarnedBadgeSchema = new mongoose.Schema(
  {
    key: { type: String, required: true },
    module: { type: String, required: true },
    level: { type: String, default: "A1" },
    title: { type: String, required: true },
    subtitle: { type: String, default: "" },
    tier: { type: String, default: "starter" },
    tierLabel: { type: String, default: "Starter" },
    percent: { type: Number, default: 0 },
  },
  { _id: false }
);

const OverallRankSchema = new mongoose.Schema(
  {
    tier: { type: String, default: "starter" },
    tierLabel: { type: String, default: "Starter" },
    designation: { type: String, default: "Starter Learner" },
    averagePercent: { type: Number, default: 0 },
    nextTier: { type: String, default: "bronze" },
    nextTierLabel: { type: String, default: "Bronze" },
    nextThresholdPercent: { type: Number, default: 10 },
    percentToNext: { type: Number, default: 10 },
    completedLevelsCount: { type: Number, default: 0 },
    totalTrackedItems: { type: Number, default: 0 },
    totalCompletedItems: { type: Number, default: 0 },
  },
  { _id: false }
);

const UserLevelProgressSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, unique: true, index: true, trim: true },
    version: { type: Number, default: 2, min: 1 },
    lastSyncedAt: { type: Date, default: Date.now },
    overallRank: { type: OverallRankSchema, default: () => ({}) },
    modules: {
      vocabulary: { type: ModuleLevelSummarySchema },
      reading: { type: ModuleLevelSummarySchema },
      patterns: { type: ModuleLevelSummarySchema },
      listening: { type: ModuleLevelSummarySchema },
    },
    earnedBadges: { type: [EarnedBadgeSchema], default: [] },
  },
  { timestamps: true }
);

UserLevelProgressSchema.index({ lastSyncedAt: -1 });

export default mongoose.models.UserLevelProgress ||
  mongoose.model("UserLevelProgress", UserLevelProgressSchema);
