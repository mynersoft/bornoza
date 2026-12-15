import mongoose from "mongoose";
import { AppError } from "../../lib/errors.js";
import { adminMessaging } from "../../lib/firebaseAdmin.js";
import { extractInvalidFcmTokens } from "../../lib/chatNotifications.js";
import {
  buildCallEndedPushPayload,
  buildCallInvitePushPayload,
  buildClientJoinTransportConfig,
  collectBusyUserIdsFromRooms,
  collectTalkRoomMemberIds,
  generateSecureRoomCode,
  isOneOnOneCallMode,
  normalizeRoomCode,
  normalizeTalkRoomCapacity,
  pickRandomFreeCandidate,
  resolveCallProviderConfig,
} from "../../lib/callProvider.js";
import CallRoom from "../../models/CallRoom.js";
import CallSignal from "../../models/CallSignal.js";
import ChatPresence from "../../models/ChatPresence.js";
import ChatRoom from "../../models/ChatRoom.js";
import User from "../../models/User.js";
import { getRoomMessages, sendChatMessage } from "../chat/chat.service.js";

const RINGING_TIMEOUT_MS = 65_000;
const RANDOM_RINGING_TIMEOUT_MS = 25_000;
const PARTICIPANT_HEARTBEAT_TTL_MS = 35_000;
const EMPTY_ROOM_GRACE_MS = 90_000;
const ONLINE_PRESENCE_WINDOW_MS = 180_000;
const RANDOM_SEARCH_QUEUE_TTL_MS = 25_000;
const VALID_SIGNAL_TYPES = new Set(["offer", "answer", "ice", "renegotiate", "bye"]);
const VALID_LEVELS = new Set(["all", "beginner", "intermediate", "advanced"]);

