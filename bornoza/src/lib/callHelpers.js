import mongoose from "mongoose";
import {
  MAX_CALL_VISIT_CLOCK_SKEW_SECONDS,
  MAX_CONNECTED_CALL_SECONDS,
  applyConnectedSecondsToTalkRecords,
  buildCallEndedPushPayload,
  buildCallInvitePushPayload,
  buildClientJoinTransportConfig,
  collectTalkRoomMemberIds,
  isOneOnOneCallMode,
} from "./callProvider.js";
import { extractInvalidFcmTokens } from "./chatNotifications.js";
import { AppError } from "./errors.js";
import { adminMessaging } from "./routeAuth.js";
import CallRoom from "../models/CallRoom.js";
import ChatPresence from "../models/ChatPresence.js";
import ChatRoom from "../models/ChatRoom.js";
import User from "../models/User.js";

const RINGING_TIMEOUT_MS = 65_000;

const RANDOM_RINGING_TIMEOUT_MS = 25_000;

export const PARTICIPANT_HEARTBEAT_TTL_MS = 35_000;

const EMPTY_ROOM_GRACE_MS = 90_000;

export const ONLINE_PRESENCE_WINDOW_MS = 180_000;

export async function collectOnlineUserIdSet(presenceCutoff) {
  const [presenceDocs, activeUsers] = await Promise.all([
    ChatPresence.find({ lastSeenAt: { $gte: presenceCutoff } })
      .select("userId")
      .lean(),
    User.find({
      status: "active",
      lastActiveAt: { $gte: presenceCutoff },
    })
      .select("_id")
      .limit(500)
      .lean(),
  ]);
  const onlineIds = new Set();
  for (const p of presenceDocs) {
    if (p?.userId) onlineIds.add(String(p.userId));
  }
  for (const u of activeUsers) {
    if (u?._id) onlineIds.add(String(u._id));
  }
  return onlineIds;
}

export function isUserActivelyInAnotherRoom(rooms = [], userIdStr, excludeRoomId = null) {
  if (!userIdStr) return false;
  const excl = excludeRoomId ? String(excludeRoomId) : null;
  for (const r of rooms || []) {
    if (!r) continue;
    if (excl && String(r._id) === excl) continue;
    const status = String(r.status || "");
    if (status !== "ringing" && status !== "active") continue;
    const parts = Array.isArray(r.participants) ? r.participants : [];
    if (parts.some((p) => String(p?.userId) === userIdStr)) return true;
    if (status === "ringing" && String(r.hostUserId) === userIdStr) return true;
    if (
      isOneOnOneCallMode(r.mode) &&
      status === "active" &&
      parts.length > 0 &&
      String(r.targetUserId) === userIdStr
    ) {
      return true;
    }
  }
  return false;
}

export function assertCallObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

export function userBadgeLabel(userDoc) {
  if (!userDoc) return "Student";
  if (userDoc.role === "admin") return "Admin";
  if (userDoc.learningLevel) {
    return userDoc.learningLevel.charAt(0).toUpperCase() + userDoc.learningLevel.slice(1);
  }
  return "Student";
}

export function isRoomMemberOrInvited(room, userIdStr) {
  if (!room || !userIdStr) return false;
  if (String(room.hostUserId) === userIdStr) return true;
  if (room.targetUserId && String(room.targetUserId) === userIdStr) return true;
  if ((room.memberIds || []).some((id) => String(id) === userIdStr)) return true;
  if ((room.invitedUserIds || []).some((id) => String(id) === userIdStr)) return true;
  if ((room.participants || []).some((p) => String(p.userId) === userIdStr)) return true;
  return false;
}

const UNCONNECTED_STATUS_SET = new Set(["ringing", "missed", "declined"]);
const UNCONNECTED_REASON_SET = new Set(["cancelled", "declined", "no_answer"]);

