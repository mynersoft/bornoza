import mongoose from "mongoose";
import { requireSuperAdmin } from "@/lib/backupAuth";
import { deleteStoredBackup } from "@/lib/backupService";
import { connectDB } from "@/lib/connectDB";
import { fail, handleRouteError, ok } from "@/lib/routeAuth";
import BackupJob from "@/models/BackupJob";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req, context) {
  try {
    const { error } = await requireSuperAdmin(req, {
      limit: 30,
      actionLabel: "backup_detail",
    });
    if (error) return error;

    const params = await context.params;
    const id = String(params?.id || "");
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return fail(400, "INVALID_ID", "Invalid backup job ID.");
    }

    await connectDB();
    const job = await BackupJob.findById(id)
      .select("-storageRef -lockKey")
      .lean();
    if (!job) {
      return fail(404, "NOT_FOUND", "Backup job not found.");
    }

    return ok({
      job: {
        id: String(job._id),
        fileName: job.fileName,
        backupType: job.backupType,
        format: job.format,
        status: job.status,
        trigger: job.trigger,
        collections: job.collections || [],
        documentCount: Number(job.documentCount || 0),
        fileSizeBytes: Number(job.fileSizeBytes || 0),
        sha256: job.sha256 || "",
        encrypted: Boolean(job.encrypted),
        encryptionAlg: job.encryptionAlg || "",
        storageBackend: job.storageBackend || "none",
        hasStoredFile:
          job.status === "completed" &&
          (job.storageBackend === "vercel_blob" || job.storageBackend === "mongodb_chunks"),
        chunkCount: Number(job.chunkCount || 0),
        manifest: job.manifest || null,
        notes: job.notes || "",
        errorMessage: job.errorMessage || "",
        createdByEmail: job.createdByEmail || "",
        createdAt: job.createdAt ? new Date(job.createdAt).toISOString() : null,
        startedAt: job.startedAt ? new Date(job.startedAt).toISOString() : null,
        completedAt: job.completedAt ? new Date(job.completedAt).toISOString() : null,
        expiresAt: job.expiresAt ? new Date(job.expiresAt).toISOString() : null,
      },
    });
  } catch (err) {
    return handleRouteError("ADMIN BACKUP DETAIL ERROR:", err, "Failed to load backup details.");
  }
}

export async function DELETE(req, context) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 15,
      actionLabel: "backup_delete",
    });
    if (error) return error;

    const params = await context.params;
    const id = String(params?.id || "");
    const deleted = await deleteStoredBackup(id, actor);
    return ok(deleted);
  } catch (err) {
    return handleRouteError("ADMIN BACKUP DELETE ERROR:", err, "Failed to delete backup.");
  }
}
