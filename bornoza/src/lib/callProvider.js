import crypto from "node:crypto";

export const SUPPORTED_CALL_PROVIDERS = ["free_p2p", "livekit", "agora", "daily"];

export const DEFAULT_FREE_ICE_SERVERS = [
  {
    urls: [
      "stun:stun.l.google.com:19302",
      "stun:stun1.l.google.com:19302",
      "stun:stun2.l.google.com:19302",
    ],
  },
  {
    urls: ["stun:stun.cloudflare.com:3478"],
  },
];

const ROOM_CODE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function generateSecureRoomCode(length = 6) {
  const bytes = crypto.randomBytes(length);
  let code = "";
  for (let i = 0; i < length; i += 1) {
    code += ROOM_CODE_ALPHABET[bytes[i] % ROOM_CODE_ALPHABET.length];
  }
  return code;
}

export function normalizeRoomCode(raw) {
  return String(raw || "")
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 12);
}

function base64UrlEncode(input) {
  const buf = Buffer.isBuffer(input) ? input : Buffer.from(String(input), "utf8");
  return buf
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

/**
 * Mints a standard LiveKit JWT access token using Node's built-in crypto so
 * upgrading CALL_PROVIDER=livekit later needs zero extra npm dependencies.
 */
export function createLiveKitAccessToken({
  apiKey,
  apiSecret,
  roomName,
  identity,
  name,
  ttlSeconds = 3600,
}) {
  if (!apiKey || !apiSecret || !roomName || !identity) return "";
  const nowSec = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: "HS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: apiKey,
      sub: String(identity),
      name: String(name || "Learner"),
      nbf: nowSec - 5,
      exp: nowSec + ttlSeconds,
      video: {
        roomJoin: true,
        room: String(roomName),
        canPublish: true,
        canSubscribe: true,
        canPublishData: true,
      },
    })
  );
  const signature = base64UrlEncode(
    crypto.createHmac("sha256", apiSecret).update(`${header}.${payload}`).digest()
  );
  return `${header}.${payload}.${signature}`;
}

export function resolveIceServers(env = process.env, { includeTurnCredentials = true } = {}) {
  const servers = DEFAULT_FREE_ICE_SERVERS.map((entry) => ({
    urls: [...entry.urls],
  }));

  const customJson = String(env.CALL_ICE_SERVERS_JSON || "").trim();
  if (customJson) {
    try {
      const parsed = JSON.parse(customJson);
      if (Array.isArray(parsed)) {
        const sanitized = parsed
          .filter((item) => item && (typeof item.urls === "string" || Array.isArray(item.urls)))
          .map((item) => {
            const urls = Array.isArray(item.urls)
              ? item.urls.map((u) => String(u).trim()).filter(Boolean)
              : [String(item.urls).trim()].filter(Boolean);
            const out = { urls };
            if (includeTurnCredentials && item.username) {
              out.username = String(item.username);
            }
            if (includeTurnCredentials && item.credential) {
              out.credential = String(item.credential);
            }
            return out;
          })
          .filter((item) => item.urls.length > 0);
        if (sanitized.length > 0) {
          return sanitized;
        }
      }
    } catch {
      // Ignore malformed CALL_ICE_SERVERS_JSON and keep safe defaults.
    }
  }

  const turnUrl = String(env.TURN_SERVER_URL || "").trim();
  if (turnUrl) {
    const turnEntry = { urls: [turnUrl] };
    if (includeTurnCredentials) {
      const turnUser = String(env.TURN_USERNAME || "").trim();
      const turnCred = String(env.TURN_CREDENTIAL || "").trim();
      if (turnUser) turnEntry.username = turnUser;
      if (turnCred) turnEntry.credential = turnCred;
    }
    servers.push(turnEntry);
  }

  return servers;
}

