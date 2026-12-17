import { getReadingPassageDetail } from "@/lib/readingHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_req, context) {
  try {
    const auth = await requireStudent(_req, { limit: 60 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const data = await getReadingPassageDetail({
      userId: user.firebaseUid,
      passageId: id,
      includeUnpublished: false,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/v1/reading/passages/[id] ERROR:", error, "Request failed.");
  }
}
