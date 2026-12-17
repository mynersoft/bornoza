import mongoose from "mongoose";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { getUserVocabSettings } from "@/lib/vocabHelpers";
import { CEFR_LEVELS, normalizeDailyGoal, normalizeTimezone } from "@/lib/vocabSrs";
import UserSettings from "@/models/UserSettings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function updateUserVocabSettings(userDoc, body = {}) {
  const current = await getUserVocabSettings(userDoc);
  const nextDailyGoal =
    body.dailyGoal !== undefined ? normalizeDailyGoal(body.dailyGoal) : current.dailyGoal;

  let nextLevel = current.preferredLevel;
  if (body.preferredLevel !== undefined) {
    const lvl = String(body.preferredLevel || "").trim().toUpperCase();
    if (lvl !== "ALL" && !CEFR_LEVELS.includes(lvl)) {
      throw new AppError(400, "INVALID_LEVEL", "preferredLevel must be ALL or A1..C2.");
    }
    nextLevel = lvl;
  }

  let nextCategoryIds = current.preferredCategoryIds;
  if (Array.isArray(body.preferredCategoryIds)) {
    nextCategoryIds = body.preferredCategoryIds
      .map((id) => String(id).trim())
      .filter((id) => mongoose.Types.ObjectId.isValid(id));
  }

  const nextAutoPronounce =
    body.autoPronounce !== undefined ? Boolean(body.autoPronounce) : current.autoPronounce;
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

  let nextTimezone = current.timezone;
  if (body.timezone !== undefined) {
    nextTimezone = normalizeTimezone(body.timezone);
  }

  await UserSettings.findOneAndUpdate(
    { user: userDoc._id },
    {
      $set: {
        "vocabulary.dailyGoal": nextDailyGoal,
        "vocabulary.preferredLevel": nextLevel,
        "vocabulary.preferredCategoryIds": nextCategoryIds.map(
          (id) => new mongoose.Types.ObjectId(id)
        ),
        "vocabulary.autoPronounce": nextAutoPronounce,
        "vocabulary.reminderEnabled": nextReminderEnabled,
        "vocabulary.reminderTime": nextReminderTime,
        "vocabulary.timezone": nextTimezone,
      },
      $setOnInsert: { user: userDoc._id },
    },
    { upsert: true, new: true }
  );

  return {
    dailyGoal: nextDailyGoal,
    preferredLevel: nextLevel,
    preferredCategoryIds: nextCategoryIds,
    autoPronounce: nextAutoPronounce,
    reminderEnabled: nextReminderEnabled,
    reminderTime: nextReminderTime,
    timezone: nextTimezone,
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const settings = await getUserVocabSettings(user);
    return ok({ settings });
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/settings ERROR:", error, "Request failed.");
  }
}

export async function PUT(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await readJson(request);
    const settings = await updateUserVocabSettings(user, body);
    return ok({ settings });
  } catch (error) {
    return handleRouteError("PUT /api/vocabulary/settings ERROR:", error, "Request failed.");
  }
}
