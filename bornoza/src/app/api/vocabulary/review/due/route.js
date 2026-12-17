import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { serializeWord } from "@/lib/vocabHelpers";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getReviewLists({ userId, tab = "due", page = 1, limit = 30, now = new Date() }) {
  const safePage = Math.max(1, Number(page) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number(limit) || 30));
  const skip = (safePage - 1) * safeLimit;

  const filter = { userId };
  let sort = { nextReviewAt: 1, updatedAt: -1 };

  if (tab === "due") {
    filter.learnedAt = { $ne: null };
    filter.status = { $ne: "mastered" };
    filter.$or = [{ nextReviewAt: { $lte: now } }, { nextReviewAt: null }];
    sort = { nextReviewAt: 1, lastReviewedAt: 1 };
  } else if (tab === "difficult") {
    filter.$or = [{ wrongCount: { $gt: 0 } }, { easeFactor: { $lt: 2.1 } }, { lastQuality: { $lte: 2 } }];
    sort = { wrongCount: -1, easeFactor: 1 };
  } else if (tab === "learning") {
    filter.status = "learning";
    sort = { updatedAt: -1 };
  } else if (tab === "mastered") {
    filter.status = "mastered";
    sort = { updatedAt: -1 };
  }

  const isStandardTab =
    tab === "due" || tab === "difficult" || tab === "learning" || tab === "mastered";

  const [rows, countsAgg, customTotal] = await Promise.all([
    UserVocabularyProgress.find(filter)
      .sort(sort)
      .skip(skip)
      .limit(safeLimit)
      .populate({
        path: "vocabularyId",
        match: { isPublished: true },
        populate: { path: "categoryId", select: "name" },
      })
      .lean(),
    UserVocabularyProgress.aggregate([
      { $match: { userId } },
      {
        $group: {
          _id: null,
          due: {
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
          difficult: {
            $sum: {
              $cond: [
                {
                  $or: [
                    { $gt: [{ $ifNull: ["$wrongCount", 0] }, 0] },
                    { $lt: [{ $ifNull: ["$easeFactor", 2.5] }, 2.1] },
                    {
                      $and: [
                        { $ne: [{ $ifNull: ["$lastQuality", null] }, null] },
                        { $lte: ["$lastQuality", 2] },
                      ],
                    },
                  ],
                },
                1,
                0,
              ],
            },
          },
          learning: { $sum: { $cond: [{ $eq: ["$status", "learning"] }, 1, 0] } },
          mastered: { $sum: { $cond: [{ $eq: ["$status", "mastered"] }, 1, 0] } },
        },
      },
    ]),
    isStandardTab ? Promise.resolve(null) : UserVocabularyProgress.countDocuments(filter),
  ]);

  const countsRow = countsAgg[0] || {};
  const counts = {
    due: Number(countsRow.due || 0),
    difficult: Number(countsRow.difficult || 0),
    learning: Number(countsRow.learning || 0),
    mastered: Number(countsRow.mastered || 0),
  };
  const total = isStandardTab ? counts[tab] : Number(customTotal || 0);

  const items = rows
    .filter((r) => Boolean(r.vocabularyId))
    .map((r) => serializeWord(r.vocabularyId, r));

  return {
    tab,
    page: safePage,
    limit: safeLimit,
    total,
    counts,
    items,
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(request.url);
    const tab = (searchParams.get("tab") || "due").trim().toLowerCase();
    const page = Number(searchParams.get("page")) || 1;
    const limit = Number(searchParams.get("limit")) || 30;
    const data = await getReviewLists({
      userId: decoded.uid,
      tab,
      page,
      limit,
      now: new Date(),
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/review/due ERROR:", error, "Request failed.");
  }
}
