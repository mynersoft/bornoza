import { connectDB } from "@/lib/connectDB";
import {
  assertProvider,
  handleRouteError,
  ok,
  readJson,
  requireRateLimit,
  toPublicUser,
  upsertUserFromToken,
  validateRegister,
  verifyRequestToken,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request) {
  try {
    const limited = requireRateLimit(request, 10);
    if (limited) return limited;
    const [decoded, body] = await Promise.all([
      verifyRequestToken(request),
      readJson(request),
      connectDB(),
    ]);
    assertProvider(decoded, "password");
    const { name } = validateRegister(body);
    const { user, isNewUser } = await upsertUserFromToken(decoded, { name });
    return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
  } catch (error) {
    return handleRouteError("POST /api/v1/auth/email/register ERROR:", error, "Request failed.");
  }
}
