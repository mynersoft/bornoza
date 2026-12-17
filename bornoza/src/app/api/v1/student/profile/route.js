import {
  ensureUserUsername,
  handleRouteError,
  ok,
  readJson,
  requireStudent,
  toPublicUser,
  updateStudentProfile,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      let resolved = user;
      if (!resolved.username) {
        const username = await ensureUserUsername(resolved);
        if (username) resolved = { ...resolved, username };
      }
      return ok({ user: toPublicUser(resolved) });

  } catch (error) {
    return handleRouteError("GET /api/v1/student/profile ERROR:", error, "Request failed.");
  }
}

export async function PATCH(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 25 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const updatedUser = await updateStudentProfile({
        userDoc: user,
        name: body?.name,
        username: body?.username,
      });
      return ok({ user: updatedUser });

  } catch (error) {
    return handleRouteError("PATCH /api/v1/student/profile ERROR:", error, "Request failed.");
  }
}
