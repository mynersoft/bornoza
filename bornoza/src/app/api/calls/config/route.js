import { resolveCallProviderConfig } from "@/lib/callProvider";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getCallProviderConfigForUser() {
  return {
    config: resolveCallProviderConfig(process.env),
  };
}

export async function GET(req) {
  try {
    const auth = await requireStudent(req);
    if (auth.error) return auth.error;
    const data = await getCallProviderConfigForUser();
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/calls/config ERROR:", error, "Request failed.");
  }
}