export function recordRoomConnectedTime(
  room,
  userId,
  reportedSeconds,
  { now = new Date(), allowEndedGraceMs = 120_000 } = {}
) {
  if (!room || !userId) return { updated: false, deltaSeconds: 0 };
  const rawNum = Number(reportedSeconds);
  if (!Number.isFinite(rawNum) || rawNum < 1) return { updated: false, deltaSeconds: 0 };

  const status = String(room.status || "").toLowerCase();
  const endedReason = String(room.endedReason || "").toLowerCase();
  if (UNCONNECTED_STATUS_SET.has(status) || UNCONNECTED_REASON_SET.has(endedReason)) {
    return { updated: false, deltaSeconds: 0 };
  }

  const nowDate = now instanceof Date ? now : new Date(now);
  const nowMs = nowDate.getTime();
  const uid = String(userId);
  const participants = Array.isArray(room.participants) ? room.participants : [];
  const participant = participants.find((p) => String(p?.userId || "") === uid);
  const existingRec = (Array.isArray(room.talkRecords) ? room.talkRecords : []).find(
    (entry) => String(entry?.userId || "") === uid
  );
  const isEnded = status === "ended";

  if (isEnded) {
    const endedMs = room.endedAt ? new Date(room.endedAt).getTime() : 0;
    if (!endedMs || !Number.isFinite(endedMs) || nowMs - endedMs > allowEndedGraceMs) {
      return { updated: false, deltaSeconds: 0 };
    }
    if (!room.everConnected) {
      return { updated: false, deltaSeconds: 0 };
    }
    if (!participant && !existingRec && !isRoomMemberOrInvited(room, uid)) {
      return { updated: false, deltaSeconds: 0 };
    }
  } else {
    if (!participant) return { updated: false, deltaSeconds: 0 };
    if (!room.everConnected && participants.length < 2) {
      return { updated: false, deltaSeconds: 0 };
    }
    if (participants.length >= 2) {
      room.everConnected = true;
      if (!room.connectedAt) room.connectedAt = nowDate;
    }
  }

  const visitId = isOneOnOneCallMode(room.mode)
    ? String(room._id)
    : participant?.joinedAt
      ? String(new Date(participant.joinedAt).getTime())
      : existingRec?.currentVisitId || String(room._id);

  const joinedMs = participant?.joinedAt ? new Date(participant.joinedAt).getTime() : NaN;
  const connectedAtMs = room.connectedAt ? new Date(room.connectedAt).getTime() : NaN;
  const startedAtMs = room.startedAt ? new Date(room.startedAt).getTime() : NaN;
  let anchorMs = NaN;
  if (Number.isFinite(joinedMs) && Number.isFinite(connectedAtMs)) {
    anchorMs = Math.max(joinedMs, connectedAtMs);
  } else if (Number.isFinite(joinedMs)) {
    anchorMs = joinedMs;
  } else if (Number.isFinite(connectedAtMs)) {
    anchorMs = connectedAtMs;
  } else if (Number.isFinite(startedAtMs)) {
    anchorMs = startedAtMs;
  }

  const endCapMs =
    isEnded && room.endedAt && Number.isFinite(new Date(room.endedAt).getTime())
      ? Math.min(nowMs, new Date(room.endedAt).getTime())
      : nowMs;
  const maxVisitSeconds = Number.isFinite(anchorMs)
    ? Math.max(
        0,
        Math.min(
          MAX_CONNECTED_CALL_SECONDS,
          Math.ceil(Math.max(0, endCapMs - anchorMs) / 1000) + MAX_CALL_VISIT_CLOCK_SKEW_SECONDS
        )
      )
    : MAX_CONNECTED_CALL_SECONDS;

  const result = applyConnectedSecondsToTalkRecords(room.talkRecords || [], {
    userId,
    visitId,
    reportedSeconds: rawNum,
    maxVisitSeconds,
    now: nowDate,
  });

  if (!result.updated) {
    return { updated: false, deltaSeconds: 0 };
  }

  room.talkRecords = result.records;
  room.everConnected = true;
  if (!room.connectedAt) room.connectedAt = nowDate;
  room.connectedSeconds = Math.max(
    Number(room.connectedSeconds || 0),
    Number(result.record?.connectedSeconds || 0)
  );
  return { updated: true, deltaSeconds: result.deltaSeconds };
}

export async function hydrateRoomMembersMap(rooms = []) {
  const idSet = new Set();
  for (const room of rooms || []) {
    if (!room || isOneOnOneCallMode(room.mode)) continue;
    for (const mid of collectTalkRoomMemberIds(room)) {
      if (mongoose.Types.ObjectId.isValid(mid)) idSet.add(mid);
    }
  }
  if (idSet.size === 0) return new Map();
  const users = await User.find({
    _id: { $in: Array.from(idSet).map((id) => new mongoose.Types.ObjectId(id)) },
    status: "active",
  })
    .select("_id name learningLevel role")
    .lean();
  return new Map(users.map((u) => [String(u._id), u]));
}

