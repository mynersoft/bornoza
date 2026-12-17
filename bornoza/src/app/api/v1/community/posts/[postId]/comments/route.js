import {
  assertValidObjectId,
  ensureAuthorsSynced,
  serializeAuthor,
  syncUserCommunityXp,
} from "@/lib/communityHelpers";
import { COMMUNITY_XP_RULES, validateCommentContent } from "@/lib/communityUtils";
import { AppError } from "@/lib/errors";
import { rateLimit } from "@/lib/rateLimit";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CommunityComment from "@/models/CommunityComment";
import CommunityPost from "@/models/CommunityPost";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function serializeComment(commentDoc, { currentUserId }) {
  const authorIdStr = String(commentDoc.authorId?._id || commentDoc.authorId || "");
  return {
    id: String(commentDoc._id),
    postId: String(commentDoc.postId),
    content: commentDoc.content,
    isOwner: Boolean(currentUserId && authorIdStr === String(currentUserId)),
    createdAt: commentDoc.createdAt,
    updatedAt: commentDoc.updatedAt,
    author: serializeAuthor(commentDoc.authorId, authorIdStr),
  };
}

async function listPostComments({
  userDoc,
  postId,
  page = 1,
  limit = 20,
}) {
  const objPostId = assertValidObjectId(postId, "postId");

  const postExists = await CommunityPost.exists({
    _id: objPostId,
    status: "active",
  });
  if (!postExists) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }

  const safePage = Math.max(1, Number.parseInt(page, 10) || 1);
  const safeLimit = Math.max(1, Math.min(50, Number.parseInt(limit, 10) || 20));
  const skip = (safePage - 1) * safeLimit;

  const filter = { postId: objPostId };
  const [comments, total] = await Promise.all([
    CommunityComment.find(filter)
      .sort({ createdAt: 1, _id: 1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("authorId", "name username photoUrl communityXp communityStats")
      .lean(),
    CommunityComment.countDocuments(filter),
  ]);

  await ensureAuthorsSynced(comments, {
    isUserDocs: false,
    minExpectedXp: COMMUNITY_XP_RULES.COMMENT_CREATED,
  });

  const items = comments.map((c) =>
    serializeComment(c, { currentUserId: userDoc._id })
  );

  return {
    items,
    page: safePage,
    limit: safeLimit,
    total,
    hasMore: skip + items.length < total,
  };
}

async function createPostComment({ userDoc, postId, content }) {
  const objPostId = assertValidObjectId(postId, "postId");
  const cleanContent = validateCommentContent(content);

  const postExists = await CommunityPost.exists({
    _id: objPostId,
    status: "active",
  });
  if (!postExists) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }

  const created = await CommunityComment.create({
    postId: objPostId,
    authorId: userDoc._id,
    content: cleanContent,
  });

  const [exactCommentCount, xpSummary] = await Promise.all([
    CommunityComment.countDocuments({ postId: objPostId }),
    syncUserCommunityXp(userDoc._id),
  ]);
  await CommunityPost.updateOne(
    { _id: objPostId },
    { $set: { commentCount: exactCommentCount } }
  );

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
    comment: serializeComment(hydrated, { currentUserId: userDoc._id }),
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

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { postId } = await params;
      const { searchParams } = new URL(request.url);
      const page = Number(searchParams.get("page") || 1);
      const limit = Number(searchParams.get("limit") || 20);
      const data = await listPostComments({
        userDoc: user,
        postId,
        page,
        limit,
      });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/community/posts/[postId]/comments ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 25 });
    if (auth.error) return auth.error;
    const { user, params } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      enforceUserActionRateLimit(user, "create-comment", 15);
      const { postId } = await params;
      const body = await readJson(request);
      const data = await createPostComment({
        userDoc: user,
        postId,
        content: body?.content,
      });
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/v1/community/posts/[postId]/comments ERROR:", error, "Request failed.");
  }
}
