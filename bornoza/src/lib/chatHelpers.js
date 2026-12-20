import mongoose from "mongoose";
import { collectBusyUserIdsFromRooms } from "./callProvider.js";
import { buildChatPushDataPayload, extractInvalidFcmTokens } from "./chatNotifications.js";
import { validateDirectTextMessage } from "./chatTextValidation.js";
import { AppError } from "./errors.js";
import { adminMessaging } from "./routeAuth.js";
import CallRoom from "../models/CallRoom.js";
import ChatMessage from "../models/ChatMessage.js";
import ChatPresence from "../models/ChatPresence.js";
import ChatRoom from "../models/ChatRoom.js";
import User from "../models/User.js";

const ONLINE_WINDOW_MS = 120_000;

export function assertChatObjectId(id, label = "ID") {
  if (!id || !mongoose.Types.ObjectId.isValid(String(id))) {
    throw new AppError(400, "INVALID_ID", `Invalid ${label}.`);
  }
  return new mongoose.Types.ObjectId(String(id));
}

export function userBadgeLabel(userDoc) {
  if (!userDoc) return "";
  if (userDoc.role === "admin") return "Admin";
  if (userDoc.learningLevel) {
    return userDoc.learningLevel.charAt(0).toUpperCase() + userDoc.learningLevel.slice(1);
  }
  return "";
}

export function serializeMessage(m, currentUserIdStr) {
  return {
    id: String(m._id),
    roomId: String(m.roomId),
    senderId: String(m.senderId),
    senderName: m.senderName || "Learner",
    senderBadge: m.senderBadge || "",
    isMine: String(m.senderId) === currentUserIdStr,
    text: m.text,
    replyTo: m.replyTo?.messageId
      ? {
          messageId: String(m.replyTo.messageId),
          senderName: m.replyTo.senderName || "Learner",
          textPreview: m.replyTo.textPreview || "",
        }
      : null,
    createdAt: m.createdAt ? new Date(m.createdAt).toISOString() : new Date().toISOString(),
  };
}

export async function getOnlineCountMap(roomIds) {
  if (!roomIds || roomIds.length === 0) return new Map();
  const cutoff = new Date(Date.now() - ONLINE_WINDOW_MS);
  const agg = await ChatPresence.aggregate([
    { $match: { roomId: { $in: roomIds }, lastSeenAt: { $gte: cutoff } } },
    { $group: { _id: "$roomId", count: { $sum: 1 } } },
  ]);
  return new Map(agg.map((a) => [String(a._id), a.count]));
}

async function loadRoomAndAssertAccess(userDoc, roomIdRaw) {
  const roomId = assertChatObjectId(roomIdRaw, "roomId");
  const room = await ChatRoom.findById(roomId).lean();
  if (!room) throw new AppError(404, "ROOM_NOT_FOUND", "Chat room not found.");
  if (
    room.roomType === "direct" &&
    !(room.memberIds || []).some((id) => String(id) === String(userDoc._id))
  ) {
    throw new AppError(403, "FORBIDDEN", "You do not have access to this direct chat.");
  }
  return room;
}

