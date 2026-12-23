import mongoose from "mongoose";
import { AppError } from "./errors.js";
import {
  READING_CEFR_LEVELS,
  alignSentenceTranslations,
  buildEnglishWordCandidates,
  normalizeAccent,
  normalizeReadingGoalMinutes,
  normalizeSpeed,
  slugifyReadingText,
  splitTextIntoSentences,
} from "./readingUtils.js";
import { syncUserLevelProgress } from "./studentHelpers.js";
import { DEFAULT_TIMEZONE, getLocalDateString, normalizeTimezone } from "./vocabSrs.js";
import ReadingAttempt from "../models/ReadingAttempt.js";
import ReadingCategory from "../models/ReadingCategory.js";
import ReadingDailyActivity from "../models/ReadingDailyActivity.js";
import ReadingPassage from "../models/ReadingPassage.js";
import UserReadingProgress from "../models/UserReadingProgress.js";
import UserSettings from "../models/UserSettings.js";
import UserVocabularyProgress from "../models/UserVocabularyProgress.js";
import Vocabulary from "../models/Vocabulary.js";

export function assertReadingObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

function mapCefrFromLearningLevel(learningLevel) {
  const raw = String(learningLevel || "").toLowerCase();
  if (raw === "intermediate") return "B1";
  if (raw === "advanced") return "C1";
  if (raw === "beginner") return "A1";
  return "ALL";
}

export async function getUserReadingSettings(userDoc) {
  const settingsDoc = await UserSettings.findOne({ user: userDoc._id })
    .select("reading vocabulary explanationLanguage notifications")
    .lean();
  const r = settingsDoc?.reading || {};
  const v = settingsDoc?.vocabulary || {};

  const fallbackLevel = v.preferredLevel || mapCefrFromLearningLevel(userDoc.learningLevel);
  const preferredLevel =
    r.preferredLevel === "ALL" || READING_CEFR_LEVELS.includes(r.preferredLevel)
      ? r.preferredLevel
      : fallbackLevel === "ALL" || READING_CEFR_LEVELS.includes(fallbackLevel)
      ? fallbackLevel
      : "ALL";

  const dailyGoalMinutes = normalizeReadingGoalMinutes(
    r.dailyGoalMinutes ?? userDoc.dailyGoalMinutes ?? 15
  );

  const showBengali =
    typeof r.showBengali === "boolean"
      ? r.showBengali
      : settingsDoc?.explanationLanguage !== "en";

  const reminderEnabled =
    typeof r.reminderEnabled === "boolean"
      ? r.reminderEnabled
      : Boolean(v.reminderEnabled || settingsDoc?.notifications?.lessonReminder);

  const reminderTime =
    typeof r.reminderTime === "string" && /^\d{2}:\d{2}$/.test(r.reminderTime)
      ? r.reminderTime
      : typeof v.reminderTime === "string" && /^\d{2}:\d{2}$/.test(v.reminderTime)
      ? v.reminderTime
      : "20:00";

  return {
    preferredLevel,
    accent: normalizeAccent(r.accent),
    voiceName: String(r.voiceName || ""),
    defaultSpeed: normalizeSpeed(r.defaultSpeed),
    showBengali,
    dailyGoalMinutes,
    reminderEnabled,
    reminderTime,
    timezone: normalizeTimezone(v.timezone || DEFAULT_TIMEZONE),
  };
}

export function formatPassageSummary(p, progressDoc = null, categoryNameMap = null) {
  const catIdStr = String(p.categoryId?._id || p.categoryId || "");
  const resolvedCatName =
    p.categoryName ||
    p.categoryId?.name ||
    (categoryNameMap && catIdStr ? categoryNameMap.get(catIdStr) || "" : "");

  return {
    id: String(p._id),
    title: p.title,
    slug: p.slug,
    level: p.level,
    categoryId: catIdStr,
    categoryName: resolvedCatName,
    estimatedMinutes: p.estimatedMinutes || 3,
    sentenceCount:
      typeof p.sentenceCount === "number"
        ? p.sentenceCount
        : Array.isArray(p.sentences)
        ? p.sentences.length
        : 0,
    vocabCount:
      typeof p.vocabCount === "number"
        ? p.vocabCount
        : Array.isArray(p.vocabulary)
        ? p.vocabulary.length
        : 0,
    questionCount:
      typeof p.questionCount === "number"
        ? p.questionCount
        : Array.isArray(p.questions)
        ? p.questions.length
        : 0,
    isPublished: Boolean(p.isPublished),
    status: progressDoc?.status || "not_started",
    lastSentenceIndex: progressDoc?.lastSentenceIndex || 0,
    progressPercent: progressDoc?.progressPercent || 0,
    totalSeconds: progressDoc?.totalSeconds || 0,
    lastReadAt: progressDoc?.lastReadAt || null,
    completedAt: progressDoc?.completedAt || null,
  };
}

