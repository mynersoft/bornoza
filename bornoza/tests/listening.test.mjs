import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  buildYouTubeEmbedUrl,
  buildYouTubeThumbnailUrl,
  buildYouTubeWatchUrl,
  coercePlainString,
  escapeRegex,
  extractYouTubeVideoId,
  formatListeningVideo,
  isValidYouTubeVideoId,
  LISTENING_LEVELS,
  normalizeListeningVideoPayload,
} from "../src/lib/youtubeUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const WEB_ROOT = path.resolve(__dirname, "..");
const REPO_ROOT = path.resolve(WEB_ROOT, "..");

function readWeb(rel) {
  return fs.readFileSync(path.join(WEB_ROOT, rel), "utf8");
}

function readRepo(rel) {
  return fs.readFileSync(path.join(REPO_ROOT, rel), "utf8");
}

test("extractYouTubeVideoId accepts canonical YouTube links and raw IDs", () => {
  const id = "dQw4w9WgXcQ";
  const samples = [
    id,
    `https://www.youtube.com/watch?v=${id}`,
    `https://youtube.com/watch?v=${id}&t=90s`,
    `https://m.youtube.com/watch?list=PL99&v=${id}`,
    `https://music.youtube.com/watch?v=${id}`,
    `https://youtu.be/${id}?si=token`,
    `https://www.youtube.com/shorts/${id}`,
    `https://www.youtube.com/embed/${id}?rel=0`,
    `https://www.youtube-nocookie.com/embed/${id}`,
    `https://www.youtube.com/live/${id}`,
    `https://www.youtube.com/v/${id}`,
    `  https://youtu.be/${id}  `,
    `http://youtu.be/${id}`,
  ];
  for (const sample of samples) {
    assert.equal(extractYouTubeVideoId(sample), id, `Expected ${id} for ${sample}`);
  }
  assert.equal(isValidYouTubeVideoId("aB3_dE6-gH9"), true);
});

test("extractYouTubeVideoId rejects unsafe schemes, non-YouTube hosts, and malformed inputs", () => {
  const id = "dQw4w9WgXcQ";
  const bad = [
    null,
    undefined,
    12345,
    { $ne: "" },
    "",
    "   ",
    "short",
    "tooLongVideoId1234",
    "javascript:alert(1)",
    "data:text/html,<script>alert(1)</script>",
    "file:///etc/passwd",
    `https://evil-youtube.com/watch?v=${id}`,
    `https://youtube.com.evil.com/watch?v=${id}`,
    `https://user:pass@www.youtube.com/watch?v=${id}`,
    `https://user@youtu.be/${id}`,
    "https://vimeo.com/123456789",
    "https://www.youtube.com/watch?v=bad",
    "https://www.youtube.com/watch",
    "https://www.youtube.com/embed/<script>123",
    "https://youtu.be/../../etc/passwd",
  ];
  for (const sample of bad) {
    assert.equal(extractYouTubeVideoId(sample), null, `Expected null for ${String(sample)}`);
  }
});

test("canonical YouTube URL builders return safe URLs only for valid IDs", () => {
  const id = "dQw4w9WgXcQ";
  assert.equal(
    buildYouTubeEmbedUrl(id),
    `https://www.youtube-nocookie.com/embed/${id}?rel=0&modestbranding=1`
  );
  assert.equal(buildYouTubeWatchUrl(id), `https://www.youtube.com/watch?v=${id}`);
  assert.equal(buildYouTubeThumbnailUrl(id), `https://i.ytimg.com/vi/${id}/hqdefault.jpg`);
  assert.equal(buildYouTubeEmbedUrl("javascript:alert(1)"), "");
  assert.equal(buildYouTubeWatchUrl("bad"), "");
  assert.equal(buildYouTubeThumbnailUrl("bad"), "");
});

test("escapeRegex and coercePlainString sanitize untrusted inputs", () => {
  assert.equal(escapeRegex("a+b*(c)?[d]^$."), "a\\+b\\*\\(c\\)\\?\\[d\\]\\^\\$\\.");
  assert.equal(escapeRegex({ $regex: ".*" }), "");
  assert.equal(coercePlainString({ $ne: "" }, 50), "");
  assert.equal(coercePlainString("  hello\u0000\r\nworld  ", 50), "hello\nworld");
  assert.equal(coercePlainString("abcdef", 3), "abc");
});

