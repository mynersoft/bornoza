import { assertValidObjectId, syncUserCommunityXp } from "@/lib/communityHelpers";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CommunityLike from "@/models/CommunityLike";
import CommunityPost from "@/models/CommunityPost";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function togglePostLike({ userDoc, postId }) {
  const objPostId = assertValidObjectId(postId, "postId");

  const postDoc = await CommunityPost.findOne({
    _id: objPostId,
    status: "active",
  })
    .select("_id authorId")
    .lean();
  if (!postDoc) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }

  let likedByMe = false;
  const removed = await CommunityLike.findOneAndDelete({
    postId: objPostId,
    userId: userDoc._id,
  }).lean();

  if (removed) {
    likedByMe = false;
  } else {
    try {
      await CommunityLike.create({
        postId: objPostId,
        userId: userDoc._id,
      });
      likedByMe = true;
    } catch (err) {
      if (err?.code === 11000) {
        // Concurrent insert prevented by unique compound index (postId, userId)
        likedByMe = true;
      } else {
        throw err;
      }
    }
  }

  const exactLikeCount = await CommunityLike.countDocuments({ postId: objPostId });
  await CommunityPost.updateOne(
    { _id: objPostId },
    { $set: { likeCount: exactLikeCount } }
  );

  const isSameUser = String(postDoc.authorId) === String(userDoc._id);
  const [xpSummary, authorSummary] = await Promise.all([
    syncUserCommunityXp(userDoc._id),
    isSameUser ? Promise.resolve(null) : syncUserCommunityXp(postDoc.authorId).catch(() => null),
  ]);

  return {
    postId: String(objPostId),
    likedByMe,
    likeCount: exactLikeCount,
    xpSummary,
    authorXp: isSameUser
      ? xpSummary?.communityXp ?? null
      : authorSummary?.communityXp ?? null,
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

export async function POST(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 50 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "like", 40);
      const { postId } = await params;
      const data = await togglePostLike({ userDoc: user, postId });
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/v1/community/posts/[postId]/like ERROR:", error, "Request failed.");
  }
}
