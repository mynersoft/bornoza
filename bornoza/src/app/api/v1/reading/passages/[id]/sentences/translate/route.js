import { AppError } from "@/lib/errors";
import { assertReadingObjectId } from "@/lib/readingHelpers";
import { alignSentenceTranslations, splitTextIntoSentences } from "@/lib/readingUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import ReadingPassage from "@/models/ReadingPassage";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function translateReadingSentence({
  userDoc,
  passageId,
  sentenceId = "",
  sentenceIndex = -1,
  sentenceText = "",
}) {
  const objId = assertReadingObjectId(passageId, "passageId");
  const passage = await ReadingPassage.findOne({ _id: objId, isPublished: true })
    .select("englishText bengaliTranslation sentences")
    .lean();
  if (!passage) {
    throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }

  const rawSentences =
    Array.isArray(passage.sentences) && passage.sentences.length > 0
      ? passage.sentences
      : splitTextIntoSentences(passage.englishText);
  const aligned = alignSentenceTranslations(rawSentences, passage.bengaliTranslation || "");

  const cleanId = String(sentenceId || "").trim();
  const idxNum = Number(sentenceIndex);
  let targetIdx = cleanId ? aligned.findIndex((s) => String(s?.sentenceId || "") === cleanId) : -1;
  if (targetIdx < 0 && Number.isInteger(idxNum) && idxNum >= 0 && idxNum < aligned.length) {
    targetIdx = idxNum;
  }

  const matched = targetIdx >= 0 ? aligned[targetIdx] : null;
  const existingBn = String(matched?.bn || "").trim();
  if (existingBn) {
    return {
      sentenceId: String(matched?.sentenceId || cleanId),
      bn: existingBn,
      cached: true,
    };
  }

  throw new AppError(
    404,
    "TRANSLATION_NOT_FOUND",
    "Bengali translation is not available for this sentence yet."
  );
}

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const body = await readJson(req);
    const data = await translateReadingSentence({
      userDoc: user,
      passageId: id,
      sentenceId: body?.sentenceId || "",
      sentenceIndex: body?.sentenceIndex ?? -1,
      sentenceText: body?.sentenceText || "",
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/v1/reading/passages/[id]/sentences/translate ERROR:", error, "Request failed.");
  }
}
