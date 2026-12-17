import mongoose from "mongoose";
import {
  assertCallObjectId,
  ensureLinkedChatRoom,
  hydrateRoomMembersMap,
  isRoomMemberOrInvited,
  serializeCallRoom,
} from "@/lib/callHelpers";
import { collectTalkRoomMemberIds, isOneOnOneCallMode } from "@/lib/callProvider";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import CallRoom from "@/models/CallRoom";
import ChatRoom from "@/models/ChatRoom";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

async function addCallRoomMembers(userDoc, roomIdRaw, body = {}) {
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

async function removeCallRoomMember(userDoc, roomIdRaw, targetUserIdRaw) {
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

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const body = await readJson(request);
      const data = await addCallRoomMembers(user, id, body);
      return ok(data);

  } catch (error) {
    return handleRouteError("POST /api/calls/rooms/[id]/members ERROR:", error, "Request failed.");
  }
}

export async function DELETE(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 40 });
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const { id } = await params;
      const { searchParams } = new URL(request.url);
      const memberId = searchParams.get("memberId") || "";
      const data = await removeCallRoomMember(user, id, memberId);
      return ok(data);

  } catch (error) {
    return handleRouteError("DELETE /api/calls/rooms/[id]/members ERROR:", error, "Request failed.");
  }
}
