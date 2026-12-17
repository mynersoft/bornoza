import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { setWordBookmark } from "@/lib/vocabHelpers";
import { normalizeVerbForms } from "@/lib/vocabSrs";
import UserVocabularyProgress from "@/models/UserVocabularyProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function removeWordBookmark({ userId, vocabularyId }) {
  return setWordBookmark({ userId, vocabularyId, isFavorite: false });
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/favorites ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const body = await readJson(request);
    const result = await setWordBookmark({
      userId: decoded.uid,
      vocabularyId: body?.vocabularyId,
      isFavorite: typeof body?.isFavorite === "boolean" ? body.isFavorite : undefined,
    });
    return ok(result);
  } catch (error) {
    return handleRouteError("POST /api/vocabulary/favorites ERROR:", error, "Request failed.");
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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
  } catch (error) {
    return handleRouteError("DELETE /api/vocabulary/favorites ERROR:", error, "Request failed.");
  }
}
