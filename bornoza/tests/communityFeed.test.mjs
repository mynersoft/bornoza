import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  MAX_COMMENT_LENGTH,
  MAX_POST_LENGTH,
  getBanglaExplanationForMatch,
  normalizeWritingLanguage,
  sanitizeCommunityPlainText,
  validateCommentContent,
  validatePostContent,
} from "../src/lib/communityUtils.js";
import {
  checkWritingGrammar,
  getWritingCheckerConfig,
} from "../src/lib/writingAssistantService.js";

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
    ["src/app/api/v1/community/ocr/route.js", ["POST"]],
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

  const handlersSrc = fs.readFileSync(
    path.join(rootDir, "src/lib/handlers/community.handlers.js"),
    "utf8"
  );
  assert.match(handlersSrc, /withAuth/);
  assert.match(handlersSrc, /rateLimit/);
  assert.match(handlersSrc, /buffer\.fill\(0\)/);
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
  assert.match(composerSrc, /Scan Handwriting/);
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

  const ocrSrc = fs.readFileSync(
    path.join(rootDir, "src/lib/communityOcrService.js"),
    "utf8"
  );
  assert.doesNotMatch(ocrSrc, /cloudinary|vercel\/blob|writeFile/i);
  assert.match(ocrSrc, /cleanB64\s*=\s*""/);

  const envExample = fs.readFileSync(path.join(rootDir, ".env.example"), "utf8");
  assert.match(envExample, /OCR_PROVIDER=/);
  assert.match(envExample, /OCR_API_KEY=/);
  assert.match(envExample, /LANGUAGETOOL_API_URL=/);
});
