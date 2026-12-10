import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import {
  DEFAULT_FEED_LIMIT,
  MAX_FEED_LIMIT,
  validateCommentContent,
  validatePostContent,
} from "../../lib/communityUtils.js";
import CommunityComment from "../../models/CommunityComment.js";
import CommunityLike from "../../models/CommunityLike.js";
import CommunityPost from "../../models/CommunityPost.js";

function assertValidObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

function serializeAuthor(authorDoc, fallbackId) {
  if (authorDoc && typeof authorDoc === "object" && authorDoc._id) {
    return {
      id: String(authorDoc._id),
      name: authorDoc.name || "Learner",
      photoUrl: authorDoc.photoUrl || null,
    };
  }
  return {
    id: String(fallbackId || ""),
    name: "Learner",
    photoUrl: null,
  };
}

function serializePost(postDoc, { currentUserId, likedSet = new Set() }) {
  const authorIdStr = String(postDoc.authorId?._id || postDoc.authorId || "");
  const postIdStr = String(postDoc._id);
  const createdMs = postDoc.createdAt ? new Date(postDoc.createdAt).getTime() : 0;
  const updatedMs = postDoc.updatedAt ? new Date(postDoc.updatedAt).getTime() : 0;

  return {
    id: postIdStr,
    content: postDoc.content,
    likeCount: Math.max(0, Number(postDoc.likeCount || 0)),
    commentCount: Math.max(0, Number(postDoc.commentCount || 0)),
    likedByMe: likedSet.has(postIdStr),
    isOwner: Boolean(currentUserId && authorIdStr === String(currentUserId)),
    edited: Boolean(updatedMs && createdMs && updatedMs - createdMs > 2000),
    createdAt: postDoc.createdAt,
    updatedAt: postDoc.updatedAt,
    author: serializeAuthor(postDoc.authorId, authorIdStr),
  };
}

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

export async function listCommunityFeed({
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

  const [posts, total] = await Promise.all([
    CommunityPost.find(filter)
      .sort({ createdAt: -1, _id: -1 })
      .skip(skip)
      .limit(safeLimit)
      .populate("authorId", "name photoUrl")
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
  const items = posts.map((p) =>
    serializePost(p, { currentUserId: userDoc._id, likedSet })
  );

  return {
    items,
    page: safePage,
    limit: safeLimit,
    total,
    hasMore: skip + items.length < total,
  };
}

export async function createCommunityPost({ userDoc, content }) {
  const cleanContent = validatePostContent(content);

  const created = await CommunityPost.create({
    authorId: userDoc._id,
    content: cleanContent,
    likeCount: 0,
    commentCount: 0,
    status: "active",
  });

  const hydrated = {
    ...created.toObject(),
    authorId: {
      _id: userDoc._id,
      name: userDoc.name,
      photoUrl: userDoc.photoUrl || null,
    },
  };

  return serializePost(hydrated, {
    currentUserId: userDoc._id,
    likedSet: new Set(),
  });
}

export async function editCommunityPost({ userDoc, postId, content }) {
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
    .populate("authorId", "name photoUrl")
    .lean();

  if (!updated) {
    throw new AppError(404, "POST_NOT_FOUND", "Post not found.");
  }

  const liked = await CommunityLike.exists({
    postId: objPostId,
    userId: userDoc._id,
  });

  return serializePost(updated, {
    currentUserId: userDoc._id,
    likedSet: liked ? new Set([String(objPostId)]) : new Set(),
  });
}

export async function deleteCommunityPost({ userDoc, postId }) {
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

  await Promise.all([
    CommunityPost.updateOne(
      { _id: objPostId, authorId: userDoc._id },
      { $set: { status: "deleted", likeCount: 0, commentCount: 0 } }
    ),
    CommunityLike.deleteMany({ postId: objPostId }),
    CommunityComment.deleteMany({ postId: objPostId }),
  ]);

  return { deleted: true, postId: String(objPostId) };
}

export async function togglePostLike({ userDoc, postId }) {
  const objPostId = assertValidObjectId(postId, "postId");

  const postExists = await CommunityPost.exists({
    _id: objPostId,
    status: "active",
  });
  if (!postExists) {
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

  return {
    postId: String(objPostId),
    likedByMe,
    likeCount: exactLikeCount,
  };
}

export async function listPostComments({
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
      .populate("authorId", "name photoUrl")
      .lean(),
    CommunityComment.countDocuments(filter),
  ]);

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

export async function createPostComment({ userDoc, postId, content }) {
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

  const exactCommentCount = await CommunityComment.countDocuments({
    postId: objPostId,
  });
  await CommunityPost.updateOne(
    { _id: objPostId },
    { $set: { commentCount: exactCommentCount } }
  );

  const hydrated = {
    ...created.toObject(),
    authorId: {
      _id: userDoc._id,
      name: userDoc.name,
      photoUrl: userDoc.photoUrl || null,
    },
  };

  return {
    comment: serializeComment(hydrated, { currentUserId: userDoc._id }),
    commentCount: exactCommentCount,
  };
}

export async function deletePostComment({ userDoc, postId, commentId }) {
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

  const exactCommentCount = await CommunityComment.countDocuments({
    postId: objPostId,
  });
  await CommunityPost.updateOne(
    { _id: objPostId },
    { $set: { commentCount: exactCommentCount } }
  );

  return {
    deleted: true,
    postId: String(objPostId),
    commentId: String(objCommentId),
    commentCount: exactCommentCount,
  };
}
