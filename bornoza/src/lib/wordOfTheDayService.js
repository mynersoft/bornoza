import mongoose from "mongoose";
import { extractInvalidFcmTokens, sanitizeFcmToken } from "./chatNotifications.js";
import { getLocalDateString, selectWordOfTheDayFromPool } from "./vocabSrs.js";
import Notification from "../models/Notification.js";
import SiteSettings from "../models/SiteSettings.js";
import User from "../models/User.js";
import UserVocabularyProgress from "../models/UserVocabularyProgress.js";
import Vocabulary from "../models/Vocabulary.js";

export const WOTD_SLOTS = ["morning", "lunch", "evening"];
export const WOTD_CEFR_OPTIONS = ["ALL", "A1", "A2", "B1", "B2", "C1", "C2"];
export const DEFAULT_WOTD_CONFIG = Object.freeze({
  enabled: true,
  selectedWordId: null,
  selectedCefrLevel: "ALL",
  morningTime: "08:00",
  lunchTime: "13:00",
  eveningTime: "19:00",
  timezone: "Asia/Dhaka",
  lastSentSlotKey: "",
  lastSentSlot: "",
  lastSentAt: null,
  lastSentWord: "",
  lastSentCount: 0,
});

const SLOT_LABELS = {
  morning: "Morning Word of the Day",
  lunch: "Lunchtime Word of the Day",
  evening: "Evening Word of the Day",
};

const TIME_HHMM_REGEX = /^([01]\d|2[0-3]):([0-5]\d)$/;

export function normalizeTimeHHMM(value, fallback = "08:00") {
  const clean = String(value || "").trim();
  return TIME_HHMM_REGEX.test(clean) ? clean : fallback;
}

export function normalizeCefrFilter(value) {
  const upper = String(value || "ALL").trim().toUpperCase();
  return WOTD_CEFR_OPTIONS.includes(upper) ? upper : "ALL";
}

export function normalizeWotdTimezone(value) {
  const clean = String(value || "Asia/Dhaka").trim();
  if (!clean) return "Asia/Dhaka";
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: clean }).format(new Date());
    return clean;
  } catch {
    return "Asia/Dhaka";
  }
}

export function normalizeWotdConfig(raw) {
  const src = raw || {};
  return {
    enabled: src.enabled !== false,
    selectedWordId: src.selectedWordId ? String(src.selectedWordId) : null,
    selectedCefrLevel: normalizeCefrFilter(src.selectedCefrLevel),
    morningTime: normalizeTimeHHMM(src.morningTime, DEFAULT_WOTD_CONFIG.morningTime),
    lunchTime: normalizeTimeHHMM(src.lunchTime, DEFAULT_WOTD_CONFIG.lunchTime),
    eveningTime: normalizeTimeHHMM(src.eveningTime, DEFAULT_WOTD_CONFIG.eveningTime),
    timezone: normalizeWotdTimezone(src.timezone),
    lastSentSlotKey: String(src.lastSentSlotKey || ""),
    lastSentSlot: String(src.lastSentSlot || ""),
    lastSentAt: src.lastSentAt ? new Date(src.lastSentAt).toISOString() : null,
    lastSentWord: String(src.lastSentWord || ""),
    lastSentCount: Math.max(0, Number(src.lastSentCount) || 0),
  };
}

function parseMinutesOfDay(hhmm) {
  const [h, m] = normalizeTimeHHMM(hhmm, "08:00").split(":").map(Number);
  return h * 60 + m;
}

export function getLocalClockInTimezone(now = new Date(), timezone = "Asia/Dhaka") {
  const tz = normalizeWotdTimezone(timezone);
  const dateStr = getLocalDateString(now, tz);
  try {
    const parts = new Intl.DateTimeFormat("en-GB", {
      timeZone: tz,
      hour: "2-digit",
      minute: "2-digit",
      hour12: false,
    }).formatToParts(now);
    const hour = Number(parts.find((p) => p.type === "hour")?.value ?? 0) % 24;
    const minute = Number(parts.find((p) => p.type === "minute")?.value ?? 0);
    return { dateStr, hour, minute, minutesOfDay: hour * 60 + minute, timezone: tz };
  } catch {
    const hour = now.getUTCHours();
    const minute = now.getUTCMinutes();
    return { dateStr, hour, minute, minutesOfDay: hour * 60 + minute, timezone: "UTC" };
  }
}

