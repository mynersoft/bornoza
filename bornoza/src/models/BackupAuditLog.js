import mongoose from "mongoose";

const backupAuditLogSchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: [
        "backup_created",
        "backup_downloaded",
        "backup_deleted",
        "restore_previewed",
        "restore_started",
        "restore_completed",
        "restore_failed",
        "emergency_backup_created",
        "schedule_updated",
        "cron_triggered",
        "access_denied",
      ],
      required: true,
      index: true,
    },
    status: {
      type: String,
      enum: ["ok", "warning", "error"],
      default: "ok",
      index: true,
    },
    actorUid: { type: String, default: "", trim: true, maxlength: 128 },
    actorEmail: { type: String, default: "", trim: true, maxlength: 160 },
    ip: { type: String, default: "", trim: true, maxlength: 64 },
    backupJobId: { type: String, default: "", trim: true, maxlength: 64 },
    restoreMode: { type: String, default: "", trim: true, maxlength: 40 },
    targetCollections: { type: [String], default: [] },
    summary: { type: String, default: "", trim: true, maxlength: 600 },
    details: { type: mongoose.Schema.Types.Mixed, default: null },
  },
  { timestamps: true }
);

backupAuditLogSchema.index({ createdAt: -1 });
backupAuditLogSchema.index({ action: 1, createdAt: -1 });

export default mongoose.models.BackupAuditLog ||
  mongoose.model("BackupAuditLog", backupAuditLogSchema);
