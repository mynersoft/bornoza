import mongoose from "mongoose";
import { AppError } from "../errors.js";
import { ok } from "../response.js";
import {
  CEFR_LEVELS,
  calculateStreak,
  getLocalDateString,
  normalizeVerbForms,
  shiftLocalDate,
} from "../vocabSrs.js";
import { withAuth } from "../../middleware/auth.js";
import UserVocabularyProgress from "../../models/UserVocabularyProgress.js";
import Vocabulary from "../../models/Vocabulary.js";
import VocabularyCategory from "../../models/VocabularyCategory.js";
import VocabularyDailyActivity from "../../models/VocabularyDailyActivity.js";
import VocabularyQuizAttempt from "../../models/VocabularyQuizAttempt.js";
import VocabularySpeakingSession from "../../models/VocabularySpeakingSession.js";
import { isActiveAiConfigured } from "../../modules/ai/aiConfig.service.js";
import {
  assertObjectId,
  buildDashboardData,
  evaluateSentenceWithAi,
  evaluateSentenceWithRulesAndTools,
  evaluateSpeakingPractice,
  expandCategoryIds,
  generateQuizSession,
  getOrAssignDailyWords,
  getReviewLists,
  getTemporaryLevelVocabularyDeck,
  getUserVocabSettings,
  getWordOfTheDay,
  recordWordLearned,
  recordWordReview,
  removeWordBookmark,
  setWordBookmark,
  submitQuizAttempt,
  updateUserVocabSettings,
} from "../../modules/vocabulary/vocabulary.service.js";
import { readJson } from "../../validators/auth.validator.js";

export const getVocabCategories = withAuth(async () => {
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
}, { limit: 60 });

export const getVocabDaily = withAuth(async (request, { decoded, user }) => {
  const settings = await getUserVocabSettings(user);
  const { searchParams } = new URL(request.url);
  const rawLevel = (searchParams.get("level") || "").trim().toUpperCase();
  const rawCategoryId = (searchParams.get("categoryId") || "").trim();
  const isValidOverride =
    rawLevel && (rawLevel === "ALL" || CEFR_LEVELS.includes(rawLevel));

  if ((isValidOverride && rawLevel !== settings.preferredLevel) || rawCategoryId) {
    const data = await getTemporaryLevelVocabularyDeck({
      userId: decoded.uid,
      settings,
      level: isValidOverride ? rawLevel : settings.preferredLevel,
      categoryId: rawCategoryId,
      now: new Date(),
    });
    return ok(data);
  }

  const data = await getOrAssignDailyWords({
    userId: decoded.uid,
    settings,
    now: new Date(),
  });
  return ok(data);
}, { limit: 60 });

export const getVocabDashboard = withAuth(async (_request, { decoded, user }) => {
  const settings = await getUserVocabSettings(user);
  const data = await buildDashboardData({
    userId: decoded.uid,
    userDoc: user,
    settings,
    now: new Date(),
  });
  return ok(data);
}, { limit: 60 });

export const getVocabFavorites = withAuth(async (request, { decoded }) => {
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
        verbForms: normalizeVerbForms(w),
        level: w.level || "A1",
        categoryName: w.categoryId?.name || "",
        examples: (w.examples || []).map((e) => ({ en: e.en, bn: e.bn })),
        synonyms: w.synonyms || [],
        antonyms: w.antonyms || [],
        status: r.status || "new",
        isFavorite: true,
        progress: {
          status: r.status || "new",
          isFavorite: true,
          correctCount: r.correctCount || 0,
          wrongCount: r.wrongCount || 0,
          reviewCount: r.reviewCount || 0,
        },
      };
    });

  return ok({ items, page, limit, total });
}, { limit: 60 });

export const postVocabFavorites = withAuth(async (request, { decoded }) => {
  const body = await readJson(request);
  const result = await setWordBookmark({
    userId: decoded.uid,
    vocabularyId: body?.vocabularyId,
    isFavorite: typeof body?.isFavorite === "boolean" ? body.isFavorite : undefined,
  });
  return ok(result);
}, { limit: 60 });

