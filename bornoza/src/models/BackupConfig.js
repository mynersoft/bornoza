import mongoose from "mongoose";

const backupConfigSchema = new mongoose.Schema(
  {
    key: { type: String, required: true, unique: true, default: "default" },
    dailyFullEnabled: { type: Boolean, default: false },
    dailyFullHourUtc: { type: Number, default: 2, min: 0, max: 23 },
    periodicCollectionsEnabled: { type: Boolean, default: false },
    periodicCollections: { type: [String], default: [] },
    periodicIntervalHours: { type: Number, default: 12, min: 1, max: 168 },
    retentionDays: { type: Number, default: 7, min: 1, max: 365 },
    maxStoredBackups: { type: Number, default: 20, min: 2, max: 200 },
    preferNativeBson: { type: Boolean, default: true },
    storagePreference: {
      type: String,
      enum: ["auto", "vercel_blob", "mongodb_chunks"],
      default: "auto",
    },
    lastDailyRunAt: { type: Date, default: null },
    lastPeriodicRunAt: { type: Date, default: null },
    updatedBy: { type: String, default: "", trim: true, maxlength: 160 },
  },
  { timestamps: true }
);

backupConfigSchema.index({ updatedAt: -1 });

export default mongoose.models.BackupConfig || mongoose.model("BackupConfig", backupConfigSchema);
