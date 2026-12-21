import mongoose from "mongoose";

const backupChunkSchema = new mongoose.Schema(
  {
    jobId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "BackupJob",
      required: true,
      index: true,
    },
    index: { type: Number, required: true, min: 0 },
    sizeBytes: { type: Number, required: true, min: 0 },
    data: { type: Buffer, required: true },
  },
  { timestamps: true }
);

backupChunkSchema.index({ jobId: 1, index: 1 }, { unique: true });

export default mongoose.models.BackupChunk || mongoose.model("BackupChunk", backupChunkSchema);
