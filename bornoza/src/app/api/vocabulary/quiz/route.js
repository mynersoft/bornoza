import mongoose from "mongoose";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { syncUserLevelProgress } from "@/lib/studentHelpers";
import { ensureTodayActivity, expandCategoryIds, getUserVocabSettings } from "@/lib/vocabHelpers";
import {
  CEFR_LEVELS,
  calculateSrsSchedule,
  getLocalDateString,
  normalizeDailyGoal,
} from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";
import VocabularyDailyActivity from "@/models/VocabularyDailyActivity";
import VocabularyQuizAttempt from "@/models/VocabularyQuizAttempt";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

async function generateQuizSession({
  userId,
  quizType = "mixed",
  count = 5,
  level = "ALL",
  categoryId = "",
}) {
  const desiredCount = Math.max(1, Math.min(10, Number(count) || 5));

  const query = { isPublished: true };
  if (level && level !== "ALL" && CEFR_LEVELS.includes(level.toUpperCase())) {
    query.level = level.toUpperCase();
  }
  if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
    const expanded = await expandCategoryIds([categoryId]);
    query.categoryId = { $in: expanded };
  }

  // Prefer user's learned/assigned words first, then fill with published pool for distractors & variety
  let [learnedProgress, pool] = await Promise.all([
    UserVocabularyProgress.find({ userId }).select("vocabularyId").limit(50).lean(),
    Vocabulary.find(query).limit(120).lean(),
  ]);

  if (pool.length < 4 && query.level) {
    pool = await Vocabulary.find({
      isPublished: true,
      ...(query.categoryId ? { categoryId: query.categoryId } : {}),
    })
      .limit(120)
      .lean();
  }

  if (pool.length < 4) {
    throw new AppError(
      400,
      "NOT_ENOUGH_WORDS",
      "At least 4 published vocabulary words are needed to start a quiz."
    );
  }

  const learnedIds = new Set(learnedProgress.map((p) => String(p.vocabularyId)));
  const learnedWords = shuffleArray(pool.filter((w) => learnedIds.has(String(w._id))));
  const unlearnedWords = shuffleArray(pool.filter((w) => !learnedIds.has(String(w._id))));
  const orderedUnique = [...learnedWords, ...unlearnedWords];

  // Ensure no duplicate vocabulary word in one quiz
  const selected = [];
  const usedIds = new Set();
  for (const w of orderedUnique) {
    const wid = String(w._id);
    if (usedIds.has(wid)) continue;
    usedIds.add(wid);
    selected.push(w);
    if (selected.length >= desiredCount) break;
  }

  const allowedTypes =
    quizType === "mixed"
      ? ["en_to_bn", "bn_to_en", "fill_blank", "listening"]
      : [quizType];

  if (quizType === "matching") {
    const matchSlice = selected.slice(0, Math.min(5, selected.length));
    return {
      quizType: "matching",
      questions: [
        {
          questionType: "matching",
          pairsCount: matchSlice.length,
          leftItems: shuffleArray(
            matchSlice.map((w) => ({ vocabularyId: String(w._id), word: w.word, pronunciation: w.pronunciation || "" }))
          ),
          rightItems: shuffleArray(
            matchSlice.map((w) => ({ optionId: String(w._id), meaning: w.meaning }))
          ),
        },
      ],
    };
  }

  const questions = selected.map((w, idx) => {
    const qType = allowedTypes[idx % allowedTypes.length];
    const distractors = shuffleArray(pool.filter((other) => String(other._id) !== String(w._id))).slice(0, 3);

    if (qType === "bn_to_en") {
      const options = shuffleArray([w.word, ...distractors.map((d) => d.word)]);
      return {
        vocabularyId: String(w._id),
        questionType: "bn_to_en",
        prompt: w.meaning,
        hint: w.partOfSpeech || "",
        options,
      };
    }

    if (qType === "fill_blank") {
      const ex = (w.examples || []).find((e) =>
        e.en.toLowerCase().includes(w.word.toLowerCase())
      ) || w.examples?.[0];
      const regex = new RegExp(`\\b${w.word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`, "i");
      const maskedSentence = ex
        ? ex.en.replace(regex, "_____")
        : `Choose the right word for: ${w.meaning} (_____)`;
      const options = shuffleArray([w.word, ...distractors.map((d) => d.word)]);
      return {
        vocabularyId: String(w._id),
        questionType: "fill_blank",
        prompt: maskedSentence,
        hint: ex?.bn || w.meaning,
        options,
      };
    }

    if (qType === "listening") {
      const options = shuffleArray([w.word, ...distractors.map((d) => d.word)]);
      return {
        vocabularyId: String(w._id),
        questionType: "listening",
        prompt: w.word, // Used strictly by client TTS player, hidden in UI until submitted
        hint: w.meaning,
        options,
      };
    }

    // default en_to_bn
    const options = shuffleArray([w.meaning, ...distractors.map((d) => d.meaning)]);
    return {
      vocabularyId: String(w._id),
      questionType: "en_to_bn",
      prompt: w.word,
      hint: w.pronunciation || w.partOfSpeech || "",
      options,
    };
  });

  return {
    quizType,
    questions,
  };
}

