import {
  BORNOZA_DISTRICTS,
  DEFAULT_QUESTIONS_PER_ROUND,
  DISTRICT_BY_GAME_TYPE,
  GAME_TYPES,
  GAME_XP_RULES,
  LEAGUE_GROUP_TARGET_SIZE,
  LEAGUE_TIERS,
  SESSION_TTL_MINUTES,
} from "../../lib/games/constants.js";
import {
  GameAppError,
  connectGameDB,
  getGameTodayDateKey,
  getGameWeekKey,
  loadPublicLearnerProfiles,
} from "../../lib/games/adapters.js";
import GameQuestion from "../../models/GameQuestion.js";
import GameSession from "../../models/GameSession.js";
import GameStats from "../../models/GameStats.js";
import MistakeBank from "../../models/MistakeBank.js";
import WeeklyLeagueEntry from "../../models/WeeklyLeagueEntry.js";
import GameDailyChallenge from "../../models/GameDailyChallenge.js";
import {
  computeLeagueTier,
  computeNextMistakeReview,
  computeUpdatedStreak,
  sanitizeQuestionForClient,
  scoreGameSession,
} from "./gameScoring.js";
import {
  autoModerateReportedQuestion,
  ensureAutoDailyChallenge,
  ensureGamesAutoPopulated,
} from "./games.auto.service.js";

