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
  getBanglaExplanationForMatch,
  getCommunityLevelInfo,
  normalizeUsernameInput,
  normalizeWritingLanguage,
  sanitizeCommunityPlainText,
  validateCommentContent,
  validatePostContent,
  validateUsernameFormat,
} from "../src/lib/communityUtils.js";
import {
  checkWritingGrammar,
  getWritingCheckerConfig,
} from "../src/lib/writingAssistantService.js";
import {
  analyzeTextMeaningWithAi,
  detectLocalMeaningIssues,
  mergeWritingMatches,
} from "../src/lib/meaningChecker.js";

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

test("normalizeWritingLanguage supports en-US and en-GB with safe default", () => {
  assert.equal(normalizeWritingLanguage("en-GB"), "en-GB");
  assert.equal(normalizeWritingLanguage("en-US"), "en-US");
  assert.equal(normalizeWritingLanguage("fr-FR"), "en-US");
});

test("getBanglaExplanationForMatch maps spelling, grammar, punctuation, and agreement issues", () => {
  assert.match(
    getBanglaExplanationForMatch({ rule: { issueType: "misspelling" } }),
    /বানান/
  );
  assert.match(
    getBanglaExplanationForMatch({ rule: { category: { name: "Grammar" } } }),
    /Grammar/
  );
  assert.match(
    getBanglaExplanationForMatch({ rule: { category: { name: "Punctuation" } } }),
    /punctuation/i
  );
  assert.match(
    getBanglaExplanationForMatch({ rule: { id: "EN_AGREEMENT" } }),
    /Subject (?:ও|এবং) Verb/
  );
});

test("getWritingCheckerConfig reads configurable LanguageTool env vars safely", () => {
  const cfg = getWritingCheckerConfig({
    LANGUAGETOOL_API_URL: "https://lt.example.com/v2/check",
    LANGUAGETOOL_API_KEY: "secret-key",
    LANGUAGETOOL_USERNAME: "demo@example.com",
  });
  assert.equal(cfg.apiUrl, "https://lt.example.com/v2/check");
  assert.equal(cfg.apiKey, "secret-key");
  assert.equal(cfg.username, "demo@example.com");
});

