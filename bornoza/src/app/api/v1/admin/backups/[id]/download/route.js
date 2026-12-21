import { recordBackupAudit, requireSuperAdmin } from "@/lib/backupAuth";
import { sanitizeFilename } from "@/lib/backupEjson";
import { readStoredBackupBuffer } from "@/lib/backupService";
import { handleRouteError } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req, context) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 15,
      actionLabel: "backup_download",
    });
    if (error) return error;

    const params = await context.params;
    const id = String(params?.id || "");
    const { job, buffer, contentType } = await readStoredBackupBuffer(id);

    await recordBackupAudit({
      action: "backup_downloaded",
      status: "ok",
      actorUid: actor.uid,
      actorEmail: actor.email,
      ip: actor.ip,
      backupJobId: String(job._id),
      targetCollections: job.collections || [],
      summary: `Downloaded backup "${job.fileName}" (${buffer.length} bytes).`,
    });

    const safeName = sanitizeFilename(job.fileName);
    return new Response(buffer, {
      status: 200,
      headers: {
        "Content-Type": contentType || "application/octet-stream",
        "Content-Disposition": `attachment; filename="${safeName}"`,
        "Content-Length": String(buffer.length),
        "X-Content-Type-Options": "nosniff",
        "X-Backup-Job-Id": String(job._id),
        "X-Backup-Sha256": job.sha256 || "",
        "X-Backup-Format": job.format || "",
        "Cache-Control": "private, no-store",
      },
    });
  } catch (err) {
    return handleRouteError("ADMIN BACKUP DOWNLOAD ERROR:", err, "Failed to download backup.");
  }
}
