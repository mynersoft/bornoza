import { Router } from "express";
import mongoose from "mongoose";
import { AppError } from "../lib/errors.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { ok } from "../lib/response.js";
import {
  CEFR_LEVELS,
  calculateStreak,
  getLocalDateString,
  shiftLocalDate,
} from "../lib/vocabSrs.js";
import { withAuth } from "../middleware/auth.js";
import UserVocabularyProgress from "../models/UserVocabularyProgress.js";
import Vocabulary from "../models/Vocabulary.js";
import VocabularyCategory from "../models/VocabularyCategory.js";
import VocabularyDailyActivity from "../models/VocabularyDailyActivity.js";
import VocabularyQuizAttempt from "../models/VocabularyQuizAttempt.js";
import VocabularySpeakingSession from "../models/VocabularySpeakingSession.js";
import { isActiveAiConfigured } from "../modules/ai/aiConfig.service.js";
import {
  assertObjectId,
  buildDashboardData,
  evaluateSentenceWithAi,
  evaluateSpeakingPractice,
  expandCategoryIds,
  generateQuizSession,
  getOrAssignDailyWords,
  getReviewLists,
  getUserVocabSettings,
  getWordOfTheDay,
  recordWordLearned,
  recordWordReview,
  submitQuizAttempt,
  updateUserVocabSettings,
} from "../modules/vocabulary/vocabulary.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

