import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import {
  CEFR_CHOICES,
  PLACEMENT_QUESTIONS,
  computeMistakeNextReview,
  deriveLearningLevelFromCefrs,
  evaluatePlacementAnswers,
  mapCefrToLearningLevel,
  normalizeCefrChoice,
} from "../../lib/fourStrandsUtils.js";
import {
  DEFAULT_TIMEZONE,
  getLocalDateString,
  normalizeDailyGoal,
  normalizeTimezone,
} from "../../lib/vocabSrs.js";
import Pattern from "../../models/Pattern.js";
import ReadingPassage from "../../models/ReadingPassage.js";
import SpeakingMistake from "../../models/SpeakingMistake.js";
import User from "../../models/User.js";
import UserPatternProgress from "../../models/UserPatternProgress.js";
import UserReadingProgress from "../../models/UserReadingProgress.js";
import UserSettings from "../../models/UserSettings.js";
import UserVocabularyProgress from "../../models/UserVocabularyProgress.js";
import Vocabulary from "../../models/Vocabulary.js";
import VocabularyDailyActivity from "../../models/VocabularyDailyActivity.js";

function learningLevelToFallbackCefr(learningLevel) {
  const raw = String(learningLevel || "").trim().toLowerCase();
  if (raw === "advanced") return "B2";
  if (raw === "intermediate") return "B1";
  return "A1";
}

function resolveUserCefrLevels(settings, userDoc) {
  const fallback = settings?.placement?.cefrLevel || learningLevelToFallbackCefr(userDoc?.learningLevel);
  return {
    vocabularyLevel: normalizeCefrChoice(settings?.vocabulary?.preferredLevel, fallback),
    patternsLevel: normalizeCefrChoice(settings?.patterns?.preferredLevel, fallback),
    readingLevel: normalizeCefrChoice(settings?.reading?.preferredLevel, fallback),
  };
}

export async function getStudentCefrPreferences({ userDoc }) {
  const settings = await UserSettings.findOne({ user: userDoc._id })
    .select("placement vocabulary.preferredLevel patterns.preferredLevel reading.preferredLevel")
    .lean();

  const { vocabularyLevel, patternsLevel, readingLevel } = resolveUserCefrLevels(settings, userDoc);
  const derivedLearningLevel = deriveLearningLevelFromCefrs([
    vocabularyLevel,
    patternsLevel,
    readingLevel,
  ]);

  return {
    vocabularyLevel,
    patternsLevel,
    readingLevel,
    learningLevel: userDoc?.learningLevel || derivedLearningLevel,
    placement: {
      completed: Boolean(settings?.placement?.completedAt),
      cefrLevel: settings?.placement?.cefrLevel || null,
      scorePercent: settings?.placement?.scorePercent ?? null,
    },
  };
}

export async function updateStudentCefrPreferences({ userDoc, body = {} }) {
  const current = await getStudentCefrPreferences({ userDoc });

  const parseField = (rawVal, prevVal, label) => {
    if (rawVal === undefined) return prevVal;
    const upper = String(rawVal || "").trim().toUpperCase();
    if (!CEFR_CHOICES.includes(upper)) {
      throw new AppError(400, "INVALID_CEFR_LEVEL", `${label} must be ALL or A1..C2.`);
    }
    return upper;
  };

  const vocabularyLevel = parseField(body.vocabularyLevel, current.vocabularyLevel, "vocabularyLevel");
  const patternsLevel = parseField(body.patternsLevel, current.patternsLevel, "patternsLevel");
  const readingLevel = parseField(body.readingLevel, current.readingLevel, "readingLevel");
  const learningLevel = deriveLearningLevelFromCefrs([
    vocabularyLevel,
    patternsLevel,
    readingLevel,
  ]);

  await Promise.all([
    UserSettings.findOneAndUpdate(
      { user: userDoc._id },
      {
        $set: {
          "vocabulary.preferredLevel": vocabularyLevel,
          "patterns.preferredLevel": patternsLevel,
          "reading.preferredLevel": readingLevel,
        },
        $setOnInsert: { user: userDoc._id },
      },
      { upsert: true, new: true }
    ),
    User.updateOne({ _id: userDoc._id }, { $set: { learningLevel } }),
  ]);

  return {
    vocabularyLevel,
    patternsLevel,
    readingLevel,
    learningLevel,
    placement: current.placement,
  };
}

