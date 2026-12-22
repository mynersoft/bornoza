import mongoose from "mongoose";
import { summarizeUserConnectedTalks } from "./callProvider.js";
import { getOrSetServerCache, runBounded } from "./connectDB.js";
import { AppError } from "./errors.js";
import { computeStudentLevelProgress } from "./levelProgressUtils.js";
import { normalizeReadingGoalMinutes } from "./readingUtils.js";
import {
  formatSubscriptionPlanLabel,
  hasActivePremiumSubscription,
} from "./subscriptionUtils.js";
import {
  buildMonthCalendar,
  buildWeekWindow,
  computeStreaksFromActiveDates,
  toLocalDateKey,
} from "./studentStats.js";
import {
  DEFAULT_TIMEZONE,
  getLocalDateString,
  normalizeDailyGoal,
  normalizeTimezone,
  shiftLocalDate,
} from "./vocabSrs.js";
import CallRoom from "../models/CallRoom.js";
import ChatMessage from "../models/ChatMessage.js";
import ChatRoom from "../models/ChatRoom.js";
import Course from "../models/Course.js";
import CoursePurchase from "../models/CoursePurchase.js";
import Lesson from "../models/Lesson.js";
import LessonProgress from "../models/LessonProgress.js";
import ListeningVideo from "../models/ListeningVideo.js";
import Pattern from "../models/Pattern.js";
import ReadingAttempt from "../models/ReadingAttempt.js";
import ReadingDailyActivity from "../models/ReadingDailyActivity.js";
import ReadingPassage from "../models/ReadingPassage.js";
import UserLevelProgress from "../models/UserLevelProgress.js";
import UserListeningProgress from "../models/UserListeningProgress.js";
import UserPatternProgress from "../models/UserPatternProgress.js";
import UserReadingProgress from "../models/UserReadingProgress.js";
import UserSettings from "../models/UserSettings.js";
import UserVocabularyProgress from "../models/UserVocabularyProgress.js";
import Vocabulary from "../models/Vocabulary.js";
import VocabularyDailyActivity from "../models/VocabularyDailyActivity.js";
import VocabularyQuizAttempt from "../models/VocabularyQuizAttempt.js";

function formatLevelLabel(level) {
  const raw = String(level || "beginner").trim().toLowerCase();
  if (raw === "intermediate") return "Intermediate";
  if (raw === "advanced") return "Advanced";
  return "Beginner";
}

function formatShortConnectedDuration(totalSeconds) {
  const sec = Math.max(0, Math.floor(Number(totalSeconds || 0)));
  if (sec <= 0) return "0 min";
  if (sec < 60) return `${sec}s`;
  const mins = Math.floor(sec / 60);
  if (mins < 60) return `${mins} min`;
  const hrs = Math.floor(mins / 60);
  const rem = mins % 60;
  return rem > 0 ? `${hrs}h ${rem}m` : `${hrs}h`;
}

export async function recordStudentActivity({
  userDoc,
  type,
  patternId = null,
  durationSeconds = 0,
  now = new Date(),
}) {
  const settingsDoc = await UserSettings.findOne({ user: userDoc._id }).select("vocabulary").lean();
  const timezone = normalizeTimezone(settingsDoc?.vocabulary?.timezone || DEFAULT_TIMEZONE);
  const dailyGoal = normalizeDailyGoal(settingsDoc?.vocabulary?.dailyGoal ?? 5);
  const todayStr = getLocalDateString(now, timezone);
  const userId = userDoc.firebaseUid;

  if (type === "speaking" || type === "video_call") {
    // Bornoza Talk connected minutes are recorded directly on CallRoom.talkRecords
    // so loading/ringing time and duplicate client calls are never counted.
    if (type === "video_call") {
      return { recorded: true, date: todayStr, addedMinutes: 0 };
    }
    const cleanSeconds = Math.max(0, Number(durationSeconds || 0));
    const addedMinutes = cleanSeconds > 0 ? Math.max(1, Math.round(cleanSeconds / 60)) : 0;
    const inc = {};
    if (addedMinutes > 0) inc.speakingMinutes = addedMinutes;
    await VocabularyDailyActivity.findOneAndUpdate(
      { userId, date: todayStr },
      {
        $setOnInsert: { userId, date: todayStr, dailyGoal },
        ...(Object.keys(inc).length > 0 ? { $inc: inc } : {}),
      },
      { upsert: true }
    );
    return { recorded: true, date: todayStr, addedMinutes };
  }

  if (type === "pattern") {
    const cleanId = patternId ? String(patternId).trim() : "";
    const update = {
      $setOnInsert: { userId, date: todayStr, dailyGoal },
      $inc: { patternsPracticed: 1 },
    };
    if (cleanId && mongoose.Types.ObjectId.isValid(cleanId)) {
      update.$addToSet = { practicedPatternIds: cleanId };
    }
    await VocabularyDailyActivity.findOneAndUpdate(
      { userId, date: todayStr },
      update,
      { upsert: true }
    );
    return { recorded: true, date: todayStr };
  }

  throw new AppError(400, "INVALID_ACTIVITY_TYPE", "Unsupported activity type.");
}

