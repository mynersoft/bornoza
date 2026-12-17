import mongoose from "mongoose";
import { AppError } from "./errors.js";
import { syncUserLevelProgress } from "./studentHelpers.js";
import {
  CEFR_LEVELS,
  DEFAULT_DAILY_NEW_WORDS,
  DEFAULT_TIMEZONE,
  calculateSrsSchedule,
  getLocalDateString,
  normalizeDailyGoal,
  normalizeTimezone,
  normalizeVerbForms,
} from "./vocabSrs.js";
import UserSettings from "../models/UserSettings.js";
import UserVocabularyProgress from "../models/UserVocabularyProgress.js";
import Vocabulary from "../models/Vocabulary.js";
import VocabularyCategory from "../models/VocabularyCategory.js";
import VocabularyDailyActivity from "../models/VocabularyDailyActivity.js";

export function assertObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

export async function getUserVocabSettings(userDoc) {
  const doc = await UserSettings.findOne({ user: userDoc._id })
    .select("vocabulary")
    .lean();
  const v = doc?.vocabulary || {};
  return {
    dailyGoal: normalizeDailyGoal(v.dailyGoal ?? DEFAULT_DAILY_NEW_WORDS),
    preferredLevel:
      v.preferredLevel === "ALL" || CEFR_LEVELS.includes(v.preferredLevel)
        ? v.preferredLevel
        : "A1",
    preferredCategoryIds: Array.isArray(v.preferredCategoryIds)
      ? v.preferredCategoryIds.map((id) => String(id))
      : [],
    autoPronounce: v.autoPronounce !== false,
    reminderEnabled: Boolean(v.reminderEnabled),
    reminderTime: typeof v.reminderTime === "string" && /^\d{2}:\d{2}$/.test(v.reminderTime)
      ? v.reminderTime
      : "20:00",
    timezone: normalizeTimezone(v.timezone || DEFAULT_TIMEZONE),
  };
}

export async function expandCategoryIds(categoryIds = []) {
  const validIds = categoryIds
    .map((id) => String(id).trim())
    .filter((id) => mongoose.Types.ObjectId.isValid(id));
  if (validIds.length === 0) return [];
  const objIds = validIds.map((id) => new mongoose.Types.ObjectId(id));
  const children = await VocabularyCategory.find({
    parentId: { $in: objIds },
    isActive: true,
  })
    .select("_id")
    .lean();
  const merged = new Set(validIds);
  for (const c of children) merged.add(String(c._id));
  return Array.from(merged).map((id) => new mongoose.Types.ObjectId(id));
}

