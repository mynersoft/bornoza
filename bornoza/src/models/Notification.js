import mongoose from "mongoose";

export const NOTIFICATION_TYPES = [
  "course_purchase",
  "streak_reminder",
  "announcement",
  "subscription",
  "study_tip",
  "system",
  "admin_message",
  "word_of_the_day",
  "call_missed",
];

const notificationSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, index: true },
    type: {
      type: String,
      enum: NOTIFICATION_TYPES,
      default: "admin_message",
      index: true,
    },
    title: { type: String, required: true, trim: true, maxlength: 140 },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    actionRoute: { type: String, default: "", trim: true, maxlength: 200 },
    actionLabel: { type: String, default: "", trim: true, maxlength: 60 },
    isRead: { type: Boolean, default: false, index: true },
    readAt: { type: Date, default: null },
    source: {
      type: String,
      enum: ["system", "admin", "automation"],
      default: "system",
      index: true,
    },
    sentByAdminUid: { type: String, default: "", trim: true },
    campaignKey: { type: String, default: "", trim: true, maxlength: 180 },
    meta: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

notificationSchema.index({ userId: 1, isRead: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, createdAt: -1 });
notificationSchema.index({ userId: 1, campaignKey: 1 });
notificationSchema.index({ createdAt: -1 });

export default mongoose.models.Notification ||
  mongoose.model("Notification", notificationSchema);
