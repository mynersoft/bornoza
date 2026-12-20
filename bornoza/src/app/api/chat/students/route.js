import { collectBusyUserIdsFromRooms } from "@/lib/callProvider";
import { userBadgeLabel } from "@/lib/chatHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";
import ChatPresence from "@/models/ChatPresence";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function searchStudents(userDoc, search = "") {
  const q = String(search || "").trim();
  const filter = {
    _id: { $ne: userDoc._id },
    status: "active",
  };
  if (q) {
    const regex = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), "i");
    filter.name = regex;
  }

  const presenceCutoff = new Date(Date.now() - 180_000);
  const [users, chatPresenceDocs, activeRooms] = await Promise.all([
    User.find(filter)
      .sort({ lastActiveAt: -1, lastLoginAt: -1, createdAt: -1 })
      .select("_id name photoUrl learningLevel role lastLoginAt lastActiveAt")
      .limit(36)
      .lean(),
    ChatPresence.find({ lastSeenAt: { $gte: presenceCutoff } })
      .select("userId")
      .lean(),
    CallRoom.find({ status: { $in: ["ringing", "active"] } })
      .select("mode status hostUserId targetUserId participants.userId")
      .lean(),
  ]);

  const chatOnlineIds = new Set(chatPresenceDocs.map((p) => String(p.userId)));
  const busyIds = collectBusyUserIdsFromRooms(activeRooms);
  const cutoffMs = presenceCutoff.getTime();

  const mapped = users.map((u) => {
    const id = String(u._id);
    const activeMs = u.lastActiveAt ? new Date(u.lastActiveAt).getTime() : 0;
    const isOnline = activeMs >= cutoffMs || chatOnlineIds.has(id);
    const inCall = busyIds.has(id);
    return {
      id,
      name: u.name,
      photoUrl: u.photoUrl || null,
      badge: userBadgeLabel(u) || "Student",
      learningLevel: u.learningLevel || "beginner",
      isOnline,
      inCall,
      lastActiveAt: u.lastActiveAt ? new Date(u.lastActiveAt).toISOString() : null,
    };
  });

  mapped.sort((a, b) => {
    const score = (item) => (item.isOnline && !item.inCall ? 2 : item.isOnline ? 1 : 0);
    return score(b) - score(a);
  });

  return mapped;
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request);
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { searchParams } = new URL(request.url);
    const search = searchParams.get("search") || "";
    const students = await searchStudents(user, search);
    return ok({ students });
  } catch (error) {
    return handleRouteError("GET /api/chat/students ERROR:", error, "Request failed.");
  }
}
