import { connectDB } from "@/lib/connectDB";
import {
  deleteAccount,
  handleRouteError,
  ok,
  requireRateLimit,
  verifyRequestToken,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function DELETE(request) {
  try {
    const limited = requireRateLimit(request, 5);
    if (limited) return limited;
    const [decoded] = await Promise.all([
      verifyRequestToken(request, { checkRevoked: true }),
      connectDB(),
    ]);
    await deleteAccount(decoded);
    return ok({ deleted: true });
  } catch (error) {
    return handleRouteError("DELETE /api/v1/auth/account ERROR:", error, "Request failed.");
  }
}
