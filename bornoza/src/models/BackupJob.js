import mongoose from "mongoose";

const backupJobSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true, trim: true, maxlength: 180 },
    backupType: {
      type: String,
      enum: [
        "full_ejson",
        "full_bson_archive",
        "single_collection",
        "multi_collection_zip",
        "emergency_pre_restore",
        "scheduled_full",
        "scheduled_collections",
      ],
      required: true,
      index: true,
    },
    format: {
      type: String,
      enum: ["extended_json_v2", "zip_extended_json_v2", "bson_archive_gz"],
      required: true,
    },
    status: {
      type: String,
      enum: ["pending", "running", "completed", "failed"],
      default: "pending",
      index: true,
    },
    trigger: {
      type: String,
      enum: ["manual", "scheduled", "emergency"],
      default: "manual",
    },
    collections: { type: [String], default: [] },
    documentCount: { type: Number, default: 0, min: 0 },
    fileSizeBytes: { type: Number, default: 0, min: 0 },
    sha256: { type: String, default: "", trim: true, maxlength: 128 },
    encrypted: { type: Boolean, default: false },
    encryptionAlg: { type: String, default: "", trim: true, maxlength: 40 },
    storageBackend: {
      type: String,
      enum: ["vercel_blob", "mongodb_chunks", "direct_download", "none"],
      default: "none",
    },
    storageRef: { type: String, default: "", trim: true, maxlength: 1200 },
    chunkCount: { type: Number, default: 0, min: 0 },
    manifest: { type: mongoose.Schema.Types.Mixed, default: null },
    notes: { type: String, default: "", trim: true, maxlength: 400 },
    errorMessage: { type: String, default: "", trim: true, maxlength: 600 },
    // Unique sparse lock ensures overlapping backup/restore jobs cannot run concurrently.
    lockKey: { type: String, default: undefined, trim: true, maxlength: 60 },
    createdByUid: { type: String, default: "", trim: true, maxlength: 128 },
    createdByEmail: { type: String, default: "", trim: true, maxlength: 160 },
    startedAt: { type: Date, default: null },
    completedAt: { type: Date, default: null },
    expiresAt: { type: Date, default: null, index: true },
  },
  { timestamps: true }
);

backupJobSchema.index({ createdAt: -1 });
backupJobSchema.index({ status: 1, createdAt: -1 });
backupJobSchema.index({ lockKey: 1 }, { unique: true, sparse: true });

export default mongoose.models.BackupJob || mongoose.model("BackupJob", backupJobSchema);
