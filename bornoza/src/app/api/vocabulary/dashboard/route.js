import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { ensureTodayActivity, getUserVocabSettings } from "@/lib/vocabHelpers";
import {
  calculateStreak,
  getLocalDateString,
  normalizeDailyGoal,
  shiftLocalDate,
} from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";
import VocabularyCategory from "@/models/VocabularyCategory";
import VocabularyDailyActivity from "@/models/VocabularyDailyActivity";
import VocabularyQuizAttempt from "@/models/VocabularyQuizAttempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function buildDashboardData({ userId, userDoc, settings, now = new Date() }) {
  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);
  const sixtyDaysAgoStr = shiftLocalDate(todayStr, -60);

  const [
    todayActivity,
    recentActivities,
    vocabStatsAgg,
    categories,
    categoryCounts,
    recentQuizzes,
  ] = await Promise.all([
    ensureTodayActivity(userId, cap, todayStr),
    VocabularyDailyActivity.find({
      userId,
      date: { $gte: sixtyDaysAgoStr, $lte: todayStr },
    })
      .sort({ date: -1 })
      .lean(),
    UserVocabularyProgress.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          totalLearned: {
            $sum: { $cond: [{ $ne: [{ $ifNull: ["$learnedAt", null] }, null] }, 1, 0] },
          },
          masteredCount: { $sum: { $cond: [{ $eq: ["$status", "mastered"] }, 1, 0] } },
          bookmarksCount: { $sum: { $cond: [{ $eq: ["$isFavorite", true] }, 1, 0] } },
          dueReviews: {
            $sum: {
              $cond: [
                {
                  $and: [
                    { $ne: [{ $ifNull: ["$learnedAt", null] }, null] },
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
    VocabularyCategory.find({ isActive: true, parentId: null })
      .sort({ sortOrder: 1, name: 1 })
      .limit(16)
      .lean(),
    Vocabulary.aggregate([
      { $match: { isPublished: true } },
      { $group: { _id: "$categoryId", count: { $sum: 1 } } },
    ]),
    VocabularyQuizAttempt.find({ userId }).sort({ completedAt: -1 }).limit(3).lean(),
  ]);

  const vocabStatsRow = vocabStatsAgg[0] || {};
  const totalLearned = Number(vocabStatsRow.totalLearned || 0);
  const masteredCount = Number(vocabStatsRow.masteredCount || 0);
  const bookmarksCount = Number(vocabStatsRow.bookmarksCount || 0);
  const dueReviews = Number(vocabStatsRow.dueReviews || 0);

  const countMap = new Map(categoryCounts.map((c) => [String(c._id), c.count]));
  const streak = calculateStreak(recentActivities, todayStr);

  const recentActivityFeed = [
    ...recentQuizzes.map((q) => ({
      type: "quiz",
      title: `Quiz (${q.quizType.replace(/_/g, " ")})`,
      subtitle: `${q.correctAnswers}/${q.totalQuestions} correct · ${q.score}%`,
      timestamp: q.completedAt,
    })),
  ]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 5);

  return {
    greetingName: userDoc?.name || "Learner",
    date: todayStr,
    timezone: settings.timezone,
    preferredLevel: settings.preferredLevel || "A1",
    dailyGoal: cap,
    newWordsDone: Math.min(cap, todayActivity?.newWords || 0),
    isGoalCompleted: Boolean(todayActivity?.isGoalCompleted),
    reviewedToday: todayActivity?.reviewedWords || 0,
    dueReviews,
    totalLearned,
    masteredCount,
    bookmarksCount,
    streak,
    categories: categories.map((c) => ({
      id: String(c._id),
      name: c.name,
      slug: c.slug,
      description: c.description || "",
      icon: c.icon || "menu_book",
      wordCount: countMap.get(String(c._id)) || 0,
    })),
    recentActivity: recentActivityFeed,
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const settings = await getUserVocabSettings(user);
    const data = await buildDashboardData({
      userId: decoded.uid,
      userDoc: user,
      settings,
      now: new Date(),
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/dashboard ERROR:", error, "Request failed.");
  }
}
