import { serializePost, serializeProfileSummary, syncUserCommunityXp } from "@/lib/communityHelpers";
import { DEFAULT_FEED_LIMIT, MAX_FEED_LIMIT, validateUsernameFormat } from "@/lib/communityUtils";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CommunityLike from "@/models/CommunityLike";
import CommunityPost from "@/models/CommunityPost";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

async function getCommunityUserProfile({
  userDoc,
  usernameRaw,
  page = 1,
  limit = DEFAULT_FEED_LIMIT,
}) {
  const cleanUsername = validateUsernameFormat(usernameRaw);
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.max(
    1,
    Math.min(MAX_FEED_LIMIT, Number.parseInt(limit, 10) || DEFAULT_FEED_LIMIT)
  );
  const skip = (safePage - 1) * safeLimit;

  const targetUser = await User.findOne({
    username: cleanUsername,
    status: "active",
  })
    .select("_id name username photoUrl learningLevel communityXp communityStats createdAt")
    .lean();

  if (!targetUser) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student profile not found.");
  }

  const filter = { authorId: targetUser._id, status: "active" };

  const syncedProfile = await syncUserCommunityXp(targetUser._id);
  const [posts, total] = await Promise.all([
    CommunityPost.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("authorId", "name username photoUrl communityXp communityStats")
      .lean(),
    CommunityPost.countDocuments(filter),
  ]);

  const postIds = posts.map((p) => p._id);
  const likes =
    postIds.length > 0
      ? await CommunityLike.find({
          userId: userDoc._id,
          postId: { $in: postIds },
        })
          .select("postId")
          .lean()
      : [];
  const likedSet = new Set(likes.map((l) => String(l.postId)));

  const postItems = posts.map((p) =>
    serializePost(p, { currentUserId: userDoc._id, likedSet })
  );

  return {
    profile: {
      ...(syncedProfile || serializeProfileSummary(targetUser)),
      learningLevel: targetUser.learningLevel || null,
      joinedAt: targetUser.createdAt,
      isOwnProfile: String(targetUser._id) === String(userDoc._id),
    },
    posts: {
      items: postItems,
      page: safePage,
      limit: safeLimit,
      total,
      hasMore: skip + postItems.length < total,
    },
  };
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { username } = await params;
      const { searchParams } = new URL(request.url);
      const page = Number(searchParams.get("page") || 1);
      const limit = Number(searchParams.get("limit") || 10);
      const data = await getCommunityUserProfile({
        userDoc: user,
        usernameRaw: decodeURIComponent(String(username || "")),
        page,
        limit,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/community/users/[username] ERROR:", error, "Request failed.");
  }
}
