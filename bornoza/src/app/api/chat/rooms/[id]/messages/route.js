import { getRoomMessages, sendChatMessage } from "@/lib/chatHelpers";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request);
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    const { searchParams } = new URL(request.url);
    const afterIso = searchParams.get("after") || undefined;
    const limit = Number(searchParams.get("limit") || 50);
    const data = await getRoomMessages(user, id, { afterIso, limit });
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/chat/rooms/[id]/messages ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request);
      const data = await sendChatMessage(user, id, body);
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/chat/rooms/[id]/messages ERROR:", error, "Request failed.");
  }
}
