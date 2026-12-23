import mongoose from "mongoose";
import {
  ONLINE_PRESENCE_WINDOW_MS,
  assertCallObjectId,
  cleanupStaleCalls,
  collectOnlineUserIdSet,
  dispatchIncomingCallPush,
  ensureLinkedChatRoom,
  hydrateRoomMembersMap,
  isUserActivelyInAnotherRoom,
  serializeCallRoom,
  userBadgeLabel,
} from "@/lib/callHelpers";
import {
  buildClientJoinTransportConfig,
  collectBusyUserIdsFromRooms,
  generateSecureRoomCode,
  normalizeTalkRoomCapacity,
  resolveCallProviderConfig,
} from "@/lib/callProvider";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";
import Notification from "@/models/Notification";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const VALID_LEVELS = new Set(["all", "beginner", "intermediate", "advanced"]);

async function listCallLobby(userDoc) {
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

async function createCallRoom(userDoc, body = {}) {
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
        .select("_id name learningLevel role firebaseUid")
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
        const now = new Date();
        existing.status = targetIsInitiating ? "missed" : "ended";
        existing.endedReason = targetIsInitiating ? "offline" : "superseded";
        existing.endedAt = now;
        existing.participants = [];
        await existing.save();
        if (targetIsInitiating) {
          const plainMissed = existing.toObject();
          if (targetUser.firebaseUid) {
            Notification.create({
              userId: String(targetUser.firebaseUid),
              type: "call_missed",
              title: "Missed call",
              message: `${userDoc.name || "Learner"} tried to call you.`,
              actionRoute: "/bornoza-talk",
              actionLabel: "Call Back",
              source: "system",
            }).catch(() => {});
          }
          return {
            room: serializeCallRoom(plainMissed, uid),
            missedCall: true,
            status: "missed",
            message: "Missed call",
            transport: buildClientJoinTransportConfig({ room: plainMissed, user: userDoc, env: process.env }),
          };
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
      const now = new Date();
      const missedRoom = await CallRoom.create({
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
        participants: [],
        maxParticipants: 2,
        status: "missed",
        endedReason: "offline",
        provider: providerConfig.provider,
        startedAt: now,
        endedAt: now,
      });
      if (targetUser.firebaseUid) {
        Notification.create({
          userId: String(targetUser.firebaseUid),
          type: "call_missed",
          title: "Missed call",
          message: `${userDoc.name || "Learner"} tried to call you.`,
          actionRoute: "/bornoza-talk",
          actionLabel: "Call Back",
          source: "system",
        }).catch(() => {});
      }
      const plainMissed = missedRoom.toObject();
      return {
        room: serializeCallRoom(plainMissed, uid),
        missedCall: true,
        status: "missed",
        message: "Missed call",
        transport: buildClientJoinTransportConfig({ room: plainMissed, user: userDoc, env: process.env }),
      };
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

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request);
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const data = await listCallLobby(user);
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/calls/rooms ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const data = await createCallRoom(user, body);
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms ERROR:", error, "Request failed.");
  }
}
