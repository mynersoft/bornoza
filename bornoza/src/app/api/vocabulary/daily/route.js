import mongoose from "mongoose";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import {
  ensureTodayActivity,
  expandCategoryIds,
  getUserVocabSettings,
  serializeWord,
} from "@/lib/vocabHelpers";
import { CEFR_LEVELS, getLocalDateString, normalizeDailyGoal } from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";
import VocabularyDailyActivity from "@/models/VocabularyDailyActivity";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function sortSerializedKnownWordsLast(words = []) {
  if (!Array.isArray(words) || words.length <= 1) return words;
  const unknown = [];
  const known = [];
  for (const w of words) {
    const status = String(w?.progress?.status || w?.status || "").toLowerCase();
    if (status === "mastered" || Boolean(w?.progress?.learnedAt)) known.push(w);
    else unknown.push(w);
  }
  return [...unknown, ...known];
}

async function getOrAssignDailyWords({ userId, settings, now = new Date() }) {
  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);

  let activity = await ensureTodayActivity(userId, cap, todayStr);
  let assignedIds = (activity.newWordIds || []).map((id) => String(id));

  if (assignedIds.length < cap) {
    const learnedRows = await UserVocabularyProgress.find({
      userId,
      learnedAt: { $ne: null },
    })
      .select("vocabularyId")
      .lean();

    const excludeIds = new Set([
      ...assignedIds,
      ...learnedRows.map((r) => String(r.vocabularyId)),
    ]);

    const query = {
      isPublished: true,
      _id: {
        $nin: Array.from(excludeIds)
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id)),
      },
    };
    if (settings.preferredLevel && settings.preferredLevel !== "ALL") {
      query.level = settings.preferredLevel;
    }
    const expandedCats = await expandCategoryIds(settings.preferredCategoryIds);
    if (expandedCats.length > 0) {
      query.categoryId = { $in: expandedCats };
    }

    const needed = cap - assignedIds.length;
    let candidates = await Vocabulary.find(query)
      .select("_id")
      .sort({ sortOrder: 1, _id: 1 })
      .limit(needed * 2)
      .lean();

    // If strict filter has fewer remaining words than needed, widen level/category while still excluding learned/unpublished.
    if (candidates.length < needed && (query.level || query.categoryId)) {
      const seenCandidateIds = new Set(candidates.map((c) => String(c._id)));
      for (const id of excludeIds) seenCandidateIds.add(id);
      const fallbackCandidates = await Vocabulary.find({
        isPublished: true,
        _id: {
          $nin: Array.from(seenCandidateIds)
            .filter((id) => mongoose.Types.ObjectId.isValid(id))
            .map((id) => new mongoose.Types.ObjectId(id)),
        },
      })
        .select("_id")
        .sort({ sortOrder: 1, _id: 1 })
        .limit(needed)
        .lean();
      candidates = [...candidates, ...fallbackCandidates];
    }

    const capGuardKey = `newWordIds.${cap - 1}`;
    const existingSet = new Set(assignedIds);
    const toBatchIds = [];
    for (const c of candidates) {
      const cid = String(c._id);
      if (!existingSet.has(cid)) {
        existingSet.add(cid);
        toBatchIds.push(c._id);
        if (assignedIds.length + toBatchIds.length >= cap) break;
      }
    }

    if (toBatchIds.length > 0 && assignedIds.length === 0) {
      // Fast path: atomically claim the full daily batch in 1 round-trip if still empty.
      const batchClaimed = await VocabularyDailyActivity.findOneAndUpdate(
        {
          userId,
          date: todayStr,
          "newWordIds.0": { $exists: false },
        },
        { $set: { newWordIds: toBatchIds } },
        { new: true }
      ).lean();
      if (batchClaimed) {
        activity = batchClaimed;
        assignedIds = (batchClaimed.newWordIds || []).map((id) => String(id));
      }
    }

    if (assignedIds.length < cap) {
      for (const c of candidates) {
        if (assignedIds.length >= cap) break;
        if (assignedIds.includes(String(c._id))) continue;
        const updated = await VocabularyDailyActivity.findOneAndUpdate(
          {
            userId,
            date: todayStr,
            newWordIds: { $ne: c._id },
            [capGuardKey]: { $exists: false },
          },
          { $push: { newWordIds: c._id } },
          { new: true }
        ).lean();

        if (!updated) {
          activity = await VocabularyDailyActivity.findOne({ userId, date: todayStr }).lean();
          assignedIds = (activity?.newWordIds || []).map((id) => String(id));
          if (assignedIds.length >= cap) break;
        } else {
          activity = updated;
          assignedIds = (updated.newWordIds || []).map((id) => String(id));
        }
      }
    }
  }

  const objIds = assignedIds
    .slice(0, cap)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (objIds.length === 0) {
    return {
      date: todayStr,
      timezone: settings.timezone,
      dailyGoal: cap,
      newWordsDone: activity?.newWords || 0,
      isGoalCompleted: Boolean(activity?.isGoalCompleted),
      words: [],
    };
  }

  const [words, progressRows] = await Promise.all([
    Vocabulary.find({ _id: { $in: objIds }, isPublished: true })
      .populate("categoryId", "name")
      .lean(),
    UserVocabularyProgress.find({ userId, vocabularyId: { $in: objIds } }).lean(),
  ]);

  const wordById = new Map(words.map((w) => [String(w._id), w]));
  const progById = new Map(progressRows.map((p) => [String(p.vocabularyId), p]));

  const orderedWords = sortSerializedKnownWordsLast(
    objIds
      .map((id) => wordById.get(String(id)))
      .filter(Boolean)
      .map((w) => serializeWord(w, progById.get(String(w._id))))
  );

  return {
    date: todayStr,
    timezone: settings.timezone,
    dailyGoal: cap,
    newWordsDone: Math.min(cap, activity?.newWords || 0),
    isGoalCompleted: Boolean(activity?.isGoalCompleted),
    words: orderedWords,
  };
}

