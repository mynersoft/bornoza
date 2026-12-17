import { assertChatObjectId, getOnlineCountMap, userBadgeLabel } from "@/lib/chatHelpers";
import { AppError } from "@/lib/errors";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import { slugify } from "@/lib/vocabSrs";
import ChatRoom from "@/models/ChatRoom";
import Pattern from "@/models/Pattern";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

let starterRoomsEnsured = false;

const DEFAULT_ROOMS = [
  {
    name: "Daily English Practice",
    slug: "daily-english-practice",
    description: "Chat with fellow Bengali learners in everyday English.",
    avatarEmoji: "🦁",
    maxMembers: 50,
    isDefault: true,
  },
  {
    name: "A1-A2 Beginners Club",
    slug: "beginners-club-a1-a2",
    description: "Friendly room for beginners practicing simple daily sentences.",
    avatarEmoji: "🌱",
    maxMembers: 50,
    isDefault: true,
  },
  {
    name: "Speaking & Study Buddies",
    slug: "speaking-study-buddies",
    description: "Find a study partner for vocabulary, IELTS, and fluency chat.",
    avatarEmoji: "🎯",
    maxMembers: 50,
    isDefault: true,
  },
];

const FALLBACK_STARTERS = [
  "I feel like...",
  "I want to...",
  "I'd like to...",
  "I'm planning to...",
  "Could you help me...",
  "How was your day?",
];

function formatStarterFromPattern(title) {
  const clean = String(title || "")
    .replace(/\+\s*(Verb|Noun|Adj|Adjective|Gerund|V-ing|Object).*$/i, "")
    .trim();
  if (!clean || clean.length < 3) return null;
  return clean.endsWith("...") || clean.endsWith("?") ? clean : `${clean}...`;
}

async function ensureStarterRooms(userDoc) {
  if (starterRoomsEnsured) return;
  const count = await ChatRoom.countDocuments({ roomType: "group" });
  if (count > 0) {
    starterRoomsEnsured = true;
    return;
  }
  await Promise.all(
    DEFAULT_ROOMS.map((r) =>
      ChatRoom.findOneAndUpdate(
        { slug: r.slug },
        {
          $setOnInsert: {
            ...r,
            roomType: "group",
            createdBy: userDoc?._id || null,
            memberIds: userDoc?._id ? [userDoc._id] : [],
          },
        },
        { upsert: true }
      )
    )
  );
  starterRoomsEnsured = true;
}

async function listRoomsAndStarters(userDoc) {
  await ensureStarterRooms(userDoc);
  const uid = String(userDoc._id);

  const [groupRooms, directRooms, patternDocs] = await Promise.all([
    ChatRoom.find({ roomType: "group" })
      .sort({ isDefault: -1, lastMessageAt: -1, createdAt: 1 })
      .limit(40)
      .lean(),
    ChatRoom.find({ roomType: "direct", memberIds: userDoc._id })
      .sort({ lastMessageAt: -1, updatedAt: -1 })
      .limit(30)
      .lean(),
    Pattern.find().sort({ order: 1 }).select("title").limit(8).lean(),
  ]);

  const allRooms = [...groupRooms, ...directRooms];
  const roomIds = allRooms.map((r) => r._id);
  const onlineMap = await getOnlineCountMap(roomIds);

  // Resolve peer names for direct chats
  const peerIds = [];
  for (const dr of directRooms) {
    for (const mid of dr.memberIds || []) {
      if (String(mid) !== uid) peerIds.push(mid);
    }
  }
  const peers = peerIds.length
    ? await User.find({ _id: { $in: peerIds } }).select("_id name learningLevel role").lean()
    : [];
  const peerMap = new Map(peers.map((p) => [String(p._id), p]));

  const serializeRoom = (r) => {
    const memberIds = (r.memberIds || []).map((id) => String(id));
    let title = r.name;
    let subtitle = r.description;
    if (r.roomType === "direct") {
      const peerId = memberIds.find((id) => id !== uid) || uid;
      const peer = peerMap.get(peerId);
      if (peer) {
        title = peer.name;
        subtitle = userBadgeLabel(peer) || "Student";
      }
    }
    return {
      id: String(r._id),
      name: title,
      description: subtitle || "",
      avatarEmoji: r.avatarEmoji || (r.roomType === "direct" ? "💬" : "🦁"),
      roomType: r.roomType,
      memberCount: memberIds.length,
      maxMembers: r.maxMembers || 50,
      onlineCount: onlineMap.get(String(r._id)) || 0,
      isMember: memberIds.includes(uid),
      lastMessageText: r.lastMessageText || "",
      lastMessageAt: r.lastMessageAt ? new Date(r.lastMessageAt).toISOString() : null,
    };
  };

  const patternStarters = patternDocs
    .map((p) => formatStarterFromPattern(p.title))
    .filter(Boolean);
  const starters = Array.from(new Set([...FALLBACK_STARTERS.slice(0, 4), ...patternStarters])).slice(
    0,
    8
  );

  return {
    groupRooms: groupRooms.map(serializeRoom),
    directRooms: directRooms.map(serializeRoom),
    starterChips: starters,
  };
}

