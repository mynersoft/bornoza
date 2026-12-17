import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { buildStudentDashboardData } from "@/lib/studentHelpers";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const data = await buildStudentDashboardData({ userDoc: user });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/student/dashboard ERROR:", error, "Request failed.");
  }
}