export async function ensureLinkedChatRoom(room, actorUserDoc) {
  const memberIdStrs = collectTalkRoomMemberIds(room);
  const memberObjectIds = memberIdStrs
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (room.linkedChatRoomId) {
    const existingChat = await ChatRoom.findById(room.linkedChatRoomId).select("_id memberIds").lean();
    if (existingChat) {
      if (memberObjectIds.length > 0) {
        await ChatRoom.updateOne(
          { _id: existingChat._id },
          {
            $addToSet: { memberIds: { $each: memberObjectIds } },
            $set: { maxMembers: Math.max(20, Number(room.maxParticipants || 20)) },
          }
        ).catch(() => {});
      }
      return existingChat._id;
    }
  }

  const createdChat = await ChatRoom.create({
    name: String(room.title || "Bornoza Talk Room").slice(0, 60),
    slug: `talk-${String(room._id)}-${Date.now().toString(36)}`,
    description: String(room.topic || "Bornoza Talk Room").slice(0, 200),
    avatarEmoji: "🎙️",
    roomType: "group",
    createdBy: room.hostUserId || actorUserDoc?._id || null,
    memberIds: memberObjectIds,
    maxMembers: Math.max(20, Number(room.maxParticipants || 20)),
    isDefault: false,
  });

  room.linkedChatRoomId = createdChat._id;
  if (typeof room.save === "function") {
    await room.save();
  } else {
    await CallRoom.updateOne({ _id: room._id }, { $set: { linkedChatRoomId: createdChat._id } });
  }
  return createdChat._id;
}

export function serializeCallRoom(room, currentUserIdStr, memberUserMap = new Map()) {
  const uid = String(currentUserIdStr || "");
  const isHost = String(room.hostUserId) === uid;
  const participants = (room.participants || []).map((p) => ({
    userId: String(p.userId),
    name: p.name || "Learner",
    badge: p.badge || "Student",
    audioMuted: Boolean(p.audioMuted),
    videoEnabled: p.videoEnabled !== false,
    isSelf: String(p.userId) === uid,
  }));

  let displayTitle = room.title;
  if (isOneOnOneCallMode(room.mode)) {
    displayTitle = isHost
      ? room.targetName || room.title || "Video Call"
      : room.hostName || room.title || "Video Call";
  }

  const canSeeRoomCode =
    room.mode === "group_private" && isRoomMemberOrInvited(room, uid);

  const memberIds = isOneOnOneCallMode(room.mode)
    ? [String(room.hostUserId), room.targetUserId ? String(room.targetUserId) : ""]
        .filter(Boolean)
    : collectTalkRoomMemberIds(room);

  const participantById = new Map(participants.map((p) => [p.userId, p]));
  const members = memberIds.map((mid) => {
    const userDoc = memberUserMap.get(mid);
    const activeParticipant = participantById.get(mid);
    const fallbackName =
      mid === String(room.hostUserId)
        ? room.hostName || "Learner"
        : mid === String(room.targetUserId || "")
          ? room.targetName || "Learner"
          : "Learner";
    return {
      userId: mid,
      name: userDoc?.name || activeParticipant?.name || fallbackName,
      badge: userDoc ? userBadgeLabel(userDoc) : activeParticipant?.badge || "Student",
      isHost: mid === String(room.hostUserId),
      isSelf: mid === uid,
    };
  });

  const defaultMax = isOneOnOneCallMode(room.mode) ? 2 : 20;

  return {
    id: String(room._id),
    mode: room.mode,
    isRandom: room.mode === "random",
    visibility: room.visibility,
    title: displayTitle,
    topic: room.topic || "",
    learningLevel: room.learningLevel || "all",
    hostUserId: String(room.hostUserId),
    hostName: room.hostName || "Learner",
    targetUserId: room.targetUserId ? String(room.targetUserId) : null,
    targetName: room.targetName || "",
    roomCode: canSeeRoomCode ? room.roomCode || "" : "",
    status: room.status,
    endedReason: room.endedReason || "",
    provider: room.provider || "free_p2p",
    maxParticipants: room.maxParticipants || defaultMax,
    participantCount: participants.length,
    participants,
    chatRoomId: room.linkedChatRoomId ? String(room.linkedChatRoomId) : null,
    memberIds,
    memberCount: memberIds.length,
    members,
    isMember: memberIds.includes(uid),
    callActive: participants.length > 0,
    isHost,
    isJoined: participants.some((p) => p.userId === uid),
    startedAt: room.startedAt ? new Date(room.startedAt).toISOString() : null,
    createdAt: room.createdAt ? new Date(room.createdAt).toISOString() : new Date().toISOString(),
    updatedAt: room.updatedAt ? new Date(room.updatedAt).toISOString() : new Date().toISOString(),
  };
}

