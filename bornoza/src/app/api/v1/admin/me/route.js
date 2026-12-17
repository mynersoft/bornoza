import { handleRouteError, isAdmin, requireRateLimit } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const limited = requireRateLimit(req, 60);
    if (limited) return limited;
    const admin = await isAdmin(req);
    return Response.json(
      { admin },
      { headers: { "Cache-Control": "no-store" } }
    );
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/me ERROR:", error, "Request failed.");
  }
}
