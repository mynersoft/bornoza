import { cleanupStaleCalls, serializeCallRoom } from "@/lib/callHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function getIncomingInvites(userDoc) {
  await cleanupStaleCalls();
  const uid = String(userDoc._id);
  const invites = await CallRoom.find({
    mode: { $in: ["direct", "random"] },
    targetUserId: userDoc._id,
    status: "ringing",
  })
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  return {
    serverTime: new Date().toISOString(),
    invites: invites.map((r) => serializeCallRoom(r, uid)),
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 120 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const data = await getIncomingInvites(user);
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/calls/invites ERROR:", error, "Request failed.");
  }
}