const STALE_CLEANUP_COOLDOWN_MS = 30_000;

let lastStaleCleanupAt = 0;

let staleCleanupInFlight = null;

export async function cleanupStaleCalls({ force = false } = {}) {
  const bypassThrottle = force || process.env.NODE_ENV === "test";
  const now = Date.now();
  if (!bypassThrottle && staleCleanupInFlight) {
    return staleCleanupInFlight;
  }
  if (!bypassThrottle && now - lastStaleCleanupAt < STALE_CLEANUP_COOLDOWN_MS) {
    return;
  }

  const runCleanup = async () => {
    const ts = Date.now();
    const ringCutoff = new Date(ts - RINGING_TIMEOUT_MS);
    const randomRingCutoff = new Date(ts - RANDOM_RINGING_TIMEOUT_MS);
    const participantCutoff = new Date(ts - PARTICIPANT_HEARTBEAT_TTL_MS);
    const emptyCutoff = new Date(ts - EMPTY_ROOM_GRACE_MS);

    await Promise.all([
      CallRoom.updateMany(
        { mode: "direct", status: "ringing", createdAt: { $lt: ringCutoff } },
        {
          $set: {
            status: "missed",
            endedReason: "no_answer",
            endedAt: new Date(ts),
            participants: [],
          },
        }
      ),
      CallRoom.updateMany(
        { mode: "random", status: "ringing", createdAt: { $lt: randomRingCutoff } },
        {
          $set: {
            status: "missed",
            endedReason: "no_answer",
            endedAt: new Date(ts),
            participants: [],
          },
        }
      ),
      CallRoom.updateMany(
        {
          status: "active",
          "participants.lastHeartbeatAt": { $lt: participantCutoff },
        },
        {
          $pull: {
            participants: { lastHeartbeatAt: { $lt: participantCutoff } },
          },
        }
      ),
    ]);

    await CallRoom.updateMany(
      {
        mode: { $in: ["direct", "random"] },
        status: "active",
        participants: { $size: 0 },
        updatedAt: { $lt: emptyCutoff },
      },
      {
        $set: {
          status: "ended",
          endedReason: "idle_timeout",
          endedAt: new Date(ts),
        },
      }
    );

    lastStaleCleanupAt = Date.now();
  };

  if (bypassThrottle) {
    return runCleanup();
  }

  staleCleanupInFlight = runCleanup().finally(() => {
    staleCleanupInFlight = null;
  });
  return staleCleanupInFlight;
}

export async function dispatchIncomingCallPush({ room, targetUserId, callerName }) {
  try {
    const target = await User.findOne({
      _id: targetUserId,
      status: "active",
      "fcmTokens.0": { $exists: true },
    })
      .select("fcmTokens")
      .lean();
    const tokens = Array.isArray(target?.fcmTokens)
      ? Array.from(new Set(target.fcmTokens.filter(Boolean)))
      : [];
    if (!tokens.length) return;

    const messaging = adminMessaging();
    const dataPayload = buildCallInvitePushPayload({ room, callerName });
    const batchRes = await messaging.sendEachForMulticast({
      tokens: tokens.slice(0, 50),
      data: dataPayload,
      android: {
        priority: "high",
      },
    });
    const invalidTokens = extractInvalidFcmTokens(tokens.slice(0, 50), batchRes);
    if (invalidTokens.length) {
      await User.updateMany(
        { fcmTokens: { $in: invalidTokens } },
        { $pullAll: { fcmTokens: invalidTokens } }
      );
    }
  } catch (err) {
    console.warn("FCM call invite push skipped:", err?.message || err);
  }
}