test("checkWritingGrammar proxies LanguageTool server-side, attaches Bangla explanation, caches, and maps 429", async () => {
  let calls = 0;
  const mockFetch = async (_url, opts) => {
    calls += 1;
    assert.equal(opts.method, "POST");
    return new Response(
      JSON.stringify({
        matches: [
          {
            message: "Possible spelling mistake found.",
            shortMessage: "Spelling mistake",
            offset: 11,
            length: 5,
            replacements: [{ value: "English" }],
            rule: {
              id: "MORFOLOGIK_RULE_EN_US",
              issueType: "misspelling",
              category: { id: "TYPOS", name: "Possible Typo" },
            },
          },
        ],
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  };

  const uniqueSample = `I practice Englh everyday ${Date.now()}.`;
  const first = await checkWritingGrammar({
    text: uniqueSample,
    language: "en-US",
    fetchImpl: mockFetch,
  });
  assert.equal(first.cached, false);
  assert.equal(first.matches.length, 1);
  assert.match(first.matches[0].explanationBn, /বানান/);

  const second = await checkWritingGrammar({
    text: uniqueSample,
    language: "en-US",
    fetchImpl: mockFetch,
  });
  assert.equal(second.cached, true);
  assert.equal(calls, 1);

  await assert.rejects(
    () =>
      checkWritingGrammar({
        text: `Trigger limit ${Date.now()}-${Math.random()}`,
        language: "en-GB",
        fetchImpl: async () => new Response("rate limited", { status: 429 }),
      }),
    { status: 429, code: "WRITING_CHECKER_RATE_LIMITED" }
  );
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

test("Community & Writing Assistant routes exist, run on nodejs runtime, and use withAuth", () => {
  const routes = [
    ["src/app/api/v1/community/posts/route.js", ["GET", "POST"]],
    ["src/app/api/v1/community/posts/[postId]/route.js", ["PATCH", "DELETE"]],
    ["src/app/api/v1/community/posts/[postId]/like/route.js", ["POST"]],
    ["src/app/api/v1/community/posts/[postId]/comments/route.js", ["GET", "POST"]],
    ["src/app/api/v1/community/posts/[postId]/comments/[commentId]/route.js", ["DELETE"]],
    ["src/app/api/v1/writing-assistant/check/route.js", ["POST"]],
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
      assert.doesNotMatch(src, /useSearchParams\(/);
    }
  }

  const composerSrc = fs.readFileSync(
    path.join(rootDir, "src/components/community/CreatePostComposer.jsx"),
    "utf8"
  );
  assert.match(composerSrc, /allowPaste=\{false\}/);
  assert.doesNotMatch(composerSrc, /Scan Handwriting|HandwritingScannerModal/);
  assert.doesNotMatch(composerSrc, /Follow|Bookmark|Share/);

  const editorSrc = fs.readFileSync(
    path.join(rootDir, "src/components/writing/WritingAssistantEditor.jsx"),
    "utf8"
  );
  assert.match(editorSrc, /from\s+["']@tiptap\/pm\/view["']/);
  assert.match(editorSrc, /handlePaste\(/);
  assert.match(editorSrc, /handleDrop\(/);
  assert.match(editorSrc, /checkNow/);
  assert.doesNotMatch(editorSrc, /insertText\(["']\s["']\)/);

  const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf8");
  assert.doesNotMatch(envExample, /OCR_PROVIDER=|OCR_API_KEY=/);
  assert.match(envExample, /LANGUAGETOOL_API_URL=/);
});

test("detectLocalMeaningIssues catches 'Carry to.' and other incomplete/non-meaningful fragments without false positives", () => {
  const screenshotSample = "Carry to. I am a student. Keep going.\nI will help you.";
  const issues = detectLocalMeaningIssues(screenshotSample);
  assert.equal(issues.length, 1);
  assert.equal(issues[0].offset, 0);
  assert.equal(issues[0].length, 9);
  assert.equal(screenshotSample.slice(issues[0].offset, issues[0].offset + issues[0].length), "Carry to.");
  assert.equal(issues[0].rule.issueType, "meaning");
  assert.ok(issues[0].replacements.length >= 1);
  assert.match(issues[0].explanationBn, /অসম্পূর্ণ/);

  assert.equal(detectLocalMeaningIssues("Because I was very tired.").length, 1);
  assert.equal(detectLocalMeaningIssues("My friend happy today.").length, 1);
  assert.equal(detectLocalMeaningIssues("I carry.").length, 1);
  assert.equal(detectLocalMeaningIssues("She went to.").length, 1);

  // Valid natural English phrases & WH-questions should NOT trigger false positives
  const validText =
    "Who are you talking to? Hold on. Come in. Keep going. Good morning! Thank you. I am learning English.";
  assert.deepEqual(detectLocalMeaningIssues(validText), []);
});

test("analyzeTextMeaningWithAi locates valid snippets accurately and ignores hallucinations or disabled AI", async () => {
  const sample = "I eat water every morning. I study hard.";
  const aiIssues = await analyzeTextMeaningWithAi({
    text: sample,
    language: "en-US",
    deps: {
      getEffectiveAiConfig: async () => ({ isEnabled: true, provider: "gemini" }),
      isAiProviderConfigured: () => true,
      generateText: async () =>
        JSON.stringify({
          issues: [
            {
              original: "I eat water every morning.",
              message: "Use 'drink' instead of 'eat' with liquids like water.",
              explanationBn: "পানির ক্ষেত্রে 'eat' নয়, 'drink' ব্যবহার করা স্বাভাবিক।",
              suggestions: ["I drink water every morning."],
            },
            {
              original: "Sentence not in user text",
              message: "Should be ignored",
              suggestions: ["Ignored"],
            },
          ],
        }),
    },
  });

  assert.equal(aiIssues.length, 1);
  assert.equal(aiIssues[0].offset, 0);
  assert.equal(aiIssues[0].length, "I eat water every morning.".length);
  assert.equal(aiIssues[0].rule.issueType, "meaning");
  assert.equal(aiIssues[0].replacements[0].value, "I drink water every morning.");

  const disabledIssues = await analyzeTextMeaningWithAi({
    text: sample,
    deps: {
      getEffectiveAiConfig: async () => ({ isEnabled: false, provider: "gemini" }),
      isAiProviderConfigured: () => true,
    },
  });
  assert.deepEqual(disabledIssues, []);
});

test("checkWritingGrammar merges LanguageTool, local meaning rules, and AI semantic matches cleanly without duplicates", async () => {
  const sample = `Carry to. I eat water. Keep going.`;
  const result = await checkWritingGrammar({
    text: sample,
    language: "en-US",
    fetchImpl: async () =>
      new Response(JSON.stringify({ matches: [] }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      }),
    meaningDeps: {
      getEffectiveAiConfig: async () => ({ isEnabled: true, provider: "gemini" }),
      isAiProviderConfigured: () => true,
      generateText: async () =>
        JSON.stringify({
          issues: [
            {
              original: "Carry to.",
              message: "Incomplete phrase; specify what to carry or say 'Carry on.'",
              explanationBn: "'Carry to.' অসম্পূর্ণ বাক্য। 'Carry on.' বা সম্পূর্ণ বাক্য ব্যবহার করো।",
              suggestions: ["Carry on.", "Carry this to your desk."],
            },
            {
              original: "I eat water.",
              message: "Unnatural verb: use 'drink water' instead of 'eat water'.",
              explanationBn: "পানি পান করার জন্য 'eat' নয়, 'drink' ব্যবহার হয়।",
              suggestions: ["I drink water."],
            },
          ],
        }),
    },
  });

  // Both "Carry to." and "I eat water." caught, and "Carry to." is NOT duplicated between local & AI
  assert.equal(result.matches.length, 2);
  assert.equal(result.matches[0].rule.issueType, "meaning");
  assert.equal(sample.slice(result.matches[0].offset, result.matches[0].offset + result.matches[0].length), "Carry to.");
  assert.equal(sample.slice(result.matches[1].offset, result.matches[1].offset + result.matches[1].length), "I eat water.");

  const editorSrc = fs.readFileSync(
    path.join(rootDir, "src/components/writing/WritingAssistantEditor.jsx"),
    "utf8"
  );
  assert.match(editorSrc, /bz-meaning-error/);
  assert.match(editorSrc, /MEANING & CLARITY/);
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

