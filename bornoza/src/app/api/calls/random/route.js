import mongoose from "mongoose";
import {
  ONLINE_PRESENCE_WINDOW_MS,
  PARTICIPANT_HEARTBEAT_TTL_MS,
  cleanupStaleCalls,
  collectOnlineUserIdSet,
  dispatchIncomingCallPush,
  isUserActivelyInAnotherRoom,
  joinRoomDocument,
  recordRoomConnectedTime,
  serializeCallRoom,
  userBadgeLabel,
} from "@/lib/callHelpers";
import {
  buildClientJoinTransportConfig,
  collectBusyUserIdsFromRooms,
  pickRandomFreeCandidate,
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
import CallSignal from "@/models/CallSignal";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

const RANDOM_SEARCH_QUEUE_TTL_MS = 25_000;

async function getRandomCallAvailability(userDoc, { searching = false } = {}) {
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

async function startRandomCall(userDoc, body = {}) {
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
      recordRoomConnectedTime(prevRoom, userDoc._id, body?.previousConnectedSeconds, {
        now,
        allowEndedGraceMs: 120_000,
      });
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

export async function GET(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 120 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { searchParams } = new URL(request.url);
      const searching = searchParams.get("searching") === "1" || searchParams.get("searching") === "true";
      const data = await getRandomCallAvailability(user, { searching });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/calls/random ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request).catch(() => ({}));
      const data = await startRandomCall(user, body);
      return ok(data, 201);

  } catch (error) {
    return handleRouteError("POST /api/calls/random ERROR:", error, "Request failed.");
  }
}
