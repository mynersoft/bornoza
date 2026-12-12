import mongoose from "mongoose";
import { runBounded } from "../../lib/db.js";
import { AppError } from "../../lib/errors.js";
import {
  COMMUNITY_XP_RULES,
  DEFAULT_FEED_LIMIT,
  MAX_FEED_LIMIT,
  buildStudentProfilePath,
  computeCommunityXp,
  getCommunityLevelInfo,
  normalizeUsernameInput,
  validateCommentContent,
  validatePostContent,
  validateUsernameFormat,
} from "../../lib/communityUtils.js";
import CommunityComment from "../../models/CommunityComment.js";
import CommunityLike from "../../models/CommunityLike.js";
import CommunityPost from "../../models/CommunityPost.js";
import User from "../../models/User.js";
import { ensureUserUsername } from "../auth/auth.service.js";

function assertValidObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

function serializeCommunityStats(stats = {}) {
  return {
    postsCount: Math.max(0, Number(stats?.postsCount || 0)),
    commentsCount: Math.max(0, Number(stats?.commentsCount || 0)),
    likesGivenCount: Math.max(0, Number(stats?.likesGivenCount || 0)),
    likesReceivedCount: Math.max(0, Number(stats?.likesReceivedCount || 0)),
  };
}

function serializeAuthor(authorDoc, fallbackId) {
  if (authorDoc && typeof authorDoc === "object" && authorDoc._id) {
    const xp = Math.max(0, Number(authorDoc.communityXp || 0));
    const username = normalizeUsernameInput(authorDoc.username || "") || null;
    return {
      id: String(authorDoc._id),
      name: authorDoc.name || "Learner",
      username,
      profileUrl: buildStudentProfilePath(username),
      photoUrl: authorDoc.photoUrl || null,
      communityXp: xp,
      communityLevel: getCommunityLevelInfo(xp),
    };
  }
  return {
    id: String(fallbackId || ""),
    name: "Learner",
    username: null,
    profileUrl: null,
    photoUrl: null,
    communityXp: 0,
    communityLevel: getCommunityLevelInfo(0),
  };
}

function serializeProfileSummary(userDoc) {
  const xp = Math.max(0, Number(userDoc?.communityXp || 0));
  const username = normalizeUsernameInput(userDoc?.username || "") || null;
  return {
    id: String(userDoc._id),
    name: userDoc.name || "Learner",
    username,
    profileUrl: buildStudentProfilePath(username),
    photoUrl: userDoc.photoUrl || null,
    communityXp: xp,
    communityLevel: getCommunityLevelInfo(xp),
    communityStats: serializeCommunityStats(userDoc.communityStats),
  };
}

async function ensureAuthorsSynced(docs = [], { isUserDocs = false, minExpectedXp = 0 } = {}) {
  const toSyncMap = new Map();
  for (const item of docs) {
    const userObj = isUserDocs ? item : item?.authorId;
    if (!userObj || typeof userObj !== "object" || !userObj._id) continue;
    const currentXp = Number(userObj.communityXp || 0);
    const needsXpSync =
      typeof userObj.communityXp !== "number" ||
      !userObj.communityStats ||
      (minExpectedXp > 0 && currentXp < minExpectedXp);
    const needsUsername = !userObj.username;
    if (needsXpSync || needsUsername) {
      const key = String(userObj._id);
      if (!toSyncMap.has(key)) toSyncMap.set(key, []);
      toSyncMap.get(key).push(userObj);
    }
  }
  if (toSyncMap.size === 0) return;

  await runBounded(
    Array.from(toSyncMap.entries()).map(([authorId, userRefs]) => async () => {
      const synced = await syncUserCommunityXp(authorId).catch(() => null);
      if (!synced) return;
      for (const ref of userRefs) {
        ref.name = synced.name || ref.name;
        ref.username = synced.username || ref.username;
        ref.communityXp = synced.communityXp;
        ref.communityStats = synced.communityStats;
      }
    }),
    3
  );
}

export async function syncUserCommunityXp(userId) {
  const objId = assertValidObjectId(userId, "userId");

  const [activePosts, commentsCount, likesGivenCount] = await Promise.all([
    CommunityPost.find({ authorId: objId, status: "active" }).select("_id").lean(),
    CommunityComment.countDocuments({ authorId: objId }),
    CommunityLike.countDocuments({ userId: objId }),
  ]);

  const activePostIds = activePosts.map((p) => p._id);
  const likesReceivedCount =
    activePostIds.length > 0
      ? await CommunityLike.countDocuments({
          postId: { $in: activePostIds },
          userId: { $ne: objId },
        })
      : 0;

  const stats = {
    postsCount: activePosts.length,
    commentsCount,
    likesGivenCount,
    likesReceivedCount,
  };
  const xp = computeCommunityXp(stats);

  let updated = await User.findByIdAndUpdate(
    objId,
    {
      $set: {
        communityXp: xp,
        communityStats: stats,
      },
    },
    { new: true }
  )
    .select("_id name username email photoUrl communityXp communityStats")
    .lean();

  if (!updated) return null;
  if (!updated.username) {
    const username = await ensureUserUsername(updated).catch(() => null);
    if (username) updated = { ...updated, username };
  }

  return serializeProfileSummary(updated);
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

export async function createCommunityPost({ userDoc, content }) {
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

export async function togglePostLike({ userDoc, postId }) {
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

export async function getCommunityLeaderboard({ userDoc, limit = 20 }) {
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

export async function getCommunityUserProfile({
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
