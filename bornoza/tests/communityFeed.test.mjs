import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  COMMUNITY_XP_RULES,
  MAX_COMMENT_LENGTH,
  MAX_POST_LENGTH,
  buildStudentProfilePath,
  buildUsernameBaseCandidate,
  computeCommunityXp,
  getCommunityLevelInfo,
  normalizeUsernameInput,
  sanitizeCommunityPlainText,
  validateCommentContent,
  validatePostContent,
  validateUsernameFormat,
} from "../src/lib/communityUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function walkFiles(dir, ignoreDirs = new Set(["node_modules", ".next", ".git"])) {
  const out = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    if (ignoreDirs.has(entry.name)) continue;
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...walkFiles(full, ignoreDirs));
    } else {
      out.push(full);
    }
  }
  return out;
}

test("sanitizeCommunityPlainText normalizes CRLF, strips control chars, and preserves line breaks", () => {
  const dirty = "  Hello\r\n\x07World!\r\n\r\n\r\n\r\nSecond paragraph.\x00  ";
  const cleaned = sanitizeCommunityPlainText(dirty);
  assert.equal(cleaned, "Hello\nWorld!\n\nSecond paragraph.");
});

test("validatePostContent enforces non-empty text and 1000-char limit", () => {
  assert.throws(() => validatePostContent("   \n\t  "), {
    status: 400,
    code: "VALIDATION_ERROR",
  });

  assert.throws(() => validatePostContent("a".repeat(MAX_POST_LENGTH + 1)), {
    status: 400,
    code: "VALIDATION_ERROR",
  });

  const valid = validatePostContent("Today I practiced English speaking.");
  assert.equal(valid, "Today I practiced English speaking.");
});

test("validateCommentContent enforces non-empty text and 500-char limit", () => {
  assert.throws(() => validateCommentContent("   "), {
    status: 400,
    code: "VALIDATION_ERROR",
  });

  assert.throws(() => validateCommentContent("x".repeat(MAX_COMMENT_LENGTH + 1)), {
    status: 400,
    code: "VALIDATION_ERROR",
  });

  assert.equal(validateCommentContent("  Great job! "), "Great job!");
});