export function resolveCurrentWotdSlot(now = new Date(), rawConfig = {}, windowMinutes = 45) {
  const config = normalizeWotdConfig(rawConfig);
  const clock = getLocalClockInTimezone(now, config.timezone);
  const scheduleMap = {
    morning: parseMinutesOfDay(config.morningTime),
    lunch: parseMinutesOfDay(config.lunchTime),
    evening: parseMinutesOfDay(config.eveningTime),
  };

  let bestSlot = null;
  let bestDiff = Infinity;
  for (const slot of WOTD_SLOTS) {
    const diff = Math.abs(clock.minutesOfDay - scheduleMap[slot]);
    const wrappedDiff = Math.min(diff, 1440 - diff);
    if (wrappedDiff <= windowMinutes && wrappedDiff < bestDiff) {
      bestDiff = wrappedDiff;
      bestSlot = slot;
    }
  }
  return bestSlot ? { slot: bestSlot, dateStr: clock.dateStr, slotKey: `${clock.dateStr}:${bestSlot}`, clock } : null;
}

export function formatAdminWordSummary(doc, dateStr) {
  if (!doc) return null;
  const firstEx = Array.isArray(doc.examples)
    ? doc.examples.find((e) => String(e?.en || "").trim()) || doc.examples[0]
    : null;
  return {
    id: String(doc._id || doc.id || ""),
    word: String(doc.word || "").trim(),
    slug: String(doc.slug || "").trim(),
    meaning: String(doc.meaning || "").trim(),
    pronunciation: String(doc.pronunciation || "").trim(),
    partOfSpeech: String(doc.partOfSpeech || "noun").trim(),
    level: String(doc.level || "A1").trim().toUpperCase(),
    categoryName: String(doc.categoryName || doc.categoryId?.name || "").trim(),
    exampleEn: String(firstEx?.en || doc.exampleEn || "").trim(),
    exampleBn: String(firstEx?.bn || doc.exampleBn || "").trim(),
    date: dateStr,
  };
}

export function buildWotdSlotNotificationContent(wordSummary, slot = "morning") {
  const safeSlot = WOTD_SLOTS.includes(slot) ? slot : "morning";
  const slotLabel = SLOT_LABELS[safeSlot];
  const word = String(wordSummary?.word || "").trim();
  const meaning = String(wordSummary?.meaning || "").trim();
  const level = String(wordSummary?.level || "A1").trim().toUpperCase();
  const exampleEn = String(wordSummary?.exampleEn || "").trim();
  const slug = String(wordSummary?.slug || word.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""));

  const title = `${slotLabel}: ${word} (${level})`.slice(0, 140);
  const message = exampleEn
    ? `${meaning} — "${exampleEn}"`.slice(0, 1000)
    : `${meaning}. Tap to practice this word today.`.slice(0, 1000);

  return {
    slot: safeSlot,
    slotLabel,
    title,
    message,
    actionRoute: slug ? `/vocabulary/${slug}` : "/vocabulary",
    actionLabel: "Learn Word",
  };
}

export async function getWotdConfigFromDb() {
  const doc = await SiteSettings.findOne({ key: "default" })
    .select("wordOfTheDayConfig")
    .lean();
  return normalizeWotdConfig(doc?.wordOfTheDayConfig);
}

