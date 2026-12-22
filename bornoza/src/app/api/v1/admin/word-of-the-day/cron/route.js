import { requireCronOrSuperAdmin } from "@/lib/backupAuth";
import { connectDB } from "@/lib/connectDB";
import { adminMessaging, handleRouteError, ok, readJson } from "@/lib/routeAuth";
import {
  WOTD_SLOTS,
  dispatchWordOfTheDayNotifications,
  getWotdConfigFromDb,
  resolveCurrentWotdSlot,
} from "@/lib/wordOfTheDayService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

async function handleCron(request, explicitBody = null) {
  const auth = await requireCronOrSuperAdmin(request);
  if (auth.error) return auth.error;
  await connectDB();

  const now = new Date();
  const config = await getWotdConfigFromDb();
  const force = Boolean(explicitBody?.force);
  const requestedSlot = WOTD_SLOTS.includes(explicitBody?.slot) ? explicitBody.slot : null;

  if (!config.enabled && !force) {
    return ok({ skipped: true, reason: "Word of the Day notifications are disabled." });
  }

  let slot = requestedSlot;
  if (!slot) {
    const matched = resolveCurrentWotdSlot(now, config, 50);
    if (!matched) {
      return ok({ skipped: true, reason: "Current time is outside morning/lunch/evening notification windows." });
    }
    slot = matched.slot;
  }

  const result = await dispatchWordOfTheDayNotifications({
    slot,
    force,
    actor: auth.actor,
    messagingFactory: () => adminMessaging(),
    now,
  });

  return ok(result);
}

export async function GET(request) {
  try {
    return await handleCron(request, null);
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/word-of-the-day/cron ERROR:", error, "Word of the Day cron failed.");
  }
}

export async function POST(request) {
  try {
    let body = {};
    try {
      body = await readJson(request);
    } catch {
      body = {};
    }
    return await handleCron(request, body);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/word-of-the-day/cron ERROR:", error, "Word of the Day cron failed.");
  }
}
