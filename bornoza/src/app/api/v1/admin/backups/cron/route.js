import { requireCronOrSuperAdmin } from "@/lib/backupAuth";
import { runScheduledBackupCheck } from "@/lib/backupService";
import { handleRouteError, ok, readJson } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleCron(req, { allowForce = false } = {}) {
  try {
    const { actor, error } = await requireCronOrSuperAdmin(req);
    if (error) return error;

    let force = false;
    if (allowForce && actor.authSource !== "cron_secret") {
      const body = await readJson(req).catch(() => ({}));
      force = body?.force === true;
    }

    const result = await runScheduledBackupCheck({ force, actor });
    return ok(result);
  } catch (err) {
    return handleRouteError(
      "ADMIN BACKUP CRON ERROR:",
      err,
      "Scheduled backup execution failed."
    );
  }
}

export async function GET(req) {
  return handleCron(req, { allowForce: false });
}

export async function POST(req) {
  return handleCron(req, { allowForce: true });
}
