import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { getUserVocabSettings, recordWordLearned } from "@/lib/vocabHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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
  } catch (error) {
    return handleRouteError("POST /api/vocabulary/learn ERROR:", error, "Request failed.");
  }
}