export async function getReadingPassageDetail({ userId, passageId, includeUnpublished = false }) {
  const objId = assertReadingObjectId(passageId, "passageId");
  const filter = includeUnpublished ? { _id: objId } : { _id: objId, isPublished: true };

  const p = await ReadingPassage.findOne(filter).populate("categoryId", "name").lean();
  if (!p) {
    throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }

  const [progress, attempts] = await Promise.all([
    UserReadingProgress.findOne({ userId, passageId: objId }).lean(),
    ReadingAttempt.find({ userId, passageId: objId }).sort({ createdAt: -1 }).limit(10).lean(),
  ]);

  const rawSentences =
    Array.isArray(p.sentences) && p.sentences.length > 0
      ? p.sentences
      : splitTextIntoSentences(p.englishText);
  const sentences = alignSentenceTranslations(rawSentences, p.bengaliTranslation || "");

  return {
    passage: {
      ...formatPassageSummary(p, progress),
      englishText: p.englishText,
      bengaliTranslation: p.bengaliTranslation || "",
      sentences: sentences.map((s, idx) => ({
        sentenceId: s.sentenceId,
        order: s.order ?? idx,
        en: s.en,
        bn: s.bn || "",
      })),
      vocabulary: (p.vocabulary || []).map((v) => ({
        word: v.word,
        meaningBn: v.meaningBn || "",
        pronunciation: v.pronunciation || "",
        partOfSpeech: v.partOfSpeech || "",
        example: v.example || "",
      })),
      questions: (p.questions || []).map((q) => ({
        questionId: q.questionId,
        type: q.type,
        prompt: q.prompt,
        options: Array.isArray(q.options) ? q.options : [],
        correctAnswer: q.correctAnswer,
        explanationBn: q.explanationBn || "",
      })),
    },
    progress: progress
      ? {
          status: progress.status,
          lastSentenceIndex: progress.lastSentenceIndex || 0,
          lastSentenceId: progress.lastSentenceId || "",
          readSentenceIds: progress.readSentenceIds || [],
          progressPercent: progress.progressPercent || 0,
          totalSeconds: progress.totalSeconds || 0,
          lastReadAt: progress.lastReadAt,
          completedAt: progress.completedAt,
        }
      : null,
    attempts: attempts.map((a) => ({
      id: String(a._id),
      mode: a.mode,
      scorePercent: a.scorePercent,
      correctCount: a.correctCount,
      totalCount: a.totalCount,
      answers: a.answers || [],
      textMatchingSummary: a.textMatchingSummary || null,
      createdAt: a.createdAt,
    })),
  };
}

