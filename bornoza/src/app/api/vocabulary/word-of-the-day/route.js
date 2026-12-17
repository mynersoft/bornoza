import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { getUserVocabSettings } from "@/lib/vocabHelpers";
import { getLocalDateString, selectWordOfTheDayFromPool } from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getWordOfTheDay({ userId, settings, now = new Date() }) {
  const todayStr = getLocalDateString(now, settings?.timezone);
  const [progressRows, catalogWords] = await Promise.all([
    UserVocabularyProgress.find({ userId })
      .select("vocabularyId status learnedAt")
      .lean(),
    Vocabulary.find({ isPublished: true })
      .sort({ sortOrder: 1, _id: 1 })
      .limit(400)
      .populate("categoryId", "name")
      .lean(),
  ]);

  const learnedIds = new Set(
    progressRows.filter((p) => Boolean(p.learnedAt)).map((p) => String(p.vocabularyId))
  );
  const masteredIds = new Set(
    progressRows.filter((p) => p.status === "mastered").map((p) => String(p.vocabularyId))
  );

  // Prefer words that already include an example sentence when available
  const withExamples = catalogWords.filter(
    (w) => Array.isArray(w.examples) && w.examples.some((e) => String(e?.en || "").trim())
  );
  const pool = withExamples.length >= 7 ? withExamples : catalogWords;

  return selectWordOfTheDayFromPool({
    words: pool,
    learnedIds,
    masteredIds,
    dateStr: todayStr,
    userId: String(userId || ""),
    upcomingCount: 7,
  });
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const settings = await getUserVocabSettings(user);
      const data = await getWordOfTheDay({
        userId: decoded.uid,
        settings,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/vocabulary/word-of-the-day ERROR:", error, "Request failed.");
  }
}
