import mongoose from "mongoose";
import { formatPassageSummary, getUserReadingSettings } from "@/lib/readingHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { buildWeekWindow, computeStreaksFromActiveDates } from "@/lib/studentStats";
import { getLocalDateString, shiftLocalDate } from "@/lib/vocabSrs";
import ReadingAttempt from "@/models/ReadingAttempt";
import ReadingCategory from "@/models/ReadingCategory";
import ReadingDailyActivity from "@/models/ReadingDailyActivity";
import ReadingPassage from "@/models/ReadingPassage";
import UserReadingProgress from "@/models/UserReadingProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const PASSAGE_SUMMARY_FIELDS =
  "title slug level categoryId estimatedMinutes isPublished sortOrder createdAt updatedAt sentences.sentenceId vocabulary.word questions.questionId";

async function getReadingDashboard({ userDoc, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const settings = await getUserReadingSettings(userDoc);
  const timezone = settings.timezone;
  const todayStr = getLocalDateString(now, timezone);
  const sixtyDaysAgoStr = shiftLocalDate(todayStr, -60);

  const [
    categories,
    allProgress,
    dailyDocs,
    recentAttempts,
    totalPublishedPassages,
  ] = await Promise.all([
    ReadingCategory.find({ isActive: true }).sort({ sortOrder: 1, name: 1 }).lean(),
    UserReadingProgress.find({ userId })
      .sort({ lastReadAt: -1 })
      .populate({
        path: "passageId",
        match: { isPublished: true },
        select: PASSAGE_SUMMARY_FIELDS,
        populate: { path: "categoryId", select: "name" },
      })
      .lean(),
    ReadingDailyActivity.find({
      userId,
      date: { $gte: sixtyDaysAgoStr, $lte: todayStr },
    }).lean(),
    ReadingAttempt.find({ userId })
      .sort({ createdAt: -1 })
      .limit(12)
      .populate({ path: "passageId", select: "title level" })
      .lean(),
    ReadingPassage.countDocuments({ isPublished: true }),
  ]);

  const validProgress = allProgress.filter((pr) => Boolean(pr.passageId));
  const completedIds = new Set(
    validProgress
      .filter((pr) => pr.status === "completed")
      .map((pr) => String(pr.passageId._id))
  );

  // Total reading minutes across all daily records (or sum of user passage progress)
  const totalSecondsFromProgress = validProgress.reduce(
    (sum, pr) => sum + Number(pr.totalSeconds || 0),
    0
  );
  const totalSecondsFromDaily = dailyDocs.reduce(
    (sum, d) => sum + Number(d.readingSeconds || 0),
    0
  );
  const totalReadingMinutes = Math.round(Math.max(totalSecondsFromProgress, totalSecondsFromDaily) / 60);

  const dailyByDate = new Map(dailyDocs.map((d) => [d.date, d]));
  const todayDoc = dailyByDate.get(todayStr);
  const todayMinutes = Math.round(Number(todayDoc?.readingSeconds || 0) / 60);

  const activeDates = new Set();
  for (const d of dailyDocs) {
    if ((d.readingSeconds || 0) >= 15 || (d.completedPassageIds || []).length > 0) {
      activeDates.add(d.date);
    }
  }
  const { currentStreak, longestStreak } = computeStreaksFromActiveDates(activeDates, todayStr);
  const { weekRangeLabel, days } = buildWeekWindow(todayStr);

  const weeklyActivity = days.map((d) => {
    const doc = dailyByDate.get(d.date);
    const secs = Number(doc?.readingSeconds || 0);
    const completedToday = Array.isArray(doc?.completedPassageIds)
      ? doc.completedPassageIds.length
      : 0;
    return {
      date: d.date,
      dayNumber: d.dayNumber,
      dayShort: d.dayShort,
      isToday: d.isToday,
      minutes: Math.round(secs / 60),
      completedCount: completedToday,
      isActive: secs >= 15 || completedToday > 0,
    };
  });

  const continueRow = validProgress.find((pr) => pr.status === "in_progress") || null;
  const continueReading = continueRow
    ? formatPassageSummary(continueRow.passageId, continueRow)
    : null;

  const recent = validProgress.slice(0, 6).map((pr) => formatPassageSummary(pr.passageId, pr));

  // Recommended: published passages matching user's preferredLevel (if not ALL) that are not completed yet
  const recFilter = { isPublished: true };
  if (settings.preferredLevel !== "ALL") {
    recFilter.level = settings.preferredLevel;
  }
  if (completedIds.size > 0) {
    recFilter._id = { $nin: Array.from(completedIds).map((id) => new mongoose.Types.ObjectId(id)) };
  }
  let recommendedDocs = await ReadingPassage.find(recFilter)
    .select(PASSAGE_SUMMARY_FIELDS)
    .sort({ sortOrder: 1, createdAt: -1 })
    .limit(6)
    .populate("categoryId", "name")
    .lean();

  // Fallback to any uncompleted published passages if preferred level had none left
  if (recommendedDocs.length === 0 && settings.preferredLevel !== "ALL") {
    const fallbackFilter = { isPublished: true };
    if (completedIds.size > 0) {
      fallbackFilter._id = {
        $nin: Array.from(completedIds).map((id) => new mongoose.Types.ObjectId(id)),
      };
    }
    recommendedDocs = await ReadingPassage.find(fallbackFilter)
      .select(PASSAGE_SUMMARY_FIELDS)
      .sort({ sortOrder: 1, createdAt: -1 })
      .limit(6)
      .populate("categoryId", "name")
      .lean();
  }

  const progressMap = new Map(validProgress.map((pr) => [String(pr.passageId._id), pr]));
  const recommended = recommendedDocs.map((p) =>
    formatPassageSummary(p, progressMap.get(String(p._id)) || null)
  );

  const history = recentAttempts.map((a) => ({
    id: String(a._id),
    passageId: String(a.passageId?._id || a.passageId || ""),
    passageTitle: a.passageId?.title || "Reading Passage",
    level: a.passageId?.level || "A1",
    mode: a.mode,
    scorePercent: a.scorePercent,
    correctCount: a.correctCount,
    totalCount: a.totalCount,
    createdAt: a.createdAt,
  }));

  return {
    stats: {
      dailyGoalMinutes: settings.dailyGoalMinutes,
      todayMinutes,
      completedPassagesCount: completedIds.size,
      totalPublishedPassages,
      streakDays: currentStreak,
      longestStreak,
      totalReadingMinutes,
    },
    continueReading,
    recent,
    recommended,
    history,
    weekRangeLabel,
    weeklyActivity,
    categories: categories.map((c) => ({
      id: String(c._id),
      name: c.name,
      slug: c.slug,
      description: c.description || "",
      icon: c.icon || "menu_book",
    })),
    settings,
  };
}

export async function GET(_req, context) {
  try {
    const auth = await requireStudent(_req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const data = await getReadingDashboard({ userDoc: user });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/dashboard ERROR:", error, "Request failed.");
  }
}