export async function syncUserLevelProgress({ userId, now = new Date() }) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;

  const catalogTotals = await getOrSetServerCache("catalog:level-totals", 300_000, async () => {
    const [vocabTotals, readingTotals, patternTotals, listeningTotals] = await Promise.all([
      Vocabulary.aggregate([
        { $match: { isPublished: true } },
        {
          $group: {
            _id: { $toUpper: { $ifNull: ["$level", "A1"] } },
            total: { $sum: 1 },
          },
        },
      ]),
      ReadingPassage.aggregate([
        { $match: { isPublished: true } },
        {
          $group: {
            _id: { $toUpper: { $ifNull: ["$level", "A1"] } },
            total: { $sum: 1 },
          },
        },
      ]),
      Pattern.aggregate([
        {
          $group: {
            _id: { $toUpper: { $ifNull: ["$level", "A1"] } },
            total: { $sum: 1 },
          },
        },
      ]),
      ListeningVideo.aggregate([
        { $match: { isPublished: true } },
        {
          $group: {
            _id: { $toUpper: { $ifNull: ["$level", "A1"] } },
            total: { $sum: 1 },
          },
        },
      ]),
    ]);
    return { vocabTotals, readingTotals, patternTotals, listeningTotals };
  });

  const { vocabTotals, readingTotals, patternTotals, listeningTotals = [] } = catalogTotals;

  const [vocabDone, readingDone, patternDone, listeningDone] = await Promise.all([
    UserVocabularyProgress.aggregate([
      {
        $match: {
          userId: cleanUserId,
          $or: [
            { learnedAt: { $ne: null } },
            { status: { $in: ["learning", "review", "mastered"] } },
            { reviewCount: { $gt: 0 } },
          ],
        },
      },
      {
        $lookup: {
          from: Vocabulary.collection.name,
          localField: "vocabularyId",
          foreignField: "_id",
          as: "vocab",
        },
      },
      { $unwind: "$vocab" },
      { $match: { "vocab.isPublished": true } },
      {
        $group: {
          _id: { $toUpper: { $ifNull: ["$vocab.level", "A1"] } },
          completed: { $sum: 1 },
          mastered: { $sum: { $cond: [{ $eq: ["$status", "mastered"] }, 1, 0] } },
        },
      },
    ]),
    UserReadingProgress.aggregate([
      { $match: { userId: cleanUserId, status: "completed" } },
      {
        $lookup: {
          from: ReadingPassage.collection.name,
          localField: "passageId",
          foreignField: "_id",
          as: "passage",
        },
      },
      { $unwind: "$passage" },
      { $match: { "passage.isPublished": true } },
      {
        $group: {
          _id: { $toUpper: { $ifNull: ["$passage.level", "A1"] } },
          completed: { $sum: 1 },
        },
      },
    ]),
    UserPatternProgress.aggregate([
      { $match: { userId: cleanUserId, isCompleted: true } },
      {
        $lookup: {
          from: Pattern.collection.name,
          localField: "patternId",
          foreignField: "_id",
          as: "pattern",
        },
      },
      { $unwind: "$pattern" },
      {
        $group: {
          _id: { $toUpper: { $ifNull: ["$pattern.level", "A1"] } },
          completed: { $sum: 1 },
        },
      },
    ]),
    UserListeningProgress.aggregate([
      { $match: { userId: cleanUserId, completed: true } },
      {
        $lookup: {
          from: ListeningVideo.collection.name,
          localField: "videoId",
          foreignField: "_id",
          as: "video",
        },
      },
      { $unwind: "$video" },
      { $match: { "video.isPublished": true } },
      {
        $group: {
          _id: { $toUpper: { $ifNull: ["$video.level", "A1"] } },
          completed: { $sum: 1 },
        },
      },
    ]),
  ]);

  const snapshot = computeStudentLevelProgress({
    vocabulary: {
      totalsByLevel: vocabTotals,
      completedByLevel: vocabDone,
      masteredByLevel: vocabDone,
    },
    reading: {
      totalsByLevel: readingTotals,
      completedByLevel: readingDone,
    },
    patterns: {
      totalsByLevel: patternTotals,
      completedByLevel: patternDone,
    },
    listening: {
      totalsByLevel: listeningTotals,
      completedByLevel: listeningDone,
    },
    now,
  });

  await UserLevelProgress.findOneAndUpdate(
    { userId: cleanUserId },
    {
      $set: {
        version: snapshot.version,
        lastSyncedAt: now,
        overallRank: snapshot.overallRank,
        modules: snapshot.modules,
        earnedBadges: snapshot.earnedBadges,
      },
      $setOnInsert: { userId: cleanUserId },
    },
    { upsert: true, new: true }
  );

  return snapshot;
}

const LEVEL_PROGRESS_MAX_AGE_MS = 6 * 60 * 60 * 1000;