export function resolveCallProviderConfig(env = process.env) {
  const requested = String(env.CALL_PROVIDER || "free_p2p").trim().toLowerCase() || "free_p2p";
  const turnConfigured = Boolean(String(env.TURN_SERVER_URL || "").trim() || String(env.CALL_ICE_SERVERS_JSON || "").trim());

  const livekitReady = Boolean(
    String(env.LIVEKIT_URL || "").trim() &&
      String(env.LIVEKIT_API_KEY || "").trim() &&
      String(env.LIVEKIT_API_SECRET || "").trim()
  );
  const agoraReady = Boolean(String(env.AGORA_APP_ID || "").trim());
  const dailyReady = Boolean(String(env.DAILY_API_KEY || "").trim());

  let activeProvider = "free_p2p";
  let fallbackReason = null;

  if (requested === "livekit") {
    if (livekitReady) activeProvider = "livekit";
    else fallbackReason = "LIVEKIT credentials not configured; using free_p2p";
  } else if (requested === "agora") {
    if (agoraReady) activeProvider = "agora";
    else fallbackReason = "AGORA_APP_ID not configured; using free_p2p";
  } else if (requested === "daily") {
    if (dailyReady) activeProvider = "daily";
    else fallbackReason = "DAILY_API_KEY not configured; using free_p2p";
  }

  const isPaidSfu = activeProvider !== "free_p2p";
  const maxGroupParticipants = isPaidSfu
    ? Math.max(4, Math.min(50, Number(env.CALL_SFU_MAX_PARTICIPANTS || 25) || 25))
    : Math.max(2, Math.min(8, Number(env.CALL_P2P_MAX_PARTICIPANTS || 6) || 6));

  const providerLabel = {
    free_p2p: turnConfigured ? "Free WebRTC P2P + TURN" : "Free WebRTC P2P ($0)",
    livekit: "LiveKit Cloud SFU",
    agora: "Agora RTC",
    daily: "Daily Video SFU",
  }[activeProvider];

  return {
    provider: activeProvider,
    requestedProvider: requested,
    providerLabel,
    costTier: isPaidSfu || turnConfigured ? "paid" : "free",
    transportMode: isPaidSfu ? "sfu" : "p2p_mesh",
    signalingMode: isPaidSfu ? "provider_sdk" : "http_poll",
    maxGroupParticipants,
    hasTurnRelay: turnConfigured,
    upgradeReady: true,
    fallbackReason,
  };
}