export async function getPlacementState({ userDoc }) {
  const settings = await UserSettings.findOne({ user: userDoc._id })
    .select("placement vocabulary.preferredLevel patterns.preferredLevel reading.preferredLevel")
    .lean();

  const { vocabularyLevel } = resolveUserCefrLevels(settings, userDoc);
  const currentCefr = settings?.placement?.cefrLevel || vocabularyLevel;

  return {
    completed: Boolean(settings?.placement?.completedAt),
    cefrLevel: currentCefr,
    learningLevel: mapCefrToLearningLevel(currentCefr),
    scorePercent: settings?.placement?.scorePercent ?? null,
    completedAt: settings?.placement?.completedAt || null,
    questions: PLACEMENT_QUESTIONS.map((q) => ({
      id: q.id,
      level: q.level,
      skill: q.skill,
      prompt: q.prompt,
      options: q.options,
    })),
  };
}

export async function submitPlacementDiagnostic({ userDoc, answers, now = new Date() }) {
  const result = evaluatePlacementAnswers(answers);

  await Promise.all([
    User.updateOne(
      { _id: userDoc._id },
      { $set: { learningLevel: result.learningLevel } }
    ),
    UserSettings.findOneAndUpdate(
      { user: userDoc._id },
      {
        $set: {
          "placement.cefrLevel": result.cefrLevel,
          "placement.scorePercent": result.scorePercent,
          "placement.completedAt": now,
          "vocabulary.preferredLevel": result.cefrLevel,
          "patterns.preferredLevel": result.cefrLevel,
          "reading.preferredLevel": result.cefrLevel,
        },
        $setOnInsert: { user: userDoc._id },
      },
      { upsert: true, new: true }
    ),
  ]);

  return {
    ...result,
    completed: true,
    completedAt: now.toISOString(),
  };
}

export async function recordSpeakingMistake({
  userId,
  original,
  corrected,
  explanationBn = "",
  topic = "Daily Life",
  source = "ai_speaking",
  now = new Date(),
}) {
  const cleanUserId = String(userId || "").trim();
  const cleanOrig = String(original || "").trim().slice(0, 500);
  const cleanCorr = String(corrected || "").trim().slice(0, 500);
  if (!cleanUserId || !cleanOrig || !cleanCorr) return null;
  if (cleanOrig.toLowerCase() === cleanCorr.toLowerCase()) return null;

  const nextReviewAt = new Date(now.getTime() + 86_400_000);
  try {
    return await SpeakingMistake.findOneAndUpdate(
      { userId: cleanUserId, corrected: cleanCorr },
      {
        $set: {
          original: cleanOrig,
          explanationBn: String(explanationBn || "").trim().slice(0, 600),
          topic: String(topic || "Daily Life").trim().slice(0, 100),
          source,
          nextReviewAt,
          resolvedAt: null,
          reviewCount: 0,
        },
        $inc: { mistakeCount: 1 },
        $setOnInsert: { userId: cleanUserId, corrected: cleanCorr },
      },
      { upsert: true, new: true }
    ).lean();
  } catch {
    return null;
  }
}

export async function listDueSpeakingMistakes({ userId, limit = 15, now = new Date() }) {
  const cleanUserId = String(userId || "").trim();
  if (!cleanUserId) return { items: [], dueCount: 0, totalActive: 0 };

  const baseFilter = { userId: cleanUserId, resolvedAt: null };
  const [dueDocs, dueCount, totalActive] = await Promise.all([
    SpeakingMistake.find(baseFilter)
      .sort({ nextReviewAt: 1, mistakeCount: -1 })
      .limit(Math.max(1, Math.min(30, Number(limit) || 15)))
      .lean(),
    SpeakingMistake.countDocuments({ ...baseFilter, nextReviewAt: { $lte: now } }),
    SpeakingMistake.countDocuments(baseFilter),
  ]);

  return {
    dueCount,
    totalActive,
    items: dueDocs.map((m) => ({
      id: String(m._id),
      original: m.original,
      corrected: m.corrected,
      explanationBn: m.explanationBn || "",
      topic: m.topic || "Daily Life",
      mistakeCount: Number(m.mistakeCount || 1),
      reviewCount: Number(m.reviewCount || 0),
      isDue: new Date(m.nextReviewAt) <= now,
      nextReviewAt: m.nextReviewAt,
    })),
  };
}

