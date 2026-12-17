import mongoose from "mongoose";
import {
  DEFAULT_SYNC_SETTINGS,
  normalizeSyncMode,
  normalizeSyncSettings,
  normalizeSyncTime,
  normalizeSyncTimezone,
} from "@/lib/dailySyncUtils";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { recordStudentActivity, syncUserLevelProgress } from "@/lib/studentHelpers";
import {
  getUserVocabSettings,
  recordWordLearned,
  recordWordReview,
  setWordBookmark,
} from "@/lib/vocabHelpers";
import Pattern from "@/models/Pattern";
import UserPatternProgress from "@/models/UserPatternProgress";
import UserSettings from "@/models/UserSettings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getStudentSyncSettings(userDoc) {
  const doc = await UserSettings.findOne({ user: userDoc._id })
    .select("dataSync vocabulary.timezone")
    .lean();

  const raw = doc?.dataSync || {};
  return normalizeSyncSettings({
    ...DEFAULT_SYNC_SETTINGS,
    ...raw,
    timezone: raw.timezone || doc?.vocabulary?.timezone || DEFAULT_SYNC_SETTINGS.timezone,
  });
}

async function updateStudentSyncSettings(userDoc, body = {}) {
  const current = await getStudentSyncSettings(userDoc);
  const nextMode = body.mode !== undefined ? normalizeSyncMode(body.mode) : current.mode;

  let nextSyncTime = current.syncTime;
  if (body.syncTime !== undefined) {
    const t = String(body.syncTime || "").trim();
    if (!/^(?:[01]\d|2[0-3]):[0-5]\d$/.test(t)) {
      throw new AppError(400, "INVALID_SYNC_TIME", "syncTime must be HH:mm (00:00-23:59).");
    }
    nextSyncTime = normalizeSyncTime(t);
  }

  const nextTimezone =
    body.timezone !== undefined ? normalizeSyncTimezone(body.timezone) : current.timezone;

  const updated = await UserSettings.findOneAndUpdate(
    { user: userDoc._id },
    {
      $set: {
        "dataSync.mode": nextMode,
        "dataSync.syncTime": nextSyncTime,
        "dataSync.timezone": nextTimezone,
      },
      $setOnInsert: { user: userDoc._id },
    },
    { upsert: true, new: true }
  ).lean();

  return normalizeSyncSettings(updated?.dataSync || { mode: nextMode, syncTime: nextSyncTime, timezone: nextTimezone });
}

async function processStudentDailySyncBatch({ userDoc, body = {}, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const vocabSettings = await getUserVocabSettings(userDoc);

  const vocabLearns = Array.isArray(body.vocabLearns) ? body.vocabLearns.slice(0, 200) : [];
  const vocabReviews = Array.isArray(body.vocabReviews) ? body.vocabReviews.slice(0, 200) : [];
  const vocabFavorites = Array.isArray(body.vocabFavorites) ? body.vocabFavorites.slice(0, 200) : [];
  const patternProgress = Array.isArray(body.patternProgress) ? body.patternProgress.slice(0, 100) : [];

  let syncedCount = 0;
  let skippedCount = 0;
  const errors = [];

  for (const item of vocabLearns) {
    if (item?.knowsWord !== false) {
      skippedCount += 1;
      continue;
    }
    try {
      await recordWordLearned({
        userId,
        vocabularyId: item?.vocabularyId,
        knowsWord: false,
        settings: vocabSettings,
        now,
      });
      syncedCount += 1;
    } catch (err) {
      if (err instanceof AppError && (err.code === "DAILY_LIMIT_REACHED" || err.code === "WORD_NOT_FOUND")) {
        skippedCount += 1;
      } else {
        errors.push({ type: "vocab_learn", id: item?.vocabularyId || "", message: err?.message || "Failed" });
      }
    }
  }

  for (const item of vocabReviews) {
    try {
      await recordWordReview({
        userId,
        vocabularyId: item?.vocabularyId,
        quality: item?.quality,
        settings: vocabSettings,
        now,
      });
      syncedCount += 1;
    } catch (err) {
      errors.push({ type: "vocab_review", id: item?.vocabularyId || "", message: err?.message || "Failed" });
    }
  }

  for (const item of vocabFavorites) {
    const wid = String(item?.vocabularyId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(wid)) {
      skippedCount += 1;
      continue;
    }
    try {
      await setWordBookmark({
        userId,
        vocabularyId: wid,
        isFavorite: Boolean(item?.isFavorite),
      });
      syncedCount += 1;
    } catch (err) {
      if (err instanceof AppError && err.code === "WORD_NOT_FOUND") {
        skippedCount += 1;
      } else {
        errors.push({ type: "vocab_favorite", id: wid, message: err?.message || "Failed" });
      }
    }
  }

  for (const item of patternProgress) {
    const pid = String(item?.patternId || "").trim();
    if (!mongoose.Types.ObjectId.isValid(pid)) {
      skippedCount += 1;
      continue;
    }
    try {
      const exists = await Pattern.exists({ _id: pid });
      if (!exists) {
        skippedCount += 1;
        continue;
      }
      const completed = item?.completed !== false;
      await UserPatternProgress.findOneAndUpdate(
        { userId, patternId: pid },
        {
          $set: {
            isCompleted: completed,
            completedAt: completed ? now : null,
          },
        },
        { upsert: true }
      );
      if (completed) {
        await recordStudentActivity({ userDoc, type: "pattern", patternId: pid, now });
      }
      syncedCount += 1;
    } catch (err) {
      errors.push({ type: "pattern_progress", id: pid, message: err?.message || "Failed" });
    }
  }

  if (syncedCount > 0) {
    await syncUserLevelProgress({ userId, now }).catch(() => null);
  }

  const updatedSettings = await UserSettings.findOneAndUpdate(
    { user: userDoc._id },
    {
      $set: { "dataSync.lastSyncedAt": now },
      $setOnInsert: { user: userDoc._id },
    },
    { upsert: true, new: true }
  ).lean();

  return {
    syncedCount,
    skippedCount,
    errors,
    lastSyncedAt: (updatedSettings?.dataSync?.lastSyncedAt || now).toISOString(),
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const settings = await getStudentSyncSettings(user);
      return ok({ settings });

  } catch (error) {
    return handleRouteError("GET /api/v1/student/sync ERROR:", error, "Request failed.");
  }
}

export async function PUT(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const settings = await updateStudentSyncSettings(user, body);
      return ok({ settings });

  } catch (error) {
    return handleRouteError("PUT /api/v1/student/sync ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const result = await processStudentDailySyncBatch({
        userDoc: user,
        body,
        now: new Date(),
      });
      return ok(result);

  } catch (error) {
    return handleRouteError("POST /api/v1/student/sync ERROR:", error, "Request failed.");
  }
}
