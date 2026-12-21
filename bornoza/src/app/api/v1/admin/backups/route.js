import { requireSuperAdmin } from "@/lib/backupAuth";
import { sanitizeFilename } from "@/lib/backupEjson";
import { createBackupJob, getBackupDashboardData } from "@/lib/backupService";
import { fail, handleRouteError, ok, readJson } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

export async function GET(req) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 30,
      actionLabel: "backup_dashboard",
    });
    if (error) return error;

    const data = await getBackupDashboardData(actor);
    return ok(data);
  } catch (err) {
    return handleRouteError(
      "ADMIN BACKUPS GET ERROR:",
      err,
      "Failed to load backup dashboard data."
    );
  }
}

export async function POST(req) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 10,
      actionLabel: "backup_create",
    });
    if (error) return error;

    const body = await readJson(req);
    const mode = String(body.mode || "full").toLowerCase();
    if (!["full", "single", "multi"].includes(mode)) {
      return fail(400, "INVALID_MODE", "Backup mode must be full, single, or multi.");
    }

    const format = String(body.format || "auto").toLowerCase();
    if (!["auto", "zip_extended_json_v2", "extended_json_v2", "bson_archive_gz"].includes(format)) {
      return fail(400, "INVALID_FORMAT", "Unsupported backup format requested.");
    }

    const collections = Array.isArray(body.collections)
      ? body.collections.map((c) => String(c || "").trim()).filter(Boolean)
      : [];
    const directDownload = Boolean(body.directDownload);
    const storeOnServer =
      body.storeOnServer === undefined ? !directDownload : Boolean(body.storeOnServer);

    const result = await createBackupJob({
      mode,
      collections,
      format,
      trigger: "manual",
      storeOnServer,
      notes: typeof body.notes === "string" ? body.notes : "",
      actor,
    });

    if (directDownload) {
      const safeName = sanitizeFilename(result.job.fileName);
      return new Response(result.buffer, {
        status: 200,
        headers: {
          "Content-Type": result.contentType || "application/octet-stream",
          "Content-Disposition": `attachment; filename="${safeName}"`,
          "Content-Length": String(result.buffer.length),
          "X-Content-Type-Options": "nosniff",
          "X-Backup-Job-Id": result.job.id,
          "X-Backup-Sha256": result.job.sha256 || "",
          "X-Backup-Format": result.job.format || "",
          "Cache-Control": "private, no-store",
        },
      });
    }

    return ok({ job: result.job }, 201);
  } catch (err) {
    return handleRouteError("ADMIN BACKUPS POST ERROR:", err, "Failed to create backup.");
  }
}