export async function dispatchCallEndedPush({ targetUserIds = [], roomId, reason = "ended", actorName = "" }) {
  try {
    const cleanIds = Array.from(
      new Set((targetUserIds || []).map((id) => String(id || "").trim()).filter(Boolean))
    );
    if (!cleanIds.length || !roomId) return;

    const targets = await User.find({
      _id: { $in: cleanIds },
      status: "active",
      "fcmTokens.0": { $exists: true },
    })
      .select("fcmTokens")
      .lean();
    const tokens = Array.from(
      new Set(
        targets.flatMap((t) => (Array.isArray(t?.fcmTokens) ? t.fcmTokens : [])).filter(Boolean)
      )
    );
    if (!tokens.length) return;

    const messaging = adminMessaging();
    const dataPayload = buildCallEndedPushPayload({ roomId, reason, actorName });
    const batchRes = await messaging.sendEachForMulticast({
      tokens: tokens.slice(0, 50),
      data: dataPayload,
      android: {
        priority: "high",
      },
    });
    const invalidTokens = extractInvalidFcmTokens(tokens.slice(0, 50), batchRes);
    if (invalidTokens.length) {
      await User.updateMany(
        { fcmTokens: { $in: invalidTokens } },
        { $pullAll: { fcmTokens: invalidTokens } }
      );
    }
  } catch (err) {
    console.warn("FCM call ended push skipped:", err?.message || err);
  }
}

export async function joinRoomDocument(userDoc, room, { audioMuted = false, videoEnabled = true } = {}) {
  const uid = String(userDoc._id);
  const now = new Date();
  const otherRooms = await CallRoom.find({
    _id: { $ne: room._id },
    status: { $in: ["ringing", "active"] },
  })
    .select("_id mode status hostUserId targetUserId participants.userId")
    .lean();
  if (isUserActivelyInAnotherRoom(otherRooms, uid, room._id)) {
    throw new AppError(
      409,
      "CALLER_BUSY",
      "You are already in another call. End your current call first."
    );
  }

  const activeParticipants = (room.participants || []).filter(
    (p) => Date.now() - new Date(p.lastHeartbeatAt || now).getTime() <= PARTICIPANT_HEARTBEAT_TTL_MS
  );
  room.participants = activeParticipants;

  const defaultMax = isOneOnOneCallMode(room.mode) ? 2 : 20;
  const existingIdx = room.participants.findIndex((p) => String(p.userId) === uid);
  if (existingIdx < 0 && room.participants.length >= (room.maxParticipants || defaultMax)) {
    throw new AppError(409, "ROOM_FULL", "This call room is currently full.");
  }

  if (existingIdx >= 0) {
    room.participants[existingIdx].audioMuted = Boolean(audioMuted);
    room.participants[existingIdx].videoEnabled = videoEnabled !== false;
    room.participants[existingIdx].lastHeartbeatAt = now;
  } else {
    room.participants.push({
      userId: userDoc._id,
      name: userDoc.name || "Learner",
      badge: userBadgeLabel(userDoc),
      audioMuted: Boolean(audioMuted),
      videoEnabled: videoEnabled !== false,
      joinedAt: now,
      lastHeartbeatAt: now,
    });
  }

  if (!isOneOnOneCallMode(room.mode)) {
    if (!Array.isArray(room.memberIds)) room.memberIds = [];
    if (!room.memberIds.some((id) => String(id) === uid)) {
      if (room.memberIds.length < (room.maxParticipants || 20)) {
        room.memberIds.push(userDoc._id);
      }
    }
    if (room.mode === "group_private" && !(room.invitedUserIds || []).some((id) => String(id) === uid)) {
      room.invitedUserIds.push(userDoc._id);
    }
    if (room.linkedChatRoomId) {
      await ChatRoom.updateOne(
        { _id: room.linkedChatRoomId },
        { $addToSet: { memberIds: userDoc._id } }
      ).catch(() => {});
    }
  }
  if (isOneOnOneCallMode(room.mode) && room.status === "ringing" && String(room.targetUserId) === uid) {
    room.status = "active";
    room.startedAt = now;
  }
  if (room.participants.length >= 2) {
    room.everConnected = true;
    if (!room.connectedAt) room.connectedAt = now;
  }

  await room.save();
  void User.updateOne(
    { _id: userDoc._id },
    { $set: { randomSearchExpiresAt: null, lastActiveAt: now } }
  ).catch(() => {});
  const plain = room.toObject();
  const memberUserMap = isOneOnOneCallMode(plain.mode)
    ? new Map()
    : await hydrateRoomMembersMap([plain]);
  return {
    room: serializeCallRoom(plain, uid, memberUserMap),
    transport: buildClientJoinTransportConfig({ room: plain, user: userDoc, env: process.env }),
  };
}
