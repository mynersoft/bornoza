import { connectDB } from "@/lib/connectDB";
import { lookupReadingWord } from "@/lib/readingHelpers";
import {
  handleRouteError,
  ok,
  requireRateLimit,
  resolveOptionalStudent,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const limited = requireRateLimit(req, 90);
    if (limited) return limited;
    await connectDB();
    const { user } = await resolveOptionalStudent(req);
    const { searchParams } = new URL(req.url);
    const word = searchParams.get("word") || "";
    const passageId = searchParams.get("passageId") || null;
    const data = await lookupReadingWord({
      userId: user?.firebaseUid || "",
      rawWord: word,
      passageId,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/word-lookup ERROR:", error, "Request failed.");
  }
}