export async function saveReadingProgress({ userDoc, passageId, body = {}, now = new Date() }) {
  const userId = userDoc.firebaseUid;
  const objId = assertReadingObjectId(passageId, "passageId");
  const passage = await ReadingPassage.findOne({ _id: objId, isPublished: true })
    .select("sentences")
    .lean();
  if (!passage) {
    throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }

  const totalSentences = Math.max(1, (passage.sentences || []).length);
  const lastSentenceIndex = Math.max(
    0,
    Math.min(totalSentences - 1, Math.round(Number(body.lastSentenceIndex || 0)))
  );
  const lastSentenceId = String(body.lastSentenceId || "").trim().slice(0, 64);
  const incomingReadIds = Array.isArray(body.readSentenceIds)
    ? body.readSentenceIds.map((id) => String(id).trim()).filter(Boolean).slice(0, 500)
    : [];
  const clientSequence = Math.max(0, Math.round(Number(body.clientSequence || 0)));
  const rawDelta = Math.round(Number(body.elapsedDeltaSeconds || 0));
  const safeDelta = Number.isFinite(rawDelta) ? Math.max(0, Math.min(300, rawDelta)) : 0;
  const markCompleted = Boolean(body.markCompleted);

  const existing = await UserReadingProgress.findOne({ userId, passageId: objId }).lean();
  const isDuplicateSeq =
    Boolean(existing) && clientSequence > 0 && clientSequence <= (existing.lastClientSequence || 0);

  const mergedReadIds = new Set(existing?.readSentenceIds || []);
  for (const sid of incomingReadIds) mergedReadIds.add(sid);
  if (lastSentenceId) mergedReadIds.add(lastSentenceId);

  const wasCompleted = existing?.status === "completed";
  const computedPercent = Math.min(
    100,
    Math.round((Math.max(mergedReadIds.size, lastSentenceIndex + 1) / totalSentences) * 100)
  );
  const isCompletedNow = wasCompleted || markCompleted || computedPercent >= 100;
  const finalPercent = isCompletedNow ? 100 : Math.max(existing?.progressPercent || 0, computedPercent);
  const effectiveDelta = isDuplicateSeq ? 0 : safeDelta;

  const updated = await UserReadingProgress.findOneAndUpdate(
    { userId, passageId: objId },
    {
      $setOnInsert: { userId, passageId: objId },
      $set: {
        status: isCompletedNow ? "completed" : "in_progress",
        lastSentenceIndex,
        lastSentenceId,
        readSentenceIds: Array.from(mergedReadIds),
        progressPercent: finalPercent,
        lastClientSequence: Math.max(existing?.lastClientSequence || 0, clientSequence),
        lastReadAt: now,
        completedAt: existing?.completedAt || (isCompletedNow ? now : null),
      },
      ...(effectiveDelta > 0 ? { $inc: { totalSeconds: effectiveDelta } } : {}),
    },
    { upsert: true, new: true }
  ).lean();

  // Update daily activity safely without duplicate completion counting
  const settings = await getUserReadingSettings(userDoc);
  const todayStr = getLocalDateString(now, settings.timezone);
  const dailyUpdate = {
    $setOnInsert: { userId, date: todayStr, dailyGoalMinutes: settings.dailyGoalMinutes },
  };
  if (effectiveDelta > 0) {
    dailyUpdate.$inc = { readingSeconds: effectiveDelta };
  }
  if (isCompletedNow) {
    dailyUpdate.$addToSet = { completedPassageIds: objId };
  }
  if (dailyUpdate.$inc || dailyUpdate.$addToSet || !wasCompleted) {
    await ReadingDailyActivity.findOneAndUpdate({ userId, date: todayStr }, dailyUpdate, {
      upsert: true,
    });
  }

  await syncUserLevelProgress({ userId, now }).catch(() => null);

  return {
    status: updated.status,
    lastSentenceIndex: updated.lastSentenceIndex,
    lastSentenceId: updated.lastSentenceId,
    readSentenceIds: updated.readSentenceIds,
    progressPercent: updated.progressPercent,
    totalSeconds: updated.totalSeconds,
    completedAt: updated.completedAt,
    deduplicated: isDuplicateSeq,
  };
}