export async function ensureTodayActivity(userId, dailyGoal, todayStr) {
  const safeGoal = normalizeDailyGoal(dailyGoal);
  let doc = await VocabularyDailyActivity.findOne({ userId, date: todayStr }).lean();
  if (doc) {
    if (doc.dailyGoal !== safeGoal) {
      doc = await VocabularyDailyActivity.findOneAndUpdate(
        { userId, date: todayStr },
        {
          $set: {
            dailyGoal: safeGoal,
            isGoalCompleted: Number(doc.newWords || 0) >= safeGoal,
          },
        },
        { new: true }
      ).lean();
    }
    return doc;
  }

  try {
    doc = await VocabularyDailyActivity.findOneAndUpdate(
      { userId, date: todayStr },
      {
        $setOnInsert: {
          userId,
          date: todayStr,
          dailyGoal: safeGoal,
          newWords: 0,
          newWordIds: [],
          reviewedWords: 0,
          quizCount: 0,
          correctAnswers: 0,
          wrongAnswers: 0,
          speakingMinutes: 0,
          isGoalCompleted: false,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    return doc;
  } catch (err) {
    if (err?.code === 11000) {
      return VocabularyDailyActivity.findOne({ userId, date: todayStr }).lean();
    }
    throw err;
  }
}

export function serializeWord(word, progress = null, categoryName = "") {
  return {
    id: String(word._id),
    word: word.word,
    slug: word.slug,
    meaning: word.meaning,
    pronunciation: word.pronunciation || "",
    imageUrl: word.imageUrl || null,
    partOfSpeech: word.partOfSpeech || "noun",
    verbForms: normalizeVerbForms(word),
    level: word.level || "A1",
    categoryId: word.categoryId ? String(word.categoryId._id || word.categoryId) : "",
    categoryName: categoryName || word.categoryId?.name || "",
    examples: (word.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
    synonyms: word.synonyms || [],
    antonyms: word.antonyms || [],
    tags: word.tags || [],
    difficulty: word.difficulty || 1,
    isPublished: word.isPublished !== false,
    progress: progress
      ? {
          status: progress.status || "new",
          isFavorite: Boolean(progress.isFavorite),
          correctCount: progress.correctCount || 0,
          wrongCount: progress.wrongCount || 0,
          reviewCount: progress.reviewCount || 0,
          intervalDays: progress.intervalDays || 0,
          easeFactor: progress.easeFactor || 2.5,
          repetition: progress.repetition || 0,
          lastQuality: progress.lastQuality ?? null,
          lastReviewedAt: progress.lastReviewedAt || null,
          nextReviewAt: progress.nextReviewAt || null,
          learnedAt: progress.learnedAt || null,
        }
      : {
          status: "new",
          isFavorite: false,
          correctCount: 0,
          wrongCount: 0,
          reviewCount: 0,
          intervalDays: 0,
          easeFactor: 2.5,
          repetition: 0,
          lastQuality: null,
          lastReviewedAt: null,
          nextReviewAt: null,
          learnedAt: null,
        },
  };
}

export async function setWordBookmark({ userId, vocabularyId, isFavorite }) {
  const vocabObjId = assertObjectId(vocabularyId, "vocabularyId");
  const word = await Vocabulary.findOne({ _id: vocabObjId, isPublished: true })
    .select("_id")
    .lean();
  if (!word) {
    throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
  }

  const existing = await UserVocabularyProgress.findOne({
    userId,
    vocabularyId: vocabObjId,
  }).lean();

  const nextFav =
    typeof isFavorite === "boolean" ? isFavorite : !Boolean(existing?.isFavorite);

  if (nextFav) {
    const updated = await UserVocabularyProgress.findOneAndUpdate(
      { userId, vocabularyId: vocabObjId },
      {
        $setOnInsert: { userId, vocabularyId: vocabObjId, status: "new" },
        $set: { isFavorite: true },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean();
    return {
      vocabularyId: String(vocabObjId),
      isFavorite: Boolean(updated?.isFavorite ?? true),
      removedFromDatabase: false,
    };
  }

  if (existing) {
    const hasReviewProgress =
      existing.status === "learning" ||
      existing.status === "review" ||
      Number(existing.reviewCount || 0) > 0 ||
      Number(existing.wrongCount || 0) > 0;
    if (hasReviewProgress) {
      await UserVocabularyProgress.updateOne(
        { userId, vocabularyId: vocabObjId },
        { $set: { isFavorite: false } }
      );
    } else {
      await UserVocabularyProgress.deleteOne({ userId, vocabularyId: vocabObjId });
    }
  }

  return {
    vocabularyId: String(vocabObjId),
    isFavorite: false,
    removedFromDatabase: true,
  };
}

export async function recordWordLearned({ userId, vocabularyId, knowsWord, settings, now = new Date() }) {
  const vocabObjId = assertObjectId(vocabularyId, "vocabularyId");
  const word = await Vocabulary.findOne({ _id: vocabObjId, isPublished: true }).lean();
  if (!word) {
    throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
  }

  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);
  const existing = await UserVocabularyProgress.findOne({ userId, vocabularyId: vocabObjId }).lean();

  if (knowsWord !== false) {
    const existingActivity = await VocabularyDailyActivity.findOne({ userId, date: todayStr }).lean();
    return {
      savedToDatabase: false,
      progress: serializeWord(word, existing || null).progress,
      daily: {
        date: todayStr,
        dailyGoal: cap,
        newWordsDone: Math.min(cap, existingActivity?.newWords || 0),
        isGoalCompleted: Boolean(existingActivity?.isGoalCompleted),
      },
    };
  }

  const quality = 1;
  const alreadyLearned = Boolean(existing?.learnedAt);

  let activity = await ensureTodayActivity(userId, cap, todayStr);

  if (!alreadyLearned) {
    // Atomically increment newWords ONLY if still strictly below cap.
    const capGuardKey = `newWordIds.${cap - 1}`;
    let claimed = await VocabularyDailyActivity.findOneAndUpdate(
      {
        userId,
        date: todayStr,
        newWords: { $lt: cap },
        newWordIds: vocabObjId,
      },
      { $inc: { newWords: 1 } },
      { new: true }
    ).lean();

    if (!claimed) {
      // Word wasn't in pre-assigned newWordIds; allow slot if newWords < cap
      claimed = await VocabularyDailyActivity.findOneAndUpdate(
        {
          userId,
          date: todayStr,
          newWords: { $lt: cap },
          newWordIds: { $ne: vocabObjId },
          [capGuardKey]: { $exists: false },
        },
        {
          $inc: { newWords: 1 },
          $push: { newWordIds: vocabObjId },
        },
        { new: true }
      ).lean();
    }

    if (!claimed) {
      // One last check if user already hit cap while word wasn't in pre-assigned array
      const fallbackClaim = await VocabularyDailyActivity.findOneAndUpdate(
        {
          userId,
          date: todayStr,
          newWords: { $lt: cap },
        },
        { $inc: { newWords: 1 } },
        { new: true }
      ).lean();
      if (!fallbackClaim) {
        throw new AppError(
          409,
          "DAILY_LIMIT_REACHED",
          `Daily limit of ${cap} new words reached for today. Review or take a quiz!`
        );
      }
      claimed = fallbackClaim;
    }

    activity = claimed;
    if (claimed.newWords >= cap && !claimed.isGoalCompleted) {
      activity = await VocabularyDailyActivity.findOneAndUpdate(
        { userId, date: todayStr },
        { $set: { isGoalCompleted: true } },
        { new: true }
      ).lean();
    }
  }

  const srs = calculateSrsSchedule(existing || {}, quality, now);
  const progress = await UserVocabularyProgress.findOneAndUpdate(
    { userId, vocabularyId: vocabObjId },
    {
      $setOnInsert: {
        userId,
        vocabularyId: vocabObjId,
        learnedAt: now,
      },
      $set: {
        status: srs.status,
        intervalDays: srs.intervalDays,
        easeFactor: srs.easeFactor,
        repetition: srs.repetition,
        lastQuality: srs.lastQuality,
        lastReviewedAt: srs.lastReviewedAt,
        nextReviewAt: srs.nextReviewAt,
      },
      $inc: {
        reviewCount: 1,
        correctCount: srs.isCorrect ? 1 : 0,
        wrongCount: srs.isCorrect ? 0 : 1,
      },
    },
    { upsert: true, new: true, setDefaultsOnInsert: true }
  ).lean();

  if (!progress.learnedAt) {
    await UserVocabularyProgress.updateOne(
      { _id: progress._id, learnedAt: null },
      { $set: { learnedAt: now } }
    );
    progress.learnedAt = now;
  }

  await syncUserLevelProgress({ userId, now }).catch(() => null);

  return {
    progress: serializeWord(word, progress).progress,
    daily: {
      date: todayStr,
      dailyGoal: cap,
      newWordsDone: Math.min(cap, activity?.newWords || 0),
      isGoalCompleted: Boolean(activity?.isGoalCompleted),
    },
  };
}

export async function recordWordReview({ userId, vocabularyId, quality, settings, now = new Date() }) {
  const q = Number(quality);
  if (!Number.isFinite(q) || q < 0 || q > 5) {
    throw new AppError(400, "INVALID_QUALITY", "quality must be between 0 and 5.");
  }
  const vocabObjId = assertObjectId(vocabularyId, "vocabularyId");
  const word = await Vocabulary.findOne({ _id: vocabObjId, isPublished: true }).lean();
  if (!word) {
    throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
  }

  const existing = await UserVocabularyProgress.findOne({ userId, vocabularyId: vocabObjId }).lean();
  const srs = calculateSrsSchedule(existing || {}, q, now);

  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);
  await ensureTodayActivity(userId, cap, todayStr);

  const [progress] = await Promise.all([
    UserVocabularyProgress.findOneAndUpdate(
      { userId, vocabularyId: vocabObjId },
      {
        $setOnInsert: {
          userId,
          vocabularyId: vocabObjId,
          learnedAt: now,
        },
        $set: {
          status: srs.status,
          intervalDays: srs.intervalDays,
          easeFactor: srs.easeFactor,
          repetition: srs.repetition,
          lastQuality: srs.lastQuality,
          lastReviewedAt: srs.lastReviewedAt,
          nextReviewAt: srs.nextReviewAt,
        },
        $inc: {
          reviewCount: 1,
          correctCount: srs.isCorrect ? 1 : 0,
          wrongCount: srs.isCorrect ? 0 : 1,
        },
      },
      { upsert: true, new: true, setDefaultsOnInsert: true }
    ).lean(),
    VocabularyDailyActivity.updateOne(
      { userId, date: todayStr },
      {
        $inc: {
          reviewedWords: 1,
          correctAnswers: srs.isCorrect ? 1 : 0,
          wrongAnswers: srs.isCorrect ? 0 : 1,
        },
      }
    ),
  ]);

  await syncUserLevelProgress({ userId, now }).catch(() => null);

  return {
    vocabularyId: String(vocabObjId),
    progress: serializeWord(word, progress).progress,
  };
}