test("Community Mongoose models enforce indexes, timestamps, and unique post+user likes", () => {
  const likeModel = fs.readFileSync(path.join(rootDir, "src/models/CommunityLike.js"), "utf8");
  assert.match(likeModel, /index\(\{\s*postId:\s*1,\s*userId:\s*1\s*\},\s*\{\s*unique:\s*true\s*\}\)/);
  assert.match(likeModel, /mongoose\.models\.CommunityLike\s*\|\|\s*mongoose\.model/);

  for (const [file, modelName] of [
    ["src/models/CommunityPost.js", "CommunityPost"],
    ["src/models/CommunityComment.js", "CommunityComment"],
    ["src/models/CommunityLike.js", "CommunityLike"],
  ]) {
    const src = fs.readFileSync(path.join(rootDir, file), "utf8");
    assert.match(src, /new\s+mongoose\.Schema\(/, `${file} must define schema`);
    assert.match(src, /timestamps\s*:/, `${file} must configure timestamps`);
    assert.match(
      src,
      new RegExp(`mongoose\\.models\\.${modelName}\\s*\\|\\|\\s*mongoose\\.model\\(["']${modelName}["']`),
      `${file} must reuse existing mongoose model`
    );
  }
});

test("Community routes exist, run on nodejs runtime, and Writing Assistant is removed", () => {
  const routes = [
    ["src/app/api/v1/community/posts/route.js", ["GET", "POST"]],
    ["src/app/api/v1/community/posts/[postId]/route.js", ["PATCH", "DELETE"]],
    ["src/app/api/v1/community/posts/[postId]/like/route.js", ["POST"]],
    ["src/app/api/v1/community/posts/[postId]/comments/route.js", ["GET", "POST"]],
    ["src/app/api/v1/community/posts/[postId]/comments/[commentId]/route.js", ["DELETE"]],
  ];

  for (const [relPath, methods] of routes) {
    const absPath = path.join(rootDir, relPath);
    assert.ok(fs.existsSync(absPath), `Missing route file: ${relPath}`);
    const src = fs.readFileSync(absPath, "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/);
    for (const method of methods) {
      const pattern = new RegExp(
        `(?:export\\s+(?:const|(?:async\\s+)?function)\\s+${method}\\b|export\\s*\\{[^}]*\\bas\\s+${method}\\b[^}]*\\})`
      );
      assert.match(src, pattern, `${relPath} must export ${method}`);
    }
  }

  for (const removedPath of [
    "src/components/community/HandwritingScannerModal.jsx",
    "src/lib/communityOcrService.js",
    "src/app/api/v1/community/ocr/route.js",
    "src/app/(dashboard)/writing-assistant/page.js",
    "src/features/dashboard/WritingAssistantPage.jsx",
    "src/components/writing/WritingAssistantEditor.jsx",
    "src/app/api/v1/writing-assistant/check/route.js",
    "src/lib/writingAssistantService.js",
    "src/lib/meaningChecker.js",
  ]) {
    assert.equal(fs.existsSync(path.join(rootDir, removedPath)), false, `${removedPath} should be removed`);
  }

  const handlersSrc = fs.readFileSync(
    path.join(rootDir, "src/lib/handlers/community.handlers.js"),
    "utf8"
  );
  assert.match(handlersSrc, /withAuth/);
  assert.match(handlersSrc, /rateLimit/);
});

test("Client bundle never exposes server secrets, disables paste in Community composer, and uses JavaScript only", () => {
  const allFiles = walkFiles(path.join(rootDir, "src"));
  const tsFiles = allFiles.filter((f) => /\.(ts|tsx|mts|cts)$/i.test(f));
  assert.deepEqual(tsFiles, []);

  const clientDirs = [
    path.join(rootDir, "src/components"),
    path.join(rootDir, "src/features"),
    path.join(rootDir, "src/app/(dashboard)"),
  ];
  for (const dir of clientDirs) {
    for (const file of walkFiles(dir)) {
      const src = fs.readFileSync(file, "utf8");
      assert.doesNotMatch(src, /OCR_API_KEY|LANGUAGETOOL_API_KEY|LANGUAGETOOL_USERNAME/);
      if (!file.endsWith("GoogleAnalytics.js")) {
        assert.doesNotMatch(src, /useSearchParams\(/);
      }
    }
  }

  const composerSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/CreatePostComposer.jsx"),
    "utf8"
  );
  assert.match(composerSrc, /onPaste=/);
  assert.match(composerSrc, /onDrop=/);
  assert.doesNotMatch(composerSrc, /WritingAssistantEditor|Writing Assistant|Scan Handwriting|HandwritingScannerModal/);
  assert.doesNotMatch(composerSrc, /Follow|Bookmark|Share/);

  const postCardSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/FeedPostCard.jsx"),
    "utf8"
  );
  assert.doesNotMatch(postCardSrc, /WritingAssistantEditor|Writing Assistant/);

  const appShellSrc = fs.readFileSync(
    path.join(rootDir, "src/components/layout/AppShell.jsx"),
    "utf8"
  );
  assert.doesNotMatch(appShellSrc, /\/writing-assistant|Writing Assistant/);

  const homeSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/HomePage.jsx"),
    "utf8"
  );
  assert.doesNotMatch(homeSrc, /\/writing-assistant|Writing Assistant/);

  const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf8");
  assert.doesNotMatch(envExample, /OCR_PROVIDER=|OCR_API_KEY=|LANGUAGETOOL_API_URL=/);
});

