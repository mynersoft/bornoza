import mongoose from "mongoose";

const userSettingsSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: "User", required: true, unique: true },
    notifications: {
      dailyReminder: { type: Boolean, default: true },
      lessonReminder: { type: Boolean, default: true },
      speakingReminder: { type: Boolean, default: true },
      weeklySummary: { type: Boolean, default: true },
    },
    explanationLanguage: { type: String, enum: ["en", "bn"], default: "bn" },
    vocabulary: {
      dailyGoal: { type: Number, default: 5, min: 5, max: 500 },
      preferredLevel: {
        type: String,
        enum: ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"],
        default: "A1",
      },
      preferredCategoryIds: {
        type: [{ type: mongoose.Schema.Types.ObjectId, ref: "VocabularyCategory" }],
        default: [],
      },
      autoPronounce: { type: Boolean, default: true },
      reminderEnabled: { type: Boolean, default: false },
      reminderTime: { type: String, default: "20:00", trim: true, maxlength: 10 },
      timezone: { type: String, default: "Asia/Dhaka", trim: true, maxlength: 64 },
    },
    patterns: {
      preferredLevel: {
        type: String,
        enum: ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"],
        default: "A1",
      },
    },
    reading: {
      preferredLevel: {
        type: String,
        enum: ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"],
        default: "A1",
      },
      accent: {
        type: String,
        enum: ["en-BD", "en-GB", "en-US"],
        default: "en-US",
      },
      voiceName: { type: String, default: "", trim: true, maxlength: 120 },
      defaultSpeed: { type: Number, default: 1.0, min: 0.5, max: 2.0 },
      showBengali: { type: Boolean, default: true },
      dailyGoalMinutes: { type: Number, default: 15, min: 5, max: 120 },
      reminderEnabled: { type: Boolean, default: false },
      reminderTime: { type: String, default: "20:00", trim: true, maxlength: 10 },
    },
    dataSync: {
      mode: {
        type: String,
        enum: ["scheduled", "manual", "realtime"],
        default: "scheduled",
      },
      syncTime: { type: String, default: "09:00", trim: true, maxlength: 10 },
      timezone: { type: String, default: "Asia/Dhaka", trim: true, maxlength: 64 },
      lastSyncedAt: { type: Date, default: null },
    },
    placement: {
      cefrLevel: {
        type: String,
        enum: ["A1", "A2", "B1", "B2", "C1", "C2", null],
        default: null,
      },
      scorePercent: { type: Number, default: null, min: 0, max: 100 },
      completedAt: { type: Date, default: null },
    },
    dailyRoutine: {
      lastActiveDate: { type: String, default: null, trim: true, maxlength: 16 },
      completedStrands: { type: [String], default: [] },
      totalRoutinesCompleted: { type: Number, default: 0, min: 0 },
      lastWpm: { type: Number, default: 0, min: 0 },
    },
  },
  { timestamps: true, collection: "userSettings" }
);

userSettingsSchema.index({ updatedAt: -1 });

export default mongoose.models.UserSettings || mongoose.model("UserSettings", userSettingsSchema);
