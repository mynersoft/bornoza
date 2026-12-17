import {
  ensureAuthorsSynced,
  serializeProfileSummary,
  syncUserCommunityXp,
} from "@/lib/communityHelpers";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CommunityComment from "@/models/CommunityComment";
import CommunityPost from "@/models/CommunityPost";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getCommunityLeaderboard({ userDoc, limit = 20 }) {
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));
  const myProfile = await syncUserCommunityXp(userDoc._id);

  // Lazily backfill any active community contributors whose XP hasn't been synced yet.
  const [postAuthorIds, commentAuthorIds] = await Promise.all([
    CommunityPost.distinct("authorId", { status: "active" }),
    CommunityComment.distinct("authorId"),
  ]);
  const contributorIds = Array.from(
    new Set([...postAuthorIds, ...commentAuthorIds].map((id) => String(id)))
  );
  if (contributorIds.length > 0) {
    const unsynced = await User.find({
      _id: { $in: contributorIds },
      status: "active",
      $or: [{ communityXp: { $exists: false } }, { communityXp: 0 }],
    })
      .select("_id")
      .limit(40)
      .lean();
    if (unsynced.length > 0) {
      await Promise.all(unsynced.map((u) => syncUserCommunityXp(u._id).catch(() => null)));
    }
  }

  const topUsers = await User.find({ status: "active" })
    .sort({ communityXp: -1, "communityStats.postsCount": -1, createdAt: 1 })
    .limit(safeLimit)
    .select("_id name username email photoUrl communityXp communityStats createdAt")
    .lean();

  await ensureAuthorsSynced(topUsers, { isUserDocs: true, minExpectedXp: 0 });

  const items = topUsers.map((u, idx) => ({
    rank: idx + 1,
    ...serializeProfileSummary(u),
    isMe: String(u._id) === String(userDoc._id),
  }));

  const higherCount = await User.countDocuments({
    status: "active",
    communityXp: { $gt: Number(myProfile?.communityXp || 0) },
  });

  return {
    items,
    myRank: higherCount + 1,
    myProfile,
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      const limit = Number(searchParams.get("limit") || 20);
      const data = await getCommunityLeaderboard({ userDoc: user, limit });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/community/leaderboard ERROR:", error, "Request failed.");
  }
}
