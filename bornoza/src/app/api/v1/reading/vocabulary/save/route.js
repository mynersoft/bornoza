import { AppError } from "@/lib/errors";
import { lookupReadingWord } from "@/lib/readingHelpers";
import { READING_CEFR_LEVELS, slugifyReadingText } from "@/lib/readingUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";
import VocabularyCategory from "@/models/VocabularyCategory";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function saveReadingWordToVocabulary({ userId, body = {} }) {
  const cleanWord = String(body.word || "")
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z'-]+$/g, "");
  if (!cleanWord) {
    throw new AppError(400, "INVALID_WORD", "Word is required.");
  }

  const lookup = await lookupReadingWord({
    userId,
    rawWord: cleanWord,
    passageId: body.passageId || null,
  });

  const explicitMeaning = String(body.meaningBn || "").trim();
  const finalMeaning = explicitMeaning || lookup.meaningBn || "";

  let vocabId = lookup.existingVocabularyId;
  if (!vocabId) {
    if (!finalMeaning || finalMeaning.toLowerCase() === "not available") {
      throw new AppError(
        400,
        "MEANING_NOT_AVAILABLE",
        "Meaning is not available for this word, so it cannot be saved."
      );
    }

    // Ensure default "Reading Practice" VocabularyCategory exists
    const catSlug = "reading-practice";
    const cat = await VocabularyCategory.findOneAndUpdate(
      { slug: catSlug },
      {
        $setOnInsert: {
          name: "Reading Practice",
          slug: catSlug,
          description: "Words saved from reading passages.",
          isActive: true,
        },
      },
      { upsert: true, new: true }
    ).lean();

    const slug = slugifyReadingText(cleanWord);
    const level = READING_CEFR_LEVELS.includes(String(body.level || "").toUpperCase())
      ? String(body.level).toUpperCase()
      : "A1";

    const exEn = String(body.example || lookup.example || "").trim();
    const createdOrExisting = await Vocabulary.findOneAndUpdate(
      { slug },
      {
        $setOnInsert: {
          word: cleanWord,
          slug,
          meaning: finalMeaning.slice(0, 200),
          pronunciation: String(body.pronunciation || lookup.pronunciation || "").slice(0, 120),
          partOfSpeech: String(body.partOfSpeech || lookup.partOfSpeech || "noun").toLowerCase(),
          level,
          categoryId: cat._id,
          examples: exEn ? [{ en: exEn, bn: finalMeaning }] : [],
          isPublished: true,
        },
      },
      { upsert: true, new: true }
    ).lean();

    vocabId = String(createdOrExisting._id);
  } else {
    const exEn = String(body.example || lookup.example || "").trim();
    if (exEn && finalMeaning) {
      await Vocabulary.updateOne(
        { _id: vocabId, examples: { $size: 0 } },
        { $set: { examples: [{ en: exEn, bn: finalMeaning.slice(0, 200) }] } }
      );
    }
  }

  const existingProgress = await UserVocabularyProgress.findOne({
    userId,
    vocabularyId: vocabId,
  }).lean();

  await UserVocabularyProgress.findOneAndUpdate(
    { userId, vocabularyId: vocabId },
    {
      $setOnInsert: {
        userId,
        vocabularyId: vocabId,
        status: "learning",
      },
      $set: {
        isFavorite: true,
      },
    },
    { upsert: true, new: true }
  );

  return {
    saved: true,
    isBookmarked: true,
    alreadyExisted: Boolean(existingProgress),
    vocabularyId: vocabId,
    word: cleanWord,
  };
}

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await readJson(req);
    const data = await saveReadingWordToVocabulary({
      userId: user.firebaseUid,
      body,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/v1/reading/vocabulary/save ERROR:", error, "Request failed.");
  }
}
