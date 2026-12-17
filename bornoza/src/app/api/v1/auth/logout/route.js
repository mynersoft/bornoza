import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req) {
  try {
    const auth = await requireStudent(req);
    if (auth.error) return auth.error;
      return (
        ok({ loggedOut: true })
      );
  } catch (error) {
    return handleRouteError("POST /api/v1/auth/logout ERROR:", error, "Request failed.");
  }
}