export function buildClientJoinTransportConfig({ room, user, env = process.env }) {
  const summary = resolveCallProviderConfig(env);
  const iceServers = resolveIceServers(env, { includeTurnCredentials: true });
  const roomIdStr = String(room?._id || room?.id || "");
  const userIdStr = String(user?._id || user?.id || "");

  let sfu = null;
  if (summary.provider === "livekit") {
    const serverUrl = String(env.LIVEKIT_URL || "").trim();
    const roomName = `engai_${roomIdStr}`;
    const token = createLiveKitAccessToken({
      apiKey: String(env.LIVEKIT_API_KEY || "").trim(),
      apiSecret: String(env.LIVEKIT_API_SECRET || "").trim(),
      roomName,
      identity: userIdStr,
      name: user?.name || "Learner",
    });
    sfu = {
      provider: "livekit",
      serverUrl,
      roomName,
      token,
      appId: null,
    };
  } else if (summary.provider === "agora") {
    sfu = {
      provider: "agora",
      serverUrl: null,
      roomName: `engai_${roomIdStr}`,
      token: null,
      appId: String(env.AGORA_APP_ID || "").trim(),
    };
  } else if (summary.provider === "daily") {
    const domain = String(env.DAILY_DOMAIN || "").trim().replace(/^https?:\/\//, "").replace(/\/$/, "");
    sfu = {
      provider: "daily",
      serverUrl: domain ? `https://${domain}/engai_${roomIdStr}` : null,
      roomName: `engai_${roomIdStr}`,
      token: null,
      appId: null,
    };
  }

  return {
    provider: summary.provider,
    providerLabel: summary.providerLabel,
    costTier: summary.costTier,
    transportMode: summary.transportMode,
    signalingMode: summary.signalingMode,
    maxGroupParticipants: summary.maxGroupParticipants,
    hasTurnRelay: summary.hasTurnRelay,
    iceServers,
    sfu,
  };
}

export const TALK_ROOM_MIN_MEMBERS = 10;
export const TALK_ROOM_MAX_MEMBERS = 20;

export function normalizeTalkRoomCapacity(requestedMax) {
  const num = Number(requestedMax);
  if (!Number.isFinite(num) || num <= 0) return TALK_ROOM_MAX_MEMBERS;
  return Math.max(TALK_ROOM_MIN_MEMBERS, Math.min(TALK_ROOM_MAX_MEMBERS, Math.round(num)));
}

export function collectTalkRoomMemberIds(room) {
  if (!room) return [];
  const seen = new Set();
  const pushId = (raw) => {
    const str = String(raw || "").trim();
    if (str && !seen.has(str)) seen.add(str);
  };
  pushId(room.hostUserId);
  if (room.targetUserId) pushId(room.targetUserId);
  for (const id of room.memberIds || []) pushId(id);
  for (const id of room.invitedUserIds || []) pushId(id);
  for (const p of room.participants || []) pushId(p?.userId);
  return Array.from(seen);
}

export function isOneOnOneCallMode(mode) {
  return mode === "direct" || mode === "random";
}

export function collectBusyUserIdsFromRooms(rooms = []) {
  const busy = new Set();
  for (const room of rooms || []) {
    if (!room) continue;
    const status = String(room.status || "");
    if (status !== "ringing" && status !== "active") continue;
    const participants = Array.isArray(room.participants) ? room.participants : [];
    for (const p of participants) {
      if (p?.userId) busy.add(String(p.userId));
    }
    if (status === "ringing" || participants.length > 0) {
      if (room.hostUserId) busy.add(String(room.hostUserId));
    }
    if (room.targetUserId && (status === "ringing" || (isOneOnOneCallMode(room.mode) && participants.length > 0))) {
      busy.add(String(room.targetUserId));
    }
  }
  return busy;
}

export function pickRandomFreeCandidate(
  candidates = [],
  onlineUserIds = new Set(),
  randomFn = Math.random,
  options = {}
) {
  if (!Array.isArray(candidates) || candidates.length === 0) return null;
  const { requireOnline = false, preferredUserIds = null } = options || {};
  const onlinePool = candidates.filter((c) => onlineUserIds.has(String(c._id || c.id)));
  if (requireOnline && onlinePool.length === 0) return null;

  const basePool = onlinePool.length > 0 ? onlinePool : candidates;
  let pool = basePool;
  if (preferredUserIds && typeof preferredUserIds.has === "function" && onlinePool.length > 0) {
    const preferredOnline = onlinePool.filter((c) => preferredUserIds.has(String(c._id || c.id)));
    if (preferredOnline.length > 0) {
      pool = preferredOnline;
    }
  }
  const idx = Math.min(pool.length - 1, Math.max(0, Math.floor(randomFn() * pool.length)));
  return pool[idx];
}

export function buildCallInvitePushPayload({ room, callerName }) {
  const safeCaller = String(callerName || room?.hostName || "Student").trim() || "Student";
  return {
    type: "call_invite",
    callRoomId: String(room?._id || room?.id || ""),
    callMode: String(room?.mode || "direct"),
    callerId: String(room?.hostUserId || ""),
    callerName: safeCaller,
    title: String(room?.title || `${safeCaller} is calling`),
    createdAt: String(room?.createdAt ? new Date(room.createdAt).toISOString() : new Date().toISOString()),
  };
}

export function buildCallEndedPushPayload({ roomId, reason = "ended", actorName = "" }) {
  return {
    type: "call_ended",
    callRoomId: String(roomId || ""),
    reason: String(reason || "ended"),
    actorName: String(actorName || "").trim(),
    endedAt: new Date().toISOString(),
  };
}

export const MAX_CONNECTED_CALL_SECONDS = 10_800;
export const MAX_CALL_VISIT_CLOCK_SKEW_SECONDS = 5;

const UNCONNECTED_ROOM_STATUSES = new Set(["ringing", "missed", "declined"]);
const UNCONNECTED_ENDED_REASONS = new Set(["cancelled", "declined", "no_answer"]);

export function sanitizeConnectedSeconds(raw, { maxSeconds = MAX_CONNECTED_CALL_SECONDS } = {}) {
  const num = Number(raw);
  if (!Number.isFinite(num) || num <= 0) return 0;
  const cap = Number.isFinite(Number(maxSeconds))
    ? Math.max(0, Math.min(MAX_CONNECTED_CALL_SECONDS, Math.floor(Number(maxSeconds))))
    : MAX_CONNECTED_CALL_SECONDS;
  if (cap <= 0) return 0;
  return Math.min(cap, Math.floor(num));
}

export function applyConnectedSecondsToTalkRecords(
  talkRecords = [],
  { userId, visitId, reportedSeconds, maxVisitSeconds = MAX_CONNECTED_CALL_SECONDS, now = new Date() } = {}
) {
  const uid = String(userId || "").trim();
  const list = Array.isArray(talkRecords)
    ? talkRecords.map((item) => (item && typeof item.toObject === "function" ? item.toObject() : { ...item }))
    : [];
  if (!uid) {
    return { updated: false, deltaSeconds: 0, record: null, records: list };
  }

  const clamped = sanitizeConnectedSeconds(reportedSeconds, { maxSeconds: maxVisitSeconds });
  if (clamped <= 0) {
    return { updated: false, deltaSeconds: 0, record: null, records: list };
  }

  const cleanVisitId = String(visitId || "default").trim().slice(0, 80) || "default";
  const nowDate = now instanceof Date ? now : new Date(now);
  const idx = list.findIndex((entry) => String(entry?.userId || "") === uid);

  if (idx >= 0) {
    const existing = list[idx];
    const prevTotal = Math.max(0, Math.floor(Number(existing.connectedSeconds || 0)));
    const prevCount = Math.max(0, Math.floor(Number(existing.talkCount || 0)));
    const sameVisit = String(existing.currentVisitId || "") === cleanVisitId;

    if (sameVisit) {
      const prevVisit = Math.max(0, Math.floor(Number(existing.currentVisitSeconds || 0)));
      if (clamped <= prevVisit) {
        return { updated: false, deltaSeconds: 0, record: existing, records: list };
      }
      const delta = clamped - prevVisit;
      const updatedRecord = {
        ...existing,
        userId: existing.userId || userId,
        connectedSeconds: prevTotal + delta,
        talkCount: Math.max(1, prevCount),
        currentVisitId: cleanVisitId,
        currentVisitSeconds: clamped,
        lastConnectedAt: nowDate,
      };
      list[idx] = updatedRecord;
      return { updated: true, deltaSeconds: delta, record: updatedRecord, records: list };
    }

    const updatedRecord = {
      ...existing,
      userId: existing.userId || userId,
      connectedSeconds: prevTotal + clamped,
      talkCount: prevCount + 1,
      currentVisitId: cleanVisitId,
      currentVisitSeconds: clamped,
      lastConnectedAt: nowDate,
    };
    list[idx] = updatedRecord;
    return { updated: true, deltaSeconds: clamped, record: updatedRecord, records: list };
  }

  const createdRecord = {
    userId,
    connectedSeconds: clamped,
    talkCount: 1,
    currentVisitId: cleanVisitId,
    currentVisitSeconds: clamped,
    lastConnectedAt: nowDate,
  };
  list.push(createdRecord);
  return { updated: true, deltaSeconds: clamped, record: createdRecord, records: list };
}

export function summarizeUserConnectedTalks(
  rooms = [],
  userIdStr,
  { todayStr = "", timezone = "Asia/Dhaka", toDateKey } = {}
) {
  const uid = String(userIdStr || "").trim();
  const activeDates = new Set();
  const recentSessions = [];
  let sessions = 0;
  let connectedSeconds = 0;
  let todayConnectedSeconds = 0;

  if (!uid || !Array.isArray(rooms)) {
    return {
      sessions: 0,
      connectedSeconds: 0,
      connectedMinutes: 0,
      todayConnectedSeconds: 0,
      todayConnectedMinutes: 0,
      activeDates,
      recentSessions,
    };
  }

  for (const room of rooms) {
    if (!room) continue;
    const status = String(room.status || "").toLowerCase();
    const endedReason = String(room.endedReason || "").toLowerCase();
    if (UNCONNECTED_ROOM_STATUSES.has(status) || UNCONNECTED_ENDED_REASONS.has(endedReason)) {
      continue;
    }

    const records = Array.isArray(room.talkRecords) ? room.talkRecords : [];
    const rec = records.find((entry) => String(entry?.userId || "") === uid);
    if (!rec) continue;

    const sec = Math.max(0, Math.floor(Number(rec.connectedSeconds || 0)));
    if (sec <= 0) continue;

    const count = Math.max(1, Math.floor(Number(rec.talkCount || 1)));
    sessions += count;
    connectedSeconds += sec;

    const ts = rec.lastConnectedAt || room.endedAt || room.connectedAt || room.updatedAt || room.startedAt;
    if (ts && typeof toDateKey === "function") {
      const dateKey = toDateKey(ts, timezone);
      if (dateKey) {
        activeDates.add(dateKey);
        if (todayStr && dateKey === todayStr) {
          const visitSec = Math.max(0, Math.floor(Number(rec.currentVisitSeconds || 0)));
          todayConnectedSeconds += visitSec > 0 ? Math.min(sec, visitSec) : sec;
        }
      }
    }

    const isHost = String(room.hostUserId || "") === uid;
    const displayTitle = isOneOnOneCallMode(room.mode)
      ? (isHost ? room.targetName : room.hostName) || room.title || "Bornoza Talk"
      : room.title || "Bornoza Talk";

    recentSessions.push({
      roomId: String(room._id || room.id || ""),
      mode: room.mode || "direct",
      title: displayTitle,
      topic: room.topic || "",
      connectedSeconds: sec,
      talkCount: count,
      connectedAt: ts ? new Date(ts).toISOString() : "",
    });
  }

  recentSessions.sort((a, b) => Date.parse(b.connectedAt || 0) - Date.parse(a.connectedAt || 0));

  return {
    sessions,
    connectedSeconds,
    connectedMinutes: Math.floor(connectedSeconds / 60),
    todayConnectedSeconds,
    todayConnectedMinutes: Math.floor(todayConnectedSeconds / 60),
    activeDates,
    recentSessions,
  };
}