test("normalizeListeningVideoPayload validates create/update payloads and strips unsafe values", () => {
  const valid = normalizeListeningVideoPayload({
    title: "  Daily Coffee Dialogue  ",
    youtubeUrl: "https://youtu.be/dQw4w9WgXcQ?t=12",
    level: "b1",
    category: "Conversation",
    durationLabel: "5:40",
    banglaNote: "দৈনন্দিন কথোপকথন",
    sortOrder: 3.9,
    isPublished: false,
    injectedField: "should_not_pass",
  });
  assert.equal(valid.error, null);
  assert.equal(valid.value.title, "Daily Coffee Dialogue");
  assert.equal(valid.value.youtubeId, "dQw4w9WgXcQ");
  assert.equal(valid.value.youtubeUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(valid.value.thumbnailUrl, "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  assert.equal(valid.value.level, "B1");
  assert.equal(valid.value.sortOrder, 3);
  assert.equal(valid.value.isPublished, false);
  assert.equal("injectedField" in valid.value, false);

  assert.ok(normalizeListeningVideoPayload(null).error);
  assert.ok(normalizeListeningVideoPayload([]).error);
  assert.ok(normalizeListeningVideoPayload({ title: "A", youtubeUrl: "dQw4w9WgXcQ" }).error);
  assert.ok(
    normalizeListeningVideoPayload({ title: "Valid Title", youtubeUrl: "https://evil.com/v" }).error
  );
  assert.ok(
    normalizeListeningVideoPayload({
      title: "Valid Title",
      youtubeUrl: "dQw4w9WgXcQ",
      level: "Z9",
    }).error
  );
  assert.ok(
    normalizeListeningVideoPayload({
      title: { $ne: "" },
      youtubeUrl: "dQw4w9WgXcQ",
    }).error
  );

  const partial = normalizeListeningVideoPayload({ isPublished: true }, { partial: true });
  assert.deepEqual(partial, { value: { isPublished: true }, error: null });
  assert.ok(normalizeListeningVideoPayload({}, { partial: true }).error);
  assert.deepEqual(LISTENING_LEVELS, ["A1", "A2", "B1", "B2", "C1", "C2"]);
});

test("formatListeningVideo returns canonical YouTube URLs and watched status", () => {
  const formatted = formatListeningVideo(
    {
      _id: "507f1f77bcf86cd799439011",
      title: "Sample",
      youtubeId: "dQw4w9WgXcQ",
      youtubeUrl: "https://evil.com/ignored",
      thumbnailUrl: "https://evil.com/ignored.jpg",
      level: "B1",
      category: "Conversation",
      sortOrder: 2,
      isPublished: true,
    },
    new Set(["507f1f77bcf86cd799439011"])
  );
  assert.equal(formatted.id, "507f1f77bcf86cd799439011");
  assert.equal(formatted.youtubeUrl, "https://www.youtube.com/watch?v=dQw4w9WgXcQ");
  assert.equal(formatted.thumbnailUrl, "https://i.ytimg.com/vi/dQw4w9WgXcQ/hqdefault.jpg");
  assert.equal(formatted.completed, true);
});

test("connectDB provides the shared cached DB connector without hardcoded fallback URIs", () => {
  const connectSrc = readWeb("src/lib/connectDB.js");
  assert.equal(fs.existsSync(path.join(WEB_ROOT, "src/lib/db.js")), false);
  assert.match(connectSrc, /export\s+async\s+function\s+connectDB\b/);
  assert.match(connectSrc, /globalThis/);
  assert.doesNotMatch(connectSrc, /localhost|127\.0\.0\.1|shalbanfood/i);
});

test("listening API routes use direct NextResponse + connectDB handlers without extra wrapper files", () => {
  assert.equal(fs.existsSync(path.join(WEB_ROOT, "src/lib/handlers/listening.handlers.js")), false);
  assert.equal(
    fs.existsSync(path.join(WEB_ROOT, "src/modules/listening/listening.service.js")),
    false
  );

  const routes = [
    ["src/app/api/v1/listening/route.js", ["GET"], "requireStudent"],
    ["src/app/api/v1/listening/[id]/complete/route.js", ["POST"], "requireStudent"],
    ["src/app/api/v1/admin/listening/route.js", ["GET", "POST"], "requireAdmin"],
    ["src/app/api/v1/admin/listening/[id]/route.js", ["PATCH", "DELETE"], "requireAdmin"],
  ];
  for (const [rel, methods, guard] of routes) {
    const src = readWeb(rel);
    assert.match(src, /export const runtime\s*=\s*["']nodejs["']/, `${rel} missing nodejs runtime`);
    assert.match(src, /export const dynamic\s*=\s*["']force-dynamic["']/, `${rel} missing force-dynamic`);
    assert.match(src, /from\s+["']next\/server["']/, `${rel} should use NextResponse`);
    assert.match(src, /from\s+["']@\/lib\/connectDB["']/, `${rel} should import @/lib/connectDB`);
    assert.match(src, /NextResponse\.json\(/, `${rel} should return NextResponse.json`);
    assert.match(src, new RegExp(`await\\s+${guard}\\(`), `${rel} missing ${guard}`);
    assert.match(src, /NO_STORE_HEADERS/, `${rel} missing Cache-Control private no-store header`);
    assert.doesNotMatch(src, /body\?\.userId|searchParams\.get\(["']userId["']\)/);
    for (const method of methods) {
      assert.match(src, new RegExp(`export async function ${method}\\b`), `${rel} missing ${method}`);
    }
  }

  const studentGet = readWeb("src/app/api/v1/listening/route.js");
  assert.match(studentGet, /escapeRegex/);
  assert.match(studentGet, /auth\.user\.firebaseUid/);

  const completePost = readWeb("src/app/api/v1/listening/[id]/complete/route.js");
  assert.match(completePost, /ObjectId\.isValid/);
  assert.match(completePost, /typeof completed !== ["']boolean["']/);
  assert.match(completePost, /auth\.user\.firebaseUid/);

  const adminId = readWeb("src/app/api/v1/admin/listening/[id]/route.js");
  assert.match(adminId, /ObjectId\.isValid/);
  assert.match(adminId, /UserListeningProgress\.deleteMany/);

  const routeAuth = readWeb("src/lib/routeAuth.js");
  assert.match(routeAuth, /verifyRequestToken/);
  assert.match(routeAuth, /resolveAdminCaller/);
  assert.match(routeAuth, /rateLimit/);
  assert.match(routeAuth, /private, no-store/);

  const apiClient = readWeb("src/lib/apiClient.js");
  assert.match(apiClient, /"data" in envelope \? envelope\.data : envelope/);

  const networkClient = readRepo("app/src/main/java/com/example/core/network/NetworkClient.kt");
  assert.match(networkClient, /json\?\.optString\("message"\)/);
});

test("listening Mongoose models define indexes and reuse compiled models", () => {
  const videoModel = readWeb("src/models/ListeningVideo.js");
  assert.match(videoModel, /mongoose\.models\.ListeningVideo\s*\|\|/);
  assert.match(videoModel, /index\(\{\s*isPublished:\s*1,\s*sortOrder:\s*1,\s*createdAt:\s*-1\s*\}\)/);

  const progressModel = readWeb("src/models/UserListeningProgress.js");
  assert.match(progressModel, /mongoose\.models\.UserListeningProgress\s*\|\|/);
  assert.match(progressModel, /index\(\{\s*userId:\s*1,\s*videoId:\s*1\s*\},\s*\{\s*unique:\s*true\s*\}\)/);
});

test("standalone student chat is removed while listening practice is wired on web and Android", () => {
  assert.equal(fs.existsSync(path.join(WEB_ROOT, "src/app/(dashboard)/chat/page.js")), false);
  assert.equal(fs.existsSync(path.join(WEB_ROOT, "src/features/dashboard/ChatPage.jsx")), false);
  assert.equal(fs.existsSync(path.join(WEB_ROOT, "src/components/chat/ChatRoomInfoModal.jsx")), false);
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, "app/src/main/java/com/example/feature/chat/ChatThreadScreen.kt")),
    false
  );
  assert.equal(
    fs.existsSync(path.join(REPO_ROOT, "app/src/main/java/com/example/feature/chat/ChatViewModel.kt")),
    false
  );

  const appShell = readWeb("src/components/layout/AppShell.jsx");
  assert.doesNotMatch(appShell, /Student Chat/);
  assert.match(appShell, /\/listening/);
  assert.match(appShell, /\/bornoza-talk/);

  const mainActivity = readRepo("app/src/main/java/com/example/MainActivity.kt");
  assert.match(mainActivity, /const val LISTENING = "listening"/);
  assert.match(mainActivity, /ListeningRoute/);

  const adminScreens = readRepo("app/src/main/java/com/example/feature/admin/AdminScreens.kt");
  assert.match(adminScreens, /AdminListeningPanel/);
  assert.match(adminScreens, /admin_tab_listening/);
});