function shuffleArray(items) {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

function deterministicPick(items, count, seedStr) {
  let hash = 2166136261;
  for (let i = 0; i < seedStr.length; i += 1) {
    hash ^= seedStr.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  const scored = items.map((item, idx) => {
    const h = Math.imul(hash ^ (idx + 1), 2654435761) >>> 0;
    return { item, key: h };
  });
  scored.sort((a, b) => a.key - b.key);
  return scored.slice(0, count).map((s) => s.item);
}

async function ensureGameStats(userId) {
  let stats = await GameStats.findOne({ userId }).lean();
  if (!stats) {
    try {
      const created = await GameStats.create({ userId });
      stats = created.toObject();
    } catch (err) {
      if (err?.code === 11000) {
        stats = await GameStats.findOne({ userId }).lean();
      } else {
        throw err;
      }
    }
  }
  return stats;
}

async function ensureWeeklyLeagueEntry(userId, tier = "bronze", weekKey = getGameWeekKey()) {
  const existing = await WeeklyLeagueEntry.findOne({ userId, weekKey }).lean();
  if (existing) return existing;

  // Assign to the latest group in this tier with fewer than LEAGUE_GROUP_TARGET_SIZE (30) learners
  const groupStats = await WeeklyLeagueEntry.aggregate([
    { $match: { weekKey, tier } },
    { $group: { _id: "$groupId", count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);

  let targetGroupId = null;
  for (const g of groupStats) {
    if (g.count < LEAGUE_GROUP_TARGET_SIZE) {
      targetGroupId = g._id;
      break;
    }
  }
  if (!targetGroupId) {
    const nextGroupNum = groupStats.length + 1;
    targetGroupId = `${weekKey}-${tier}-g${String(nextGroupNum).padStart(3, "0")}`;
  }

  try {
    const created = await WeeklyLeagueEntry.create({
      userId,
      weekKey,
      tier,
      groupId: targetGroupId,
      weeklyXP: 0,
    });
    return created.toObject();
  } catch (err) {
    if (err?.code === 11000) {
      return WeeklyLeagueEntry.findOne({ userId, weekKey }).lean();
    }
    throw err;
  }
}

function formatStatsResponse(stats) {
  const districtXP =
    stats?.districtXP instanceof Map
      ? Object.fromEntries(stats.districtXP.entries())
      : stats?.districtXP && typeof stats.districtXP === "object"
        ? { ...stats.districtXP }
        : {};
  const totalAnswers = Math.max(0, Number(stats?.totalAnswers) || 0);
  const correctAnswers = Math.max(0, Number(stats?.correctAnswers) || 0);
  return {
    preferredCefrLevel: stats?.preferredCefrLevel || "ALL",
    totalXP: Math.max(0, Number(stats?.totalXP) || 0),
    districtXP,
    gamesPlayed: Math.max(0, Number(stats?.gamesPlayed) || 0),
    correctAnswers,
    totalAnswers,
    accuracyPercent: totalAnswers > 0 ? Math.round((correctAnswers / totalAnswers) * 100) : 0,
    bestScore: Math.max(0, Number(stats?.bestScore) || 0),
    currentStreak: Math.max(0, Number(stats?.currentStreak) || 0),
    longestStreak: Math.max(0, Number(stats?.longestStreak) || 0),
    lastPlayedDate: stats?.lastPlayedDate || null,
    streakFreezes: Math.max(0, Number(stats?.streakFreezes ?? GAME_XP_RULES.DEFAULT_STREAK_FREEZES)),
    leagueTier: stats?.leagueTier || "bronze",
    dailyChallengesCompleted: Array.isArray(stats?.dailyChallengesCompleted)
      ? stats.dailyChallengesCompleted.slice(-14)
      : [],
  };
}

export async function getDailyChallengeSummary({ userId }) {
  await connectGameDB();
  await ensureGamesAutoPopulated();
  const todayKey = getGameTodayDateKey();
  const stats = await ensureGameStats(userId);
  const completedToday =
    (Array.isArray(stats.dailyChallengesCompleted) &&
      stats.dailyChallengesCompleted.includes(todayKey)) ||
    Boolean(
      await GameSession.exists({
        userId,
        mode: "daily_challenge",
        challengeDateKey: todayKey,
        status: "completed",
      })
    );

  const scheduled = await ensureAutoDailyChallenge(todayKey);

  if (scheduled) {
    const district = DISTRICT_BY_GAME_TYPE[scheduled.gameType];
    return {
      dateKey: todayKey,
      title: scheduled.title,
      description: scheduled.description || district?.tagline || "Complete today's featured district challenge.",
      gameType: scheduled.gameType,
      districtName: district?.districtName || "Bornoza City",
      gameName: district?.name || scheduled.gameType,
      difficulty: scheduled.difficulty || "medium",
      bonusXP: scheduled.bonusXP || GAME_XP_RULES.DAILY_CHALLENGE_XP,
      questionCount: Array.isArray(scheduled.questionIds) && scheduled.questionIds.length > 0
        ? scheduled.questionIds.length
        : 5,
      completedToday,
      available: true,
    };
  }

  // Deterministic active fallback challenge rotating across the 6 districts
  const daySeed = Number(todayKey.replace(/-/g, "")) || 1;
  let pickedGameType = GAME_TYPES[daySeed % GAME_TYPES.length];
  const counts = await GameQuestion.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: "$gameType", count: { $sum: 1 } } },
  ]);
  const countMap = new Map(counts.map((c) => [c._id, c.count]));
  if ((countMap.get(pickedGameType) || 0) === 0) {
    const firstAvailable = GAME_TYPES.find((gt) => (countMap.get(gt) || 0) > 0);
    if (!firstAvailable) {
      return {
        dateKey: todayKey,
        title: "Daily City Challenge",
        description: "Questions are being prepared by Bornoza admins.",
        gameType: pickedGameType,
        districtName: DISTRICT_BY_GAME_TYPE[pickedGameType]?.districtName || "Bornoza City",
        gameName: DISTRICT_BY_GAME_TYPE[pickedGameType]?.name || pickedGameType,
        difficulty: "medium",
        bonusXP: GAME_XP_RULES.DAILY_CHALLENGE_XP,
        questionCount: 5,
        completedToday,
        available: false,
      };
    }
    pickedGameType = firstAvailable;
  }

  const district = DISTRICT_BY_GAME_TYPE[pickedGameType];
  return {
    dateKey: todayKey,
    title: `${district?.districtName || "City"} Daily Challenge`,
    description: `Play ${district?.name || pickedGameType} today to earn +${GAME_XP_RULES.DAILY_CHALLENGE_XP} Daily Challenge bonus XP.`,
    gameType: pickedGameType,
    districtName: district?.districtName || "Bornoza City",
    gameName: district?.name || pickedGameType,
    difficulty: "medium",
    bonusXP: GAME_XP_RULES.DAILY_CHALLENGE_XP,
    questionCount: Math.min(5, countMap.get(pickedGameType) || 5),
    completedToday,
    available: true,
  };
}

export async function getCatalog({ userId, cefrLevelOverride = null }) {
  await connectGameDB();
  await ensureGamesAutoPopulated();
  const [stats, weekKey] = await Promise.all([
    ensureGameStats(userId),
    Promise.resolve(getGameWeekKey()),
  ]);

  const activeCefrFilter = cefrLevelOverride || stats.preferredCefrLevel || "ALL";
  const matchFilter = { isActive: true };
  if (activeCefrFilter === "B1" || activeCefrFilter === "B2") {
    matchFilter.cefrLevel = activeCefrFilter;
  }

  const [filteredCounts, totalCounts, dueMistakesCount, dailyChallenge, leagueEntry] =
    await Promise.all([
      GameQuestion.aggregate([
        { $match: matchFilter },
        { $group: { _id: "$gameType", count: { $sum: 1 } } },
      ]),
      GameQuestion.aggregate([
        { $match: { isActive: true } },
        { $group: { _id: "$gameType", count: { $sum: 1 } } },
      ]),
      MistakeBank.countDocuments({
        userId,
        resolvedAt: null,
        nextReviewAt: { $lte: new Date() },
      }),
      getDailyChallengeSummary({ userId }),
      ensureWeeklyLeagueEntry(userId, stats.leagueTier || "bronze", weekKey),
    ]);

  const filteredMap = new Map(filteredCounts.map((c) => [c._id, c.count]));
  const totalMap = new Map(totalCounts.map((c) => [c._id, c.count]));
  const formattedStats = formatStatsResponse(stats);
  const totalXP = formattedStats.totalXP;

  const districts = BORNOZA_DISTRICTS.map((d) => {
    const earnedXP = Number(formattedStats.districtXP[d.gameType] || 0);
    const isUnlocked = totalXP >= d.unlockXP;
    const xpRemainingToUnlock = Math.max(0, d.unlockXP - totalXP);
    const progressPercent = Math.min(100, Math.round((earnedXP / Math.max(1, d.nextTierXP)) * 100));
    const questionCount = filteredMap.get(d.gameType) || 0;
    const totalQuestionCount = totalMap.get(d.gameType) || 0;

    return {
      ...d,
      earnedXP,
      isUnlocked,
      xpRemainingToUnlock,
      progressPercent,
      questionCount,
      totalQuestionCount,
    };
  });

  return {
    tagline: "Play. Think. Laugh. Improve.",
    activeCefrFilter,
    stats: formattedStats,
    districts,
    dueMistakesCount,
    dailyChallenge,
    weeklyLeague: {
      weekKey: leagueEntry.weekKey,
      tier: leagueEntry.tier,
      groupId: leagueEntry.groupId,
      weeklyXP: leagueEntry.weeklyXP,
    },
  };
}

export async function updatePreferences({ userId, preferredCefrLevel }) {
  await connectGameDB();
  const updated = await GameStats.findOneAndUpdate(
    { userId },
    { $set: { preferredCefrLevel }, $setOnInsert: { userId } },
    { new: true, upsert: true }
  ).lean();
  return {
    preferredCefrLevel: updated.preferredCefrLevel,
    stats: formatStatsResponse(updated),
  };
}

function buildAnswerKeyMap(questions = []) {
  const key = {};
  for (const q of questions) {
    key[String(q._id)] = {
      correctAnswer: q.correctAnswer,
      acceptableAnswers: Array.isArray(q.promptData?.acceptableAnswers)
        ? q.promptData.acceptableAnswers
        : [],
      funnyValidAnswers: Array.isArray(q.promptData?.funnyValidAnswers)
        ? q.promptData.funnyValidAnswers
        : [],
    };
  }
  return key;
}

export async function startGameSession({
  userId,
  gameType,
  difficulty = "medium",
  cefrLevel = null,
  mode = "standard",
  count = null,
}) {
  await connectGameDB();
  await ensureGamesAutoPopulated();
  const stats = await ensureGameStats(userId);
  const effectiveCefr = cefrLevel || stats.preferredCefrLevel || "ALL";
  const now = new Date();
  const todayKey = getGameTodayDateKey(now);

  let selectedQuestions = [];
  let resolvedGameType = gameType;
  let resolvedDifficulty = difficulty;
  let challengeDateKey = null;

  if (mode === "daily_challenge") {
    const summary = await getDailyChallengeSummary({ userId });
    if (summary.completedToday) {
      throw new GameAppError(
        409,
        "DAILY_CHALLENGE_ALREADY_COMPLETED",
        "You have already completed today's Daily Challenge. Come back tomorrow!"
      );
    }
    challengeDateKey = todayKey;
    resolvedGameType = summary.gameType;
    resolvedDifficulty = summary.difficulty || "medium";

    const scheduled = await GameDailyChallenge.findOne({
      dateKey: todayKey,
      isActive: true,
    }).lean();

    if (scheduled && Array.isArray(scheduled.questionIds) && scheduled.questionIds.length > 0) {
      selectedQuestions = await GameQuestion.find({
        _id: { $in: scheduled.questionIds },
        isActive: true,
      }).lean();
    }
    if (selectedQuestions.length === 0) {
      const cefrFilter =
        effectiveCefr === "B1" || effectiveCefr === "B2" ? { cefrLevel: effectiveCefr } : {};
      let pool = await GameQuestion.find({
        isActive: true,
        gameType: resolvedGameType,
        ...cefrFilter,
      }).lean();
      if (pool.length === 0) {
        pool = await GameQuestion.find({ isActive: true, gameType: resolvedGameType }).lean();
      }
      selectedQuestions = deterministicPick(pool, count || summary.questionCount || 5, `${todayKey}:${resolvedGameType}`);
    }
  } else if (mode === "mistake_review") {
    const mistakeQuery = { userId, resolvedAt: null };
    if (gameType) mistakeQuery.gameType = gameType;

    let mistakeDocs = await MistakeBank.find({
      ...mistakeQuery,
      nextReviewAt: { $lte: now },
    })
      .sort({ nextReviewAt: 1, lastWrongAt: -1 })
      .limit(count || 8)
      .lean();

    if (mistakeDocs.length === 0) {
      mistakeDocs = await MistakeBank.find(mistakeQuery)
        .sort({ lastWrongAt: -1 })
        .limit(count || 8)
        .lean();
    }
    if (mistakeDocs.length === 0) {
      throw new GameAppError(
        404,
        "NO_MISTAKES_DUE",
        "No mistakes waiting for review right now. Great work!"
      );
    }

    const qIds = mistakeDocs.map((m) => m.questionId);
    const activeQuestions = await GameQuestion.find({
      _id: { $in: qIds },
      isActive: true,
    }).lean();
    const byId = new Map(activeQuestions.map((q) => [String(q._id), q]));
    selectedQuestions = qIds.map((id) => byId.get(String(id))).filter(Boolean);

    if (selectedQuestions.length === 0) {
      throw new GameAppError(404, "NO_MISTAKES_DUE", "No active mistake questions available.");
    }
    resolvedGameType = gameType || selectedQuestions[0].gameType;
    resolvedDifficulty = "mixed";
  } else {
    const district = DISTRICT_BY_GAME_TYPE[gameType];
    if (!district) {
      throw new GameAppError(400, "INVALID_GAME_TYPE", "Unknown game district.");
    }
    if ((stats.totalXP || 0) < district.unlockXP) {
      throw new GameAppError(
        403,
        "DISTRICT_LOCKED",
        `Earn ${district.unlockXP} XP in Bornoza City to unlock ${district.districtName}.`
      );
    }

    const targetCount = count || district.questionsPerRound || DEFAULT_QUESTIONS_PER_ROUND;
    const baseQuery = { isActive: true, gameType };
    const cefrQuery =
      effectiveCefr === "B1" || effectiveCefr === "B2" ? { cefrLevel: effectiveCefr } : {};
    const diffQuery = difficulty !== "mixed" ? { difficulty } : {};

    let primaryPool = await GameQuestion.find({ ...baseQuery, ...cefrQuery, ...diffQuery }).lean();
    primaryPool = shuffleArray(primaryPool);

    const chosen = [...primaryPool.slice(0, targetCount)];
    const usedIds = new Set(chosen.map((q) => String(q._id)));

    if (chosen.length < targetCount && difficulty !== "mixed") {
      const sameCefrFallback = shuffleArray(
        await GameQuestion.find({ ...baseQuery, ...cefrQuery }).lean()
      );
      for (const q of sameCefrFallback) {
        if (chosen.length >= targetCount) break;
        if (!usedIds.has(String(q._id))) {
          chosen.push(q);
          usedIds.add(String(q._id));
        }
      }
    }

    if (chosen.length < targetCount && (effectiveCefr === "B1" || effectiveCefr === "B2")) {
      const anyCefrFallback = shuffleArray(await GameQuestion.find(baseQuery).lean());
      for (const q of anyCefrFallback) {
        if (chosen.length >= targetCount) break;
        if (!usedIds.has(String(q._id))) {
          chosen.push(q);
          usedIds.add(String(q._id));
        }
      }
    }

    selectedQuestions = chosen;
  }

  if (selectedQuestions.length === 0) {
    throw new GameAppError(
      404,
      "NO_QUESTIONS_AVAILABLE",
      "No active questions are available for this game yet."
    );
  }

  const expiresAt = new Date(now.getTime() + SESSION_TTL_MINUTES * 60_000);
  const answerKey = buildAnswerKeyMap(selectedQuestions);

  const sessionDoc = await GameSession.create({
    userId,
    gameType: resolvedGameType,
    difficulty: resolvedDifficulty,
    cefrLevel: effectiveCefr,
    mode,
    challengeDateKey,
    questionIds: selectedQuestions.map((q) => q._id),
    answerKey,
    totalQuestions: selectedQuestions.length,
    startedAt: now,
    status: "active",
    expiresAt,
  });

  const districtMeta = DISTRICT_BY_GAME_TYPE[resolvedGameType];

  return {
    sessionId: String(sessionDoc._id),
    gameType: resolvedGameType,
    districtName: districtMeta?.districtName || "Bornoza City",
    gameName: districtMeta?.name || resolvedGameType,
    difficulty: resolvedDifficulty,
    cefrLevel: effectiveCefr,
    mode,
    challengeDateKey,
    startedAt: now.toISOString(),
    expiresAt: expiresAt.toISOString(),
    totalQuestions: selectedQuestions.length,
    secondsPerQuestion: districtMeta?.secondsPerQuestion || 40,
    questions: selectedQuestions.map(sanitizeQuestionForClient),
  };
}

export async function submitGameSession({ userId, sessionId, answers }) {
  await connectGameDB();
  const now = new Date();

  const session = await GameSession.findById(sessionId).select("+answerKey").lean();
  if (!session) {
    throw new GameAppError(404, "SESSION_NOT_FOUND", "Game session not found.");
  }
  if (session.userId !== userId) {
    throw new GameAppError(403, "SESSION_FORBIDDEN", "You cannot submit another learner's session.");
  }
  if (session.status === "completed") {
    throw new GameAppError(409, "SESSION_ALREADY_SUBMITTED", "This game session has already been submitted.");
  }
  if (session.status === "expired" || new Date(session.expiresAt).getTime() <= now.getTime()) {
    if (session.status === "active") {
      await GameSession.updateOne(
        { _id: session._id, status: "active" },
        { $set: { status: "expired" } }
      );
    }
    throw new GameAppError(410, "SESSION_EXPIRED", "This game session has expired. Start a new round.");
  }

  const questionDocs = await GameQuestion.find({ _id: { $in: session.questionIds } }).lean();
  const questionsById = new Map(questionDocs.map((q) => [String(q._id), q]));

  const currentStats = await ensureGameStats(userId);
  const todayKey = getGameTodayDateKey(now);
  const alreadyCompletedDailyToday =
    session.mode === "daily_challenge" &&
    ((Array.isArray(currentStats.dailyChallengesCompleted) &&
      currentStats.dailyChallengesCompleted.includes(todayKey)) ||
      Boolean(
        await GameSession.exists({
          userId,
          mode: "daily_challenge",
          challengeDateKey: todayKey,
          status: "completed",
        })
      ));

  let dailyBonusAmount = GAME_XP_RULES.DAILY_CHALLENGE_XP;
  if (session.mode === "daily_challenge") {
    const scheduled = await GameDailyChallenge.findOne({ dateKey: todayKey, isActive: true })
      .select("bonusXP")
      .lean();
    if (scheduled?.bonusXP) dailyBonusAmount = scheduled.bonusXP;
  }

  const scored = scoreGameSession({
    session,
    questionsById,
    submissions: answers,
    alreadyCompletedDailyToday,
    dailyChallengeBonusXP: dailyBonusAmount,
  });

  const persistedAnswers = scored.gradedAnswers.map((g) => ({
    questionId: g.questionId,
    answer: g.userAnswer,
    secondaryAnswer: g.secondaryAnswer,
    elapsedSeconds:
      answers.find((a) => String(a.questionId) === g.questionId)?.elapsedSeconds ?? 0,
    hintUsed: g.hintUsed,
    isCorrect: g.isCorrect,
    xpAwarded: g.xpAwarded,
    feedbackSummary: g.feedbackSummary,
  }));

  // Atomic lock: only ONE request can transition status active -> completed before expiresAt
  const claimed = await GameSession.findOneAndUpdate(
    {
      _id: session._id,
      userId,
      status: "active",
      expiresAt: { $gt: now },
    },
    {
      $set: {
        status: "completed",
        completedAt: now,
        submittedAnswers: persistedAnswers,
        hintsUsed: scored.hintsUsed,
        score: scored.score,
        xpBreakdown: scored.xpBreakdown,
        correctAnswers: scored.correctAnswers,
        totalQuestions: scored.totalQuestions,
      },
    },
    { new: true }
  ).lean();

  if (!claimed) {
    throw new GameAppError(
      409,
      "SESSION_ALREADY_SUBMITTED",
      "This game session was already submitted or expired."
    );
  }

  // Update GameStats, WeeklyLeagueEntry, and MistakeBank
  const streakInfo = computeUpdatedStreak(currentStats, todayKey);
  const projectedTotalXP = (currentStats.totalXP || 0) + scored.score;
  const nextLeagueTier = computeLeagueTier(projectedTotalXP);
  const districtIncField = `districtXP.${session.gameType}`;

  const statsUpdate = {
    $inc: {
      totalXP: scored.score,
      [districtIncField]: scored.score,
      gamesPlayed: 1,
      correctAnswers: scored.correctAnswers,
      totalAnswers: scored.totalQuestions,
    },
    $max: { bestScore: scored.score },
    $set: {
      currentStreak: streakInfo.currentStreak,
      longestStreak: streakInfo.longestStreak,
      lastPlayedDate: streakInfo.lastPlayedDate,
      streakFreezes: streakInfo.streakFreezes,
      lastFreezeUsedDate: streakInfo.lastFreezeUsedDate,
      leagueTier: nextLeagueTier,
    },
  };
  if (session.mode === "daily_challenge" && scored.correctAnswers > 0) {
    statsUpdate.$addToSet = { dailyChallengesCompleted: todayKey };
  }

  const updatedStats = await GameStats.findOneAndUpdate({ userId }, statsUpdate, {
    new: true,
    upsert: true,
  }).lean();

  const weekKey = getGameWeekKey(now);
  await ensureWeeklyLeagueEntry(userId, nextLeagueTier, weekKey);
  const updatedLeague = await WeeklyLeagueEntry.findOneAndUpdate(
    { userId, weekKey },
    {
      $inc: { weeklyXP: scored.score },
      $set: { tier: nextLeagueTier },
    },
    { new: true }
  ).lean();

  // Spaced-repetition MistakeBank updates
  const existingMistakes = await MistakeBank.find({
    userId,
    questionId: { $in: session.questionIds },
  }).lean();
  const mistakeByQid = new Map(existingMistakes.map((m) => [String(m.questionId), m]));
  const mistakeBulkOps = [];

  for (const g of scored.gradedAnswers) {
    const qDoc = questionsById.get(g.questionId);
    const qGameType = qDoc?.gameType || session.gameType;
    const prev = mistakeByQid.get(g.questionId);

    if (!g.isCorrect) {
      const reviewState = computeNextMistakeReview(false, 0, now);
      mistakeBulkOps.push({
        updateOne: {
          filter: { userId, questionId: g.questionId },
          update: {
            $inc: { wrongCount: 1 },
            $set: {
              gameType: qGameType,
              lastWrongAt: now,
              reviewCount: reviewState.reviewCount,
              intervalDays: reviewState.intervalDays,
              nextReviewAt: reviewState.nextReviewAt,
              resolvedAt: null,
            },
          },
          upsert: true,
        },
      });
    } else if (prev && prev.resolvedAt === null) {
      const reviewState = computeNextMistakeReview(true, prev.reviewCount || 0, now);
      mistakeBulkOps.push({
        updateOne: {
          filter: { _id: prev._id, userId },
          update: {
            $set: {
              reviewCount: reviewState.reviewCount,
              intervalDays: reviewState.intervalDays,
              nextReviewAt: reviewState.nextReviewAt,
              resolvedAt: reviewState.resolvedAt,
            },
          },
        },
      });
    }
  }

  if (mistakeBulkOps.length > 0) {
    await MistakeBank.bulkWrite(mistakeBulkOps, { ordered: false });
  }

  return {
    sessionId: String(claimed._id),
    gameType: claimed.gameType,
    difficulty: claimed.difficulty,
    cefrLevel: claimed.cefrLevel,
    mode: claimed.mode,
    status: "completed",
    startedAt: claimed.startedAt,
    completedAt: claimed.completedAt,
    score: scored.score,
    correctAnswers: scored.correctAnswers,
    totalQuestions: scored.totalQuestions,
    accuracyPercent:
      scored.totalQuestions > 0
        ? Math.round((scored.correctAnswers / scored.totalQuestions) * 100)
        : 0,
    hintsUsed: scored.hintsUsed,
    xpBreakdown: scored.xpBreakdown,
    streak: streakInfo,
    feedback: scored.gradedAnswers,
    stats: formatStatsResponse(updatedStats),
    weeklyLeague: updatedLeague
      ? {
          weekKey: updatedLeague.weekKey,
          tier: updatedLeague.tier,
          groupId: updatedLeague.groupId,
          weeklyXP: updatedLeague.weeklyXP,
        }
      : null,
  };
}

export async function getSessionDetail({ userId, sessionId }) {
  await connectGameDB();
  const session = await GameSession.findById(sessionId).lean();
  if (!session) {
    throw new GameAppError(404, "SESSION_NOT_FOUND", "Game session not found.");
  }
  if (session.userId !== userId) {
    throw new GameAppError(403, "SESSION_FORBIDDEN", "Access to another learner's session is denied.");
  }

  const now = new Date();
  if (session.status === "active" && new Date(session.expiresAt).getTime() <= now.getTime()) {
    await GameSession.updateOne(
      { _id: session._id, status: "active" },
      { $set: { status: "expired" } }
    );
    session.status = "expired";
  }

  const questions = await GameQuestion.find({ _id: { $in: session.questionIds } }).lean();
  const byId = new Map(questions.map((q) => [String(q._id), q]));
  const orderedQuestions = session.questionIds
    .map((id) => byId.get(String(id)))
    .filter(Boolean);

  if (session.status !== "completed") {
    return {
      sessionId: String(session._id),
      gameType: session.gameType,
      difficulty: session.difficulty,
      cefrLevel: session.cefrLevel,
      mode: session.mode,
      status: session.status,
      startedAt: session.startedAt,
      expiresAt: session.expiresAt,
      totalQuestions: session.totalQuestions,
      questions: orderedQuestions.map(sanitizeQuestionForClient),
    };
  }

  const submittedMap = new Map(
    (session.submittedAnswers || []).map((a) => [String(a.questionId), a])
  );
  const feedback = orderedQuestions.map((q) => {
    const qid = String(q._id);
    const sub = submittedMap.get(qid) || {};
    return {
      questionId: qid,
      question: q.question,
      userAnswer: sub.answer ?? null,
      secondaryAnswer: sub.secondaryAnswer ?? null,
      isCorrect: Boolean(sub.isCorrect),
      xpAwarded: sub.xpAwarded || 0,
      hintUsed: Boolean(sub.hintUsed),
      feedbackSummary: sub.feedbackSummary || "",
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      banglaMeaning: q.banglaMeaning,
      exampleSentence: q.exampleSentence,
    };
  });

  return {
    sessionId: String(session._id),
    gameType: session.gameType,
    difficulty: session.difficulty,
    cefrLevel: session.cefrLevel,
    mode: session.mode,
    status: "completed",
    startedAt: session.startedAt,
    completedAt: session.completedAt,
    score: session.score,
    correctAnswers: session.correctAnswers,
    totalQuestions: session.totalQuestions,
    accuracyPercent:
      session.totalQuestions > 0
        ? Math.round((session.correctAnswers / session.totalQuestions) * 100)
        : 0,
    hintsUsed: session.hintsUsed,
    xpBreakdown: session.xpBreakdown,
    feedback,
  };
}

export async function getGameHistory({ userId, gameType = null, page = 1, limit = 15 }) {
  await connectGameDB();
  const query = { userId, status: "completed" };
  if (gameType && GAME_TYPES.includes(gameType)) {
    query.gameType = gameType;
  }

  const skip = (page - 1) * limit;
  const [items, total] = await Promise.all([
    GameSession.find(query)
      .select("gameType difficulty cefrLevel mode score correctAnswers totalQuestions hintsUsed startedAt completedAt")
      .sort({ completedAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    GameSession.countDocuments(query),
  ]);

  return {
    items: items.map((s) => ({
      sessionId: String(s._id),
      gameType: s.gameType,
      gameName: DISTRICT_BY_GAME_TYPE[s.gameType]?.name || s.gameType,
      districtName: DISTRICT_BY_GAME_TYPE[s.gameType]?.districtName || "Bornoza City",
      difficulty: s.difficulty,
      cefrLevel: s.cefrLevel,
      mode: s.mode,
      score: s.score,
      correctAnswers: s.correctAnswers,
      totalQuestions: s.totalQuestions,
      accuracyPercent:
        s.totalQuestions > 0 ? Math.round((s.correctAnswers / s.totalQuestions) * 100) : 0,
      completedAt: s.completedAt,
    })),
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getLeaderboard({
  userId,
  scope = "weekly",
  tier = null,
  page = 1,
  limit = 30,
}) {
  await connectGameDB();
  const stats = await ensureGameStats(userId);
  const weekKey = getGameWeekKey();
  const skip = (page - 1) * limit;

  if (scope === "all_time") {
    const [entries, total, higherCount] = await Promise.all([
      GameStats.find()
        .select("userId totalXP currentStreak leagueTier gamesPlayed")
        .sort({ totalXP: -1, updatedAt: 1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      GameStats.countDocuments(),
      GameStats.countDocuments({ totalXP: { $gt: stats.totalXP || 0 } }),
    ]);

    const profiles = await loadPublicLearnerProfiles(entries.map((e) => e.userId));
    const items = entries.map((e, idx) => {
      const profile = profiles.get(e.userId);
      return {
        rank: skip + idx + 1,
        isSelf: e.userId === userId,
        displayName: profile?.displayName || "Bornoza Learner",
        photoUrl: profile?.photoUrl || null,
        learningLevel: profile?.learningLevel || null,
        xp: e.totalXP || 0,
        currentStreak: e.currentStreak || 0,
        leagueTier: e.leagueTier || "bronze",
        gamesPlayed: e.gamesPlayed || 0,
      };
    });

    return {
      scope: "all_time",
      items,
      ownRank: {
        rank: higherCount + 1,
        xp: stats.totalXP || 0,
        leagueTier: stats.leagueTier || "bronze",
        currentStreak: stats.currentStreak || 0,
      },
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      },
    };
  }

  const myEntry = await ensureWeeklyLeagueEntry(userId, stats.leagueTier || "bronze", weekKey);
  const effectiveTier =
    tier && LEAGUE_TIERS.includes(tier) ? tier : myEntry.tier;
  const match =
    effectiveTier === myEntry.tier
      ? { weekKey, groupId: myEntry.groupId }
      : { weekKey, tier: effectiveTier };

  const [entries, total, higherInGroup] = await Promise.all([
    WeeklyLeagueEntry.find(match)
      .select("userId tier groupId weeklyXP")
      .sort({ weeklyXP: -1, updatedAt: 1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    WeeklyLeagueEntry.countDocuments(match),
    WeeklyLeagueEntry.countDocuments({
      weekKey,
      groupId: myEntry.groupId,
      weeklyXP: { $gt: myEntry.weeklyXP || 0 },
    }),
  ]);

  const profiles = await loadPublicLearnerProfiles(entries.map((e) => e.userId));
  const items = entries.map((e, idx) => {
    const profile = profiles.get(e.userId);
    return {
      rank: skip + idx + 1,
      isSelf: e.userId === userId,
      displayName: profile?.displayName || "Bornoza Learner",
      photoUrl: profile?.photoUrl || null,
      learningLevel: profile?.learningLevel || null,
      xp: e.weeklyXP || 0,
      leagueTier: e.tier,
      groupId: e.groupId,
    };
  });

  return {
    scope: "weekly",
    weekKey,
    tier: effectiveTier,
    groupId: effectiveTier === myEntry.tier ? myEntry.groupId : null,
    items,
    ownRank: {
      rank: higherInGroup + 1,
      xp: myEntry.weeklyXP || 0,
      leagueTier: myEntry.tier,
      groupId: myEntry.groupId,
    },
    pagination: {
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    },
  };
}

export async function getMistakeQueue({
  userId,
  gameType = null,
  dueOnly = false,
  page = 1,
  limit = 20,
}) {
  await connectGameDB();
  const now = new Date();
  const baseFilter = { userId, resolvedAt: null };
  if (gameType && GAME_TYPES.includes(gameType)) {
    baseFilter.gameType = gameType;
  }

  const listFilter = dueOnly ? { ...baseFilter, nextReviewAt: { $lte: now } } : baseFilter;
  const skip = (page - 1) * limit;

  const [mistakes, totalFiltered, dueCount, totalUnresolved] = await Promise.all([
    MistakeBank.find(listFilter)
      .sort({ nextReviewAt: 1, lastWrongAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    MistakeBank.countDocuments(listFilter),
    MistakeBank.countDocuments({ ...baseFilter, nextReviewAt: { $lte: now } }),
    MistakeBank.countDocuments(baseFilter),
  ]);

  const qIds = mistakes.map((m) => m.questionId);
  const questions = await GameQuestion.find({ _id: { $in: qIds }, isActive: true })
    .select("gameType difficulty cefrLevel topic question")
    .lean();
  const qMap = new Map(questions.map((q) => [String(q._id), q]));

  const items = mistakes
    .map((m) => {
      const q = qMap.get(String(m.questionId));
      if (!q) return null;
      return {
        mistakeId: String(m._id),
        questionId: String(m.questionId),
        gameType: m.gameType,
        gameName: DISTRICT_BY_GAME_TYPE[m.gameType]?.name || m.gameType,
        difficulty: q.difficulty,
        cefrLevel: q.cefrLevel,
        topic: q.topic,
        questionPreview: q.question,
        wrongCount: m.wrongCount,
        reviewCount: m.reviewCount,
        isDue: new Date(m.nextReviewAt).getTime() <= now.getTime(),
        nextReviewAt: m.nextReviewAt,
        lastWrongAt: m.lastWrongAt,
      };
    })
    .filter(Boolean);

  return {
    items,
    dueCount,
    totalUnresolved,
    pagination: {
      page,
      limit,
      total: totalFiltered,
      totalPages: Math.max(1, Math.ceil(totalFiltered / limit)),
    },
  };
}

export async function reportQuestion({ userId, questionId, reason }) {
  await connectGameDB();
  const updated = await GameQuestion.findByIdAndUpdate(
    questionId,
    {
      $inc: { reportCount: 1 },
      $set: { reportStatus: "open" },
      $push: {
        reports: {
          $each: [{ userId, reason, createdAt: new Date() }],
          $slice: -20,
        },
      },
    },
    { new: true }
  )
    .select("_id gameType reportCount reportStatus")
    .lean();

  if (!updated) {
    throw new GameAppError(404, "QUESTION_NOT_FOUND", "Question not found.");
  }

  const moderation = await autoModerateReportedQuestion({
    questionId: updated._id,
    gameType: updated.gameType,
    reportCount: updated.reportCount,
  });

  return {
    questionId: String(updated._id),
    reportCount: updated.reportCount,
    reportStatus: moderation.autoPaused ? "reviewed" : updated.reportStatus,
    autoPaused: moderation.autoPaused,
    message: "Thank you. Your report has been recorded automatically.",
  };
}