export async function lookupReadingWord({ userId, rawWord, passageId = null }) {
  const clean = String(rawWord || "")
    .trim()
    .replace(/^[^a-zA-Z]+|[^a-zA-Z'’-]+$/g, "");
  if (!clean) {
    throw new AppError(400, "INVALID_WORD", "Word is required.");
  }
  const candidates = buildEnglishWordCandidates(clean);
  const candidateSlugs = candidates.map((c) => slugifyReadingText(c));
  const candidateRegexes = candidates.map(
    (c) => new RegExp(`^${c.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}$`, "i")
  );

  let passageVocabMatch = null;
  if (passageId && mongoose.Types.ObjectId.isValid(String(passageId))) {
    const p = await ReadingPassage.findById(passageId).select("vocabulary").lean();
    const vocabList = p?.vocabulary || [];
    for (const candidate of candidates) {
      passageVocabMatch = vocabList.find(
        (v) => String(v.word || "").trim().toLowerCase() === candidate
      );
      if (passageVocabMatch) break;
    }
  }

  // Check Vocabulary collection across exact + inflected base candidates
  const matchedVocabs = await Vocabulary.find({
    $or: [{ slug: { $in: candidateSlugs } }, { word: { $in: candidateRegexes } }],
  }).lean();

  let vocabDoc = null;
  for (const candidate of candidates) {
    const candidateSlug = slugifyReadingText(candidate);
    vocabDoc =
      matchedVocabs.find(
        (doc) =>
          doc.isPublished !== false &&
          (doc.slug === candidateSlug || String(doc.word || "").trim().toLowerCase() === candidate)
      ) ||
      matchedVocabs.find(
        (doc) =>
          doc.slug === candidateSlug || String(doc.word || "").trim().toLowerCase() === candidate
      );
    if (vocabDoc) break;
  }

  let inUserVocabulary = false;
  let isBookmarked = false;
  if (vocabDoc && userId) {
    const existingProg = await UserVocabularyProgress.findOne({
      userId,
      vocabularyId: vocabDoc._id,
    })
      .select("isFavorite")
      .lean();
    inUserVocabulary = Boolean(existingProg);
    isBookmarked = Boolean(existingProg?.isFavorite);
  }

  const meaningBn =
    String(passageVocabMatch?.meaningBn || "").trim() || String(vocabDoc?.meaning || "").trim();
  const pronunciation =
    String(passageVocabMatch?.pronunciation || "").trim() ||
    String(vocabDoc?.pronunciation || "").trim();
  const partOfSpeech =
    String(passageVocabMatch?.partOfSpeech || "").trim() ||
    String(vocabDoc?.partOfSpeech || "").trim();
  const example =
    String(passageVocabMatch?.example || "").trim() ||
    String(vocabDoc?.examples?.[0]?.en || "").trim();

  const found = Boolean(meaningBn);
  return {
    word: passageVocabMatch?.word || vocabDoc?.word || clean,
    found,
    meaningBn: found ? meaningBn : null,
    pronunciation,
    partOfSpeech,
    example,
    existingVocabularyId: vocabDoc ? String(vocabDoc._id) : null,
    inUserVocabulary,
    isBookmarked,
  };
}

export async function adminSaveReadingCategory({ id = null, body = {} }) {
  const name = String(body.name || "").trim();
  if (!name) throw new AppError(400, "VALIDATION_ERROR", "Category name is required.");
  const slug = slugifyReadingText(name);
  const payload = {
    name,
    slug,
    description: String(body.description || "").trim().slice(0, 240),
    icon: String(body.icon || "menu_book").trim(),
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
    isActive: body.isActive !== undefined ? Boolean(body.isActive) : true,
  };

  if (id) {
    const objId = assertReadingObjectId(id, "categoryId");
    const updated = await ReadingCategory.findByIdAndUpdate(objId, { $set: payload }, { new: true }).lean();
    if (!updated) throw new AppError(404, "CATEGORY_NOT_FOUND", "Reading category not found.");
    return {
      id: String(updated._id),
      name: updated.name,
      slug: updated.slug,
      description: updated.description || "",
      icon: updated.icon || "menu_book",
      sortOrder: updated.sortOrder || 0,
      isActive: Boolean(updated.isActive),
    };
  }

  const existing = await ReadingCategory.findOne({ slug }).lean();
  if (existing) {
    throw new AppError(409, "DUPLICATE_CATEGORY", "A reading category with this name already exists.");
  }
  const created = await ReadingCategory.create(payload);
  return {
    id: String(created._id),
    name: created.name,
    slug: created.slug,
    description: created.description || "",
    icon: created.icon || "menu_book",
    sortOrder: created.sortOrder || 0,
    isActive: Boolean(created.isActive),
  };
}

function sanitizeQuestions(rawQuestions = []) {
  if (!Array.isArray(rawQuestions)) return [];
  return rawQuestions
    .map((q, idx) => {
      const type = ["mcq", "true_false", "short_answer"].includes(q?.type) ? q.type : "mcq";
      const prompt = String(q?.prompt || "").trim();
      const correctAnswer = String(q?.correctAnswer || "").trim();
      if (!prompt || !correctAnswer) return null;
      const options =
        type === "true_false"
          ? ["True", "False"]
          : Array.isArray(q?.options)
          ? q.options.map((o) => String(o || "").trim()).filter(Boolean)
          : [];
      return {
        questionId: String(q?.questionId || `q_${idx + 1}`).trim(),
        type,
        prompt,
        options,
        correctAnswer,
        explanationBn: String(q?.explanationBn || "").trim(),
      };
    })
    .filter(Boolean);
}

function sanitizeVocabulary(rawVocab = []) {
  if (!Array.isArray(rawVocab)) return [];
  return rawVocab
    .map((v) => {
      const word = String(v?.word || "").trim();
      if (!word) return null;
      return {
        word,
        meaningBn: String(v?.meaningBn || "").trim(),
        pronunciation: String(v?.pronunciation || "").trim(),
        partOfSpeech: String(v?.partOfSpeech || "").trim(),
        example: String(v?.example || "").trim(),
      };
    })
    .filter(Boolean);
}

export async function adminSavePassage({ id = null, adminUid = null, body = {} }) {
  const title = String(body.title || "").trim();
  const englishText = String(body.englishText || "").trim();
  if (!title) throw new AppError(400, "VALIDATION_ERROR", "Passage title is required.");
  if (!englishText) throw new AppError(400, "VALIDATION_ERROR", "English text is required.");

  const level = READING_CEFR_LEVELS.includes(String(body.level || "A1").toUpperCase())
    ? String(body.level).toUpperCase()
    : "A1";
  const categoryId = assertReadingObjectId(body.categoryId, "categoryId");
  const catExists = await ReadingCategory.exists({ _id: categoryId });
  if (!catExists) throw new AppError(404, "CATEGORY_NOT_FOUND", "Selected reading category does not exist.");

  let existingPassage = null;
  if (id) {
    const objId = assertReadingObjectId(id, "passageId");
    existingPassage = await ReadingPassage.findById(objId).lean();
    if (!existingPassage) throw new AppError(404, "PASSAGE_NOT_FOUND", "Reading passage not found.");
  }

  // Use explicit sentences if valid array supplied, otherwise deterministically split englishText with stable IDs
  let sentences;
  if (Array.isArray(body.sentences) && body.sentences.length > 0) {
    sentences = body.sentences
      .map((s, idx) => ({
        sentenceId: String(s?.sentenceId || `s_${idx + 1}`).trim(),
        order: idx,
        en: String(s?.en || "").trim(),
        bn: String(s?.bn || "").trim(),
      }))
      .filter((s) => Boolean(s.en));
  } else {
    sentences = splitTextIntoSentences(englishText, existingPassage?.sentences || []);
  }
  if (sentences.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "Passage must contain at least one sentence.");
  }

  const bengaliTranslation = String(body.bengaliTranslation || "").trim();
  sentences = alignSentenceTranslations(sentences, bengaliTranslation);

  const baseSlug = slugifyReadingText(title);
  let slug = existingPassage?.slug || baseSlug;
  if (!existingPassage) {
    const conflict = await ReadingPassage.exists({ slug });
    if (conflict) slug = `${baseSlug}-${Date.now().toString(36).slice(-4)}`;
  }

  const estimatedMinutes = Math.max(
    1,
    Math.min(60, Math.round(Number(body.estimatedMinutes || Math.ceil(englishText.split(/\s+/).length / 100))))
  );

  const payload = {
    title,
    slug,
    level,
    categoryId,
    englishText,
    bengaliTranslation: String(body.bengaliTranslation || "").trim(),
    estimatedMinutes,
    sentences,
    vocabulary: sanitizeVocabulary(body.vocabulary),
    questions: sanitizeQuestions(body.questions),
    isPublished: Boolean(body.isPublished),
    sortOrder: Number.isFinite(Number(body.sortOrder)) ? Number(body.sortOrder) : 0,
  };

  if (existingPassage) {
    await ReadingPassage.updateOne({ _id: existingPassage._id }, { $set: payload });
    return getReadingPassageDetail({
      userId: adminUid || "admin",
      passageId: String(existingPassage._id),
      includeUnpublished: true,
    });
  }

  const created = await ReadingPassage.create({
    ...payload,
    createdByUid: adminUid || null,
  });
  return getReadingPassageDetail({
    userId: adminUid || "admin",
    passageId: String(created._id),
    includeUnpublished: true,
  });
}
