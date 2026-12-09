import {
  BORNOZA_DISTRICTS,
  DISTRICT_BY_GAME_TYPE,
  GAME_TYPES,
  GAME_XP_RULES,
  getDhakaDateKey,
} from "../../lib/games/constants.js";
import { connectGameDB } from "../../lib/games/adapters.js";
import GameDailyChallenge from "../../models/GameDailyChallenge.js";
import GameQuestion from "../../models/GameQuestion.js";
import Vocabulary from "../../models/Vocabulary.js";
import { validateAdminQuestionPayload } from "../../validators/games.validator.js";
import { buildVocabWordHeistQuestion } from "./games.auto.helpers.js";
import { BORNOZA_GAMES_SEED_QUESTIONS } from "./seedQuestionsData.js";

export { buildVocabWordHeistQuestion };

const AUTO_REFRESH_MS = 10 * 60_000;
let lastAutoCheckAt = 0;
let inFlightAutoPromise = null;

async function runAutoEnsure({ force = false } = {}) {
  await connectGameDB();

  const counts = await GameQuestion.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: "$gameType", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  const needsCoreSeed =
    force || GAME_TYPES.some((gt) => (countMap.get(gt) || 0) < 15);

  let coreInserted = 0;
  let vocabSynced = 0;

  if (needsCoreSeed) {
    const ops = BORNOZA_GAMES_SEED_QUESTIONS.map((raw) => {
      const doc = validateAdminQuestionPayload(raw, { partial: false });
      return {
        updateOne: {
          filter: { gameType: doc.gameType, question: doc.question },
          update: { $setOnInsert: doc },
          upsert: true,
        },
      };
    });
    if (ops.length > 0) {
      const res = await GameQuestion.bulkWrite(ops, { ordered: false });
      coreInserted = Number(res.upsertedCount || 0);
    }
  }

  // Also opportunistically pull published B1/B2 vocabulary words into Word Heist
  if (needsCoreSeed || force) {
    try {
      const vocabDocs = await Vocabulary.find({
        isPublished: true,
        level: { $in: ["B1", "B2"] },
      })
        .select("word meaning partOfSpeech level examples")
        .limit(40)
        .lean();

      const vocabOps = [];
      for (const v of vocabDocs) {
        const built = buildVocabWordHeistQuestion(v);
        if (!built) continue;
        vocabOps.push({
          updateOne: {
            filter: { gameType: "word_heist", correctAnswer: built.correctAnswer },
            update: { $setOnInsert: built },
            upsert: true,
          },
        });
      }
      if (vocabOps.length > 0) {
        const vRes = await GameQuestion.bulkWrite(vocabOps, { ordered: false });
        vocabSynced = Number(vRes.upsertedCount || 0);
      }
    } catch {
      // Non-fatal if Vocabulary collection is unavailable or empty
    }
  }

  lastAutoCheckAt = Date.now();
  return { coreInserted, vocabSynced };
}

/**
 * Ensures Bornoza Games always has an active, self-populating question bank
 * without requiring any manual admin seeding or intervention.
 */
export async function ensureGamesAutoPopulated({ force = false } = {}) {
  const now = Date.now();
  if (!force && lastAutoCheckAt > 0 && now - lastAutoCheckAt < AUTO_REFRESH_MS) {
    return { skipped: true };
  }
  if (inFlightAutoPromise) {
    return inFlightAutoPromise;
  }
  inFlightAutoPromise = runAutoEnsure({ force }).finally(() => {
    inFlightAutoPromise = null;
  });
  return inFlightAutoPromise;
}

/**
 * Automatically picks & persists today's Daily Challenge in MongoDB (Asia/Dhaka)
 * if none exists yet—zero admin scheduling needed.
 */
export async function ensureAutoDailyChallenge(dateKey = getDhakaDateKey()) {
  await connectGameDB();
  const existing = await GameDailyChallenge.findOne({ dateKey }).lean();
  if (existing) {
    return existing.isActive ? existing : null;
  }

  await ensureGamesAutoPopulated();

  const daySeed = Number(String(dateKey).replace(/-/g, "")) || 1;
  const counts = await GameQuestion.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: "$gameType", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id, c.count]));

  let pickedGameType = GAME_TYPES[daySeed % GAME_TYPES.length];
  if ((countMap.get(pickedGameType) || 0) === 0) {
    pickedGameType = GAME_TYPES.find((gt) => (countMap.get(gt) || 0) > 0) || pickedGameType;
  }

  const pool = await GameQuestion.find({ isActive: true, gameType: pickedGameType })
    .select("_id")
    .limit(20)
    .lean();

  if (pool.length === 0) return null;

  const pickedIds = pool.slice(0, Math.min(5, pool.length)).map((q) => q._id);
  const district = DISTRICT_BY_GAME_TYPE[pickedGameType] || BORNOZA_DISTRICTS[0];

  try {
    const created = await GameDailyChallenge.findOneAndUpdate(
      { dateKey },
      {
        $setOnInsert: {
          dateKey,
          title: `${district.districtName} Daily Challenge`,
          description: `Play ${district.name} today to earn +${GAME_XP_RULES.DAILY_CHALLENGE_XP} bonus XP.`,
          gameType: pickedGameType,
          difficulty: "medium",
          questionIds: pickedIds,
          bonusXP: GAME_XP_RULES.DAILY_CHALLENGE_XP,
          isActive: true,
          createdByUid: "auto-engine",
        },
      },
      { new: true, upsert: true }
    ).lean();
    return created;
  } catch (err) {
    if (err?.code === 11000) {
      return GameDailyChallenge.findOne({ dateKey }).lean();
    }
    throw err;
  }
}

/**
 * Automatically quarantines heavily reported questions (>= 5 reports) when
 * healthy backup questions remain, so bad items self-heal without admin action.
 */
export async function autoModerateReportedQuestion({ questionId, gameType, reportCount }) {
  if (!questionId || !gameType || Number(reportCount) < 5) {
    return { autoPaused: false };
  }
  const remainingActive = await GameQuestion.countDocuments({
    gameType,
    isActive: true,
    _id: { $ne: questionId },
  });
  if (remainingActive < 6) {
    return { autoPaused: false };
  }
  await GameQuestion.updateOne(
    { _id: questionId, isActive: true },
    { $set: { isActive: false, reportStatus: "reviewed" } }
  );
  return { autoPaused: true };
}