export const deleteVocabFavorites = withAuth(async (request, { decoded }) => {
  const { searchParams } = new URL(request.url);
  let vocabId = searchParams.get("vocabularyId") || "";
  if (!vocabId) {
    const body = await request.json().catch(() => null);
    vocabId = body?.vocabularyId || "";
  }
  const result = await removeWordBookmark({
    userId: decoded.uid,
    vocabularyId: vocabId,
  });
  return ok(result);
}, { limit: 60 });

export const getVocabHistory = withAuth(async (request, { decoded }) => {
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
}, { limit: 60 });

export const postVocabLearn = withAuth(async (request, { decoded, user }) => {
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
}, { limit: 60 });

export const getVocabProgress = withAuth(async (_request, { decoded, user }) => {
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
}, { limit: 60 });

export const getVocabQuiz = withAuth(async (request, { decoded, user }) => {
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
}, { limit: 30 });

export const postVocabQuiz = withAuth(async (request, { decoded, user }) => {
  const body = await readJson(request);
  const settings = await getUserVocabSettings(user);
  const result = await submitQuizAttempt({
    userId: decoded.uid,
    body,
    settings,
    now: new Date(),
  });
  return ok(result, 201);
}, { limit: 20 });

export const postVocabReview = withAuth(async (request, { decoded, user }) => {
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
}, { limit: 60 });

export const getVocabReviewDue = withAuth(async (request, { decoded }) => {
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
}, { limit: 60 });

export const postVocabSentenceCheck = withAuth(async (request, { decoded, user }) => {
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
    userId: decoded.uid,
    isPremium,
    wordObj,
    sentence,
  });
  return ok(evaluation);
}, { limit: 60 });

export const getVocabSettings = withAuth(async (_request, { user }) => {
  const settings = await getUserVocabSettings(user);
  return ok({ settings });
}, { limit: 60 });

export const putVocabSettings = withAuth(async (request, { user }) => {
  const body = await readJson(request);
  const settings = await updateUserVocabSettings(user, body);
  return ok({ settings });
}, { limit: 30 });

export const getVocabSpeaking = withAuth(async (request, { decoded }) => {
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
}, { limit: 40 });

export const postVocabSpeaking = withAuth(async (request, { decoded, user }) => {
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
}, { limit: 15 });

export const getVocabWordOfTheDay = withAuth(
  async (_request, { decoded, user }) => {
    const settings = await getUserVocabSettings(user);
    const data = await getWordOfTheDay({
      userId: decoded.uid,
      settings,
    });
    return ok(data);
  },
  { limit: 60 }
);

export const getVocabWords = withAuth(async (request, { decoded }) => {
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
    query.$or = [
      { word: rx },
      { meaning: rx },
      { tags: rx },
      { synonyms: rx },
      { "verbForms.v1": rx },
      { "verbForms.v2": rx },
      { "verbForms.v3": rx },
    ];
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
      verbForms: normalizeVerbForms(w),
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

  if (search) {
    const searchLower = search.toLowerCase();
    const scoreWord = (item) => {
      const wLower = String(item.word || "").toLowerCase();
      if (wLower === searchLower) return 0;
      if (wLower.startsWith(searchLower)) return 1;
      if (wLower.includes(searchLower)) return 2;
      if (String(item.meaning || "").toLowerCase().includes(searchLower)) return 3;
      return 4;
    };
    items.sort((a, b) => scoreWord(a) - scoreWord(b));
    return ok({
      items,
      page,
      limit,
      total,
      totalPages: Math.max(1, Math.ceil(total / limit)),
    });
  }

  const unknownItems = [];
  const knownItems = [];
  for (const item of items) {
    const st = String(item?.progress?.status || "").toLowerCase();
    if (st === "mastered" || Boolean(item?.progress?.learnedAt)) knownItems.push(item);
    else unknownItems.push(item);
  }

  return ok({
    items: [...unknownItems, ...knownItems],
    page,
    limit,
    total,
    totalPages: Math.max(1, Math.ceil(total / limit)),
  });
}, { limit: 60 });

export const getVocabWordById = withAuth(async (_request, { decoded, params }) => {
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
      verbForms: normalizeVerbForms(word),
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
}, { limit: 60 });