async function collectOnlineUserIdSet(presenceCutoff) {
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

function isUserActivelyInAnotherRoom(rooms = [], userIdStr, excludeRoomId = null) {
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

function userBadgeLabel(userDoc) {
  if (!userDoc) return "Student";
  if (userDoc.role === "admin") return "Admin";
  if (userDoc.learningLevel) {
    return userDoc.learningLevel.charAt(0).toUpperCase() + userDoc.learningLevel.slice(1);
  }
  return "Student";
}

function isRoomMemberOrInvited(room, userIdStr) {
  if (!room || !userIdStr) return false;
  if (String(room.hostUserId) === userIdStr) return true;
  if (room.targetUserId && String(room.targetUserId) === userIdStr) return true;
  if ((room.memberIds || []).some((id) => String(id) === userIdStr)) return true;
  if ((room.invitedUserIds || []).some((id) => String(id) === userIdStr)) return true;
  if ((room.participants || []).some((p) => String(p.userId) === userIdStr)) return true;
  return false;
}

async function hydrateRoomMembersMap(rooms = []) {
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

async function ensureLinkedChatRoom(room, actorUserDoc) {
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

function serializeCallRoom(room, currentUserIdStr, memberUserMap = new Map()) {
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

async function dispatchIncomingCallPush({ room, targetUserId, callerName }) {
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

async function dispatchCallEndedPush({ targetUserIds = [], roomId, reason = "ended", actorName = "" }) {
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

export async function getCallProviderConfigForUser() {
  return {
    config: resolveCallProviderConfig(process.env),
  };
}

export async function listCallLobby(userDoc) {
  await cleanupStaleCalls();
  const uid = String(userDoc._id);
  const providerConfig = resolveCallProviderConfig(process.env);

  const [publicRooms, privateRooms, directCalls] = await Promise.all([
    CallRoom.find({
      mode: "group_public",
      status: "active",
    })
      .sort({ updatedAt: -1 })
      .limit(30)
      .lean(),
    CallRoom.find({
      mode: "group_private",
      status: "active",
      $or: [
        { hostUserId: userDoc._id },
        { memberIds: userDoc._id },
        { invitedUserIds: userDoc._id },
        { "participants.userId": userDoc._id },
      ],
    })
      .sort({ updatedAt: -1 })
      .limit(20)
      .lean(),
    CallRoom.find({
      mode: { $in: ["direct", "random"] },
      $or: [{ hostUserId: userDoc._id }, { targetUserId: userDoc._id }],
    })
      .sort({ updatedAt: -1 })
      .limit(15)
      .lean(),
  ]);

  const memberUserMap = await hydrateRoomMembersMap([...publicRooms, ...privateRooms]);
  const incomingInvites = directCalls
    .filter((r) => r.status === "ringing" && String(r.targetUserId) === uid)
    .map((r) => serializeCallRoom(r, uid));

  return {
    config: providerConfig,
    publicRooms: publicRooms.map((r) => serializeCallRoom(r, uid, memberUserMap)),
    privateRooms: privateRooms.map((r) => serializeCallRoom(r, uid, memberUserMap)),
    directCalls: directCalls.map((r) => serializeCallRoom(r, uid)),
    incomingInvites,
  };
}

export async function getIncomingInvites(userDoc) {
  await cleanupStaleCalls();
  const uid = String(userDoc._id);
  const invites = await CallRoom.find({
    mode: { $in: ["direct", "random"] },
    targetUserId: userDoc._id,
    status: "ringing",
  })
    .sort({ createdAt: -1 })
    .limit(5)
    .lean();

  return {
    serverTime: new Date().toISOString(),
    invites: invites.map((r) => serializeCallRoom(r, uid)),
  };
}

async function generateUniqueRoomCode() {
  for (let attempt = 0; attempt < 6; attempt += 1) {
    const candidate = generateSecureRoomCode(6);
    const exists = await CallRoom.exists({
      roomCode: candidate,
      status: { $in: ["active", "ringing"] },
    });
    if (!exists) return candidate;
  }
  return generateSecureRoomCode(8);
}

export async function createCallRoom(userDoc, body = {}) {
  await cleanupStaleCalls();
  const uid = String(userDoc._id);
  const providerConfig = resolveCallProviderConfig(process.env);
  const mode = String(body?.mode || "").trim();

  if (!["direct", "group_public", "group_private"].includes(mode)) {
    throw new AppError(
      400,
      "INVALID_CALL_MODE",
      "Call mode must be direct, group_public, or group_private."
    );
  }

  const audioMuted = Boolean(body?.audioMuted);
  const videoEnabled = body?.videoEnabled !== false;
  const selfParticipant = {
    userId: userDoc._id,
    name: userDoc.name || "Learner",
    badge: userBadgeLabel(userDoc),
    audioMuted,
    videoEnabled,
    joinedAt: new Date(),
    lastHeartbeatAt: new Date(),
  };

  if (mode === "direct") {
    const targetId = assertCallObjectId(body?.targetUserId, "targetUserId");
    if (String(targetId) === uid) {
      throw new AppError(400, "INVALID_PEER", "Choose another student to call.");
    }
    const presenceCutoff = new Date(Date.now() - ONLINE_PRESENCE_WINDOW_MS);
    const [targetUser, activeRooms, onlineUserIds] = await Promise.all([
      User.findOne({ _id: targetId, status: "active" })
        .select("_id name learningLevel role")
        .lean(),
      CallRoom.find({ status: { $in: ["ringing", "active"] } })
        .select("_id mode status hostUserId targetUserId participants.userId")
        .lean(),
      collectOnlineUserIdSet(presenceCutoff),
    ]);
    if (!targetUser) {
      throw new AppError(404, "STUDENT_NOT_FOUND", "Student account not found.");
    }

    const targetIdStr = String(targetUser._id);

    // Reuse existing active or ringing call between these two students if one exists
    const existing = await CallRoom.findOne({
      mode: "direct",
      status: { $in: ["ringing", "active"] },
      $or: [
        { hostUserId: userDoc._id, targetUserId: targetUser._id },
        { hostUserId: targetUser._id, targetUserId: userDoc._id },
      ],
    });

    const otherActiveRooms = activeRooms.filter(
      (r) => String(r._id) !== String(existing?._id || "")
    );
    if (isUserActivelyInAnotherRoom(otherActiveRooms, uid)) {
      throw new AppError(
        409,
        "CALLER_BUSY",
        "You are already in another call. End your current call first."
      );
    }
    const busyOtherIds = collectBusyUserIdsFromRooms(otherActiveRooms);
    if (busyOtherIds.has(targetIdStr)) {
      throw new AppError(
        409,
        "STUDENT_BUSY",
        `${targetUser.name || "This student"} is currently in another call.`
      );
    }

    if (existing) {
      const existingParticipants = Array.isArray(existing.participants) ? existing.participants : [];
      const targetIsInitiating =
        existing.status === "ringing" &&
        String(existing.hostUserId) === uid &&
        !onlineUserIds.has(targetIdStr);
      if (existingParticipants.length === 0 || targetIsInitiating) {
        existing.status = "ended";
        existing.endedReason = targetIsInitiating ? "offline" : "superseded";
        existing.endedAt = new Date();
        existing.participants = [];
        await existing.save();
        if (targetIsInitiating) {
          throw new AppError(
            409,
            "STUDENT_OFFLINE",
            `${targetUser.name || "This student"} is offline right now. Video calls only connect to online students.`
          );
        }
      } else {
        const alreadyJoined = existingParticipants.some((p) => String(p.userId) === uid);
        if (!alreadyJoined) {
          existing.participants.push(selfParticipant);
        }
        if (String(existing.targetUserId) === uid && existing.status === "ringing") {
          existing.status = "active";
          existing.startedAt = new Date();
        }
        await existing.save();
        const plain = existing.toObject();
        if (existing.status === "ringing" && String(existing.hostUserId) === uid) {
          await dispatchIncomingCallPush({
            room: plain,
            targetUserId: targetUser._id,
            callerName: userDoc.name || "Learner",
          });
        }
        return {
          room: serializeCallRoom(plain, uid),
          transport: buildClientJoinTransportConfig({ room: plain, user: userDoc, env: process.env }),
        };
      }
    }

    if (!onlineUserIds.has(targetIdStr)) {
      throw new AppError(
        409,
        "STUDENT_OFFLINE",
        `${targetUser.name || "This student"} is offline right now. Video calls only connect to online students.`
      );
    }

    const created = await CallRoom.create({
      mode: "direct",
      visibility: "private",
      title: `${userDoc.name || "Learner"} & ${targetUser.name || "Learner"}`,
      topic: String(body?.topic || "1-on-1 English Video Call").trim().slice(0, 160),
      learningLevel: "all",
      hostUserId: userDoc._id,
      hostName: userDoc.name || "Learner",
      targetUserId: targetUser._id,
      targetName: targetUser.name || "Learner",
      invitedUserIds: [userDoc._id, targetUser._id],
      participants: [selfParticipant],
      maxParticipants: 2,
      status: "ringing",
      provider: providerConfig.provider,
      startedAt: new Date(),
    });

    const plain = created.toObject();
    await dispatchIncomingCallPush({
      room: plain,
      targetUserId: targetUser._id,
      callerName: userDoc.name || "Learner",
    });

    return {
      room: serializeCallRoom(plain, uid),
      transport: buildClientJoinTransportConfig({ room: plain, user: userDoc, env: process.env }),
    };
  }

  // Group Public or Group Private (Bornoza Talk Rooms: 10-20 students, persistent chat + call)
  const title = String(body?.title || "").trim();
  if (title.length < 2 || title.length > 80) {
    throw new AppError(400, "INVALID_ROOM_TITLE", "Room title must be 2 to 80 characters.");
  }
  const topic = String(body?.topic || "").trim().slice(0, 160);
  const rawLevel = String(body?.learningLevel || "all").trim().toLowerCase();
  const learningLevel = VALID_LEVELS.has(rawLevel) ? rawLevel : "all";
  const maxParticipants = normalizeTalkRoomCapacity(body?.maxParticipants);

  const rawInviteIds = Array.isArray(body?.invitedUserIds)
    ? body.invitedUserIds
    : Array.isArray(body?.memberIds)
      ? body.memberIds
      : [];
  const candidateInviteIds = Array.from(
    new Set(
      rawInviteIds
        .map((raw) => String(raw || "").trim())
        .filter((id) => id && id !== uid && mongoose.Types.ObjectId.isValid(id))
    )
  ).slice(0, Math.max(0, maxParticipants - 1));

  const validInviteUsers = candidateInviteIds.length
    ? await User.find({
        _id: { $in: candidateInviteIds.map((id) => new mongoose.Types.ObjectId(id)) },
        status: "active",
      })
        .select("_id name learningLevel role")
        .lean()
    : [];

  const memberObjectIds = [userDoc._id, ...validInviteUsers.map((u) => u._id)];
  const isPrivate = mode === "group_private";
  const roomCode = isPrivate ? await generateUniqueRoomCode() : null;
  const startCall = body?.startCall !== false;

  const created = await CallRoom.create({
    mode,
    visibility: isPrivate ? "private" : "public",
    title,
    topic,
    learningLevel,
    hostUserId: userDoc._id,
    hostName: userDoc.name || "Learner",
    roomCode,
    memberIds: memberObjectIds,
    invitedUserIds: isPrivate ? memberObjectIds : validInviteUsers.map((u) => u._id),
    participants: startCall ? [selfParticipant] : [],
    maxParticipants,
    status: "active",
    provider: providerConfig.provider,
    startedAt: startCall ? new Date() : null,
  });

  await ensureLinkedChatRoom(created, userDoc);

  const plain = created.toObject();
  const memberUserMap = await hydrateRoomMembersMap([plain]);
  return {
    room: serializeCallRoom(plain, uid, memberUserMap),
    transport: buildClientJoinTransportConfig({ room: plain, user: userDoc, env: process.env }),
  };
}

async function joinRoomDocument(userDoc, room, { audioMuted = false, videoEnabled = true } = {}) {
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

export async function joinCallRoom(userDoc, roomIdRaw, body = {}) {
  await cleanupStaleCalls();
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "This call has already ended.");
  }

  if (isOneOnOneCallMode(room.mode)) {
    const allowed =
      String(room.hostUserId) === uid ||
      (room.targetUserId && String(room.targetUserId) === uid);
    if (!allowed) {
      throw new AppError(403, "FORBIDDEN", "You are not a participant in this 1-on-1 call.");
    }
  } else if (room.mode === "group_private") {
    const providedCode = normalizeRoomCode(body?.roomCode);
    const matchesCode = Boolean(providedCode && room.roomCode && providedCode === room.roomCode);
    const alreadyAuthorized = isRoomMemberOrInvited(room, uid);
    if (!alreadyAuthorized && !matchesCode) {
      throw new AppError(403, "INVALID_ROOM_CODE", "Valid private room code required to join.");
    }
  }

  return joinRoomDocument(userDoc, room, {
    audioMuted: Boolean(body?.audioMuted),
    videoEnabled: body?.videoEnabled !== false,
  });
}

export async function joinPrivateRoomByCode(userDoc, body = {}) {
  await cleanupStaleCalls();
  const roomCode = normalizeRoomCode(body?.roomCode);
  if (roomCode.length < 4) {
    throw new AppError(400, "INVALID_ROOM_CODE", "Enter a valid private room code.");
  }
  const room = await CallRoom.findOne({
    mode: "group_private",
    roomCode,
    status: "active",
  });
  if (!room) {
    throw new AppError(404, "ROOM_NOT_FOUND", "No active private call room found with that code.");
  }

  return joinRoomDocument(userDoc, room, {
    audioMuted: Boolean(body?.audioMuted),
    videoEnabled: body?.videoEnabled !== false,
  });
}

export async function respondToCall(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const action = String(body?.action || "").trim().toLowerCase();
  if (!["accept", "decline", "cancel", "end"].includes(action)) {
    throw new AppError(400, "INVALID_ACTION", "Action must be accept, decline, cancel, or end.");
  }

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");

  const isHost = String(room.hostUserId) === uid;
  const isTarget = room.targetUserId && String(room.targetUserId) === uid;

  if (isOneOnOneCallMode(room.mode)) {
    if (!isHost && !isTarget) {
      throw new AppError(403, "FORBIDDEN", "You cannot modify this call.");
    }
    if (action === "accept") {
      if (!isTarget && !isHost) {
        throw new AppError(403, "FORBIDDEN", "Only the callee can accept this call.");
      }
      if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
        throw new AppError(409, "CALL_ENDED", "This call is no longer active.");
      }
      const freshParticipants = (room.participants || []).filter(
        (p) => Date.now() - new Date(p.lastHeartbeatAt || 0).getTime() <= PARTICIPANT_HEARTBEAT_TTL_MS
      );
      if (freshParticipants.length === 0) {
        room.status = "ended";
        room.endedReason = "cancelled";
        room.endedAt = new Date();
        room.participants = [];
        await room.save();
        throw new AppError(409, "CALL_ENDED", "Caller is no longer waiting on the line.");
      }
      return joinRoomDocument(userDoc, room, {
        audioMuted: Boolean(body?.audioMuted),
        videoEnabled: body?.videoEnabled !== false,
      });
    }

    if (action === "decline") {
      if (!isTarget) {
        throw new AppError(403, "FORBIDDEN", "Only the callee can decline an incoming call.");
      }
      room.status = "declined";
      room.endedReason = "declined";
      room.endedAt = new Date();
      room.participants = [];
      await room.save();
      await Promise.all([
        room.hostUserId
          ? CallSignal.create({
              roomId: room._id,
              fromUserId: userDoc._id,
              toUserId: room.hostUserId,
              type: "bye",
              payload: JSON.stringify({ userId: uid, reason: "declined" }),
            }).catch(() => {})
          : Promise.resolve(),
        dispatchCallEndedPush({
          targetUserIds: [room.hostUserId],
          roomId: room._id,
          reason: "declined",
          actorName: userDoc.name || "",
        }),
      ]);
      return { room: serializeCallRoom(room.toObject(), uid) };
    }

    // cancel or end
    const peerId = isHost ? room.targetUserId : room.hostUserId;
    const endedReason = action === "cancel" ? "cancelled" : "ended";
    room.status = "ended";
    room.endedReason = endedReason;
    room.endedAt = new Date();
    room.participants = [];
    await room.save();
    await Promise.all([
      peerId
        ? CallSignal.create({
            roomId: room._id,
            fromUserId: userDoc._id,
            toUserId: peerId,
            type: "bye",
            payload: JSON.stringify({ userId: uid, reason: endedReason }),
          }).catch(() => {})
        : Promise.resolve(),
      dispatchCallEndedPush({
        targetUserIds: [peerId],
        roomId: room._id,
        reason: endedReason,
        actorName: userDoc.name || "",
      }),
    ]);
    return { room: serializeCallRoom(room.toObject(), uid) };
  }

  // Group rooms: host can end the room
  if (action === "end") {
    if (!isHost) {
      throw new AppError(403, "FORBIDDEN", "Only the room host can end the group call.");
    }
    const notifyTargets = (room.participants || [])
      .map((p) => p.userId)
      .filter((id) => id && String(id) !== uid);
    room.status = "ended";
    room.endedReason = "host_ended";
    room.endedAt = new Date();
    room.participants = [];
    await room.save();
    if (notifyTargets.length > 0) {
      await Promise.all([
        CallSignal.insertMany(
          notifyTargets.map((targetId) => ({
            roomId: room._id,
            fromUserId: userDoc._id,
            toUserId: targetId,
            type: "bye",
            payload: JSON.stringify({ userId: uid, reason: "host_ended" }),
          }))
        ).catch(() => {}),
        dispatchCallEndedPush({
          targetUserIds: notifyTargets,
          roomId: room._id,
          reason: "host_ended",
          actorName: userDoc.name || "",
        }),
      ]);
    }
    return { room: serializeCallRoom(room.toObject(), uid) };
  }

  throw new AppError(400, "INVALID_ACTION", "Unsupported action for a group room.");
}

export async function leaveCallRoom(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) return { left: true };

  if (!isRoomMemberOrInvited(room, uid) && room.mode !== "group_public") {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this call room.");
  }

  const remaining = (room.participants || []).filter((p) => String(p.userId) !== uid);
  const wasRinging = room.status === "ringing";
  const oneOnOnePeerId = isOneOnOneCallMode(room.mode)
    ? String(room.hostUserId) === uid
      ? room.targetUserId
      : room.hostUserId
    : null;

  const signalTargetMap = new Map();
  for (const p of remaining) {
    if (p?.userId && String(p.userId) !== uid) {
      signalTargetMap.set(String(p.userId), p.userId);
    }
  }
  if (oneOnOnePeerId && String(oneOnOnePeerId) !== uid) {
    signalTargetMap.set(String(oneOnOnePeerId), oneOnOnePeerId);
  }
  const signalTargets = Array.from(signalTargetMap.values());

  if (signalTargets.length > 0) {
    await CallSignal.insertMany(
      signalTargets.map((targetId) => ({
        roomId: room._id,
        fromUserId: userDoc._id,
        toUserId: targetId,
        type: "bye",
        payload: JSON.stringify({ userId: uid, reason: wasRinging ? "cancelled" : "ended" }),
      }))
    ).catch(() => {});
  }

  room.participants = remaining;
  const endRoomRequested = Boolean(body?.endRoom) && String(room.hostUserId) === uid;
  const shouldEndRoom = isOneOnOneCallMode(room.mode) || endRoomRequested;
  const endedReason = endRoomRequested
    ? "host_ended"
    : wasRinging
      ? "cancelled"
      : "completed";

  if (shouldEndRoom) {
    room.status = "ended";
    room.endedReason = endedReason;
    room.endedAt = new Date();
  }
  await room.save();

  if (shouldEndRoom && signalTargets.length > 0) {
    await dispatchCallEndedPush({
      targetUserIds: signalTargets,
      roomId: room._id,
      reason: endedReason,
      actorName: userDoc.name || "",
    });
  }

  const plain = room.toObject();
  const memberUserMap = isOneOnOneCallMode(plain.mode)
    ? new Map()
    : await hydrateRoomMembersMap([plain]);

  return {
    left: true,
    room: serializeCallRoom(plain, uid, memberUserMap),
  };
}

export async function getRandomCallAvailability(userDoc, { searching = false } = {}) {
  await cleanupStaleCalls();
  const now = new Date();
  const uid = String(userDoc._id);
  const presenceCutoff = new Date(now.getTime() - ONLINE_PRESENCE_WINDOW_MS);

  await User.updateOne(
    { _id: userDoc._id },
    {
      $set: {
        lastActiveAt: now,
        randomSearchExpiresAt: searching ? new Date(now.getTime() + RANDOM_SEARCH_QUEUE_TTL_MS) : null,
      },
    }
  ).catch(() => {});

  const [activeRooms, onlineUserIds, waitingDocs, incomingRandomInvites] = await Promise.all([
    CallRoom.find({ status: { $in: ["ringing", "active"] } })
      .select("mode status hostUserId targetUserId participants.userId")
      .lean(),
    collectOnlineUserIdSet(presenceCutoff),
    User.find({
      _id: { $ne: userDoc._id },
      status: "active",
      randomSearchExpiresAt: { $gte: now },
    })
      .select("_id")
      .lean(),
    CallRoom.find({
      mode: "random",
      targetUserId: userDoc._id,
      status: "ringing",
    })
      .sort({ createdAt: -1 })
      .limit(3)
      .lean(),
  ]);

  const busyUserIds = collectBusyUserIdsFromRooms(activeRooms);
  busyUserIds.delete(uid);

  let onlineFreeCount = 0;
  for (const id of onlineUserIds) {
    if (id !== uid && !busyUserIds.has(id)) {
      onlineFreeCount += 1;
    }
  }

  let onlineWaitingCount = 0;
  for (const w of waitingDocs) {
    const wid = String(w._id);
    if (wid !== uid && !busyUserIds.has(wid) && onlineUserIds.has(wid)) {
      onlineWaitingCount += 1;
    }
  }

  return {
    serverTime: now.toISOString(),
    config: resolveCallProviderConfig(process.env),
    onlineFreeCount,
    onlineWaitingCount,
    busyInCallCount: busyUserIds.size,
    incomingInvites: incomingRandomInvites.map((r) => serializeCallRoom(r, uid)),
  };
}

export async function startRandomCall(userDoc, body = {}) {
  await cleanupStaleCalls();
  const now = new Date();
  const uid = String(userDoc._id);
  const providerConfig = resolveCallProviderConfig(process.env);
  const audioMuted = Boolean(body?.audioMuted);
  const videoEnabled = body?.videoEnabled !== false;
  const keepWaiting = Boolean(body?.keepWaiting);
  const topic = String(body?.topic || "Random 1-on-1 English Practice").trim().slice(0, 160);

  await User.updateOne(
    { _id: userDoc._id },
    {
      $set: {
        lastActiveAt: now,
        randomSearchExpiresAt: new Date(now.getTime() + RANDOM_SEARCH_QUEUE_TTL_MS),
      },
    }
  ).catch(() => {});

  if (body?.previousRoomId && mongoose.Types.ObjectId.isValid(String(body.previousRoomId))) {
    const prevRoom = await CallRoom.findById(body.previousRoomId);
    if (
      prevRoom &&
      (prevRoom.status === "ringing" || prevRoom.status === "active") &&
      (String(prevRoom.hostUserId) === uid || String(prevRoom.targetUserId) === uid)
    ) {
      const remaining = (prevRoom.participants || []).filter((p) => String(p.userId) !== uid);
      if (remaining.length > 0) {
        await CallSignal.insertMany(
          remaining.map((p) => ({
            roomId: prevRoom._id,
            fromUserId: userDoc._id,
            toUserId: p.userId,
            type: "bye",
            payload: JSON.stringify({ userId: uid }),
          }))
        );
      }
      prevRoom.status = "ended";
      prevRoom.endedReason = "skipped";
      prevRoom.endedAt = new Date();
      prevRoom.participants = [];
      await prevRoom.save();
    }
  }

  const rawExcluded = Array.isArray(body?.excludeUserIds) ? body.excludeUserIds : [];
  const excludedSet = new Set([uid]);
  for (const rawId of rawExcluded.slice(0, 50)) {
    const s = String(rawId || "").trim();
    if (mongoose.Types.ObjectId.isValid(s)) {
      excludedSet.add(s);
    }
  }

  const presenceCutoff = new Date(now.getTime() - ONLINE_PRESENCE_WINDOW_MS);
  const [activeRooms, onlineUserIds, incomingRandom] = await Promise.all([
    CallRoom.find({
      status: { $in: ["ringing", "active"] },
    })
      .select("_id mode status hostUserId targetUserId participants.userId")
      .lean(),
    collectOnlineUserIdSet(presenceCutoff),
    CallRoom.findOne({
      mode: "random",
      targetUserId: userDoc._id,
      status: "ringing",
    }).sort({ createdAt: -1 }),
  ]);

  if (isUserActivelyInAnotherRoom(activeRooms, uid, incomingRandom?._id || null)) {
    throw new AppError(
      409,
      "CALLER_BUSY",
      "You are already in another call. End your current call first."
    );
  }

  // If another online free student is already ringing us in a random call, connect immediately
  if (incomingRandom && !excludedSet.has(String(incomingRandom.hostUserId))) {
    const incomingHostId = String(incomingRandom.hostUserId);
    const freshHostStillWaiting = (incomingRandom.participants || []).some(
      (p) =>
        String(p?.userId) === incomingHostId &&
        now.getTime() - new Date(p?.lastHeartbeatAt || incomingRandom.createdAt || now).getTime() <=
          PARTICIPANT_HEARTBEAT_TTL_MS
    );
    const otherActiveRooms = activeRooms.filter((r) => String(r._id) !== String(incomingRandom._id));
    const hostBusyElsewhere = collectBusyUserIdsFromRooms(otherActiveRooms).has(incomingHostId);
    if (freshHostStillWaiting && onlineUserIds.has(incomingHostId) && !hostBusyElsewhere) {
      return joinRoomDocument(userDoc, incomingRandom, { audioMuted, videoEnabled });
    }
  }

  // Collect every user currently busy in any ringing or active call (1-on-1, random, or group)
  const busyUserIds = collectBusyUserIdsFromRooms(activeRooms);
  for (const busyId of busyUserIds) {
    excludedSet.add(busyId);
  }

  const excludedObjectIds = Array.from(excludedSet)
    .filter((id) => mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  const onlineCandidateIds = Array.from(onlineUserIds)
    .filter((id) => !excludedSet.has(id) && mongoose.Types.ObjectId.isValid(id))
    .map((id) => new mongoose.Types.ObjectId(id));

  if (!onlineCandidateIds.length) {
    if (!keepWaiting) {
      void User.updateOne({ _id: userDoc._id }, { $set: { randomSearchExpiresAt: null } }).catch(() => {});
    }
    throw new AppError(
      404,
      "NO_FREE_PARTNER",
      "No online free students available right now. Everyone online is in another call or offline."
    );
  }

  const candidates = await User.find({
    _id: { $in: onlineCandidateIds, $nin: excludedObjectIds },
    status: "active",
  })
    .sort({ randomSearchExpiresAt: -1, lastActiveAt: -1, lastLoginAt: -1 })
    .select("_id name learningLevel role lastActiveAt randomSearchExpiresAt")
    .limit(60)
    .lean();

  if (!candidates.length) {
    if (!keepWaiting) {
      void User.updateOne({ _id: userDoc._id }, { $set: { randomSearchExpiresAt: null } }).catch(() => {});
    }
    throw new AppError(
      404,
      "NO_FREE_PARTNER",
      "No online free students available right now. Everyone online is in another call or offline."
    );
  }

  const waitingUserIds = new Set(
    candidates
      .filter((c) => c.randomSearchExpiresAt && new Date(c.randomSearchExpiresAt).getTime() >= now.getTime())
      .map((c) => String(c._id))
  );

  const partner = pickRandomFreeCandidate(candidates, onlineUserIds, Math.random, {
    requireOnline: true,
    preferredUserIds: waitingUserIds,
  });

  if (!partner) {
    if (!keepWaiting) {
      void User.updateOne({ _id: userDoc._id }, { $set: { randomSearchExpiresAt: null } }).catch(() => {});
    }
    throw new AppError(
      404,
      "NO_FREE_PARTNER",
      "No online free students available right now. Please try again shortly."
    );
  }

  const selfParticipant = {
    userId: userDoc._id,
    name: userDoc.name || "Learner",
    badge: userBadgeLabel(userDoc),
    audioMuted,
    videoEnabled,
    joinedAt: new Date(),
    lastHeartbeatAt: new Date(),
  };

  const created = await CallRoom.create({
    mode: "random",
    visibility: "private",
    title: `${userDoc.name || "Learner"} & ${partner.name || "Learner"}`,
    topic,
    learningLevel: "all",
    hostUserId: userDoc._id,
    hostName: userDoc.name || "Learner",
    targetUserId: partner._id,
    targetName: partner.name || "Learner",
    invitedUserIds: [userDoc._id, partner._id],
    participants: [selfParticipant],
    maxParticipants: 2,
    status: "ringing",
    provider: providerConfig.provider,
    startedAt: new Date(),
  });

  await User.updateMany(
    { _id: { $in: [userDoc._id, partner._id] } },
    { $set: { randomSearchExpiresAt: null } }
  ).catch(() => {});

  const plain = created.toObject();
  await dispatchIncomingCallPush({
    room: plain,
    targetUserId: partner._id,
    callerName: userDoc.name || "Learner",
  });

  return {
    room: serializeCallRoom(plain, uid),
    transport: buildClientJoinTransportConfig({ room: plain, user: userDoc, env: process.env }),
  };
}

export async function pollCallRoomState(
  userDoc,
  roomIdRaw,
  { afterIso, audioMuted, videoEnabled } = {}
) {
  await cleanupStaleCalls();
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");

  const hasAccess =
    room.mode === "group_public" ||
    isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this call room.");
  }

  // Update caller/participant heartbeat if currently listed
  const now = new Date();
  let modified = false;
  const idx = (room.participants || []).findIndex((p) => String(p.userId) === uid);
  if (idx >= 0 && (room.status === "active" || room.status === "ringing")) {
    room.participants[idx].lastHeartbeatAt = now;
    if (typeof audioMuted === "boolean") {
      room.participants[idx].audioMuted = audioMuted;
    }
    if (typeof videoEnabled === "boolean") {
      room.participants[idx].videoEnabled = videoEnabled;
    }
    modified = true;
  }

  // Prune stale participants inside this room immediately
  const pruned = (room.participants || []).filter(
    (p) => Date.now() - new Date(p.lastHeartbeatAt || now).getTime() <= PARTICIPANT_HEARTBEAT_TTL_MS
  );
  if (pruned.length !== (room.participants || []).length) {
    room.participants = pruned;
    modified = true;
  }

  if (modified) {
    await room.save();
  }

  const signalQuery = {
    roomId: room._id,
    toUserId: userDoc._id,
  };
  if (afterIso) {
    const dt = new Date(afterIso);
    if (!Number.isNaN(dt.getTime())) {
      signalQuery.createdAt = { $gt: dt };
    }
  }

  const signals = await CallSignal.find(signalQuery)
    .sort({ createdAt: 1 })
    .limit(100)
    .lean();

  const plain = room.toObject();
  const memberUserMap = isOneOnOneCallMode(plain.mode)
    ? new Map()
    : await hydrateRoomMembersMap([plain]);

  return {
    serverTime: now.toISOString(),
    room: serializeCallRoom(plain, uid, memberUserMap),
    signals: signals.map((s) => ({
      id: String(s._id),
      roomId: String(s.roomId),
      fromUserId: String(s.fromUserId),
      toUserId: String(s.toUserId),
      type: s.type,
      payload: s.payload,
      createdAt: s.createdAt ? new Date(s.createdAt).toISOString() : now.toISOString(),
    })),
  };
}

export async function sendCallSignal(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const toUserId = assertCallObjectId(body?.toUserId, "toUserId");
  const type = String(body?.type || "").trim().toLowerCase();
  const payload = typeof body?.payload === "string"
    ? body.payload
    : JSON.stringify(body?.payload ?? "");

  if (!VALID_SIGNAL_TYPES.has(type)) {
    throw new AppError(400, "INVALID_SIGNAL_TYPE", "Unsupported signaling message type.");
  }
  if (!payload || payload.length > 24_000) {
    throw new AppError(400, "INVALID_SIGNAL_PAYLOAD", "Signaling payload is missing or too large.");
  }
  if (String(toUserId) === uid) {
    throw new AppError(400, "INVALID_SIGNAL_TARGET", "Cannot send signaling messages to yourself.");
  }

  const room = await CallRoom.findById(roomId).lean();
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Call room not found.");
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "Cannot signal an ended call.");
  }

  const senderInRoom = isRoomMemberOrInvited(room, uid);
  const targetInRoom = isRoomMemberOrInvited(room, String(toUserId));
  if (!senderInRoom || !targetInRoom) {
    throw new AppError(403, "FORBIDDEN", "Both peers must belong to the call room.");
  }

  const created = await CallSignal.create({
    roomId: room._id,
    fromUserId: userDoc._id,
    toUserId,
    type,
    payload,
  });

  return {
    signalId: String(created._id),
    createdAt: created.createdAt ? new Date(created.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function addCallRoomMembers(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Cannot add members to a 1-on-1 call.");
  }
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "This room has already ended.");
  }

  const allowed = room.mode === "group_public" || isRoomMemberOrInvited(room, uid);
  if (!allowed) {
    throw new AppError(403, "FORBIDDEN", "Only room members can invite students.");
  }

  const rawIds = Array.isArray(body?.userIds)
    ? body.userIds
    : body?.userId
      ? [body.userId]
      : [];
  const currentIds = new Set(collectTalkRoomMemberIds(room));
  const candidateIds = Array.from(
    new Set(
      rawIds
        .map((id) => String(id || "").trim())
        .filter((id) => id && !currentIds.has(id) && mongoose.Types.ObjectId.isValid(id))
    )
  );

  const maxParticipants = room.maxParticipants || 20;
  if (currentIds.size >= maxParticipants) {
    throw new AppError(409, "ROOM_FULL", `This room already has the maximum ${maxParticipants} students.`);
  }
  if (currentIds.size + candidateIds.length > maxParticipants) {
    throw new AppError(
      409,
      "ROOM_CAPACITY_EXCEEDED",
      `You can add at most ${maxParticipants - currentIds.size} more student(s) to this room.`
    );
  }

  const validUsers = candidateIds.length
    ? await User.find({
        _id: { $in: candidateIds.map((id) => new mongoose.Types.ObjectId(id)) },
        status: "active",
      })
        .select("_id name learningLevel role")
        .lean()
    : [];

  if (!Array.isArray(room.memberIds)) room.memberIds = [];
  for (const existingStr of currentIds) {
    if (
      mongoose.Types.ObjectId.isValid(existingStr) &&
      !room.memberIds.some((id) => String(id) === existingStr)
    ) {
      room.memberIds.push(new mongoose.Types.ObjectId(existingStr));
    }
  }
  for (const u of validUsers) {
    if (!room.memberIds.some((id) => String(id) === String(u._id))) {
      room.memberIds.push(u._id);
    }
    if (room.mode === "group_private" && !(room.invitedUserIds || []).some((id) => String(id) === String(u._id))) {
      room.invitedUserIds.push(u._id);
    }
  }

  await ensureLinkedChatRoom(room, userDoc);
  await room.save();

  const plain = room.toObject();
  const memberUserMap = await hydrateRoomMembersMap([plain]);
  return {
    addedCount: validUsers.length,
    room: serializeCallRoom(plain, uid, memberUserMap),
  };
}

export async function removeCallRoomMember(userDoc, roomIdRaw, targetUserIdRaw) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const targetId = assertCallObjectId(targetUserIdRaw, "memberId");
  const uid = String(userDoc._id);
  const targetStr = String(targetId);

  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Cannot remove members from a 1-on-1 call.");
  }

  const isHost = String(room.hostUserId) === uid;
  if (!isHost && targetStr !== uid) {
    throw new AppError(403, "FORBIDDEN", "Only the host can remove another student.");
  }
  if (targetStr === String(room.hostUserId)) {
    throw new AppError(400, "INVALID_MEMBER_OPERATION", "Host cannot be removed from their own room.");
  }

  room.memberIds = (room.memberIds || []).filter((id) => String(id) !== targetStr);
  room.invitedUserIds = (room.invitedUserIds || []).filter((id) => String(id) !== targetStr);
  room.participants = (room.participants || []).filter((p) => String(p.userId) !== targetStr);
  await room.save();

  if (room.linkedChatRoomId) {
    await ChatRoom.updateOne(
      { _id: room.linkedChatRoomId },
      { $pull: { memberIds: targetId } }
    ).catch(() => {});
  }

  const plain = room.toObject();
  const memberUserMap = await hydrateRoomMembersMap([plain]);
  return {
    removed: true,
    room: serializeCallRoom(plain, uid, memberUserMap),
  };
}