async function submitQuizAttempt({ userId, body, settings, now = new Date() }) {
  const quizType = String(body?.quizType || "mixed").trim();
  const timeTaken = Math.max(0, Math.round(Number(body?.timeTaken || 0)));
  const answers = Array.isArray(body?.answers) ? body.answers : [];
  if (answers.length === 0 || answers.length > 20) {
    throw new AppError(400, "INVALID_ANSWERS", "Provide between 1 and 20 quiz answers.");
  }

  const uniqueIds = Array.from(
    new Set(
      answers
        .map((a) => String(a?.vocabularyId || "").trim())
        .filter((id) => mongoose.Types.ObjectId.isValid(id))
    )
  );
  if (uniqueIds.length === 0) {
    throw new AppError(400, "INVALID_ANSWERS", "Valid vocabularyIds are required.");
  }

  const objIds = uniqueIds.map((id) => new mongoose.Types.ObjectId(id));
  const [words, existingProgressList] = await Promise.all([
    Vocabulary.find({ _id: { $in: objIds }, isPublished: true }).lean(),
    UserVocabularyProgress.find({ userId, vocabularyId: { $in: objIds } }).lean(),
  ]);

  const wordById = new Map(words.map((w) => [String(w._id), w]));
  const progressById = new Map(existingProgressList.map((p) => [String(p.vocabularyId), p]));

  const evaluated = [];
  for (const ans of answers) {
    const vid = String(ans?.vocabularyId || "").trim();
    const w = wordById.get(vid);
    if (!w) continue;
    const qType = String(ans?.questionType || quizType);
    const selected = String(ans?.selectedAnswer || "").trim();
    const expected = qType === "en_to_bn" || qType === "matching" ? w.meaning : w.word;
    const isCorrect = selected.toLowerCase() === expected.trim().toLowerCase();
    evaluated.push({
      vocabularyId: vid,
      questionType: qType,
      word: w.word,
      meaning: w.meaning,
      selectedAnswer: selected,
      correctAnswer: expected,
      isCorrect,
    });
  }

  if (evaluated.length === 0) {
    throw new AppError(400, "INVALID_ANSWERS", "No matching vocabulary words found.");
  }

  const totalQuestions = evaluated.length;
  const correctAnswers = evaluated.filter((e) => e.isCorrect).length;
  const wrongAnswers = totalQuestions - correctAnswers;
  const score = Math.round((correctAnswers / totalQuestions) * 100);

  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);
  await ensureTodayActivity(userId, cap, todayStr);

  // Update each word's SRS progress + save quiz attempt + update daily stats concurrently
  const progressOps = evaluated.map((ev) => {
    const existing = progressById.get(ev.vocabularyId) || {};
    const q = ev.isCorrect ? 4 : 1;
    const srs = calculateSrsSchedule(existing, q, now);
    const vidObj = new mongoose.Types.ObjectId(ev.vocabularyId);
    return UserVocabularyProgress.updateOne(
      { userId, vocabularyId: vidObj },
      {
        $setOnInsert: { userId, vocabularyId: vidObj, learnedAt: now },
        $set: {
          status: srs.status,
          intervalDays: srs.intervalDays,
          easeFactor: srs.easeFactor,
          repetition: srs.repetition,
          lastQuality: srs.lastQuality,
          lastReviewedAt: srs.lastReviewedAt,
          nextReviewAt: srs.nextReviewAt,
        },
        $inc: {
          reviewCount: 1,
          correctCount: ev.isCorrect ? 1 : 0,
          wrongCount: ev.isCorrect ? 0 : 1,
        },
      },
      { upsert: true }
    );
  });

  const [attempt] = await Promise.all([
    VocabularyQuizAttempt.create({
      userId,
      quizType,
      vocabularyIds: objIds,
      totalQuestions,
      correctAnswers,
      wrongAnswers,
      score,
      timeTaken,
      completedAt: now,
    }),
    VocabularyDailyActivity.updateOne(
      { userId, date: todayStr },
      {
        $inc: {
          quizCount: 1,
          reviewedWords: totalQuestions,
          correctAnswers,
          wrongAnswers,
        },
      }
    ),
    ...progressOps,
  ]);

  await syncUserLevelProgress({ userId, now }).catch(() => null);

  return {
    attemptId: String(attempt._id),
    quizType,
    totalQuestions,
    correctAnswers,
    wrongAnswers,
    score,
    timeTaken,
    results: evaluated,
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(request.url);
    const quizType = (searchParams.get("type") || "mixed").trim();
    const count = Number(searchParams.get("count")) || 5;
    const settings = await getUserVocabSettings(user);
    const requestedLevel = (searchParams.get("level") || "").trim().toUpperCase();
    const level =
      requestedLevel === "ALL" || CEFR_LEVELS.includes(requestedLevel)
        ? requestedLevel
        : settings.preferredLevel || "ALL";
    const categoryId = (searchParams.get("categoryId") || "").trim();

    const quiz = await generateQuizSession({
      userId: decoded.uid,
      quizType,
      count,
      level,
      categoryId,
      settings,
      now: new Date(),
    });
    return ok(quiz);
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/quiz ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 20 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await readJson(request);
    const settings = await getUserVocabSettings(user);
    const result = await submitQuizAttempt({
      userId: decoded.uid,
      body,
      settings,
      now: new Date(),
    });
    return ok(result, 201);
  } catch (error) {
    return handleRouteError("POST /api/vocabulary/quiz ERROR:", error, "Request failed.");
  }
}
