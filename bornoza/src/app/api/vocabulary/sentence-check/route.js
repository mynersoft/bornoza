import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { evaluateSentenceWithTools } from "@/lib/sentenceChecker";
import { assertObjectId } from "@/lib/vocabHelpers";
import Vocabulary from "@/models/Vocabulary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function evaluateSentenceWithRulesAndTools({
  wordObj,
  sentence,
}) {
  return evaluateSentenceWithTools({
    wordObj,
    sentence,
    enableExternalApis: true,
  });
}

export async function POST(request) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const body = await readJson(request);
    const sentence = String(body?.sentence || "").trim();
    if (!sentence) {
      throw new AppError(400, "SENTENCE_REQUIRED", "Please write an English sentence first.");
    }
    if (sentence.length > 500) {
      throw new AppError(
        400,
        "SENTENCE_TOO_LONG",
        "Sentence must be 500 characters or fewer."
      );
    }
    const vocabId = assertObjectId(body?.vocabularyId, "vocabularyId");
    const wordObj = await Vocabulary.findOne({ _id: vocabId, isPublished: true }).lean();
    if (!wordObj) {
      throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
    }

    const evaluation = await evaluateSentenceWithRulesAndTools({
      wordObj,
      sentence,
    });
    return ok(evaluation);
  } catch (error) {
    return handleRouteError("POST /api/vocabulary/sentence-check ERROR:", error, "Request failed.");
  }
}