export async function resolveWordOfTheDayData({ userId, settings, now = new Date() }) {
  const config = await getWotdConfigFromDb();
  const todayStr = getLocalDateString(now, settings?.timezone || config.timezone);

  const queryFilter = { isPublished: true };
  if (config.selectedCefrLevel && config.selectedCefrLevel !== "ALL") {
    queryFilter.level = config.selectedCefrLevel;
  }

  const [progressRows, pinnedDoc, filteredWords] = await Promise.all([
    userId
      ? UserVocabularyProgress.find({ userId })
          .select("vocabularyId status learnedAt")
          .lean()
      : Promise.resolve([]),
    config.selectedWordId && mongoose.Types.ObjectId.isValid(config.selectedWordId)
      ? Vocabulary.findOne({ _id: config.selectedWordId, isPublished: true })
          .populate("categoryId", "name")
          .lean()
      : Promise.resolve(null),
    Vocabulary.find(queryFilter)
      .sort({ sortOrder: 1, _id: 1 })
      .limit(400)
      .populate("categoryId", "name")
      .lean(),
  ]);

  let catalogWords = filteredWords;
  if (catalogWords.length === 0 && queryFilter.level) {
    catalogWords = await Vocabulary.find({ isPublished: true })
      .sort({ sortOrder: 1, _id: 1 })
      .limit(400)
      .populate("categoryId", "name")
      .lean();
  }

  const learnedIds = new Set(
    progressRows.filter((p) => Boolean(p.learnedAt)).map((p) => String(p.vocabularyId))
  );
  const masteredIds = new Set(
    progressRows.filter((p) => p.status === "mastered").map((p) => String(p.vocabularyId))
  );

  const withExamples = catalogWords.filter(
    (w) => Array.isArray(w.examples) && w.examples.some((e) => String(e?.en || "").trim())
  );
  const pool = withExamples.length >= 7 ? withExamples : catalogWords;

  const autoResult = selectWordOfTheDayFromPool({
    words: pool,
    learnedIds,
    masteredIds,
    dateStr: todayStr,
    userId: String(userId || ""),
    upcomingCount: 7,
  });

  const pinnedSummary = pinnedDoc ? formatAdminWordSummary(pinnedDoc, todayStr) : null;
  const wordOfTheDay = pinnedSummary || autoResult.wordOfTheDay;
  const source = pinnedSummary ? "admin" : "auto";

  const upcoming = pinnedSummary
    ? [autoResult.wordOfTheDay, ...autoResult.upcoming]
        .filter((item) => item && item.id !== pinnedSummary.id)
        .slice(0, 7)
    : autoResult.upcoming;

  return {
    date: todayStr,
    source,
    selectedCefrLevel: config.selectedCefrLevel,
    wordOfTheDay,
    upcoming,
    schedule: {
      enabled: config.enabled,
      morningTime: config.morningTime,
      lunchTime: config.lunchTime,
      eveningTime: config.eveningTime,
      timezone: config.timezone,
    },
  };
}

