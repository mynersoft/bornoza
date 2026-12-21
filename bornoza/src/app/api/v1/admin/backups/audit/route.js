import { requireSuperAdmin } from "@/lib/backupAuth";
import { connectDB } from "@/lib/connectDB";
import { handleRouteError, ok } from "@/lib/routeAuth";
import BackupAuditLog from "@/models/BackupAuditLog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const { error } = await requireSuperAdmin(req, {
      limit: 30,
      actionLabel: "backup_audit",
    });
    if (error) return error;

    const url = new URL(req.url);
    const rawLimit = Number(url.searchParams.get("limit") || 50);
    const limit = Number.isFinite(rawLimit) ? Math.min(200, Math.max(1, Math.round(rawLimit))) : 50;

    await connectDB();
    const rows = await BackupAuditLog.find({})
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean();

    return ok({
      logs: rows.map((l) => ({
        id: String(l._id),
        action: l.action,
        status: l.status,
        actorEmail: l.actorEmail || l.actorUid || "",
        ip: l.ip || "",
        backupJobId: l.backupJobId || "",
        restoreMode: l.restoreMode || "",
        targetCollections: l.targetCollections || [],
        summary: l.summary || "",
        createdAt: l.createdAt ? new Date(l.createdAt).toISOString() : null,
      })),
    });
  } catch (err) {
    return handleRouteError("ADMIN BACKUP AUDIT ERROR:", err, "Failed to load backup audit logs.");
  }
}