async function getTemporaryLevelVocabularyDeck({
  userId,
  settings,
  level = "A1",
  categoryId = "",
  now = new Date(),
}) {
  const cap = normalizeDailyGoal(settings.dailyGoal);
  const todayStr = getLocalDateString(now, settings.timezone);
  const upperLevel = String(level || "A1").trim().toUpperCase();
  const safeLevel =
    upperLevel === "ALL" || CEFR_LEVELS.includes(upperLevel) ? upperLevel : "A1";
  const explicitCategoryId =
    categoryId && mongoose.Types.ObjectId.isValid(String(categoryId))
      ? String(categoryId)
      : "";

  const learnedRows = await UserVocabularyProgress.find({
    userId,
    learnedAt: { $ne: null },
  })
    .select("vocabularyId")
    .lean();
  const learnedSet = new Set(learnedRows.map((r) => String(r.vocabularyId)));

  const baseFilter = { isPublished: true };
  if (safeLevel !== "ALL") {
    baseFilter.level = safeLevel;
  }

  const expandedCats = explicitCategoryId
    ? await expandCategoryIds([explicitCategoryId])
    : await expandCategoryIds(settings.preferredCategoryIds);
  if (expandedCats.length > 0) {
    baseFilter.categoryId = { $in: expandedCats };
  }

  let selectedDocs = await Vocabulary.find({
    ...baseFilter,
    ...(learnedSet.size > 0
      ? {
          _id: {
            $nin: Array.from(learnedSet)
              .filter((id) => mongoose.Types.ObjectId.isValid(id))
              .map((id) => new mongoose.Types.ObjectId(id)),
          },
        }
      : {}),
  })
    .sort({ sortOrder: 1, _id: 1 })
    .limit(cap)
    .populate("categoryId", "name")
    .lean();

  // If fewer unlearned words match category+level and user didn't pick an explicit category, drop preferredCategoryIds within the exact CEFR level first
  if (selectedDocs.length < cap && baseFilter.categoryId && !explicitCategoryId) {
    const pickedIds = new Set(selectedDocs.map((w) => String(w._id)));
    const levelOnlyUnlearned = await Vocabulary.find({
      isPublished: true,
      ...(safeLevel !== "ALL" ? { level: safeLevel } : {}),
      _id: {
        $nin: Array.from(new Set([...learnedSet, ...pickedIds]))
          .filter((id) => mongoose.Types.ObjectId.isValid(id))
          .map((id) => new mongoose.Types.ObjectId(id)),
      },
    })
      .sort({ sortOrder: 1, _id: 1 })
      .limit(cap - selectedDocs.length)
      .populate("categoryId", "name")
      .lean();
    selectedDocs = [...selectedDocs, ...levelOnlyUnlearned];
  }

  // If user already learned all words in this exact CEFR level (and optional explicit category), show remaining words at that filter after unlearned ones
  if (selectedDocs.length < cap) {
    const pickedIds = Array.from(new Set(selectedDocs.map((w) => String(w._id))))
      .filter((id) => mongoose.Types.ObjectId.isValid(id))
      .map((id) => new mongoose.Types.ObjectId(id));
    const exactLevelExtra = await Vocabulary.find({
      isPublished: true,
      ...(safeLevel !== "ALL" ? { level: safeLevel } : {}),
      ...(explicitCategoryId && expandedCats.length > 0
        ? { categoryId: { $in: expandedCats } }
        : {}),
      ...(pickedIds.length > 0 ? { _id: { $nin: pickedIds } } : {}),
    })
      .sort({ sortOrder: 1, _id: 1 })
      .limit(cap - selectedDocs.length)
      .populate("categoryId", "name")
      .lean();
    selectedDocs = [...selectedDocs, ...exactLevelExtra];
  }

  const objIds = selectedDocs.map((w) => w._id);
  const progressRows = objIds.length
    ? await UserVocabularyProgress.find({ userId, vocabularyId: { $in: objIds } }).lean()
    : [];
  const progById = new Map(progressRows.map((p) => [String(p.vocabularyId), p]));

  return {
    date: todayStr,
    timezone: settings.timezone,
    dailyGoal: cap,
    newWordsDone: 0,
    isGoalCompleted: false,
    temporaryLevel: safeLevel,
    temporaryCategoryId: explicitCategoryId,
    words: sortSerializedKnownWordsLast(
      selectedDocs.map((w) => serializeWord(w, progById.get(String(w._id))))
    ),
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/daily ERROR:", error, "Request failed.");
  }
}
