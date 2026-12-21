import { requireSuperAdmin } from "@/lib/backupAuth";
import { getOrCreateBackupConfig, updateBackupConfig } from "@/lib/backupService";
import { handleRouteError, ok, readJson } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const { error } = await requireSuperAdmin(req, {
      limit: 30,
      actionLabel: "backup_schedule_get",
    });
    if (error) return error;

    const schedule = await getOrCreateBackupConfig();
    return ok({ schedule });
  } catch (err) {
    return handleRouteError(
      "ADMIN BACKUP SCHEDULE GET ERROR:",
      err,
      "Failed to load backup schedule."
    );
  }
}

export async function PATCH(req) {
  try {
    const { actor, error } = await requireSuperAdmin(req, {
      limit: 15,
      actionLabel: "backup_schedule_update",
    });
    if (error) return error;

    const body = await readJson(req);
    const schedule = await updateBackupConfig(body, actor);
    return ok({ schedule });
  } catch (err) {
    return handleRouteError(
      "ADMIN BACKUP SCHEDULE PATCH ERROR:",
      err,
      "Failed to update backup schedule."
    );
  }
}
