import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import VocabularyDailyActivity from "@/models/VocabularyDailyActivity";
import VocabularyQuizAttempt from "@/models/VocabularyQuizAttempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(request.url);
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = Math.max(1, Math.min(30, Number(searchParams.get("limit")) || 20));
    const skip = (page - 1) * limit;

    const [quizzes, daily] = await Promise.all([
      VocabularyQuizAttempt.find({ userId: decoded.uid })
        .sort({ completedAt: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
      VocabularyDailyActivity.find({ userId: decoded.uid })
        .sort({ date: -1 })
        .skip(skip)
        .limit(limit)
        .lean(),
    ]);

    return ok({
      page,
      limit,
      quizzes: quizzes.map((q) => ({
        id: String(q._id),
        quizType: q.quizType,
        totalQuestions: q.totalQuestions,
        correctAnswers: q.correctAnswers,
        wrongAnswers: q.wrongAnswers,
        score: q.score,
        timeTaken: q.timeTaken,
        completedAt: q.completedAt,
      })),
      speakingSessions: [],
      dailyActivities: daily.map((d) => ({
        date: d.date,
        dailyGoal: d.dailyGoal,
        newWords: d.newWords,
        reviewedWords: d.reviewedWords,
        quizCount: d.quizCount,
        isGoalCompleted: Boolean(d.isGoalCompleted),
      })),
    });
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/history ERROR:", error, "Request failed.");
  }
}