test("Community Feed reuses Reading Word Lookup modal, endpoints, and clickable word tokens", () => {
  const modalSrc = fs.readFileSync(
    path.join(rootDir, "src/components/common/WordLookupModal.jsx"),
    "utf8"
  );
  assert.match(modalSrc, /\/api\/v1\/reading\/word-lookup/);
  assert.match(modalSrc, /\/api\/v1\/reading\/vocabulary\/save/);
  assert.match(modalSrc, /export function ClickableWordsText/);
  assert.match(modalSrc, /export function useWordLookup/);
  assert.match(modalSrc, /export function WordLookupModal/);
  assert.match(modalSrc, /Add to Bookmark/);
  assert.match(modalSrc, /Added to Bookmark/);

  const communityPageSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/CommunityFeedPage.jsx"),
    "utf8"
  );
  assert.match(communityPageSrc, /useWordLookup/);
  assert.match(communityPageSrc, /<WordLookupModal/);
  assert.match(communityPageSrc, /onWordClick=\{handleWordClick\}/);

  const cardSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/FeedPostCard.jsx"),
    "utf8"
  );
  assert.match(cardSrc, /<ClickableWordsText\s+text=\{post\.content\}\s+onWordClick=\{onWordClick\}/);

  const commentsSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/PostCommentsSection.jsx"),
    "utf8"
  );
  assert.match(commentsSrc, /<ClickableWordsText\s+text=\{comment\.content\}\s+onWordClick=\{onWordClick\}/);

  // Reading word lookup backend already accepts optional passageId = null
  const readingServiceSrc = fs.readFileSync(
    path.join(rootDir, "src/modules/reading/reading.service.js"),
    "utf8"
  );
  assert.match(readingServiceSrc, /lookupReadingWord\(\{\s*userId,\s*rawWord,\s*passageId\s*=\s*null\s*\}\)/);
});

test("Community XP scoring, level progression, and username/URL helpers behave accurately", () => {
  assert.equal(COMMUNITY_XP_RULES.POST_CREATED, 10);
  assert.equal(COMMUNITY_XP_RULES.COMMENT_CREATED, 5);
  assert.equal(COMMUNITY_XP_RULES.LIKE_GIVEN, 2);
  assert.equal(COMMUNITY_XP_RULES.LIKE_RECEIVED, 3);

  const xp = computeCommunityXp({
    postsCount: 3,
    commentsCount: 4,
    likesGivenCount: 5,
    likesReceivedCount: 6,
  });
  // 3*10 + 4*5 + 5*2 + 6*3 = 30 + 20 + 10 + 18 = 78
  assert.equal(xp, 78);
  assert.equal(computeCommunityXp({ postsCount: -2 }), 0);

  const lvl1 = getCommunityLevelInfo(0);
  assert.equal(lvl1.level, 1);
  assert.equal(lvl1.title, "Starter Writer");
  assert.equal(lvl1.xpToNext, 50);

  const lvl2 = getCommunityLevelInfo(78);
  assert.equal(lvl2.level, 2);
  assert.equal(lvl2.title, "Active Contributor");
  assert.equal(lvl2.xpToNext, 72);

  const maxLvl = getCommunityLevelInfo(950);
  assert.equal(maxLvl.level, 5);
  assert.equal(maxLvl.progressPercent, 100);
  assert.equal(maxLvl.nextThreshold, null);

  assert.equal(normalizeUsernameInput("  @Rafiq_99  "), "rafiq_99");
  assert.equal(validateUsernameFormat("@rafiq_99"), "rafiq_99");
  assert.equal(buildStudentProfilePath("@rafiq_99"), "/u/rafiq_99");

  assert.throws(() => validateUsernameFormat("ab"), { status: 400, code: "INVALID_USERNAME" });
  assert.throws(() => validateUsernameFormat("admin"), { status: 400, code: "INVALID_USERNAME" });
  assert.throws(() => validateUsernameFormat("bad__name"), { status: 400, code: "INVALID_USERNAME" });

  assert.equal(
    buildUsernameBaseCandidate({ name: "Md. Mahmudul Hasan!", email: "m@example.com" }),
    "md_mahmudul_hasan"
  );
  assert.equal(
    buildUsernameBaseCandidate({ name: "বাংলা নাম", email: "tanvir.bd@gmail.com" }),
    "tanvir_bd"
  );
});

