import { AppError } from "@/lib/errors";
import { assertReadingObjectId, saveReadingProgress } from "@/lib/readingHelpers";
import { evaluateComprehensionAnswers } from "@/lib/readingUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import ReadingAttempt from "@/models/ReadingAttempt";
import ReadingPassage from "@/models/ReadingPassage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function submitReadingAttempt({ userDoc, passageId, body = {}, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const objId = assertReadingObjectId(passageId, "passageId");
  const passage = await ReadingPassage.findOne({ _id: objId, isPublished: true }).lean();
  if (!passage) {
    throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }

  const mode = body.mode === "read_aloud" ? "read_aloud" : "comprehension";

  if (mode === "read_aloud") {
    const matchedWords = Math.max(0, Math.round(Number(body.matchedWords || 0)));
    const missingWords = Math.max(0, Math.round(Number(body.missingWords || 0)));
    const extraWords = Math.max(0, Math.round(Number(body.extraWords || 0)));
    const mismatchedWords = Math.max(0, Math.round(Number(body.mismatchedWords || 0)));
    const totalCount = Math.max(1, matchedWords + missingWords + mismatchedWords);
    const scorePercent = Math.min(100, Math.round((matchedWords / totalCount) * 100));

    const attempt = await ReadingAttempt.create({
      userId,
      passageId: objId,
      mode: "read_aloud",
      scorePercent,
      correctCount: matchedWords,
      totalCount,
      answers: [],
      textMatchingSummary: {
        matchedWords,
        missingWords,
        extraWords,
        mismatchedWords,
      },
    });

    return {
      attempt: {
        id: String(attempt._id),
        mode: attempt.mode,
        scorePercent: attempt.scorePercent,
        correctCount: attempt.correctCount,
        totalCount: attempt.totalCount,
        textMatchingSummary: attempt.textMatchingSummary,
        createdAt: attempt.createdAt,
      },
    };
  }

  const questions = Array.isArray(passage.questions) ? passage.questions : [];
  if (questions.length === 0) {
    throw new AppError(400, "NO_QUESTIONS", "This passage has no comprehension questions yet.");
  }

  const evaluated = evaluateComprehensionAnswers(questions, body.answers || []);
  const attempt = await ReadingAttempt.create({
    userId,
    passageId: objId,
    mode: "comprehension",
    scorePercent: evaluated.scorePercent,
    correctCount: evaluated.correctCount,
    totalCount: evaluated.totalCount,
    answers: evaluated.answers,
  });

  // Mark passage completed if comprehension quiz submitted cleanly
  await saveReadingProgress({
    userDoc,
    passageId,
    body: {
      lastSentenceIndex: Math.max(0, (passage.sentences || []).length - 1),
      markCompleted: true,
    },
    now,
  });

  return {
    attempt: {
      id: String(attempt._id),
      mode: attempt.mode,
      scorePercent: attempt.scorePercent,
      correctCount: attempt.correctCount,
      totalCount: attempt.totalCount,
      answers: attempt.answers,
      createdAt: attempt.createdAt,
    },
  };
}

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const body = await readJson(req);
    const data = await submitReadingAttempt({
      userDoc: user,
      passageId: id,
      body,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/v1/reading/passages/[id]/attempt ERROR:", error, "Request failed.");
  }
}