// GET /api/vocabulary/categories
router.get(
  "/categories",
  toExpressHandler(
    withAuth(async () => {
      const [cats, wordCounts] = await Promise.all([
        VocabularyCategory.find({ isActive: true })
          .sort({ sortOrder: 1, name: 1 })
          .lean(),
        Vocabulary.aggregate([
          { $match: { isPublished: true } },
          { $group: { _id: "$categoryId", count: { $sum: 1 } } },
        ]),
      ]);

      const countMap = new Map(wordCounts.map((c) => [String(c._id), c.count]));
      const subByParent = new Map();
      const parents = [];

      for (const c of cats) {
        const item = {
          id: String(c._id),
          name: c.name,
          slug: c.slug,
          description: c.description || "",
          icon: c.icon || "menu_book",
          image: c.image || null,
          parentId: c.parentId ? String(c.parentId) : null,
          sortOrder: c.sortOrder || 0,
          wordCount: countMap.get(String(c._id)) || 0,
          subcategories: [],
        };
        if (item.parentId) {
          const list = subByParent.get(item.parentId) || [];
          list.push(item);
          subByParent.set(item.parentId, list);
        } else {
          parents.push(item);
        }
      }

      for (const p of parents) {
        const subs = subByParent.get(p.id) || [];
        p.subcategories = subs;
        p.totalWordCount = p.wordCount + subs.reduce((acc, s) => acc + s.wordCount, 0);
      }

      return ok({ categories: parents });
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/daily
router.get(
  "/daily",
  toExpressHandler(
    withAuth(async (_request, { decoded, user }) => {
      const settings = await getUserVocabSettings(user);
      const data = await getOrAssignDailyWords({
        userId: decoded.uid,
        settings,
        now: new Date(),
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/dashboard
router.get(
  "/dashboard",
  toExpressHandler(
    withAuth(async (_request, { decoded, user }) => {
      const settings = await getUserVocabSettings(user);
      const data = await buildDashboardData({
        userId: decoded.uid,
        userDoc: user,
        settings,
        now: new Date(),
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/favorites
router.get(
  "/favorites",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
      const { searchParams } = new URL(request.url);
      const page = Math.max(1, Number(searchParams.get("page")) || 1);
      const limit = Math.max(1, Math.min(50, Number(searchParams.get("limit")) || 30));
      const skip = (page - 1) * limit;

      const filter = { userId: decoded.uid, isFavorite: true };
      const [rows, total] = await Promise.all([
        UserVocabularyProgress.find(filter)
          .sort({ updatedAt: -1 })
          .skip(skip)
          .limit(limit)
          .populate({
            path: "vocabularyId",
            match: { isPublished: true },
            populate: { path: "categoryId", select: "name" },
          })
          .lean(),
        UserVocabularyProgress.countDocuments(filter),
      ]);

      const items = rows
        .filter((r) => Boolean(r.vocabularyId))
        .map((r) => {
          const w = r.vocabularyId;
          return {
            id: String(w._id),
            word: w.word,
            meaning: w.meaning,
            pronunciation: w.pronunciation || "",
            partOfSpeech: w.partOfSpeech || "noun",
            level: w.level || "A1",
            categoryName: w.categoryId?.name || "",
            examples: (w.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
            synonyms: w.synonyms || [],
            antonyms: w.antonyms || [],
            status: r.status || "new",
            isFavorite: true,
          };
        });

      return ok({ items, page, limit, total });
    }, { limit: 60 })
  )
);

// POST /api/vocabulary/favorites
router.post(
  "/favorites",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
      const body = await readJson(request);
      const vocabId = assertObjectId(body?.vocabularyId, "vocabularyId");

      const word = await Vocabulary.findOne({ _id: vocabId, isPublished: true })
        .select("_id")
        .lean();
      if (!word) {
        throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");
      }

      const existing = await UserVocabularyProgress.findOne({
        userId: decoded.uid,
        vocabularyId: vocabId,
      })
        .select("isFavorite")
        .lean();

      const nextFav =
        typeof body?.isFavorite === "boolean" ? body.isFavorite : !Boolean(existing?.isFavorite);

      const updated = await UserVocabularyProgress.findOneAndUpdate(
        { userId: decoded.uid, vocabularyId: vocabId },
        {
          $setOnInsert: { userId: decoded.uid, vocabularyId: vocabId },
          $set: { isFavorite: nextFav },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();

      return ok({ vocabularyId: String(vocabId), isFavorite: Boolean(updated.isFavorite) });
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/history
router.get(
  "/history",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
      const { searchParams } = new URL(request.url);
      const page = Math.max(1, Number(searchParams.get("page")) || 1);
      const limit = Math.max(1, Math.min(30, Number(searchParams.get("limit")) || 20));
      const skip = (page - 1) * limit;

      const [quizzes, speaking, daily] = await Promise.all([
        VocabularyQuizAttempt.find({ userId: decoded.uid })
          .sort({ completedAt: -1 })
          .skip(skip)
          .limit(limit)
          .lean(),
        VocabularySpeakingSession.find({ userId: decoded.uid })
          .sort({ createdAt: -1 })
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
        speakingSessions: speaking.map((s) => ({
          id: String(s._id),
          transcript: s.transcript,
          duration: s.duration,
          grammarScore: s.grammarScore,
          vocabularyScore: s.vocabularyScore,
          fluencyScore: s.fluencyScore,
          feedback: s.feedback,
          createdAt: s.createdAt,
        })),
        dailyActivities: daily.map((d) => ({
          date: d.date,
          dailyGoal: d.dailyGoal,
          newWords: d.newWords,
          reviewedWords: d.reviewedWords,
          quizCount: d.quizCount,
          isGoalCompleted: Boolean(d.isGoalCompleted),
        })),
      });
    }, { limit: 60 })
  )
);

// POST /api/vocabulary/learn
router.post(
  "/learn",
  toExpressHandler(
    withAuth(async (request, { decoded, user }) => {
      const body = await readJson(request);
      const settings = await getUserVocabSettings(user);
      const result = await recordWordLearned({
        userId: decoded.uid,
        vocabularyId: body?.vocabularyId,
        knowsWord: body?.knowsWord !== false,
        settings,
        now: new Date(),
      });
      return ok(result);
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/progress
router.get(
  "/progress",
  toExpressHandler(
    withAuth(async (_request, { decoded, user }) => {
      const settings = await getUserVocabSettings(user);
      const now = new Date();
      const todayStr = getLocalDateString(now, settings.timezone);
      const weekStartStr = shiftLocalDate(todayStr, -6);
      const sixtyDaysAgoStr = shiftLocalDate(todayStr, -60);

      const [
        dailyRows,
        statusAgg,
        quizAgg,
        speakingCount,
        recentSpeaking,
      ] = await Promise.all([
        VocabularyDailyActivity.find({
          userId: decoded.uid,
          date: { $gte: sixtyDaysAgoStr, $lte: todayStr },
        })
          .sort({ date: 1 })
          .lean(),
        UserVocabularyProgress.aggregate([
          { $match: { userId: decoded.uid } },
          { $group: { _id: "$status", count: { $sum: 1 } } },
        ]),
        VocabularyQuizAttempt.aggregate([
          { $match: { userId: decoded.uid } },
          {
            $group: {
              _id: null,
              totalQuizzes: { $sum: 1 },
              avgScore: { $avg: "$score" },
              totalCorrect: { $sum: "$correctAnswers" },
              totalQuestions: { $sum: "$totalQuestions" },
            },
          },
        ]),
        VocabularySpeakingSession.countDocuments({ userId: decoded.uid }),
        VocabularySpeakingSession.aggregate([
          { $match: { userId: decoded.uid } },
          {
            $group: {
              _id: null,
              avgGrammar: { $avg: "$grammarScore" },
              avgVocab: { $avg: "$vocabularyScore" },
              avgFluency: { $avg: "$fluencyScore" },
            },
          },
        ]),
      ]);

      const byDate = new Map(dailyRows.map((d) => [d.date, d]));
      const weeklyActivity = [];
      for (let i = 0; i < 7; i++) {
        const dStr = shiftLocalDate(weekStartStr, i);
        const row = byDate.get(dStr);
        weeklyActivity.push({
          date: dStr,
          newWords: row?.newWords || 0,
          reviewedWords: row?.reviewedWords || 0,
          quizCount: row?.quizCount || 0,
          speakingMinutes: row?.speakingMinutes || 0,
          isGoalCompleted: Boolean(row?.isGoalCompleted),
        });
      }

      const statusCounts = { new: 0, learning: 0, review: 0, mastered: 0 };
      for (const s of statusAgg) {
        if (s._id in statusCounts) statusCounts[s._id] = s.count;
      }

      const qSummary = quizAgg[0] || {};
      const totalQ = qSummary.totalQuestions || 0;
      const quizAccuracy =
        totalQ > 0 ? Math.round(((qSummary.totalCorrect || 0) / totalQ) * 100) : 0;

      const spSummary = recentSpeaking[0] || {};
      const streak = calculateStreak(dailyRows, todayStr);

      return ok({
        timezone: settings.timezone,
        streak,
        weeklyActivity,
        statusBreakdown: statusCounts,
        quizStats: {
          totalQuizzes: qSummary.totalQuizzes || 0,
          averageScore: Math.round(qSummary.avgScore || 0),
          accuracyPercent: quizAccuracy,
        },
        speakingStats: {
          totalSessions: speakingCount,
          avgGrammarScore: Math.round(spSummary.avgGrammar || 0),
          avgVocabularyScore: Math.round(spSummary.avgVocab || 0),
          avgFluencyScore: Math.round(spSummary.avgFluency || 0),
        },
      });
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/quiz
router.get(
  "/quiz",
  toExpressHandler(
    withAuth(async (request, { decoded, user }) => {
      const { searchParams } = new URL(request.url);
      const quizType = (searchParams.get("type") || "mixed").trim();
      const count = Number(searchParams.get("count")) || 5;
      const level = (searchParams.get("level") || "ALL").trim();
      const categoryId = (searchParams.get("categoryId") || "").trim();
      const settings = await getUserVocabSettings(user);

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
    }, { limit: 30 })
  )
);

// POST /api/vocabulary/quiz
router.post(
  "/quiz",
  toExpressHandler(
    withAuth(async (request, { decoded, user }) => {
      const body = await readJson(request);
      const settings = await getUserVocabSettings(user);
      const result = await submitQuizAttempt({
        userId: decoded.uid,
        body,
        settings,
        now: new Date(),
      });
      return ok(result, 201);
    }, { limit: 20 })
  )
);

// POST /api/vocabulary/review
router.post(
  "/review",
  toExpressHandler(
    withAuth(async (request, { decoded, user }) => {
      const body = await readJson(request);
      const settings = await getUserVocabSettings(user);
      const result = await recordWordReview({
        userId: decoded.uid,
        vocabularyId: body?.vocabularyId,
        quality: body?.quality,
        settings,
        now: new Date(),
      });
      return ok(result);
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/review/due
router.get(
  "/review/due",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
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
    }, { limit: 60 })
  )
);

// POST /api/vocabulary/sentence-check
router.post(
  "/sentence-check",
  toExpressHandler(
    withAuth(async (request, { user }) => {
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

      const isPremium =
        user?.subscriptionStatus === "active" || user?.subscriptionStatus === "trial";
      const evaluation = await evaluateSentenceWithAi({
        wordObj,
        sentence,
        userId: user?.firebaseUid || "system",
        isPremium,
      });
      return ok(evaluation);
    }, { limit: 20 })
  )
);

// GET /api/vocabulary/settings
router.get(
  "/settings",
  toExpressHandler(
    withAuth(async (_request, { user }) => {
      const settings = await getUserVocabSettings(user);
      return ok({ settings });
    }, { limit: 60 })
  )
);

// PUT /api/vocabulary/settings
router.put(
  "/settings",
  toExpressHandler(
    withAuth(async (request, { user }) => {
      const body = await readJson(request);
      const settings = await updateUserVocabSettings(user, body);
      return ok({ settings });
    }, { limit: 30 })
  )
);

// GET /api/vocabulary/speaking
router.get(
  "/speaking",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
      const { searchParams } = new URL(request.url);
      const limit = Math.max(1, Math.min(30, Number(searchParams.get("limit")) || 15));
      const [sessions, aiConfigured] = await Promise.all([
        VocabularySpeakingSession.find({ userId: decoded.uid })
          .sort({ createdAt: -1 })
          .limit(limit)
          .lean(),
        isActiveAiConfigured(),
      ]);

      return ok({
        aiConfigured,
        sessions: sessions.map((s) => ({
          id: String(s._id),
          transcript: s.transcript,
          duration: s.duration || 0,
          grammarScore: s.grammarScore || 0,
          vocabularyScore: s.vocabularyScore || 0,
          fluencyScore: s.fluencyScore || 0,
          feedback: s.feedback || "",
          createdAt: s.createdAt,
        })),
      });
    }, { limit: 40 })
  )
);

// POST /api/vocabulary/speaking
router.post(
  "/speaking",
  toExpressHandler(
    withAuth(async (request, { decoded, user }) => {
      const body = await readJson(request);
      const settings = await getUserVocabSettings(user);
      const session = await evaluateSpeakingPractice({
        userId: decoded.uid,
        transcript: body?.transcript,
        duration: body?.duration,
        vocabularyIds: Array.isArray(body?.vocabularyIds) ? body.vocabularyIds : [],
        settings,
        now: new Date(),
      });
      return ok({ session }, 201);
    }, { limit: 15 })
  )
);

// GET /api/vocabulary/word-of-the-day
router.get(
  "/word-of-the-day",
  toExpressHandler(
    withAuth(
      async (_request, { decoded, user }) => {
        const settings = await getUserVocabSettings(user);
        const data = await getWordOfTheDay({
          userId: decoded.uid,
          settings,
        });
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

// GET /api/vocabulary/words
router.get(
  "/words",
  toExpressHandler(
    withAuth(async (request, { decoded }) => {
      const { searchParams } = new URL(request.url);
      const page = Math.max(1, Number(searchParams.get("page")) || 1);
      const limit = Math.max(1, Math.min(50, Number(searchParams.get("limit")) || 20));
      const level = (searchParams.get("level") || "").trim().toUpperCase();
      const categoryId = (searchParams.get("categoryId") || "").trim();
      const search = (searchParams.get("search") || "").trim();

      const query = { isPublished: true };
      if (level && level !== "ALL" && CEFR_LEVELS.includes(level)) {
        query.level = level;
      }
      if (categoryId && mongoose.Types.ObjectId.isValid(categoryId)) {
        const expanded = await expandCategoryIds([categoryId]);
        query.categoryId = { $in: expanded };
      }
      if (search) {
        const escaped = search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const rx = new RegExp(escaped, "i");
        query.$or = [{ word: rx }, { meaning: rx }, { tags: rx }];
      }

      const skip = (page - 1) * limit;
      const [words, total] = await Promise.all([
        Vocabulary.find(query)
          .sort({ sortOrder: 1, word: 1 })
          .skip(skip)
          .limit(limit)
          .populate("categoryId", "name")
          .lean(),
        Vocabulary.countDocuments(query),
      ]);

      const wordIds = words.map((w) => w._id);
      const progressRows = wordIds.length
        ? await UserVocabularyProgress.find({
            userId: decoded.uid,
            vocabularyId: { $in: wordIds },
          }).lean()
        : [];
      const progMap = new Map(progressRows.map((p) => [String(p.vocabularyId), p]));

      const items = words.map((w) => {
        const p = progMap.get(String(w._id));
        return {
          id: String(w._id),
          word: w.word,
          slug: w.slug,
          meaning: w.meaning,
          pronunciation: w.pronunciation || "",
          imageUrl: w.imageUrl || null,
          partOfSpeech: w.partOfSpeech || "noun",
          level: w.level || "A1",
          categoryId: w.categoryId ? String(w.categoryId._id || w.categoryId) : "",
          categoryName: w.categoryId?.name || "",
          examples: (w.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
          synonyms: w.synonyms || [],
          antonyms: w.antonyms || [],
          tags: w.tags || [],
          difficulty: w.difficulty || 1,
          progress: p
            ? {
                status: p.status,
                isFavorite: Boolean(p.isFavorite),
                correctCount: p.correctCount || 0,
                wrongCount: p.wrongCount || 0,
                reviewCount: p.reviewCount || 0,
                intervalDays: p.intervalDays || 0,
                repetition: p.repetition || 0,
                nextReviewAt: p.nextReviewAt || null,
                learnedAt: p.learnedAt || null,
              }
            : null,
        };
      });

      return ok({
        items,
        page,
        limit,
        total,
        totalPages: Math.max(1, Math.ceil(total / limit)),
      });
    }, { limit: 60 })
  )
);

// GET /api/vocabulary/words/:id
router.get(
  "/words/:id",
  toExpressHandler(
    withAuth(async (_request, { decoded, params }) => {
      const { id } = await params;
      const vocabId = assertObjectId(id, "wordId");

      const [word, progress] = await Promise.all([
        Vocabulary.findOne({ _id: vocabId, isPublished: true })
          .populate("categoryId", "name")
          .lean(),
        UserVocabularyProgress.findOne({ userId: decoded.uid, vocabularyId: vocabId }).lean(),
      ]);

      if (!word) throw new AppError(404, "WORD_NOT_FOUND", "Vocabulary word not found.");

      return ok({
        word: {
          id: String(word._id),
          word: word.word,
          slug: word.slug,
          meaning: word.meaning,
          pronunciation: word.pronunciation || "",
          imageUrl: word.imageUrl || null,
          partOfSpeech: word.partOfSpeech || "noun",
          level: word.level || "A1",
          categoryId: word.categoryId ? String(word.categoryId._id || word.categoryId) : "",
          categoryName: word.categoryId?.name || "",
          examples: (word.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
          synonyms: word.synonyms || [],
          antonyms: word.antonyms || [],
          tags: word.tags || [],
          difficulty: word.difficulty || 1,
          progress: progress
            ? {
                status: progress.status,
                isFavorite: Boolean(progress.isFavorite),
                correctCount: progress.correctCount || 0,
                wrongCount: progress.wrongCount || 0,
                reviewCount: progress.reviewCount || 0,
                intervalDays: progress.intervalDays || 0,
                easeFactor: progress.easeFactor || 2.5,
                repetition: progress.repetition || 0,
                lastQuality: progress.lastQuality ?? null,
                lastReviewedAt: progress.lastReviewedAt || null,
                nextReviewAt: progress.nextReviewAt || null,
                learnedAt: progress.learnedAt || null,
              }
            : null,
        },
      });
    }, { limit: 60 })
  )
);

export default router;