export async function getRoomMessages(userDoc, roomIdRaw, { afterIso, limit = 50 } = {}) {
  const room = await loadRoomAndAssertAccess(userDoc, roomIdRaw);
  const uid = String(userDoc._id);
  const safeLimit = Math.max(1, Math.min(100, Number(limit) || 50));

  const msgFilter = { roomId: room._id };
  if (afterIso) {
    const dt = new Date(afterIso);
    if (!Number.isNaN(dt.getTime())) {
      msgFilter.createdAt = { $gt: dt };
    }
  }

  const [messagesRaw, onlineMap, memberUsers] = await Promise.all([
    afterIso
      ? ChatMessage.find(msgFilter).sort({ createdAt: 1 }).limit(safeLimit).lean()
      : ChatMessage.find(msgFilter).sort({ createdAt: -1 }).limit(safeLimit).lean(),
    getOnlineCountMap([room._id]),
    User.find({ _id: { $in: (room.memberIds || []).slice(0, 50) } })
      .select("_id name photoUrl learningLevel role lastActiveAt")
      .lean(),
    ChatPresence.findOneAndUpdate(
      { roomId: room._id, userId: userDoc._id },
      { $set: { lastSeenAt: new Date() } },
      { upsert: true }
    ),
  ]);

  const ordered = afterIso ? messagesRaw : messagesRaw.reverse();

  let displayName = room.name;
  let description = room.description || "";
  let peerInfo = null;
  let callEvents = [];

  if (room.roomType === "direct") {
    const peer = memberUsers.find((u) => String(u._id) !== uid);
    if (peer) {
      displayName = peer.name;
      description = userBadgeLabel(peer) || "Student";
      const presenceCutoff = Date.now() - 180_000;
      const [peerChatOnline, activeRooms, recentDirectCalls] = await Promise.all([
        ChatPresence.exists({ userId: peer._id, lastSeenAt: { $gte: new Date(presenceCutoff) } }),
        CallRoom.find({ status: { $in: ["ringing", "active"] } })
          .select("mode status hostUserId targetUserId participants.userId")
          .lean(),
        afterIso
          ? Promise.resolve([])
          : CallRoom.find({
              mode: "direct",
              $or: [
                { hostUserId: userDoc._id, targetUserId: peer._id },
                { hostUserId: peer._id, targetUserId: userDoc._id },
              ],
            })
              .sort({ createdAt: -1 })
              .limit(25)
              .select(
                "_id mode status hostUserId targetUserId participants connectedSeconds everConnected endedReason startedAt createdAt endedAt"
              )
              .lean(),
      ]);

      const busyIds = collectBusyUserIdsFromRooms(activeRooms);
      const lastActiveMs = peer.lastActiveAt ? new Date(peer.lastActiveAt).getTime() : 0;
      const isOnline = lastActiveMs >= presenceCutoff || Boolean(peerChatOnline);

      peerInfo = {
        id: String(peer._id),
        name: peer.name,
        badge: userBadgeLabel(peer) || "Student",
        photoUrl: peer.photoUrl || null,
        isOnline,
        inCall: busyIds.has(String(peer._id)),
        lastActiveAt: peer.lastActiveAt ? new Date(peer.lastActiveAt).toISOString() : null,
      };

      callEvents = recentDirectCalls.reverse().map((cr) => {
        const hostPart = (cr.participants || []).find(
          (p) => String(p.userId) === String(cr.hostUserId)
        );
        const isVideo = hostPart ? hostPart.videoEnabled !== false : true;
        return {
          id: String(cr._id),
          type: "call",
          isOutgoing: String(cr.hostUserId) === uid,
          isVideo,
          status: cr.status || "ended",
          everConnected: Boolean(cr.everConnected),
          connectedSeconds: Number(cr.connectedSeconds || 0),
          endedReason: cr.endedReason || "",
          createdAt: cr.createdAt
            ? new Date(cr.createdAt).toISOString()
            : new Date().toISOString(),
        };
      });
    }
  }

  return {
    room: {
      id: String(room._id),
      name: displayName,
      description,
      avatarEmoji: room.avatarEmoji || (room.roomType === "direct" ? "💬" : "🦁"),
      roomType: room.roomType,
      memberCount: (room.memberIds || []).length,
      maxMembers: room.maxMembers || 50,
      onlineCount: Math.max(1, onlineMap.get(String(room._id)) || 1),
      isMember: (room.memberIds || []).some((id) => String(id) === uid),
    },
    peer: peerInfo,
    members: memberUsers.map((u) => ({
      id: String(u._id),
      name: u.name,
      badge: userBadgeLabel(u) || "Student",
      photoUrl: u.photoUrl || null,
    })),
    messages: ordered.map((m) => serializeMessage(m, uid)),
    callEvents,
  };
}

