import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { getUserVocabSettings } from "@/lib/vocabHelpers";
import { resolveWordOfTheDayData } from "@/lib/wordOfTheDayService";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { decoded, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const settings = await getUserVocabSettings(user);
    const data = await resolveWordOfTheDayData({
      userId: decoded.uid,
      settings,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/vocabulary/word-of-the-day ERROR:", error, "Request failed.");
  }
}
