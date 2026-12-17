import {
  assertValidObjectId,
  ensureAuthorsSynced,
  serializePost,
  syncUserCommunityXp,
} from "@/lib/communityHelpers";
import { COMMUNITY_XP_RULES, validatePostContent } from "@/lib/communityUtils";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CommunityComment from "@/models/CommunityComment";
import CommunityLike from "@/models/CommunityLike";
import CommunityPost from "@/models/CommunityPost";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function editCommunityPost({ userDoc, postId, content }) {
  const objPostId = assertValidObjectId(postId, "postId");
  const cleanContent = validatePostContent(content);

  const existing = await CommunityPost.findOne({
    _id: objPostId,
    status: "active",
  }).lean();

  if (!existing) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }
  if (String(existing.authorId) !== String(userDoc._id)) {
    throw new AppError(403, "FORBIDDEN", "You can only edit your own posts.");
  }

  const updated = await CommunityPost.findOneAndUpdate(
    { _id: objPostId, authorId: userDoc._id, status: "active" },
    { $set: { content: cleanContent } },
    { new: true }
  )
    .populate("authorId", "name username photoUrl communityXp")
    .lean();

  if (!updated) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }

  await ensureAuthorsSynced(
    [updated],
    { isUserDocs: false, minExpectedXp: COMMUNITY_XP_RULES.POST_CREATED }
  );

  const liked = await CommunityLike.exists({
    postId: objPostId,
    userId: userDoc._id,
  });

  return serializePost(updated, {
    currentUserId: userDoc._id,
    likedSet: liked ? new Set([String(objPostId)]) : new Set(),
  });
}

async function deleteCommunityPost({ userDoc, postId }) {
  const objPostId = assertValidObjectId(postId, "postId");

  const existing = await CommunityPost.findOne({
    _id: objPostId,
    status: "active",
  }).lean();

  if (!existing) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }
  if (String(existing.authorId) !== String(userDoc._id)) {
    throw new AppError(403, "FORBIDDEN", "You can only delete your own posts.");
  }

  const [likerIds, commenterIds] = await Promise.all([
    CommunityLike.distinct("userId", { postId: objPostId }),
    CommunityComment.distinct("authorId", { postId: objPostId }),
  ]);

  await Promise.all([
    CommunityPost.updateOne(
      { _id: objPostId, authorId: userDoc._id },
      { $set: { status: "deleted", likeCount: 0, commentCount: 0 } }
    ),
    CommunityLike.deleteMany({ postId: objPostId }),
    CommunityComment.deleteMany({ postId: objPostId }),
  ]);

  const ownerIdStr = String(userDoc._id);
  const peerIds = new Set();
  for (const id of [...likerIds, ...commenterIds]) {
    const str = String(id || "");
    if (str && str !== ownerIdStr) peerIds.add(str);
  }

  const [xpSummary] = await Promise.all([
    syncUserCommunityXp(userDoc._id),
    ...Array.from(peerIds)
      .slice(0, 50)
      .map((peerId) => syncUserCommunityXp(peerId).catch(() => null)),
  ]);

  return { deleted: true, postId: String(objPostId), xpSummary };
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

export async function PATCH(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 25 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "edit-post", 15);
      const { postId } = await params;
      const body = await readJson(request);
      const post = await editCommunityPost({
        userDoc: user,
        postId,
        content: body?.content,
      });
      return ok({ post });

  } catch (error) {
    return handleRouteError("PATCH /api/v1/community/posts/[postId] ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 25 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "delete-post", 15);
      const { postId } = await params;
      const data = await deleteCommunityPost({ userDoc: user, postId });
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/v1/community/posts/[postId] ERROR:", error, "Request failed.");
  }
}
