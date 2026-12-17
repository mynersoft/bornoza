import mongoose from "mongoose";
import {
  buildStudentProfilePath,
  computeCommunityXp,
  getCommunityLevelInfo,
  normalizeUsernameInput,
} from "./communityUtils.js";
import { runBounded } from "./connectDB.js";
import { AppError } from "./errors.js";
import { ensureUserUsername } from "./routeAuth.js";
import CommunityComment from "../models/CommunityComment.js";
import CommunityLike from "../models/CommunityLike.js";
import CommunityPost from "../models/CommunityPost.js";
import User from "../models/User.js";

export function assertValidObjectId(id, label = "ID") {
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

export function serializeAuthor(authorDoc, fallbackId) {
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

export function serializeProfileSummary(userDoc) {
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

export async function ensureAuthorsSynced(docs = [], { isUserDocs = false, minExpectedXp = 0 } = {}) {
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

export function serializePost(postDoc, { currentUserId, likedSet = new Set() }) {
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
