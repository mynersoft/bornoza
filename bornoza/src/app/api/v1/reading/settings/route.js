import { AppError } from "@/lib/errors";
import { getUserReadingSettings } from "@/lib/readingHelpers";
import {
  READING_CEFR_LEVELS,
  normalizeAccent,
  normalizeReadingGoalMinutes,
  normalizeSpeed,
} from "@/lib/readingUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import User from "@/models/User";
import UserSettings from "@/models/UserSettings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function updateUserReadingSettings(userDoc, body = {}) {
  const current = await getUserReadingSettings(userDoc);

  let nextLevel = current.preferredLevel;
  if (body.preferredLevel !== undefined) {
    const lvl = String(body.preferredLevel || "").trim().toUpperCase();
    if (lvl !== "ALL" && !READING_CEFR_LEVELS.includes(lvl)) {
      throw new AppError(400, "INVALID_LEVEL", "preferredLevel must be ALL or A1..C2.");
    }
    nextLevel = lvl;
  }

  const nextAccent = body.accent !== undefined ? normalizeAccent(body.accent) : current.accent;
  const nextVoiceName =
    body.voiceName !== undefined ? String(body.voiceName || "").trim().slice(0, 120) : current.voiceName;
  const nextSpeed =
    body.defaultSpeed !== undefined ? normalizeSpeed(body.defaultSpeed) : current.defaultSpeed;
  const nextShowBengali =
    body.showBengali !== undefined ? Boolean(body.showBengali) : current.showBengali;
  const nextDailyGoal =
    body.dailyGoalMinutes !== undefined
      ? normalizeReadingGoalMinutes(body.dailyGoalMinutes)
      : current.dailyGoalMinutes;
  const nextReminderEnabled =
    body.reminderEnabled !== undefined ? Boolean(body.reminderEnabled) : current.reminderEnabled;

  let nextReminderTime = current.reminderTime;
  if (body.reminderTime !== undefined) {
    const t = String(body.reminderTime || "").trim();
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) {
      throw new AppError(400, "INVALID_TIME", "reminderTime must be HH:mm (00:00-23:59).");
    }
    nextReminderTime = t;
  }

  await Promise.all([
    UserSettings.findOneAndUpdate(
      { user: userDoc._id },
      {
        $set: {
          "reading.preferredLevel": nextLevel,
          "reading.accent": nextAccent,
          "reading.voiceName": nextVoiceName,
          "reading.defaultSpeed": nextSpeed,
          "reading.showBengali": nextShowBengali,
          "reading.dailyGoalMinutes": nextDailyGoal,
          "reading.reminderEnabled": nextReminderEnabled,
          "reading.reminderTime": nextReminderTime,
          explanationLanguage: nextShowBengali ? "bn" : "en",
          "notifications.lessonReminder": nextReminderEnabled,
        },
        $setOnInsert: { user: userDoc._id },
      },
      { upsert: true, new: true }
    ),
    body.dailyGoalMinutes !== undefined
      ? User.updateOne({ _id: userDoc._id }, { $set: { dailyGoalMinutes: nextDailyGoal } })
      : Promise.resolve(),
  ]);

  return {
    preferredLevel: nextLevel,
    accent: nextAccent,
    voiceName: nextVoiceName,
    defaultSpeed: nextSpeed,
    showBengali: nextShowBengali,
    dailyGoalMinutes: nextDailyGoal,
    reminderEnabled: nextReminderEnabled,
    reminderTime: nextReminderTime,
    timezone: current.timezone,
  };
}

export async function GET(_req, context) {
  try {
    const auth = await requireStudent(_req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const settings = await getUserReadingSettings(user);
    return ok({ settings });
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/settings ERROR:", error, "Request failed.");
  }
}

export async function PUT(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await readJson(req);
    const settings = await updateUserReadingSettings(user, body);
    return ok({ settings });
  } catch (error) {
    return handleRouteError("PUT /api/v1/reading/settings ERROR:", error, "Request failed.");
  }
}
