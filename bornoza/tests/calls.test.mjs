import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  applyConnectedSecondsToTalkRecords,
  buildCallEndedPushPayload,
  buildCallInvitePushPayload,
  buildClientJoinTransportConfig,
  collectBusyUserIdsFromRooms,
  collectTalkRoomMemberIds,
  createLiveKitAccessToken,
  generateSecureRoomCode,
  isOneOnOneCallMode,
  normalizeRoomCode,
  normalizeTalkRoomCapacity,
  pickRandomFreeCandidate,
  resolveCallProviderConfig,
  resolveIceServers,
  sanitizeConnectedSeconds,
  summarizeUserConnectedTalks,
} from "../src/lib/callProvider.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

function collectRouteFiles(dir) {
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectRouteFiles(full));
    } else if (entry.isFile() && entry.name === "route.js") {
      files.push(full);
    }
  }
  return files;
}

test("resolveCallProviderConfig defaults to zero-cost free_p2p mode with free STUN servers", () => {
  const config = resolveCallProviderConfig({});
  assert.equal(config.provider, "free_p2p");
  assert.equal(config.costTier, "free");
  assert.equal(config.transportMode, "p2p_mesh");
  assert.equal(config.signalingMode, "http_poll");
  assert.equal(config.maxGroupParticipants, 6);
  assert.equal(config.hasTurnRelay, false);
  assert.equal(config.upgradeReady, true);

  const ice = resolveIceServers({});
  assert.ok(ice.length >= 2);
  assert.ok(ice[0].urls.some((u) => u.startsWith("stun:")));
});

test("resolveCallProviderConfig falls back safely to free_p2p when paid SFU keys are missing", () => {
  const config = resolveCallProviderConfig({ CALL_PROVIDER: "livekit" });
  assert.equal(config.provider, "free_p2p");
  assert.equal(config.costTier, "free");
  assert.ok(config.fallbackReason.includes("LIVEKIT"));
});

test("resolveCallProviderConfig & buildClientJoinTransportConfig switch seamlessly to LiveKit when configured", () => {
  const env = {
    CALL_PROVIDER: "livekit",
    LIVEKIT_URL: "wss://example.livekit.cloud",
    LIVEKIT_API_KEY: "LK_TEST_KEY",
    LIVEKIT_API_SECRET: "super_secret_livekit_key_123456",
    CALL_SFU_MAX_PARTICIPANTS: "30",
  };
  const config = resolveCallProviderConfig(env);
  assert.equal(config.provider, "livekit");
  assert.equal(config.costTier, "paid");
  assert.equal(config.transportMode, "sfu");
  assert.equal(config.maxGroupParticipants, 30);

  const transport = buildClientJoinTransportConfig({
    room: { _id: "room123" },
    user: { _id: "user456", name: "Mahir" },
    env,
  });
  assert.equal(transport.provider, "livekit");
  assert.equal(transport.sfu.serverUrl, "wss://example.livekit.cloud");
  assert.equal(transport.sfu.roomName, "engai_room123");
  assert.equal(transport.sfu.token.split(".").length, 3);
  assert.ok(!transport.sfu.token.includes(env.LIVEKIT_API_SECRET));
});

test("createLiveKitAccessToken encodes valid JWT header and payload", () => {
  const jwt = createLiveKitAccessToken({
    apiKey: "apiKey1",
    apiSecret: "secret1",
    roomName: "engai_r1",
    identity: "u1",
    name: "Ayesha",
  });
  const [h, p, s] = jwt.split(".");
  assert.ok(h && p && s);
  const decodedPayload = JSON.parse(Buffer.from(p, "base64url").toString("utf8"));
  assert.equal(decodedPayload.iss, "apiKey1");
  assert.equal(decodedPayload.sub, "u1");
  assert.equal(decodedPayload.video.room, "engai_r1");
  assert.equal(decodedPayload.video.roomJoin, true);
});

test("generateSecureRoomCode and normalizeRoomCode enforce unambiguous uppercase codes", () => {
  const code = generateSecureRoomCode(6);
  assert.equal(code.length, 6);
  assert.match(code, /^[A-Z0-9]{6}$/);
  assert.equal(normalizeRoomCode(" eng-4k9 "), "ENG4K9");
});

