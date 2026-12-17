import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { recordStudentActivity } from "@/lib/studentHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const data = await recordStudentActivity({
        userDoc: user,
        type: body?.type || "pattern",
        patternId: body?.patternId || null,
        durationSeconds: Number(body?.durationSeconds || 0),
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/v1/student/activity ERROR:", error, "Request failed.");
  }
}