test("Student name/username update fix, XP leaderboard, and unique /u/[username] routes are wired cleanly", () => {
  const routes = [
    ["src/app/api/v1/student/profile/route.js", ["GET", "PATCH"]],
    ["src/app/api/v1/community/leaderboard/route.js", ["GET"]],
    ["src/app/api/v1/community/users/[username]/route.js", ["GET"]],
  ];
  for (const [relPath, methods] of routes) {
    const absPath = path.join(rootDir, relPath);
    assert.ok(fs.existsSync(absPath), `Missing route file: ${relPath}`);
    const src = fs.readFileSync(absPath, "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/);
    for (const method of methods) {
      assert.match(src, new RegExp(`\\bas\\s+${method}\\b`), `${relPath} must export ${method}`);
    }
  }

  assert.ok(fs.existsSync(path.join(rootDir, "src/app/(dashboard)/u/[username]/page.js")));

  const authServiceSrc = fs.readFileSync(
    path.join(rootDir, "src/modules/auth/auth.service.js"),
    "utf8"
  );
  assert.match(authServiceSrc, /updateStudentProfile/);
  assert.match(authServiceSrc, /updateName\s*&&\s*typeof name === "string"/);

  const authContextSrc = fs.readFileSync(
    path.join(rootDir, "src/components/providers/AuthContext.jsx"),
    "utf8"
  );
  assert.match(authContextSrc, /\/api\/v1\/student\/profile/);

  const accountPagesSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/AccountPages.jsx"),
    "utf8"
  );
  assert.match(accountPagesSrc, /Username &amp; Unique Profile URL/);

  const communityPageSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/CommunityFeedPage.jsx"),
    "utf8"
  );
  assert.match(communityPageSrc, /XP Leaderboard/);
  assert.match(communityPageSrc, /\/api\/v1\/community\/leaderboard/);

  const cardSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/FeedPostCard.jsx"),
    "utf8"
  );
  assert.match(cardSrc, /post\.author\.profileUrl/);
  assert.match(cardSrc, /communityXp/);
});

test("Feed XP stays consistent with Leaderboard by syncing before queries and hydrating post authors", () => {
  const serviceSrc = fs.readFileSync(
    path.join(rootDir, "src/modules/community/community.service.js"),
    "utf8"
  );
  // Ensure listCommunityFeed awaits syncUserCommunityXp before querying CommunityPost
  const listFeedStart = serviceSrc.indexOf("export async function listCommunityFeed");
  const listFeedEnd = serviceSrc.indexOf("export async function createCommunityPost");
  const listFeedBody = serviceSrc.slice(listFeedStart, listFeedEnd);
  const syncIdx = listFeedBody.indexOf("await syncUserCommunityXp(userDoc._id)");
  const findIdx = listFeedBody.indexOf("CommunityPost.find(filter)");
  assert.ok(syncIdx !== -1 && findIdx !== -1 && syncIdx < findIdx);

  // Ensure authors on active posts/comments are backfilled when missing or below minimum action XP
  assert.match(listFeedBody, /ensureAuthorsSynced\(posts,\s*\{[\s\S]*minExpectedXp:\s*COMMUNITY_XP_RULES\.POST_CREATED/);
  assert.match(serviceSrc, /ensureAuthorsSynced\(comments,\s*\{[\s\S]*minExpectedXp:\s*COMMUNITY_XP_RULES\.COMMENT_CREATED/);

  // Ensure CommunityFeedPage syncs fresh leaderboard XP back into cached feed posts
  const communityPageSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/CommunityFeedPage.jsx"),
    "utf8"
  );
  assert.match(communityPageSrc, /xpByAuthorId/);
  assert.match(communityPageSrc, /qc\.setQueryData\(feedKey/);
});