export async function reviewSpeakingMistake({ userId, mistakeId, wasCorrect, now = new Date() }) {
  if (!mongoose.Types.ObjectId.isValid(String(mistakeId || ""))) {
    throw new AppError(400, "INVALID_MISTAKE_ID", "Invalid speaking mistake ID.");
  }
  const existing = await SpeakingMistake.findOne({ _id: mistakeId, userId }).lean();
  if (!existing) {
    throw new AppError(404, "MISTAKE_NOT_FOUND", "Speaking mistake not found.");
  }
  const sched = computeMistakeNextReview(Boolean(wasCorrect), existing.reviewCount || 0, now);
  const updated = await SpeakingMistake.findByIdAndUpdate(
    mistakeId,
    {
      $set: {
        reviewCount: sched.reviewCount,
        nextReviewAt: sched.nextReviewAt,
        lastReviewedAt: now,
        resolvedAt: sched.resolvedAt,
      },
    },
    { new: true }
  ).lean();

  return {
    id: String(updated._id),
    reviewCount: updated.reviewCount,
    intervalDays: sched.intervalDays,
    resolved: Boolean(updated.resolvedAt),
    nextReviewAt: updated.nextReviewAt,
  };
}

export async function buildDailyFourStrandsPlan({ userDoc, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const settings = await UserSettings.findOne({ user: userDoc._id }).lean();
  const timezone = normalizeTimezone(settings?.vocabulary?.timezone || DEFAULT_TIMEZONE);
  const dailyGoal = normalizeDailyGoal(settings?.vocabulary?.dailyGoal ?? 5);
  const todayStr = getLocalDateString(now, timezone);

  const {
    vocabularyLevel: vocabCefr,
    patternsLevel: patternsCefr,
    readingLevel: readingCefr,
  } = resolveUserCefrLevels(settings, userDoc);

  const diagnosedCefr =
    settings?.placement?.cefrLevel ||
    (vocabCefr !== "ALL" ? vocabCefr : learningLevelToFallbackCefr(userDoc.learningLevel));

  const [
    dueProgressDocs,
    learnedVocabIds,
    readingProgressDocs,
    patternProgressDocs,
    dueMistakesRes,
    todayActivity,
  ] = await Promise.all([
    UserVocabularyProgress.find({
      userId,
      status: { $ne: "mastered" },
      nextReviewAt: { $lte: now },
    })
      .sort({ nextReviewAt: 1 })
      .limit(20)
      .populate({
        path: "vocabularyId",
        select: "_id word meaning pronunciation partOfSpeech level examples",
      })
      .lean(),
    UserVocabularyProgress.distinct("vocabularyId", { userId, learnedAt: { $ne: null } }),
    UserReadingProgress.find({ userId }).select("passageId status").lean(),
    UserPatternProgress.find({ userId, isCompleted: true }).select("patternId").lean(),
    listDueSpeakingMistakes({ userId, limit: 5, now }),
    VocabularyDailyActivity.findOne({ userId, date: todayStr }).lean(),
  ]);

  // STRAND 1: Vocabulary Active Recall (strictly matches Profile Vocabulary CEFR first; widens only if empty)
  const recallWords = [];
  const seenWordIds = new Set();
  const matchingDueDocs =
    vocabCefr === "ALL"
      ? dueProgressDocs
      : dueProgressDocs.filter((dp) => dp?.vocabularyId?.level === vocabCefr);

  for (const dp of matchingDueDocs.slice(0, 5)) {
    const v = dp.vocabularyId;
    if (!v || !v.word) continue;
    seenWordIds.add(String(v._id));
    recallWords.push({
      id: String(v._id),
      word: v.word,
      meaning: v.meaning,
      pronunciation: v.pronunciation || "",
      partOfSpeech: v.partOfSpeech || "word",
      level: v.level || vocabCefr,
      exampleEn: v.examples?.[0]?.en || "",
      exampleBn: v.examples?.[0]?.bn || "",
      isDueReview: true,
    });
  }

  if (recallWords.length < 5) {
    const needed = 5 - recallWords.length;
    const strictVocabFilter = {
      isPublished: true,
      ...(vocabCefr !== "ALL" ? { level: vocabCefr } : {}),
      _id: { $nin: [...learnedVocabIds, ...Array.from(seenWordIds)] },
    };
    const newVocab = await Vocabulary.find(strictVocabFilter)
      .sort({ sortOrder: 1, createdAt: 1 })
      .limit(needed)
      .select("_id word meaning pronunciation partOfSpeech level examples")
      .lean();

    for (const v of newVocab) {
      seenWordIds.add(String(v._id));
      recallWords.push({
        id: String(v._id),
        word: v.word,
        meaning: v.meaning,
        pronunciation: v.pronunciation || "",
        partOfSpeech: v.partOfSpeech || "word",
        level: v.level || vocabCefr,
        exampleEn: v.examples?.[0]?.en || "",
        exampleBn: v.examples?.[0]?.bn || "",
        isDueReview: false,
      });
    }
  }

  // Fallback within exact level (even if previously learned) before ever widening level
  if (recallWords.length < 5 && vocabCefr !== "ALL") {
    const exactLevelFallback = await Vocabulary.find({
      isPublished: true,
      level: vocabCefr,
      _id: { $nin: Array.from(seenWordIds) },
    })
      .sort({ sortOrder: 1 })
      .limit(5 - recallWords.length)
      .select("_id word meaning pronunciation partOfSpeech level examples")
      .lean();
    for (const v of exactLevelFallback) {
      seenWordIds.add(String(v._id));
      recallWords.push({
        id: String(v._id),
        word: v.word,
        meaning: v.meaning,
        pronunciation: v.pronunciation || "",
        partOfSpeech: v.partOfSpeech || "word",
        level: v.level || vocabCefr,
        exampleEn: v.examples?.[0]?.en || "",
        exampleBn: v.examples?.[0]?.bn || "",
        isDueReview: false,
      });
    }
  }

  // Only widen outside exact Vocabulary CEFR if exact level had < 3 published words in DB
  if (recallWords.length < 3) {
    const widenVocab = await Vocabulary.find({
      isPublished: true,
      _id: { $nin: Array.from(seenWordIds) },
    })
      .sort({ sortOrder: 1 })
      .limit(5 - recallWords.length)
      .select("_id word meaning pronunciation partOfSpeech level examples")
      .lean();
    for (const v of widenVocab) {
      seenWordIds.add(String(v._id));
      recallWords.push({
        id: String(v._id),
        word: v.word,
        meaning: v.meaning,
        pronunciation: v.pronunciation || "",
        partOfSpeech: v.partOfSpeech || "word",
        level: v.level || "A1",
        exampleEn: v.examples?.[0]?.en || "",
        exampleBn: v.examples?.[0]?.bn || "",
        isDueReview: false,
      });
    }
  }

  // STRAND 1 Pattern: Strictly match Profile Patterns CEFR first; widen only if empty in DB
  const completedPatternIds = patternProgressDocs.map((p) => p.patternId);
  const patternLevelFilter = patternsCefr !== "ALL" ? { level: patternsCefr } : {};
  let targetPattern = await Pattern.findOne({
    ...patternLevelFilter,
    _id: { $nin: completedPatternIds },
  })
    .sort({ order: 1, createdAt: 1 })
    .lean();

  if (!targetPattern && patternsCefr !== "ALL") {
    targetPattern = await Pattern.findOne(patternLevelFilter).sort({ order: 1 }).lean();
  }
  if (!targetPattern) {
    targetPattern = await Pattern.findOne({ _id: { $nin: completedPatternIds } })
      .sort({ order: 1, createdAt: 1 })
      .lean();
  }
  if (!targetPattern) {
    targetPattern = await Pattern.findOne().sort({ order: 1 }).lean();
  }

  // STRAND 2: Meaning-Focused Input (Strictly matches Profile Reading CEFR first; widens only if empty)
  const completedPassageIds = readingProgressDocs
    .filter((r) => r.status === "completed")
    .map((r) => r.passageId);
  const readingLevelFilter = readingCefr !== "ALL" ? { level: readingCefr } : {};

  let inputPassage = await ReadingPassage.findOne({
    isPublished: true,
    ...readingLevelFilter,
    _id: { $nin: completedPassageIds },
  })
    .sort({ sortOrder: 1, createdAt: 1 })
    .lean();

  if (!inputPassage && readingCefr !== "ALL") {
    inputPassage = await ReadingPassage.findOne({
      isPublished: true,
      ...readingLevelFilter,
    })
      .sort({ sortOrder: 1 })
      .lean();
  }
  if (!inputPassage) {
    inputPassage = await ReadingPassage.findOne({
      isPublished: true,
      _id: { $nin: completedPassageIds },
    })
      .sort({ sortOrder: 1, createdAt: 1 })
      .lean();
  }
  if (!inputPassage) {
    inputPassage = await ReadingPassage.findOne({ isPublished: true }).sort({ sortOrder: 1 }).lean();
  }

  // STRAND 3: Fluency Development (Completed passage at Reading CEFR, else inputPassage)
  let fluencyPassage = null;
  if (completedPassageIds.length > 0) {
    fluencyPassage = await ReadingPassage.findOne({
      isPublished: true,
      ...readingLevelFilter,
      _id: { $in: completedPassageIds },
    })
      .sort({ sortOrder: 1 })
      .lean();
    if (!fluencyPassage && readingCefr === "ALL") {
      fluencyPassage = await ReadingPassage.findOne({
        isPublished: true,
        _id: { $in: completedPassageIds },
      })
        .sort({ sortOrder: 1 })
        .lean();
    }
  }
  if (!fluencyPassage) {
    fluencyPassage = inputPassage;
  }

  const fluencySentences = (fluencyPassage?.sentences || [])
    .slice(0, 4)
    .map((s, i) => ({
      sentenceId: s.sentenceId || `s_${i}`,
      en: s.en,
      bn: s.bn || "",
    }));

  if (fluencySentences.length === 0 && targetPattern?.examples?.length > 0) {
    for (const ex of targetPattern.examples.slice(0, 3)) {
      fluencySentences.push({ sentenceId: String(ex._id || fluencySentences.length), en: ex.en, bn: ex.bn });
    }
  }

  // STRAND 4: Forced Output Speaking Prompt using today's target words & pattern
  const targetWords = recallWords.map((w) => w.word).slice(0, 5);
  const speakingTopic = "Daily Conversation";
  const derivedSpeakingLevel = deriveLearningLevelFromCefrs([
    vocabCefr,
    patternsCefr,
    readingCefr,
  ]);

  const routineSameDay = settings?.dailyRoutine?.lastActiveDate === todayStr;
  const completedStrands = routineSameDay
    ? Array.from(new Set(settings?.dailyRoutine?.completedStrands || []))
    : [];

  return {
    todayDate: todayStr,
    timezone,
    dailyGoalWords: dailyGoal,
    cefrLevels: {
      vocabulary: vocabCefr,
      patterns: patternsCefr,
      reading: readingCefr,
    },
    placement: {
      completed: Boolean(settings?.placement?.completedAt),
      cefrLevel: diagnosedCefr,
      learningLevel: derivedSpeakingLevel,
      scorePercent: settings?.placement?.scorePercent ?? null,
    },
    todayProgress: {
      completedStrands,
      completedCount: completedStrands.length,
      totalStrands: 4,
      percentComplete: Math.round((completedStrands.length / 4) * 100),
      totalRoutinesCompleted: Number(settings?.dailyRoutine?.totalRoutinesCompleted || 0),
      lastWpm: Number(settings?.dailyRoutine?.lastWpm || 0),
      todayActiveSpeakingTurns: Number(todayActivity?.aiSpeakingTurns || 0),
      todayDictationCount: Number(todayActivity?.dictationCount || 0),
    },
    strand1: {
      id: "strand1",
      title: "Language-Focused Learning",
      subtitle: "Bangla → English Active Recall, 1 Pattern & Mistake Fixes",
      estimatedMinutes: 5,
      words: recallWords,
      vocabularyCefr: vocabCefr,
      patternsCefr: patternsCefr,
      pattern: targetPattern
        ? {
            id: String(targetPattern._id),
            title: targetPattern.title,
            meaning: targetPattern.meaning,
            level: targetPattern.level || diagnosedCefr,
            explanation: targetPattern.explanation || "",
            examples: (targetPattern.examples || []).slice(0, 3).map((ex) => ({
              en: ex.en,
              bn: ex.bn,
            })),
          }
        : null,
      dueMistakes: dueMistakesRes.items,
      dueMistakeCount: dueMistakesRes.dueCount,
    },
    strand2: {
      id: "strand2",
      title: "Meaning-Focused Input",
      subtitle: "Audio-First Reading & Dictation Check (95–98% Sweet Spot)",
      estimatedMinutes: 5,
      passage: inputPassage
        ? {
            id: String(inputPassage._id),
            title: inputPassage.title,
            level: inputPassage.level || diagnosedCefr,
            estimatedMinutes: inputPassage.estimatedMinutes || 3,
            sentences: (inputPassage.sentences || []).slice(0, 6).map((s, i) => ({
              sentenceId: s.sentenceId || `p_${i}`,
              en: s.en,
              bn: s.bn || "",
            })),
            dictationTarget:
              inputPassage.sentences?.[0]?.en ||
              inputPassage.englishText?.split(/(?<=[.!?])\s+/)[0] ||
              "",
          }
        : null,
    },
    strand3: {
      id: "strand3",
      title: "Fluency Development",
      subtitle: "Shadowing (0.85x → 1.15x) & 4/3/2 Timed Retelling",
      estimatedMinutes: 5,
      passageTitle: fluencyPassage?.title || "Familiar Fluency Drill",
      sentences: fluencySentences,
      retellPrompt: fluencyPassage?.title
        ? `Retell "${fluencyPassage.title}" or explain its main idea without stopping to translate.`
        : "Speak continuously for 45 seconds about what you did today using simple, clear sentences.",
    },
    strand4: {
      id: "strand4",
      title: "Meaning-Focused Output",
      subtitle: "AI Speaking Challenge using today's target words & pattern",
      estimatedMinutes: 5,
      topic: speakingTopic,
      level: derivedSpeakingLevel,
      targetWords,
      targetPattern: targetPattern?.title || "",
      speakingPrompt:
        targetWords.length > 0
          ? `Use at least 2 of today's words (${targetWords.slice(0, 3).join(", ")}) in a real conversation with your AI Coach.`
          : "Have a 4-turn English conversation with your AI Coach on today's topic.",
    },
  };
}

export async function recordFourStrandProgress({
  userDoc,
  strandId,
  minutesAdded = 5,
  dictationCount = 0,
  wpm = 0,
  now = new Date(),
}) {
  const validStrands = ["strand1", "strand2", "strand3", "strand4"];
  if (!validStrands.includes(strandId)) {
    throw new AppError(400, "INVALID_STRAND_ID", "Strand must be strand1, strand2, strand3, or strand4.");
  }

  const userId = userDoc.firebaseUid;
  const settings = await UserSettings.findOne({ user: userDoc._id }).lean();
  const timezone = normalizeTimezone(settings?.vocabulary?.timezone || DEFAULT_TIMEZONE);
  const dailyGoal = normalizeDailyGoal(settings?.vocabulary?.dailyGoal ?? 5);
  const todayStr = getLocalDateString(now, timezone);

  const prevSameDay = settings?.dailyRoutine?.lastActiveDate === todayStr;
  const prevStrands = prevSameDay ? settings?.dailyRoutine?.completedStrands || [] : [];
  const nextSet = new Set([...prevStrands, strandId]);
  const nextStrands = Array.from(nextSet);

  const wasAlreadyFull = prevStrands.length >= 4;
  const isNowFull = nextStrands.length >= 4;
  const routineIncrement = !wasAlreadyFull && isNowFull ? 1 : 0;

  const cleanMinutes = Math.max(0, Math.min(60, Math.round(Number(minutesAdded) || 0)));
  const cleanDict = Math.max(0, Math.min(20, Math.round(Number(dictationCount) || 0)));
  const cleanWpm = Math.max(0, Math.min(350, Math.round(Number(wpm) || 0)));

  const activityInc = {};
  if (strandId === "strand3" && cleanMinutes > 0) activityInc.shadowingMinutes = cleanMinutes;
  if (strandId === "strand4" && cleanMinutes > 0) activityInc.speakingMinutes = cleanMinutes;
  if (cleanDict > 0) activityInc.dictationCount = cleanDict;

  await Promise.all([
    UserSettings.findOneAndUpdate(
      { user: userDoc._id },
      {
        $set: {
          "dailyRoutine.lastActiveDate": todayStr,
          "dailyRoutine.completedStrands": nextStrands,
          ...(cleanWpm > 0 ? { "dailyRoutine.lastWpm": cleanWpm } : {}),
        },
        ...(routineIncrement > 0
          ? { $inc: { "dailyRoutine.totalRoutinesCompleted": routineIncrement } }
          : {}),
        $setOnInsert: { user: userDoc._id },
      },
      { upsert: true, new: true }
    ),
    VocabularyDailyActivity.findOneAndUpdate(
      { userId, date: todayStr },
      {
        $setOnInsert: { userId, date: todayStr, dailyGoal },
        ...(isNowFull ? { $set: { isGoalCompleted: true } } : {}),
        ...(Object.keys(activityInc).length > 0 ? { $inc: activityInc } : {}),
      },
      { upsert: true }
    ),
  ]);

  return {
    todayDate: todayStr,
    completedStrands: nextStrands,
    completedCount: nextStrands.length,
    percentComplete: Math.round((nextStrands.length / 4) * 100),
    routineJustCompleted: routineIncrement > 0,
  };
}
