import { saveReadingProgress } from "@/lib/readingHelpers";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req, { limit: 90 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const body = await readJson(req);
    const data = await saveReadingProgress({
      userDoc: user,
      passageId: id,
      body,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/v1/reading/passages/[id]/progress ERROR:", error, "Request failed.");
  }
}