export async function getCallRoomMessages(userDoc, roomIdRaw, { afterIso, limit = 50 } = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Room chat is only available in Talk rooms.");
  }

  const hasAccess = room.mode === "group_public" || isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this Talk room.");
  }

  const chatRoomId = await ensureLinkedChatRoom(room, userDoc);
  const chatResult = await getRoomMessages(userDoc, chatRoomId, { afterIso, limit });
  const plain = room.toObject();
  const memberUserMap = await hydrateRoomMembersMap([plain]);

  return {
    ...chatResult,
    callRoom: serializeCallRoom(plain, uid, memberUserMap),
  };
}

export async function sendCallRoomMessage(userDoc, roomIdRaw, body = {}) {
  const roomId = assertCallObjectId(roomIdRaw, "roomId");
  const uid = String(userDoc._id);
  const room = await CallRoom.findById(roomId);
  if (!room) throw new AppError(404, "CALL_NOT_FOUND", "Talk room not found.");
  if (isOneOnOneCallMode(room.mode)) {
    throw new AppError(400, "INVALID_ROOM_MODE", "Room chat is only available in Talk rooms.");
  }
  if (room.status === "ended" || room.status === "declined" || room.status === "missed") {
    throw new AppError(409, "CALL_ENDED", "This Talk room has ended.");
  }

  const hasAccess = room.mode === "group_public" || isRoomMemberOrInvited(room, uid);
  if (!hasAccess) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this Talk room.");
  }

  if (!Array.isArray(room.memberIds)) room.memberIds = [];
  if (!room.memberIds.some((id) => String(id) === uid)) {
    if (room.memberIds.length >= (room.maxParticipants || 20)) {
      throw new AppError(409, "ROOM_FULL", "This Talk room has reached its member capacity.");
    }
    room.memberIds.push(userDoc._id);
  }

  const chatRoomId = await ensureLinkedChatRoom(room, userDoc);
  room.updatedAt = new Date();
  await room.save();

  return sendChatMessage(userDoc, chatRoomId, body);
}
