import { assertValidObjectId, syncUserCommunityXp } from "@/lib/communityHelpers";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import CommunityComment from "@/models/CommunityComment";
import CommunityPost from "@/models/CommunityPost";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function deletePostComment({ userDoc, postId, commentId }) {
  const objPostId = assertValidObjectId(postId, "postId");
  const objCommentId = assertValidObjectId(commentId, "commentId");

  const existing = await CommunityComment.findOne({
    _id: objCommentId,
    postId: objPostId,
  }).lean();

  if (!existing) {
    throw new AppError(404, "COMMENT_NOT_FOUND", "Comment not found.");
  }
  if (String(existing.authorId) !== String(userDoc._id)) {
    throw new AppError(403, "FORBIDDEN", "You can only delete your own comments.");
  }

  await CommunityComment.deleteOne({
    _id: objCommentId,
    postId: objPostId,
    authorId: userDoc._id,
  });

  const [exactCommentCount, xpSummary] = await Promise.all([
    CommunityComment.countDocuments({ postId: objPostId }),
    syncUserCommunityXp(userDoc._id),
  ]);
  await CommunityPost.updateOne(
    { _id: objPostId },
    { $set: { commentCount: exactCommentCount } }
  );

  return {
    deleted: true,
    postId: String(objPostId),
    commentId: String(objCommentId),
    commentCount: exactCommentCount,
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

export async function DELETE(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "delete-comment", 20);
      const { postId, commentId } = await params;
      const data = await deletePostComment({
        userDoc: user,
        postId,
        commentId,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/v1/community/posts/[postId]/comments/[commentId] ERROR:", error, "Request failed.");
  }
}