async function createGroupRoom(userDoc, body = {}) {
  const name = String(body?.name || "").trim();
  if (name.length < 2 || name.length > 60) {
    throw new AppError(400, "INVALID_ROOM_NAME", "Room name must be 2 to 60 characters.");
  }
  const description = String(body?.description || "").trim().slice(0, 200);
  const avatarEmoji = String(body?.avatarEmoji || "🦁").trim().slice(0, 12) || "🦁";
  const maxMembers = Math.max(2, Math.min(200, Number(body?.maxMembers || 50) || 50));
  const baseSlug = slugify(name) || "study-room";
  const uniqueSlug = `${baseSlug}-${Date.now().toString(36)}`;

  const room = await ChatRoom.create({
    name,
    slug: uniqueSlug,
    description,
    avatarEmoji,
    roomType: "group",
    createdBy: userDoc._id,
    memberIds: [userDoc._id],
    maxMembers,
    isDefault: false,
  });

  return {
    id: String(room._id),
    name: room.name,
    description: room.description,
    avatarEmoji: room.avatarEmoji,
    roomType: "group",
    memberCount: 1,
    maxMembers: room.maxMembers,
    onlineCount: 1,
    isMember: true,
    lastMessageText: "",
    lastMessageAt: null,
  };
}

async function getOrCreateDirectRoom(userDoc, peerUserIdRaw) {
  const peerId = assertChatObjectId(peerUserIdRaw, "peerUserId");
  if (String(peerId) === String(userDoc._id)) {
    throw new AppError(400, "INVALID_PEER", "Choose another student to start a chat.");
  }
  const peer = await User.findOne({ _id: peerId, status: "active" })
    .select("_id name learningLevel role")
    .lean();
  if (!peer) {
    throw new AppError(404, "STUDENT_NOT_FOUND", "Student account not found.");
  }

  const pairIds = [String(userDoc._id), String(peer._id)].sort();
  const directPairKey = `${pairIds[0]}:${pairIds[1]}`;

  let room = await ChatRoom.findOne({ roomType: "direct", directPairKey }).lean();
  if (!room) {
    try {
      room = await ChatRoom.findOneAndUpdate(
        { roomType: "direct", directPairKey },
        {
          $setOnInsert: {
            name: peer.name,
            slug: `dm-${pairIds[0]}-${pairIds[1]}`,
            description: userBadgeLabel(peer) || "Student",
            avatarEmoji: "💬",
            roomType: "direct",
            createdBy: userDoc._id,
            memberIds: [userDoc._id, peer._id],
            directPairKey,
            maxMembers: 2,
            isDefault: false,
          },
        },
        { upsert: true, new: true, setDefaultsOnInsert: true }
      ).lean();
    } catch (err) {
      if (err?.code === 11000) {
        room = await ChatRoom.findOne({ roomType: "direct", directPairKey }).lean();
      }
      if (!room) throw err;
    }
  }

  const onlineMap = await getOnlineCountMap([room._id]);
  return {
    id: String(room._id),
    name: peer.name,
    description: userBadgeLabel(peer) || "Student",
    avatarEmoji: "💬",
    roomType: "direct",
    memberCount: 2,
    maxMembers: 2,
    onlineCount: onlineMap.get(String(room._id)) || 1,
    isMember: true,
    lastMessageText: room.lastMessageText || "",
    lastMessageAt: room.lastMessageAt ? new Date(room.lastMessageAt).toISOString() : null,
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request);
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const data = await listRoomsAndStarters(user);
    return ok(data);
  } catch (error) {
    return handleRouteError("GET /api/chat/rooms ERROR:", error, "Request failed.");
  }
}

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 20 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      if (body?.roomType === "direct" || body?.peerUserId) {
        const room = await getOrCreateDirectRoom(user, body.peerUserId);
        return ok({ room }, 201);
      }
      const room = await createGroupRoom(user, body);
      return ok({ room }, 201);

  } catch (error) {
    return handleRouteError("POST /api/chat/rooms ERROR:", error, "Request failed.");
  }
}