async function getCachedOrSyncUserLevelProgress({ userId, now = new Date() }) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return null;

  const cached = await UserLevelProgress.findOne({ userId: cleanUserId }).lean();
  const syncedAtMs = cached?.lastSyncedAt ? new Date(cached.lastSyncedAt).getTime() : 0;
  const isFresh =
    Boolean(cached?.modules?.vocabulary) &&
    Boolean(cached?.modules?.listening) &&
    Number(cached?.version || 0) >= 2 &&
    Number.isFinite(syncedAtMs) &&
    now.getTime() - syncedAtMs < LEVEL_PROGRESS_MAX_AGE_MS;

  if (isFresh) {
    return {
      version: Number(cached.version || 1),
      lastSyncedAt: new Date(syncedAtMs).toISOString(),
      overallRank: cached.overallRank || null,
      modules: cached.modules,
      earnedBadges: Array.isArray(cached.earnedBadges) ? cached.earnedBadges : [],
    };
  }

  return syncUserLevelProgress({ userId: cleanUserId, now });
}

export async function buildStudentDashboardData({ userDoc, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const settingsDoc = await UserSettings.findOne({ user: userDoc._id }).select("vocabulary reading").lean();
  const timezone = normalizeTimezone(settingsDoc?.vocabulary?.timezone || DEFAULT_TIMEZONE);
  const todayStr = getLocalDateString(now, timezone);
  const sixtyDaysAgoStr = shiftLocalDate(todayStr, -60);
  const sixtyDaysAgoDate = new Date(now.getTime() - 61 * 24 * 60 * 60 * 1000);

  const [
    dailyActivities,
    vocabStatsAgg,
    totalPublishedWords,
    totalQuizAttempts,
    recentQuizAttempts,
    recentVocabProgress,
    totalPatternsCount,
    completedPatterns,
    chatMessagesTotal,
    recentChatMessages,
    activeChatRoomsCount,
    totalReadingPassages,
    readingProgressDocs,
    readingAttemptsDocs,
    readingDailyDocs,
    paidCoursePurchases,
    publishedCourses,
    lessonProgressDocs,
    connectedCallRooms,
    totalListeningVideos,
    completedListeningDocs,
    levelProgressSnapshot,
  ] = await runBounded([
    () => VocabularyDailyActivity.find({
      userId,
      date: { $gte: sixtyDaysAgoStr, $lte: todayStr },
    })
      .select("date newWords reviewedWords quizCount speakingMinutes patternsPracticed practicedPatternIds isGoalCompleted")
      .lean(),
    () => UserVocabularyProgress.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          learned: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $ne: [{ $ifNull: ["$learnedAt", null] }, null] },
                    { $in: ["$status", ["learning", "review", "mastered"]] },
                    { $gt: [{ $ifNull: ["$reviewCount", 0] }, 0] },
                  ],
                },
                1,
                0,
              ],
            },
          },
          mastered: { $sum: { $cond: [{ $eq: ["$status", "mastered"] }, 1, 0] } },
          dueReviews: {
            $sum: {
              $cond: [
                {
                  $and: [
                    {
                      $or: [
                        { $ne: [{ $ifNull: ["$learnedAt", null] }, null] },
                        { $in: ["$status", ["learning", "review", "mastered"]] },
                        { $gt: [{ $ifNull: ["$reviewCount", 0] }, 0] },
                      ],
                    },
                    { $ne: ["$status", "mastered"] },
                    {
                      $or: [
                        { $eq: [{ $ifNull: ["$nextReviewAt", null] }, null] },
                        { $lte: ["$nextReviewAt", now] },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
        },
      },
    ]),
    () => getOrSetServerCache("catalog:vocab-count", 120_000, () => Vocabulary.countDocuments({ isPublished: true })),
    () => VocabularyQuizAttempt.countDocuments({ userId }),
    () => VocabularyQuizAttempt.find({ userId })
      .sort({ completedAt: -1, createdAt: -1 })
      .limit(5)
      .select("quizType score correctAnswers totalQuestions completedAt createdAt")
      .lean(),
    () => UserVocabularyProgress.find({ userId })
      .sort({ updatedAt: -1 })
      .limit(6)
      .populate("vocabularyId", "word meaning level")
      .select("vocabularyId status updatedAt learnedAt lastReviewedAt")
      .lean(),
    () => getOrSetServerCache("catalog:pattern-count", 120_000, () => Pattern.countDocuments()),
    () => UserPatternProgress.find({ userId, isCompleted: true })
      .sort({ completedAt: -1, updatedAt: -1 })
      .select("patternId completedAt updatedAt")
      .lean(),
    () => ChatMessage.countDocuments({ senderId: userDoc._id }),
    () => ChatMessage.find({ senderId: userDoc._id, createdAt: { $gte: sixtyDaysAgoDate } })
      .sort({ createdAt: -1 })
      .populate("roomId", "name roomType")
      .select("text roomId createdAt")
      .lean(),
    () => ChatRoom.countDocuments({
      $or: [{ roomType: "group" }, { roomType: "direct", memberIds: userDoc._id }],
    }),
    () => getOrSetServerCache("catalog:reading-count", 120_000, () => ReadingPassage.countDocuments({ isPublished: true })),
    () => UserReadingProgress.find({ userId })
      .select("status totalSeconds lastReadAt completedAt passageId")
      .lean(),
    () => ReadingAttempt.find({ userId })
      .sort({ createdAt: -1 })
      .limit(50)
      .select("mode scorePercent correctCount totalCount passageId createdAt")
      .lean(),
    () => ReadingDailyActivity.find({
      userId,
      date: { $gte: sixtyDaysAgoStr, $lte: todayStr },
    })
      .select("date readingSeconds completedPassageIds")
      .lean(),
    () => CoursePurchase.find({ userId, status: "paid" })
      .sort({ paidAt: -1, createdAt: -1 })
      .select("courseId courseTitle tranId amount currency paidAt createdAt")
      .lean(),
    () => getOrSetServerCache("catalog:published-courses-summary", 120_000, () =>
      Course.find({ isPublished: true })
        .sort({ isPremium: -1, updatedAt: -1 })
        .limit(20)
        .select("_id title subtitle level category price isPremium totalLessons durationDays")
        .lean()
    ),
    () => LessonProgress.find({ userId })
      .sort({ updatedAt: -1 })
      .select("lessonId courseId isCompleted progressPercentage updatedAt completedAt")
      .lean(),
    () => CallRoom.find({
      "talkRecords.userId": userDoc._id,
    })
      .sort({ updatedAt: -1 })
      .select("mode title topic status endedReason hostUserId hostName targetUserId targetName talkRecords startedAt connectedAt endedAt updatedAt")
      .lean(),
    () => getOrSetServerCache("catalog:listening-count", 120_000, () => ListeningVideo.countDocuments({ isPublished: true })),
    () => UserListeningProgress.find({ userId, completed: true })
      .sort({ completedAt: -1, updatedAt: -1 })
      .select("videoId completedAt updatedAt")
      .lean(),
    () => getCachedOrSyncUserLevelProgress({ userId, now }).catch(() => null),
  ], 3);

  const vocabStats = vocabStatsAgg[0] || {};
  const vocabLearnedCount = Number(vocabStats.learned || 0);
  const vocabMasteredCount = Number(vocabStats.mastered || 0);
  const vocabDueReviewsCount = Number(vocabStats.dueReviews || 0);

  let freshLevelProgressSnapshot = levelProgressSnapshot;
  const cachedVocabMod = freshLevelProgressSnapshot?.modules?.vocabulary;
  const vocabSnapshotStale =
    !cachedVocabMod ||
    (vocabLearnedCount > 0 && Number(cachedVocabMod.completed || 0) === 0) ||
    Number(cachedVocabMod.completed || 0) !== vocabLearnedCount ||
    (totalPublishedWords > 0 && Number(cachedVocabMod.total || 0) === 0);
  if (vocabSnapshotStale) {
    const resynced = await syncUserLevelProgress({ userId, now }).catch(() => null);
    if (resynced) {
      freshLevelProgressSnapshot = resynced;
    }
  }

  // Index daily activities by YYYY-MM-DD
  const activityByDate = new Map(dailyActivities.map((a) => [a.date, a]));
  const readingByDate = new Map(readingDailyDocs.map((r) => [r.date, r]));

  // Aggregate unique patterns practiced/learned & total speaking/practice across recent history
  const uniquePatternIds = new Set();
  const completedPatternDates = new Set();
  for (const cp of completedPatterns) {
    if (cp.patternId) uniquePatternIds.add(String(cp.patternId));
    const ts = cp.completedAt || cp.updatedAt;
    if (ts) completedPatternDates.add(toLocalDateKey(ts, timezone));
  }
  let patternSessionsCount = 0;
  for (const a of dailyActivities) {
    patternSessionsCount += Number(a.patternsPracticed || 0);
    if (Array.isArray(a.practicedPatternIds)) {
      for (const pid of a.practicedPatternIds) uniquePatternIds.add(String(pid));
    }
  }
  const patternsPracticedCount = Math.max(
    completedPatterns.length,
    uniquePatternIds.size,
    patternSessionsCount
  );

  // Listening stats & local dates
  const listeningDates = new Set();
  for (const doc of completedListeningDocs) {
    const ts = doc.completedAt || doc.updatedAt;
    if (ts) listeningDates.add(toLocalDateKey(ts, timezone));
  }
  const syncedListeningDone = freshLevelProgressSnapshot?.modules?.listening?.completed;
  const listeningCompletedCount =
    typeof syncedListeningDone === "number"
      ? Math.min(totalListeningVideos, syncedListeningDone)
      : Math.min(totalListeningVideos, completedListeningDocs.length);

  // Bornoza Talk stats: strictly connected time & sessions with others (excludes loading/ringing/solo)
  const talkSummary = summarizeUserConnectedTalks(connectedCallRooms, String(userDoc._id), {
    todayStr,
    timezone,
    toDateKey: toLocalDateKey,
  });
  const videoCallSessions = talkSummary.sessions;
  const videoCallSeconds = talkSummary.connectedSeconds;
  const videoCallMinutes = talkSummary.connectedMinutes;
  const todayVideoCallMinutes = talkSummary.todayConnectedMinutes;
  const videoCallDates = talkSummary.activeDates;
  const recentCallSessions = talkSummary.recentSessions;

  const totalSpeakingMinutes = videoCallMinutes;
  const totalSpeakingSessions = videoCallSessions;

  // Map chat messages into local YYYY-MM-DD sets
  const chatDates = new Set();
  for (const m of recentChatMessages) {
    if (m.createdAt) chatDates.add(toLocalDateKey(m.createdAt, timezone));
  }

  // Compute Reading Report metrics from MongoDB
  let readingCompletedCount = 0;
  let readingInProgressCount = 0;
  let readingTotalSeconds = 0;
  for (const p of readingProgressDocs) {
    if (p.status === "completed") readingCompletedCount += 1;
    else if (p.status === "in_progress") readingInProgressCount += 1;
    readingTotalSeconds += Number(p.totalSeconds || 0);
  }
  const readingTotalMinutes = Math.round(readingTotalSeconds / 60);
  const readingDailyGoalMinutes = normalizeReadingGoalMinutes(
    settingsDoc?.reading?.dailyGoalMinutes ?? userDoc.dailyGoalMinutes ?? 15
  );
  const todayReadingDoc = readingByDate.get(todayStr);
  const readingTodayMinutes = Math.round((todayReadingDoc?.readingSeconds || 0) / 60);

  const compAttempts = readingAttemptsDocs.filter((a) => a.mode === "comprehension");
  const readAloudAttempts = readingAttemptsDocs.filter((a) => a.mode === "read_aloud");
  const averageQuizScore = compAttempts.length
    ? Math.round(compAttempts.reduce((sum, a) => sum + Number(a.scorePercent || 0), 0) / compAttempts.length)
    : 0;
  const averageReadAloudScore = readAloudAttempts.length
    ? Math.round(readAloudAttempts.reduce((sum, a) => sum + Number(a.scorePercent || 0), 0) / readAloudAttempts.length)
    : 0;

  const readingDates = new Set();
  for (const rd of readingDailyDocs) {
    if ((rd.readingSeconds || 0) > 0 || (rd.completedPassageIds || []).length > 0) {
      readingDates.add(rd.date);
    }
  }
  for (const att of readingAttemptsDocs) {
    if (att.createdAt) {
      const k = toLocalDateKey(att.createdAt, timezone);
      readingDates.add(k);
    }
  }

  // Build set of ALL active dates (any module active on that local day)
  const activeDates = new Set();
  for (const [dateKey, a] of activityByDate.entries()) {
    const hasVocab = (a.newWords || 0) > 0 || (a.reviewedWords || 0) > 0 || a.isGoalCompleted;
    const hasQuizOrPractice = (a.quizCount || 0) > 0;
    const hasPattern = (a.patternsPracticed || 0) > 0;
    if (hasVocab || hasQuizOrPractice || hasPattern) {
      activeDates.add(dateKey);
    }
  }
  for (const d of chatDates) activeDates.add(d);
  for (const d of completedPatternDates) activeDates.add(d);
  for (const d of readingDates) activeDates.add(d);
  for (const d of listeningDates) activeDates.add(d);
  for (const d of videoCallDates) activeDates.add(d);

  const { currentStreak, longestStreak } = computeStreaksFromActiveDates(activeDates, todayStr);
  const { weekRangeLabel, days } = buildWeekWindow(todayStr);

  const weeklyActivity = days.map((d) => {
    const a = activityByDate.get(d.date);
    return {
      date: d.date,
      dayNumber: d.dayNumber,
      dayShort: d.dayShort,
      isToday: d.isToday,
      patternsActive: Boolean((a && (a.patternsPracticed || 0) > 0) || completedPatternDates.has(d.date)),
      speakingActive: videoCallDates.has(d.date),
      vocabularyActive: Boolean(a && ((a.newWords || 0) > 0 || (a.reviewedWords || 0) > 0)),
      readingActive: readingDates.has(d.date),
      listeningActive: listeningDates.has(d.date),
      practiceActive: Boolean((a && (a.quizCount || 0) > 0) || chatDates.has(d.date)),
      videoCallActive: videoCallDates.has(d.date),
    };
  });

  const calendar = buildMonthCalendar(todayStr, activeDates);

  // Compute Today's unified goal progress across modules (without double-counting call minutes)
  const todayDailyDoc = activityByDate.get(todayStr);
  const todayWordPracticeMinutes = Math.min(
    15,
    (todayDailyDoc?.newWords || 0) +
      (todayDailyDoc?.reviewedWords || 0) +
      (todayDailyDoc?.patternsPracticed || 0) * 2
  );
  const todayActiveMinutes =
    readingTodayMinutes +
    todayVideoCallMinutes +
    todayWordPracticeMinutes;
  const userDailyGoalMinutes = Math.max(5, Number(userDoc.dailyGoalMinutes || 20));
  const todayGoalProgressPercent = Math.min(
    100,
    Math.round((todayActiveMinutes / userDailyGoalMinutes) * 100)
  );

  // Compute percentage completion for Course Report cards
  const vocabPercent = totalPublishedWords > 0
    ? Math.min(100, Math.round((vocabLearnedCount / totalPublishedWords) * 100))
    : 0;
  const patternsPercent = totalPatternsCount > 0
    ? Math.min(100, Math.round((uniquePatternIds.size / totalPatternsCount) * 100))
    : 0;
  const readingPercent = totalReadingPassages > 0
    ? Math.min(100, Math.round((readingCompletedCount / totalReadingPassages) * 100))
    : 0;
  const listeningPercent = totalListeningVideos > 0
    ? Math.min(100, Math.round((listeningCompletedCount / totalListeningVideos) * 100))
    : 0;
  const chatPercent = Math.min(100, Math.round((chatMessagesTotal / 30) * 100));
  const videoCallPercent = Math.min(100, Math.round((videoCallSessions / 10) * 100));
  const activeCorePercents = [
    totalPublishedWords > 0 ? vocabPercent : null,
    totalPatternsCount > 0 ? patternsPercent : null,
    totalReadingPassages > 0 ? readingPercent : null,
    totalListeningVideos > 0 ? listeningPercent : null,
  ].filter((v) => v !== null);
  const overallPercent = activeCorePercents.length > 0
    ? Math.round(activeCorePercents.reduce((sum, v) => sum + v, 0) / activeCorePercents.length)
    : 0;

  const levelLabel = formatLevelLabel(userDoc.learningLevel);

  const topAttempts = readingAttemptsDocs.slice(0, 6);
  const topPassageIds = Array.from(
    new Set(topAttempts.map((a) => a.passageId).filter(Boolean).map((id) => String(id)))
  );
  const topCompletedPatterns = completedPatterns.slice(0, 5);
  const topPatternIds = Array.from(
    new Set(topCompletedPatterns.map((p) => p.patternId).filter(Boolean).map((id) => String(id)))
  );
  const recentLessonProgress = lessonProgressDocs.slice(0, 5);
  const topLessonIds = Array.from(
    new Set(recentLessonProgress.map((lp) => lp.lessonId).filter(Boolean).map((id) => String(id)))
  );
  const topLessonCourseIds = Array.from(
    new Set(recentLessonProgress.map((lp) => lp.courseId).filter(Boolean).map((id) => String(id)))
  );
  const topCompletedListening = completedListeningDocs.slice(0, 4);
  const topListeningIds = Array.from(
    new Set(topCompletedListening.map((doc) => doc.videoId).filter(Boolean).map((id) => String(id)))
  );

  const [topPassages, topPatterns, topLessons, topLessonCourses, topListeningVideos] = await Promise.all([
    topPassageIds.length
      ? ReadingPassage.find({ _id: { $in: topPassageIds } }).select("title level").lean()
      : Promise.resolve([]),
    topPatternIds.length
      ? Pattern.find({ _id: { $in: topPatternIds } }).select("title meaning").lean()
      : Promise.resolve([]),
    topLessonIds.length
      ? Lesson.find({ _id: { $in: topLessonIds } }).select("title").lean()
      : Promise.resolve([]),
    topLessonCourseIds.length
      ? Course.find({ _id: { $in: topLessonCourseIds } }).select("title").lean()
      : Promise.resolve([]),
    topListeningIds.length
      ? ListeningVideo.find({ _id: { $in: topListeningIds } }).select("title level").lean()
      : Promise.resolve([]),
  ]);

  const passageMetaMap = new Map(topPassages.map((p) => [String(p._id), p]));
  const patternMetaMap = new Map(topPatterns.map((p) => [String(p._id), p]));
  const lessonMetaMap = new Map(topLessons.map((l) => [String(l._id), l]));
  const lessonCourseMetaMap = new Map(topLessonCourses.map((c) => [String(c._id), c]));
  const listeningMetaMap = new Map(topListeningVideos.map((v) => [String(v._id), v]));

  const recentReadingAttempts = topAttempts.slice(0, 3).map((att) => {
    const pid = att.passageId ? String(att.passageId) : "";
    const meta = pid ? passageMetaMap.get(pid) : null;
    return {
      id: String(att._id),
      passageId: pid,
      passageTitle: meta?.title || "Reading Passage",
      level: meta?.level || "A1",
      mode: att.mode,
      scorePercent: Number(att.scorePercent || 0),
      createdAt: att.createdAt ? new Date(att.createdAt).toISOString() : "",
    };
  });

  // Build unified chronological recent activity timeline across all modules
  const timeline = [];
  for (const att of topAttempts.slice(0, 5)) {
    const pid = att.passageId ? String(att.passageId) : "";
    const meta = pid ? passageMetaMap.get(pid) : null;
    const ts = att.createdAt ? new Date(att.createdAt).toISOString() : "";
    timeline.push({
      id: `reading_${att._id}`,
      type: "reading",
      title: meta?.title || "Reading Practice",
      subtitle: att.mode === "read_aloud" ? "Read-Aloud Match" : "Comprehension Quiz",
      detail: `${Number(att.scorePercent || 0)}%`,
      route: "reading",
      createdAt: ts,
    });
  }
  for (const vp of recentVocabProgress) {
    const ts = vp.learnedAt || vp.lastReviewedAt || vp.updatedAt;
    if (!ts || !vp.vocabularyId?.word) continue;
    timeline.push({
      id: `vocab_${vp._id}`,
      type: "vocabulary",
      title: vp.vocabularyId.word,
      subtitle: vp.vocabularyId.meaning || "Vocabulary word",
      detail: vp.status === "mastered" ? "Mastered" : "Practiced",
      route: "vocabulary",
      createdAt: new Date(ts).toISOString(),
    });
  }
  for (const q of recentQuizAttempts) {
    const ts = q.completedAt || q.createdAt;
    if (!ts) continue;
    timeline.push({
      id: `quiz_${q._id}`,
      type: "quiz",
      title: "Vocabulary Quiz",
      subtitle: `${q.correctAnswers || 0}/${q.totalQuestions || 0} correct answers`,
      detail: `${Math.round(Number(q.score || 0))}%`,
      route: "vocabulary",
      createdAt: new Date(ts).toISOString(),
    });
  }
  for (const cp of topCompletedPatterns) {
    const ts = cp.completedAt || cp.updatedAt;
    if (!ts) continue;
    const pMeta = cp.patternId ? patternMetaMap.get(String(cp.patternId)) : null;
    timeline.push({
      id: `pattern_${cp._id}`,
      type: "pattern",
      title: pMeta?.title || "Sentence Pattern",
      subtitle: pMeta?.meaning || "Completed pattern drill",
      detail: "Completed",
      route: "patterns",
      createdAt: new Date(ts).toISOString(),
    });
  }
  for (const lp of recentLessonProgress) {
    const ts = lp.completedAt || lp.updatedAt;
    if (!ts) continue;
    const lMeta = lp.lessonId ? lessonMetaMap.get(String(lp.lessonId)) : null;
    const cMeta = lp.courseId ? lessonCourseMetaMap.get(String(lp.courseId)) : null;
    timeline.push({
      id: `course_${lp._id}`,
      type: "course",
      title: lMeta?.title || "Course Lesson",
      subtitle: cMeta?.title || "Structured Course",
      detail: lp.isCompleted ? "Done" : `${Math.round(Number(lp.progressPercentage || 0))}%`,
      route: "courses",
      createdAt: new Date(ts).toISOString(),
    });
  }
  for (const cm of recentChatMessages.slice(0, 4)) {
    if (!cm.createdAt) continue;
    const roomLabel = cm.roomId?.roomType === "group"
      ? (cm.roomId?.name || "Group Room")
      : "Direct English Chat";
    timeline.push({
      id: `chat_${cm._id}`,
      type: "chat",
      title: roomLabel,
      subtitle: (cm.text || "").slice(0, 60) || "English chat message",
      detail: "Sent",
      route: "chat",
      createdAt: new Date(cm.createdAt).toISOString(),
    });
  }
  for (const lv of topCompletedListening) {
    const ts = lv.completedAt || lv.updatedAt;
    if (!ts) continue;
    const vMeta = lv.videoId ? listeningMetaMap.get(String(lv.videoId)) : null;
    timeline.push({
      id: `listening_${lv._id}`,
      type: "listening",
      title: vMeta?.title || "Listening Video",
      subtitle: vMeta?.level ? `${vMeta.level} Listening Practice` : "Listening Practice",
      detail: "Watched",
      route: "listening",
      createdAt: new Date(ts).toISOString(),
    });
  }
  for (const call of recentCallSessions.slice(0, 5)) {
    if (!call.connectedAt) continue;
    timeline.push({
      id: `call_${call.roomId}`,
      type: "video_call",
      title: call.title || "Bornoza Talk",
      subtitle: call.topic || (call.mode === "direct" ? "1-on-1 Practice" : "Group Room"),
      detail: formatShortConnectedDuration(call.connectedSeconds),
      route: "calls",
      createdAt: call.connectedAt,
    });
  }

  const recentActivities = timeline
    .filter((item) => item.createdAt)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime())
    .slice(0, 20);

  // Build purchased courses & recommended courses summary
  const completedLessonsByCourse = new Map();
  for (const lp of lessonProgressDocs) {
    if (!lp.courseId || !lp.isCompleted) continue;
    const cid = String(lp.courseId);
    completedLessonsByCourse.set(cid, (completedLessonsByCourse.get(cid) || 0) + 1);
  }

  const publishedCourseMap = new Map(publishedCourses.map((c) => [String(c._id), c]));
  const missingPurchasedCourseIds = [];
  const seenPurchasedIds = new Set();
  const uniquePaidPurchases = [];
  for (const p of paidCoursePurchases) {
    const cid = p.courseId ? String(p.courseId) : "";
    if (!cid || seenPurchasedIds.has(cid)) continue;
    seenPurchasedIds.add(cid);
    uniquePaidPurchases.push(p);
    if (!publishedCourseMap.has(cid)) {
      missingPurchasedCourseIds.push(p.courseId);
    }
  }
  if (missingPurchasedCourseIds.length > 0) {
    const extraCourses = await Course.find({ _id: { $in: missingPurchasedCourseIds } })
      .select("_id title subtitle level category price isPremium totalLessons durationDays")
      .lean();
    for (const c of extraCourses) {
      publishedCourseMap.set(String(c._id), c);
    }
  }

  const purchasedCourses = uniquePaidPurchases.map((p) => {
    const cid = String(p.courseId);
    const c = publishedCourseMap.get(cid);
    const totalLessons = Number(c?.totalLessons || 0);
    const completedLessons = completedLessonsByCourse.get(cid) || 0;
    const completionPercent = totalLessons > 0
      ? Math.min(100, Math.round((completedLessons / totalLessons) * 100))
      : 0;
    return {
      courseId: cid,
      title: c?.title || p.courseTitle || "Premium Course",
      subtitle: c?.subtitle || "",
      level: c?.level || "Beginner",
      category: c?.category || "General",
      price: Number(c?.price || p.amount || 0),
      currency: p.currency || "BDT",
      amountPaid: Number(p.amount || 0),
      paidAt: p.paidAt ? new Date(p.paidAt).toISOString() : (p.createdAt ? new Date(p.createdAt).toISOString() : ""),
      tranId: p.tranId || "",
      totalLessons,
      completedLessons,
      completionPercent,
    };
  });

  const recommendedCourses = publishedCourses
    .filter((c) => !seenPurchasedIds.has(String(c._id)))
    .slice(0, 3)
    .map((c) => ({
      courseId: String(c._id),
      title: c.title || "English Course",
      subtitle: c.subtitle || "",
      level: c.level || "Beginner",
      category: c.category || "General",
      isPremium: Boolean(c.isPremium),
      price: Number(c.price || 0),
      totalLessons: Number(c.totalLessons || 0),
      durationDays: Number(c.durationDays || 30),
    }));

  const hasActiveSubscription = hasActivePremiumSubscription(userDoc, now);
  const resolvedPlanLabel = userDoc.role === "admin"
    ? "Admin"
    : hasActiveSubscription
      ? formatSubscriptionPlanLabel(userDoc.subscriptionPlan)
      : purchasedCourses.length > 0
        ? "Course Access"
        : "Free";

  return {
    user: {
      id: String(userDoc._id),
      name: userDoc.name || "Learner",
      email: userDoc.email || "",
      photoUrl: userDoc.photoUrl || null,
      role: userDoc.role || "student",
      planLabel: resolvedPlanLabel,
      learningLevel: levelLabel,
      dailyGoalMinutes: userDailyGoalMinutes,
      timezone,
    },
    stats: {
      streakDays: currentStreak,
      vocabularyLearned: vocabLearnedCount,
      vocabularyMastered: vocabMasteredCount,
      dueReviews: vocabDueReviewsCount,
      patternsPracticed: patternsPracticedCount,
      speakingSessions: totalSpeakingSessions,
      speakingMinutes: totalSpeakingMinutes,
      chatMessagesSent: chatMessagesTotal,
      quizzesCompleted: totalQuizAttempts,
      activeChatRooms: activeChatRoomsCount,
      readingPassagesCompleted: readingCompletedCount,
      readingMinutes: readingTotalMinutes,
      listeningCompleted: listeningCompletedCount,
      listeningTotal: totalListeningVideos,
      purchasedCoursesCount: purchasedCourses.length,
      videoCallSessions,
      videoCallMinutes,
      videoCallSeconds,
      todayActiveMinutes,
      todayGoalProgressPercent,
    },
    purchasedCourses,
    recommendedCourses,
    recentActivities,
    weekRangeLabel,
    weeklyActivity,
    streakCalendar: {
      ...calendar,
      longestStreak,
      totalActiveDays: activeDates.size,
    },
    readingReport: {
      completedPassages: readingCompletedCount,
      inProgressPassages: readingInProgressCount,
      totalPassages: totalReadingPassages,
      completionPercent: readingPercent,
      totalMinutes: readingTotalMinutes,
      todayMinutes: readingTodayMinutes,
      dailyGoalMinutes: readingDailyGoalMinutes,
      quizAttemptsCount: compAttempts.length,
      averageQuizScore,
      readAloudCount: readAloudAttempts.length,
      averageReadAloudScore,
      recentAttempts: recentReadingAttempts,
    },
    courseReport: {
      overallPercent,
      modules: [
        {
          key: "reading",
          title: "Reading Practice",
          percent: readingPercent,
          summary: `${readingCompletedCount} of ${totalReadingPassages} passages completed · ${readingTotalMinutes} min read · ${compAttempts.length} quizzes`,
          route: "reading",
        },
        {
          key: "vocabulary",
          title: "Vocabulary",
          percent: vocabPercent,
          summary: `${vocabLearnedCount} of ${totalPublishedWords} words learned · ${vocabMasteredCount} mastered`,
          route: "vocabulary",
        },
        {
          key: "patterns",
          title: `Patterns · ${levelLabel}`,
          percent: patternsPercent,
          summary: `${uniquePatternIds.size} of ${totalPatternsCount} sentence patterns practiced`,
          route: "patterns",
        },
        {
          key: "listening",
          title: "Listening",
          percent: listeningPercent,
          summary: `${listeningCompletedCount} of ${totalListeningVideos} videos watched`,
          route: "listening",
        },
        {
          key: "chat",
          title: "Student Chat",
          percent: chatPercent,
          summary: `${chatMessagesTotal} English messages sent across ${activeChatRoomsCount} rooms`,
          route: "chat",
        },
        {
          key: "video_calls",
          title: "Bornoza Talk",
          percent: videoCallPercent,
          summary: `${videoCallSessions} ${videoCallSessions === 1 ? "talk" : "talks"} · ${formatShortConnectedDuration(videoCallSeconds)} connected`,
          route: "calls",
        },
      ],
    },
    levelProgress:
      freshLevelProgressSnapshot ||
      computeStudentLevelProgress({
        now,
      }),
  };
}