export async function dispatchWordOfTheDayNotifications({
  slot = "morning",
  wordIdOverride = null,
  force = false,
  actor = null,
  messagingFactory = null,
  now = new Date(),
} = {}) {
  const safeSlot = WOTD_SLOTS.includes(slot) ? slot : "morning";
  const config = await getWotdConfigFromDb();
  const clock = getLocalClockInTimezone(now, config.timezone);
  const slotKey = `${clock.dateStr}:${safeSlot}`;

  if (!force && !config.enabled) {
    return { skipped: true, reason: "Word of the Day notifications are disabled.", slotKey };
  }
  if (!force && config.lastSentSlotKey === slotKey) {
    return { skipped: true, reason: `Already sent for ${slotKey}.`, slotKey };
  }

  // Pick word: explicit override -> admin pinned -> CEFR pool rotation
  const targetWordId = wordIdOverride || config.selectedWordId;
  let wordDoc = null;
  if (targetWordId && mongoose.Types.ObjectId.isValid(targetWordId)) {
    wordDoc = await Vocabulary.findOne({ _id: targetWordId, isPublished: true })
      .populate("categoryId", "name")
      .lean();
  }
  if (!wordDoc) {
    const queryFilter = { isPublished: true };
    if (config.selectedCefrLevel && config.selectedCefrLevel !== "ALL") {
      queryFilter.level = config.selectedCefrLevel;
    }
    let candidates = await Vocabulary.find(queryFilter)
      .sort({ sortOrder: 1, _id: 1 })
      .limit(400)
      .populate("categoryId", "name")
      .lean();
    if (candidates.length === 0 && queryFilter.level) {
      candidates = await Vocabulary.find({ isPublished: true })
        .sort({ sortOrder: 1, _id: 1 })
        .limit(400)
        .populate("categoryId", "name")
        .lean();
    }
    const withExamples = candidates.filter(
      (w) => Array.isArray(w.examples) && w.examples.some((e) => String(e?.en || "").trim())
    );
    const pool = withExamples.length > 0 ? withExamples : candidates;
    const picked = selectWordOfTheDayFromPool({
      words: pool,
      dateStr: clock.dateStr,
      userId: `broadcast:${safeSlot}`,
      upcomingCount: 0,
    });
    if (picked?.wordOfTheDay?.id) {
      wordDoc = pool.find((w) => String(w._id) === picked.wordOfTheDay.id) || pool[0] || null;
    }
  }

  if (!wordDoc) {
    return { skipped: true, reason: "No published vocabulary words available.", slotKey };
  }

  const wordSummary = formatAdminWordSummary(wordDoc, clock.dateStr);
  const content = buildWotdSlotNotificationContent(wordSummary, safeSlot);
  const campaignKey = force ? `wotd:${slotKey}:${now.getTime()}` : `wotd:${slotKey}`;

  const users = await User.find({ status: "active" })
    .select("_id firebaseUid fcmTokens")
    .lean();

  let inAppCount = 0;
  if (users.length > 0) {
    const existingKeys = !force
      ? new Set(
          (
            await Notification.find({
              campaignKey,
            })
              .select("userId")
              .lean()
          ).map((d) => String(d.userId))
        )
      : new Set();

    const docsToInsert = [];
    for (const u of users) {
      const uid = String(u.firebaseUid || "").trim();
      if (!uid || existingKeys.has(uid)) continue;
      docsToInsert.push({
        userId: uid,
        type: "word_of_the_day",
        title: content.title,
        message: content.message,
        actionRoute: content.actionRoute,
        actionLabel: content.actionLabel,
        source: actor?.uid && actor.uid !== "cron-scheduler" ? "admin" : "automation",
        sentByAdminUid: String(actor?.uid || ""),
        campaignKey,
        meta: {
          slot: safeSlot,
          date: clock.dateStr,
          wordId: wordSummary.id,
          word: wordSummary.word,
          level: wordSummary.level,
          meaning: wordSummary.meaning,
          exampleEn: wordSummary.exampleEn,
          exampleBn: wordSummary.exampleBn,
          pronunciation: wordSummary.pronunciation,
          partOfSpeech: wordSummary.partOfSpeech,
        },
      });
    }

    if (docsToInsert.length > 0) {
      const inserted = await Notification.insertMany(docsToInsert, { ordered: false }).catch(() => []);
      inAppCount = Array.isArray(inserted) ? inserted.length : docsToInsert.length;
    }
  }

  // Send FCM push notifications to registered Android devices
  let pushSentCount = 0;
  let pushFailedCount = 0;
  const allTokens = [];
  const tokenToUserId = new Map();
  for (const u of users) {
    const tokens = Array.isArray(u.fcmTokens) ? u.fcmTokens : [];
    for (const raw of tokens) {
      const tok = sanitizeFcmToken(raw);
      if (!tok || tokenToUserId.has(tok)) continue;
      allTokens.push(tok);
      tokenToUserId.set(tok, String(u._id));
    }
  }

  if (allTokens.length > 0 && typeof messagingFactory === "function") {
    let messaging = null;
    try {
      messaging = messagingFactory();
    } catch {
      messaging = null;
    }
    if (messaging && typeof messaging.sendEachForMulticast === "function") {
      const CHUNK_SIZE = 500;
      const invalidTokens = [];
      for (let i = 0; i < allTokens.length; i += CHUNK_SIZE) {
        const chunk = allTokens.slice(i, i + CHUNK_SIZE);
        try {
          const resp = await messaging.sendEachForMulticast({
            tokens: chunk,
            notification: {
              title: content.title,
              body: content.message,
            },
            data: {
              type: "word_of_the_day",
              slot: safeSlot,
              wordId: wordSummary.id,
              word: wordSummary.word,
              meaning: wordSummary.meaning,
              pronunciation: wordSummary.pronunciation,
              partOfSpeech: wordSummary.partOfSpeech,
              level: wordSummary.level,
              exampleEn: wordSummary.exampleEn,
              exampleBn: wordSummary.exampleBn,
              date: clock.dateStr,
              actionRoute: content.actionRoute,
            },
            android: {
              priority: "high",
              notification: {
                channelId: "word_of_the_day",
              },
            },
          });
          pushSentCount += Number(resp?.successCount || 0);
          pushFailedCount += Number(resp?.failureCount || 0);
          invalidTokens.push(...extractInvalidFcmTokens(chunk, resp));
        } catch {
          pushFailedCount += chunk.length;
        }
      }
      if (invalidTokens.length > 0) {
        await User.updateMany(
          { fcmTokens: { $in: invalidTokens } },
          { $pull: { fcmTokens: { $in: invalidTokens } } }
        ).catch(() => {});
      }
    }
  }

  await SiteSettings.findOneAndUpdate(
    { key: "default" },
    {
      $set: {
        "wordOfTheDayConfig.lastSentSlotKey": slotKey,
        "wordOfTheDayConfig.lastSentSlot": safeSlot,
        "wordOfTheDayConfig.lastSentAt": now,
        "wordOfTheDayConfig.lastSentWord": wordSummary.word,
        "wordOfTheDayConfig.lastSentCount": inAppCount,
      },
      $setOnInsert: { key: "default" },
    },
    { upsert: true }
  );

  return {
    skipped: false,
    slot: safeSlot,
    slotKey,
    word: wordSummary,
    inAppCount,
    pushSentCount,
    pushFailedCount,
    recipientsChecked: users.length,
  };
}
