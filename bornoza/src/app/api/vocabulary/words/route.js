import mongoose from "mongoose";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { expandCategoryIds } from "@/lib/vocabHelpers";
import { CEFR_LEVELS, normalizeVerbForms } from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";
import Vocabulary from "@/models/Vocabulary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/words ERROR:", error, "Request failed.");
  }
}
