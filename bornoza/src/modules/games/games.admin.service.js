import {
  DISTRICT_BY_GAME_TYPE,
  GAME_CEFR_LEVELS,
  GAME_DIFFICULTIES,
  GAME_REPORT_STATUSES,
  GAME_TYPES,
  getDhakaWeekKey,
} from "../../lib/games/constants.js";
import { GameAppError, connectGameDB } from "../../lib/games/adapters.js";
import GameQuestion from "../../models/GameQuestion.js";
import GameSession from "../../models/GameSession.js";
import GameStats from "../../models/GameStats.js";
import GameDailyChallenge from "../../models/GameDailyChallenge.js";
import WeeklyLeagueEntry from "../../models/WeeklyLeagueEntry.js";
import {
  extractBulkImportRecords,
  validateAdminDailyChallengePayload,
  validateAdminQuestionPayload,
} from "../../validators/games.validator.js";
import {
  ensureAutoDailyChallenge,
  ensureGamesAutoPopulated,
} from "./games.auto.service.js";

function serializeAdminQuestion(doc) {
  return {
    id: String(doc._id),
    gameType: doc.gameType,
    districtName: DISTRICT_BY_GAME_TYPE[doc.gameType]?.districtName || doc.gameType,
    gameName: DISTRICT_BY_GAME_TYPE[doc.gameType]?.name || doc.gameType,
    difficulty: doc.difficulty,
    cefrLevel: doc.cefrLevel || "B1",
    question: doc.question,
    promptData: doc.promptData || {},
    options: doc.options || [],
    correctAnswer: doc.correctAnswer,
    hint: doc.hint || "",
    explanation: doc.explanation || "",
    banglaMeaning: doc.banglaMeaning || "",
    exampleSentence: doc.exampleSentence || "",
    xp: doc.xp || 100,
    topic: doc.topic || "General",
    isActive: doc.isActive !== false,
    reportCount: doc.reportCount || 0,
    reportStatus: doc.reportStatus || "none",
    reports: Array.isArray(doc.reports) ? doc.reports : [],
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export async function adminListGameQuestions({
  gameType = null,
  difficulty = null,
  cefrLevel = null,
  isActive = null,
  reportStatus = null,
  search = "",
  page = 1,
  limit = 20,
}) {
  await connectGameDB();
  await ensureGamesAutoPopulated();
  const filter = {};
  if (gameType && GAME_TYPES.includes(gameType)) filter.gameType = gameType;
  if (difficulty && GAME_DIFFICULTIES.includes(difficulty)) filter.difficulty = difficulty;
  if (cefrLevel && GAME_CEFR_LEVELS.includes(cefrLevel)) filter.cefrLevel = cefrLevel;
  if (typeof isActive === "boolean") filter.isActive = isActive;
  if (reportStatus && GAME_REPORT_STATUSES.includes(reportStatus)) filter.reportStatus = reportStatus;

  const trimmed = String(search || "").trim();
  if (trimmed) {
    const safeRegex = new RegExp(trimmed.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.$or = [
      { question: safeRegex },
      { topic: safeRegex },
      { banglaMeaning: safeRegex },
      { explanation: safeRegex },
    ];
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    GameQuestion.find(filter)
      .sort({ updatedAt: -1, createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GameQuestion.countDocuments(filter),
  ]);

  return {
    items: docs.map(serializeAdminQuestion),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function adminCreateGameQuestion(body) {
  await connectGameDB();
  const payload = validateAdminQuestionPayload(body, { partial: false });
  const created = await GameQuestion.create(payload);
  return serializeAdminQuestion(created.toObject());
}

export async function adminGetGameQuestion(id) {
  await connectGameDB();
  const doc = await GameQuestion.findById(id).lean();
  if (!doc) {
    throw new GameAppError(404, "QUESTION_NOT_FOUND", "Game question not found.");
  }
  return serializeAdminQuestion(doc);
}

export async function adminUpdateGameQuestion(id, body) {
  await connectGameDB();
  const patch = validateAdminQuestionPayload(body, { partial: true });
  if (Object.keys(patch).length === 0) {
    throw new GameAppError(400, "VALIDATION_ERROR", "No valid update fields supplied.");
  }

  const updateOps = { $set: patch };
  if (patch.reportStatus === "resolved" || patch.reportStatus === "none") {
    updateOps.$set.reports = [];
  }

  const updated = await GameQuestion.findByIdAndUpdate(id, updateOps, {
    new: true,
    runValidators: true,
  }).lean();

  if (!updated) {
    throw new GameAppError(404, "QUESTION_NOT_FOUND", "Game question not found.");
  }
  return serializeAdminQuestion(updated);
}

export async function adminDeleteGameQuestion(id, { hard = false } = {}) {
  await connectGameDB();
  if (hard) {
    const deleted = await GameQuestion.findByIdAndDelete(id).lean();
    if (!deleted) {
      throw new GameAppError(404, "QUESTION_NOT_FOUND", "Game question not found.");
    }
    return { id: String(deleted._id), deleted: true, softDeactivated: false };
  }

  const updated = await GameQuestion.findByIdAndUpdate(
    id,
    { $set: { isActive: false } },
    { new: true }
  ).lean();
  if (!updated) {
    throw new GameAppError(404, "QUESTION_NOT_FOUND", "Game question not found.");
  }
  return { id: String(updated._id), deleted: false, softDeactivated: true, isActive: false };
}

export async function adminBulkImportGameQuestions(body) {
  const dryRun = Boolean(body?.dryRun);
  const records = extractBulkImportRecords(body);

  const validDocs = [];
  const errors = [];

  for (const { rowNumber, raw } of records) {
    try {
      const normalized = validateAdminQuestionPayload(raw, { partial: false });
      validDocs.push({ rowNumber, doc: normalized });
    } catch (err) {
      errors.push({
        row: rowNumber,
        question: String(raw?.question || "").slice(0, 80),
        message: err?.message || "Invalid question format.",
      });
    }
  }

  let importedCount = 0;
  let updatedCount = 0;

  if (!dryRun && validDocs.length > 0) {
    await connectGameDB();
    const ops = validDocs.map(({ doc }) => ({
      updateOne: {
        filter: { gameType: doc.gameType, question: doc.question },
        update: { $set: doc },
        upsert: true,
      },
    }));
    const res = await GameQuestion.bulkWrite(ops, { ordered: false });
    importedCount = Number(res.upsertedCount || 0);
    updatedCount = Number(res.modifiedCount || 0);
  } else if (dryRun) {
    importedCount = validDocs.length;
  }

  return {
    dryRun,
    totalRows: records.length,
    validCount: validDocs.length,
    importedCount,
    updatedCount,
    skippedCount: errors.length,
    errors,
  };
}

export async function adminListDailyChallenges({ page = 1, limit = 20 }) {
  await connectGameDB();
  await ensureAutoDailyChallenge();
  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    GameDailyChallenge.find().sort({ dateKey: -1 }).skip(skip).limit(limit).lean(),
    GameDailyChallenge.countDocuments(),
  ]);

  return {
    items: items.map((c) => ({
      id: String(c._id),
      dateKey: c.dateKey,
      title: c.title,
      description: c.description || "",
      gameType: c.gameType,
      gameName: DISTRICT_BY_GAME_TYPE[c.gameType]?.name || c.gameType,
      districtName: DISTRICT_BY_GAME_TYPE[c.gameType]?.districtName || c.gameType,
      difficulty: c.difficulty,
      questionIds: (c.questionIds || []).map(String),
      bonusXP: c.bonusXP,
      isActive: c.isActive !== false,
      createdAt: c.createdAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function adminUpsertDailyChallenge(body, adminUid = null) {
  await connectGameDB();
  const payload = validateAdminDailyChallengePayload(body);

  const saved = await GameDailyChallenge.findOneAndUpdate(
    { dateKey: payload.dateKey },
    {
      $set: {
        ...payload,
        createdByUid: adminUid || null,
      },
    },
    { new: true, upsert: true, runValidators: true }
  ).lean();

  return {
    id: String(saved._id),
    dateKey: saved.dateKey,
    title: saved.title,
    description: saved.description || "",
    gameType: saved.gameType,
    gameName: DISTRICT_BY_GAME_TYPE[saved.gameType]?.name || saved.gameType,
    difficulty: saved.difficulty,
    questionIds: (saved.questionIds || []).map(String),
    bonusXP: saved.bonusXP,
    isActive: saved.isActive !== false,
  };
}

export async function adminGetGameStats() {
  await connectGameDB();
  await ensureGamesAutoPopulated();
  await ensureAutoDailyChallenge();
  const weekKey = getDhakaWeekKey();

  const [
    questionAgg,
    cefrAgg,
    sessionAgg,
    learnerStatsAgg,
    weeklyCount,
    reportedDocs,
  ] = await Promise.all([
    GameQuestion.aggregate([
      {
        $group: {
          _id: { gameType: "$gameType", isActive: "$isActive" },
          count: { $sum: 1 },
        },
      },
    ]),
    GameQuestion.aggregate([
      { $match: { isActive: true } },
      { $group: { _id: "$cefrLevel", count: { $sum: 1 } } },
    ]),
    GameSession.aggregate([
      { $match: { status: "completed" } },
      {
        $group: {
          _id: "$gameType",
          roundsCompleted: { $sum: 1 },
          totalXP: { $sum: "$score" },
          avgScore: { $avg: "$score" },
        },
      },
    ]),
    GameStats.aggregate([
      {
        $group: {
          _id: null,
          totalPlayers: { $sum: 1 },
          totalCityXP: { $sum: "$totalXP" },
          totalGamesPlayed: { $sum: "$gamesPlayed" },
        },
      },
    ]),
    WeeklyLeagueEntry.countDocuments({ weekKey }),
    GameQuestion.find({
      $or: [{ reportStatus: { $in: ["open", "reviewed"] } }, { reportCount: { $gt: 0 } }],
    })
      .sort({ reportCount: -1, updatedAt: -1 })
      .limit(30)
      .lean(),
  ]);

  const byDistrict = {};
  for (const gt of GAME_TYPES) {
    byDistrict[gt] = {
      gameType: gt,
      name: DISTRICT_BY_GAME_TYPE[gt]?.name || gt,
      districtName: DISTRICT_BY_GAME_TYPE[gt]?.districtName || gt,
      activeQuestions: 0,
      inactiveQuestions: 0,
      roundsCompleted: 0,
      totalXPAwarded: 0,
      avgScore: 0,
    };
  }

  for (const row of questionAgg) {
    const gt = row._id?.gameType;
    if (!byDistrict[gt]) continue;
    if (row._id?.isActive) byDistrict[gt].activeQuestions += row.count;
    else byDistrict[gt].inactiveQuestions += row.count;
  }

  for (const row of sessionAgg) {
    const gt = row._id;
    if (!byDistrict[gt]) continue;
    byDistrict[gt].roundsCompleted = row.roundsCompleted || 0;
    byDistrict[gt].totalXPAwarded = row.totalXP || 0;
    byDistrict[gt].avgScore = Math.round(row.avgScore || 0);
  }

  const cefrCounts = { B1: 0, B2: 0 };
  for (const row of cefrAgg) {
    if (row._id === "B1" || row._id === "B2") {
      cefrCounts[row._id] = row.count;
    }
  }

  const summaryRow = learnerStatsAgg[0] || {
    totalPlayers: 0,
    totalCityXP: 0,
    totalGamesPlayed: 0,
  };

  return {
    weekKey,
    totalActiveQuestions: Object.values(byDistrict).reduce((s, d) => s + d.activeQuestions, 0),
    totalInactiveQuestions: Object.values(byDistrict).reduce((s, d) => s + d.inactiveQuestions, 0),
    cefrCounts,
    totalPlayers: summaryRow.totalPlayers || 0,
    totalCityXP: summaryRow.totalCityXP || 0,
    totalGamesPlayed: summaryRow.totalGamesPlayed || 0,
    weeklyLeagueParticipants: weeklyCount,
    openReportCount: reportedDocs.length,
    districts: Object.values(byDistrict),
    reportedQuestions: reportedDocs.map(serializeAdminQuestion),
  };
}

export async function adminRunAutoSync() {
  await connectGameDB();
  const syncResult = await ensureGamesAutoPopulated({ force: true });
  const daily = await ensureAutoDailyChallenge();
  const stats = await adminGetGameStats();
  return {
    autoSync: syncResult,
    todayChallengeDate: daily?.dateKey || null,
    stats,
  };
}
