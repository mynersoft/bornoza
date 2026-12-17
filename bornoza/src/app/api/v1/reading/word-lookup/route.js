import { lookupReadingWord } from "@/lib/readingHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 90 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(req.url);
    const word = searchParams.get("word") || "";
    const passageId = searchParams.get("passageId") || null;
    const data = await lookupReadingWord({
      userId: user.firebaseUid,
      rawWord: word,
      passageId,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/word-lookup ERROR:", error, "Request failed.");
  }
}
