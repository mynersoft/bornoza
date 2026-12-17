import { connectDB } from "@/lib/connectDB";
import {
  assertProvider,
  handleRouteError,
  ok,
  requireRateLimit,
  toPublicUser,
  upsertUserFromToken,
  verifyRequestToken,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request) {
  try {
    const limited = requireRateLimit(request, 30);
    if (limited) return limited;
    const [decoded] = await Promise.all([verifyRequestToken(request), connectDB()]);
    assertProvider(decoded, "google.com");
    const { user, isNewUser } = await upsertUserFromToken(decoded);
    return ok({ user: toPublicUser(user), isNewUser }, isNewUser ? 201 : 200);
  } catch (error) {
    return handleRouteError("POST /api/v1/auth/google ERROR:", error, "Request failed.");
  }
}