test("buildCallInvitePushPayload builds safe call_invite payload", () => {
  const payload = buildCallInvitePushPayload({
    room: {
      _id: "c1",
      mode: "direct",
      hostUserId: "u1",
      hostName: "Mahir",
      title: "1-on-1 Practice",
    },
    callerName: "Mahir",
  });
  assert.equal(payload.type, "call_invite");
  assert.equal(payload.callRoomId, "c1");
  assert.equal(payload.callerName, "Mahir");
});

test("All video call Next.js routes enforce requireStudent and never trust client userId", () => {
  const routes = [
    ["src/app/api/calls/config/route.js", 1],
    ["src/app/api/calls/invites/route.js", 1],
    ["src/app/api/calls/random/route.js", 1],
    ["src/app/api/calls/rooms/route.js", 2],
    ["src/app/api/calls/rooms/join-by-code/route.js", 1],
    ["src/app/api/calls/rooms/[id]/route.js", 1],
    ["src/app/api/calls/rooms/[id]/join/route.js", 1],
    ["src/app/api/calls/rooms/[id]/leave/route.js", 1],
    ["src/app/api/calls/rooms/[id]/respond/route.js", 1],
    ["src/app/api/calls/rooms/[id]/signal/route.js", 1],
    ["src/app/api/calls/rooms/[id]/members/route.js", 2],
    ["src/app/api/calls/rooms/[id]/messages/route.js", 2],
  ];
  for (const [rel, expectedGuards] of routes) {
    const full = path.join(backendRoot, rel);
    assert.ok(fs.existsSync(full), `Missing call route ${rel}`);
    const src = fs.readFileSync(full, "utf8");
    const count = (src.match(/\bawait\s+requireStudent\(/g) || []).length;
    assert.ok(count >= expectedGuards, `${rel} must guard handlers with requireStudent`);
    assert.ok(!src.includes('searchParams.get("userId")'), `${rel} must not trust client-supplied userId`);
    if (rel === "src/app/api/calls/rooms/[id]/members/route.js") {
      // body.userId is the target student to invite; caller identity always comes from requireStudent (userDoc._id).
      assert.ok(src.includes("const uid = String(userDoc._id);"), `${rel} must derive caller uid from userDoc._id`);
      assert.ok(src.includes("addCallRoomMembers(user, id, body)"), `${rel} must pass authenticated user to addCallRoomMembers`);
    } else {
      assert.ok(!src.includes("body.userId"), `${rel} must not trust client-supplied userId`);
    }
  }
});

test("collectBusyUserIdsFromRooms identifies users currently in active or ringing calls", () => {
  assert.equal(isOneOnOneCallMode("direct"), true);
  assert.equal(isOneOnOneCallMode("random"), true);
  assert.equal(isOneOnOneCallMode("group_public"), false);

  const busy = collectBusyUserIdsFromRooms([
    {
      mode: "direct",
      status: "ringing",
      hostUserId: "u1",
      targetUserId: "u2",
      participants: [{ userId: "u1" }],
    },
    {
      mode: "group_public",
      status: "active",
      hostUserId: "u3",
      participants: [{ userId: "u3" }, { userId: "u4" }],
    },
    {
      mode: "random",
      status: "declined",
      hostUserId: "u5",
      targetUserId: "u6",
      participants: [],
    },
  ]);

  assert.equal(busy.has("u1"), true);
  assert.equal(busy.has("u2"), true);
  assert.equal(busy.has("u3"), true);
  assert.equal(busy.has("u4"), true);
  assert.equal(busy.has("u5"), false);
  assert.equal(busy.has("u6"), false);
});

test("pickRandomFreeCandidate prioritizes online free students and enforces requireOnline when requested", () => {
  const candidates = [
    { _id: "u1", name: "OfflineOne" },
    { _id: "u2", name: "OnlineOne" },
    { _id: "u3", name: "OnlineWaiting" },
  ];
  const onlinePicked = pickRandomFreeCandidate(candidates, new Set(["u2"]), () => 0.9);
  assert.equal(onlinePicked._id, "u2");

  const preferredPicked = pickRandomFreeCandidate(
    candidates,
    new Set(["u2", "u3"]),
    () => 0.1,
    { requireOnline: true, preferredUserIds: new Set(["u3"]) }
  );
  assert.equal(preferredPicked._id, "u3");

  assert.equal(
    pickRandomFreeCandidate(candidates, new Set(), () => 0.5, { requireOnline: true }),
    null
  );

  const fallbackPicked = pickRandomFreeCandidate(candidates, new Set(), () => 0.5);
  assert.equal(fallbackPicked._id, "u2");
  assert.equal(pickRandomFreeCandidate([], new Set(["u2"])), null);
});

test("buildCallEndedPushPayload and call.service.js dispatch instant call_ended pushes and bye signals", () => {
  const payload = buildCallEndedPushPayload({
    roomId: "room_xyz",
    reason: "cancelled",
    actorName: "Mahir",
  });
  assert.equal(payload.type, "call_ended");
  assert.equal(payload.callRoomId, "room_xyz");
  assert.equal(payload.reason, "cancelled");
  assert.equal(payload.actorName, "Mahir");
  assert.ok(payload.endedAt);

  const endSrc = [
    "src/lib/callHelpers.js",
    "src/app/api/calls/rooms/[id]/respond/route.js",
    "src/app/api/calls/rooms/[id]/leave/route.js",
  ]
    .map((rel) => fs.readFileSync(path.join(backendRoot, rel), "utf8"))
    .join("\n");
  assert.ok(endSrc.includes("dispatchCallEndedPush"));
  assert.ok(endSrc.includes('type: "bye"'));
});

test("Talk Room capacity enforces 10-20 students and deduplicates member IDs cleanly", () => {
  assert.equal(normalizeTalkRoomCapacity(undefined), 20);
  assert.equal(normalizeTalkRoomCapacity(0), 20);
  assert.equal(normalizeTalkRoomCapacity(4), 10);
  assert.equal(normalizeTalkRoomCapacity(10), 10);
  assert.equal(normalizeTalkRoomCapacity(15), 15);
  assert.equal(normalizeTalkRoomCapacity(20), 20);
  assert.equal(normalizeTalkRoomCapacity(99), 20);

  const memberIds = collectTalkRoomMemberIds({
    hostUserId: "u1",
    memberIds: ["u1", "u2", "u3"],
    invitedUserIds: ["u3", "u4"],
    participants: [{ userId: "u2" }, { userId: "u5" }],
  });
  assert.deepEqual(memberIds, ["u1", "u2", "u3", "u4", "u5"]);

  const talkSrc = [
    "src/lib/callHelpers.js",
    "src/app/api/calls/rooms/route.js",
    "src/app/api/calls/rooms/[id]/members/route.js",
    "src/app/api/calls/rooms/[id]/messages/route.js",
  ]
    .map((rel) => fs.readFileSync(path.join(backendRoot, rel), "utf8"))
    .join("\n");
  assert.ok(talkSrc.includes("ensureLinkedChatRoom"));
  assert.ok(talkSrc.includes('mode: { $in: ["direct", "random"] }'));
});

test("Direct & random video calls enforce online-only and not-in-another-call across both backends", () => {
  // Active 1-on-1 room where heartbeats all expired (participants empty) must not stay falsely busy
  const staleBusy = collectBusyUserIdsFromRooms([
    {
      mode: "direct",
      status: "active",
      hostUserId: "u1",
      targetUserId: "u2",
      participants: [],
    },
  ]);
  assert.equal(staleBusy.has("u1"), false);
  assert.equal(staleBusy.has("u2"), false);

  // Active 1-on-1 room with live participants marks both host and target busy
  const liveBusy = collectBusyUserIdsFromRooms([
    {
      mode: "direct",
      status: "active",
      hostUserId: "u1",
      targetUserId: "u2",
      participants: [{ userId: "u1" }],
    },
  ]);
  assert.equal(liveBusy.has("u1"), true);
  assert.equal(liveBusy.has("u2"), true);

  const callSrc = [
    "src/app/api/calls/rooms/route.js",
    "src/app/api/calls/random/route.js",
    "src/lib/callHelpers.js",
  ]
    .map((rel) => fs.readFileSync(path.join(backendRoot, rel), "utf8"))
    .join("\n");

  assert.equal(callSrc.includes("offline right now"), false);
  assert.ok(callSrc.includes("missedCall: true"));
  assert.ok(callSrc.includes('status: "missed"'));
  assert.ok(callSrc.includes("call_missed"));
  assert.ok(callSrc.includes("STUDENT_BUSY"));
  assert.ok(callSrc.includes("CALLER_BUSY"));
  assert.ok(callSrc.includes("requireOnline: true"));
  assert.equal(fs.existsSync(path.resolve(backendRoot, "..", "backend")), false);
});

test("/bornoza-talk replaces /calls with permanent redirect, SEO metadata, structured data, and internal links", () => {
  const newRouteFile = path.join(backendRoot, "src/app/(website)/bornoza-talk/page.js");
  const oldRouteFile = path.join(backendRoot, "src/app/(dashboard)/calls/page.js");
  assert.ok(fs.existsSync(newRouteFile), "Expected /bornoza-talk route under (website)");
  assert.equal(fs.existsSync(oldRouteFile), false, "Old /calls route should be removed");

  const newRouteSrc = fs.readFileSync(newRouteFile, "utf8");
  assert.match(newRouteSrc, /buildPublicMetadata\("\/bornoza-talk"\)/);
  assert.match(newRouteSrc, /buildBreadcrumbJsonLd\("\/bornoza-talk"\)/);
  assert.match(newRouteSrc, /buildBornozaTalkJsonLd\(\)/);
  assert.match(newRouteSrc, /buildFaqJsonLd\(/);
  assert.match(newRouteSrc, /BornozaTalkDualView/);

  const seoConstantsSrc = fs.readFileSync(path.join(backendRoot, "src/constants/seo.js"), "utf8");
  const publicRoutesMatch = seoConstantsSrc.match(/PUBLIC_SEO_ROUTES\s*=\s*\[([\s\S]*?)\]/);
  const disallowedMatch = seoConstantsSrc.match(/DISALLOWED_CRAWL_ROUTES\s*=\s*\[([\s\S]*?)\]/);
  assert.match(publicRoutesMatch[1], /"\/bornoza-talk"/);
  assert.doesNotMatch(disallowedMatch[1], /"\/bornoza-talk"/);
  assert.doesNotMatch(disallowedMatch[1], /"\/calls"/);

  const seoMetaSrc = fs.readFileSync(path.join(backendRoot, "src/lib/seoMetadata.js"), "utf8");
  assert.match(seoMetaSrc, /"\/bornoza-talk":\s*\{/);

  const nextCfgSrc = fs.readFileSync(path.join(backendRoot, "next.config.mjs"), "utf8");
  assert.match(nextCfgSrc, /source:\s*"\/calls"[\s\S]*destination:\s*"\/bornoza-talk"[\s\S]*permanent:\s*true/);

  for (const rel of [
    "src/components/layout/AppShell.jsx",
    "src/components/layout/PersistentAppShell.jsx",
    "src/features/dashboard/HomePage.jsx",
    "src/features/dashboard/RandomVideoCallPage.jsx",
    "src/features/dashboard/ProgressPage.jsx",
    "src/components/calls/ActiveCallStage.jsx",
    "src/components/providers/CallSessionContext.jsx",
  ]) {
    const src = fs.readFileSync(path.join(backendRoot, rel), "utf8");
    assert.ok(src.includes('"/bornoza-talk"'), `${rel} should reference "/bornoza-talk"`);
    assert.equal(src.includes('"/calls"'), false, `${rel} should no longer reference "/calls"`);
  }
});

test("sanitizeConnectedSeconds and applyConnectedSecondsToTalkRecords enforce monotonic clamped talk tracking", () => {
  assert.equal(sanitizeConnectedSeconds(0), 0);
  assert.equal(sanitizeConnectedSeconds(-12), 0);
  assert.equal(sanitizeConnectedSeconds("abc"), 0);
  assert.equal(sanitizeConnectedSeconds(42.9), 42);
  assert.equal(sanitizeConnectedSeconds(500, { maxSeconds: 120 }), 120);

  const t1 = new Date("2026-12-10T10:00:00Z");
  const zero = applyConnectedSecondsToTalkRecords([], {
    userId: "u1",
    visitId: "v1",
    reportedSeconds: 0,
    now: t1,
  });
  assert.equal(zero.updated, false);
  assert.equal(zero.records.length, 0);

  const first = applyConnectedSecondsToTalkRecords([], {
    userId: "u1",
    visitId: "v1",
    reportedSeconds: 30,
    maxVisitSeconds: 60,
    now: t1,
  });
  assert.equal(first.updated, true);
  assert.equal(first.deltaSeconds, 30);
  assert.equal(first.record.talkCount, 1);
  assert.equal(first.record.connectedSeconds, 30);

  const dup = applyConnectedSecondsToTalkRecords(first.records, {
    userId: "u1",
    visitId: "v1",
    reportedSeconds: 25,
    maxVisitSeconds: 60,
    now: t1,
  });
  assert.equal(dup.updated, false);
  assert.equal(dup.deltaSeconds, 0);

  const clampedPoll = applyConnectedSecondsToTalkRecords(first.records, {
    userId: "u1",
    visitId: "v1",
    reportedSeconds: 120,
    maxVisitSeconds: 60,
    now: t1,
  });
  assert.equal(clampedPoll.updated, true);
  assert.equal(clampedPoll.deltaSeconds, 30);
  assert.equal(clampedPoll.record.connectedSeconds, 60);
  assert.equal(clampedPoll.record.talkCount, 1);

  const secondVisit = applyConnectedSecondsToTalkRecords(clampedPoll.records, {
    userId: "u1",
    visitId: "v2",
    reportedSeconds: 45,
    maxVisitSeconds: 100,
    now: t1,
  });
  assert.equal(secondVisit.updated, true);
  assert.equal(secondVisit.deltaSeconds, 45);
  assert.equal(secondVisit.record.connectedSeconds, 105);
  assert.equal(secondVisit.record.talkCount, 2);
  assert.equal(secondVisit.record.currentVisitSeconds, 45);
});

test("summarizeUserConnectedTalks counts only connected time across visits and excludes unconnected calls", () => {
  const toDateKey = (ts) => new Date(ts).toISOString().slice(0, 10);
  const rooms = [
    // Excluded: ringing / missed / declined / cancelled
    {
      _id: "r_ring",
      mode: "direct",
      status: "ringing",
      talkRecords: [{ userId: "u1", connectedSeconds: 90, talkCount: 1 }],
    },
    {
      _id: "r_cancel",
      mode: "direct",
      status: "ended",
      endedReason: "cancelled",
      talkRecords: [{ userId: "u1", connectedSeconds: 90, talkCount: 1 }],
    },
    // Excluded: 0 seconds or missing talkRecords
    {
      _id: "r_zero",
      mode: "direct",
      status: "ended",
      endedReason: "completed",
      talkRecords: [{ userId: "u1", connectedSeconds: 0, talkCount: 0 }],
    },
    { _id: "r_empty", mode: "direct", status: "ended", participants: [{ userId: "u1" }] },
    // Included: 1-on-1 where u1 is non-host callee who already left participants
    {
      _id: "r_direct",
      mode: "direct",
      status: "ended",
      endedReason: "completed",
      hostUserId: "u2",
      hostName: "Ayesha",
      targetUserId: "u1",
      targetName: "Mahir",
      participants: [],
      talkRecords: [
        {
          userId: "u1",
          connectedSeconds: 90,
          talkCount: 1,
          currentVisitSeconds: 90,
          lastConnectedAt: "2026-12-10T09:00:00Z",
        },
      ],
    },
    // Included: persistent group room with 2 visits (yesterday 60s + today 90s = 150s)
    {
      _id: "r_group",
      mode: "group_public",
      status: "active",
      title: "Morning Club",
      participants: [],
      talkRecords: [
        {
          userId: "u1",
          connectedSeconds: 150,
          talkCount: 2,
          currentVisitSeconds: 90,
          lastConnectedAt: "2026-12-11T09:00:00Z",
        },
      ],
    },
  ];

  const summary = summarizeUserConnectedTalks(rooms, "u1", {
    todayStr: "2026-12-11",
    toDateKey,
  });
  assert.equal(summary.sessions, 3);
  assert.equal(summary.connectedSeconds, 240);
  assert.equal(summary.connectedMinutes, 4);
  assert.equal(summary.todayConnectedSeconds, 90);
  assert.equal(summary.todayConnectedMinutes, 1);
  assert.deepEqual([...summary.activeDates].sort(), ["2026-12-10", "2026-12-11"]);
  assert.equal(summary.recentSessions.length, 2);
  assert.equal(summary.recentSessions[0].title, "Morning Club");
  assert.equal(summary.recentSessions[1].title, "Ayesha");

  const shortOnly = summarizeUserConnectedTalks(
    [
      {
        _id: "r_short",
        mode: "random",
        status: "ended",
        talkRecords: [{ userId: "u1", connectedSeconds: 45, talkCount: 1 }],
      },
    ],
    "u1"
  );
  assert.equal(shortOnly.sessions, 1);
  assert.equal(shortOnly.connectedSeconds, 45);
  assert.equal(shortOnly.connectedMinutes, 0);
});