export async function sendChatMessage(userDoc, roomIdRaw, body = {}) {
  const room = await loadRoomAndAssertAccess(userDoc, roomIdRaw);
  const rawText = String(body?.text || "").trim();
  if (room.roomType === "direct") {
    const validation = validateDirectTextMessage(rawText);
    if (!validation.ok) {
      throw new AppError(400, validation.code, validation.message);
    }
  } else {
    if (!rawText) {
      throw new AppError(400, "MESSAGE_REQUIRED", "Write a message before sending.");
    }
    if (rawText.length > 1000) {
      throw new AppError(400, "MESSAGE_TOO_LONG", "Message must be 1000 characters or fewer.");
    }
  }
  const text = rawText;

  const uid = String(userDoc._id);
  const isMember = (room.memberIds || []).some((id) => String(id) === uid);
  if (!isMember && room.roomType === "group") {
    if ((room.memberIds?.length || 0) >= (room.maxMembers || 50)) {
      throw new AppError(400, "ROOM_FULL", "This room has reached its member capacity.");
    }
    await ChatRoom.updateOne({ _id: room._id }, { $addToSet: { memberIds: userDoc._id } });
  }

  let replyTo = { messageId: null, senderName: "", textPreview: "" };
  if (body?.replyToMessageId) {
    const replyId = assertChatObjectId(body.replyToMessageId, "replyToMessageId");
    const targetMsg = await ChatMessage.findOne({ _id: replyId, roomId: room._id })
      .select("_id senderId senderName text")
      .lean();
    if (targetMsg) {
      replyTo = {
        messageId: targetMsg._id,
        senderName: targetMsg.senderName || "Learner",
        textPreview: String(targetMsg.text || "").slice(0, 140),
      };
    }
  }

  const created = await ChatMessage.create({
    roomId: room._id,
    senderId: userDoc._id,
    senderName: userDoc.name || "Learner",
    senderBadge: userBadgeLabel(userDoc),
    text,
    replyTo,
  });

  const publicRoomPreview = text;

  await Promise.all([
    ChatRoom.updateOne(
      { _id: room._id },
      {
        $set: {
          lastMessageText: `${userDoc.name || "Learner"}: ${publicRoomPreview.slice(0, 80)}`,
          lastMessageAt: created.createdAt,
        },
      }
    ),
    ChatPresence.findOneAndUpdate(
      { roomId: room._id, userId: userDoc._id },
      { $set: { lastSeenAt: new Date() } },
      { upsert: true }
    ),
  ]);

  await dispatchChatPushNotifications({
    room,
    senderId: userDoc._id,
    senderName: userDoc.name || "Learner",
    message: {
      id: String(created._id),
      roomId: String(room._id),
      senderId: String(userDoc._id),
      senderName: userDoc.name || "Learner",
      senderBadge: userBadgeLabel(userDoc),
      text: publicRoomPreview,
      createdAt: created.createdAt ? new Date(created.createdAt).toISOString() : new Date().toISOString(),
    },
  });

  return {
    message: serializeMessage(created.toObject(), uid),
  };
}

async function dispatchChatPushNotifications({ room, senderId, senderName, message }) {
  try {
    const recipientIds = (room.memberIds || []).filter((id) => String(id) !== String(senderId));
    if (!recipientIds.length) return;

    const recipients = await User.find({
      _id: { $in: recipientIds },
      status: "active",
      "fcmTokens.0": { $exists: true },
    })
      .select("_id fcmTokens")
      .lean();

    const tokens = Array.from(
      new Set(
        recipients.flatMap((u) => (Array.isArray(u.fcmTokens) ? u.fcmTokens.filter(Boolean) : []))
      )
    );
    if (!tokens.length) return;

    const messaging = adminMessaging();
    const dataPayload = buildChatPushDataPayload({ message, room, senderName });

    const invalidTokens = [];
    for (let i = 0; i < tokens.length; i += 500) {
      const chunk = tokens.slice(i, i + 500);
      const batchRes = await messaging.sendEachForMulticast({
        tokens: chunk,
        data: dataPayload,
        android: {
          priority: "high",
        },
      });
      invalidTokens.push(...extractInvalidFcmTokens(chunk, batchRes));
    }

    if (invalidTokens.length) {
      await User.updateMany(
        { fcmTokens: { $in: invalidTokens } },
        { $pullAll: { fcmTokens: invalidTokens } }
      );
    }
  } catch (err) {
    // Non-fatal: chat delivery in MongoDB succeeded even if FCM credentials are unavailable locally.
    console.warn("FCM chat push skipped:", err?.message || err);
  }
}
