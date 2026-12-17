import {
  ensureAuthorsSynced,
  serializePost,
  serializeProfileSummary,
  syncUserCommunityXp,
} from "@/lib/communityHelpers";
import {
  COMMUNITY_XP_RULES,
  DEFAULT_FEED_LIMIT,
  MAX_FEED_LIMIT,
  validatePostContent,
} from "@/lib/communityUtils";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CommunityLike from "@/models/CommunityLike";
import CommunityPost from "@/models/CommunityPost";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function listCommunityFeed({
  userDoc,
  page = 1,
  limit = DEFAULT_FEED_LIMIT,
}) {
  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.max(
    1,
    Math.min(MAX_FEED_LIMIT, Number.parseInt(limit, 10) || DEFAULT_FEED_LIMIT)
  );
  const skip = (safePage - 1) * safeLimit;

  const filter = { status: "active" };

  // Avoid redundant 5-query XP recount on every feed load when userDoc already carries synced stats & username.
  const hasSyncedProfile =
    typeof userDoc?.communityXp === "number" &&
    Boolean(userDoc?.communityStats) &&
    Boolean(userDoc?.username);
  const myProfile = hasSyncedProfile
    ? serializeProfileSummary(userDoc)
    : await syncUserCommunityXp(userDoc._id);

  const [posts, total] = await Promise.all([
    CommunityPost.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("authorId", "name username photoUrl communityXp communityStats")
      .lean(),
    CommunityPost.countDocuments(filter),
  ]);

  await ensureAuthorsSynced(posts, {
    isUserDocs: false,
    minExpectedXp: COMMUNITY_XP_RULES.POST_CREATED,
  });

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
  const items = posts.map((p) =>
    serializePost(p, { currentUserId: userDoc._id, likedSet })
  );

  return {
    items,
    page: safePage,
    limit: safeLimit,
    total,
    hasMore: skip + items.length < total,
    myProfile,
  };
}

async function createCommunityPost({ userDoc, content }) {
  const cleanContent = validatePostContent(content);

  const created = await CommunityPost.create({
    authorId: userDoc._id,
    content: cleanContent,
    likeCount: 0,
    commentCount: 0,
    status: "active",
  });

  const xpSummary = await syncUserCommunityXp(userDoc._id);

  const hydrated = {
    ...created.toObject(),
    authorId: {
      _id: userDoc._id,
      name: xpSummary?.name || userDoc.name,
      username: xpSummary?.username || userDoc.username || null,
      photoUrl: userDoc.photoUrl || null,
      communityXp: xpSummary?.communityXp ?? Number(userDoc.communityXp || 0),
    },
  };

  return {
    post: serializePost(hydrated, {
      currentUserId: userDoc._id,
      likedSet: new Set(),
    }),
    xpSummary,
  };
}

function enforceUserActionRateLimit(user, actionKey, limit) {
  const key = `community:${actionKey}:${String(user._id)}`;
  if (!rateLimit(key, { limit, windowMs: 60_000 })) {
    throw new AppError(
      429,
      "RATE_LIMITED",
      "You are performing this action too quickly. Please wait a few seconds.",
      { "Retry-After": "15" }
    );
  }
}

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      const page = Number(searchParams.get("page") || 1);
      const limit = Number(searchParams.get("limit") || 10);
      const data = await listCommunityFeed({ userDoc: user, page, limit });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/community/posts ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 15 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "create-post", 8);
      const body = await readJson(request);
      const data = await createCommunityPost({
        userDoc: user,
        content: body?.content,
      });
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/v1/community/posts ERROR:", error, "Request failed.");
  }
}
