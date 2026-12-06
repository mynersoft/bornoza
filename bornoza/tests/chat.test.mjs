import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  computeCorrectionTokens,
  correctEnglishChatMessage,
  extractHandwritingTextFromImage,
} from "../src/lib/chatCorrection.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

test("computeCorrectionTokens highlights changed words accurately", () => {
  const tokens = computeCorrectionTokens("I foel like to go", "I feel like going");
  assert.deepEqual(tokens, [
    { text: "I", changed: false },
    { text: "feel", changed: true },
    { text: "like", changed: false },
    { text: "going", changed: true },
  ]);
});

test("correctEnglishChatMessage returns unavailable cleanly when AI_API_KEY is unset", async () => {
  const prevKey = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    const res = await correctEnglishChatMessage("I foel like to go");
    assert.equal(res.status, "unavailable");
    assert.equal(res.hasMistake, false);
  } finally {
    if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  }
});

test("extractHandwritingTextFromImage validates inputs and handles missing AI_API_KEY", async () => {
  const emptyRes = await extractHandwritingTextFromImage({ imageBase64: "" });
  assert.equal(emptyRes.errorCode, "IMAGE_REQUIRED");

  const badMime = await extractHandwritingTextFromImage({ imageBase64: "AAAA", mimeType: "application/pdf" });
  assert.equal(badMime.errorCode, "INVALID_MIME");

  const prevKey = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    const noKey = await extractHandwritingTextFromImage({ imageBase64: "AAAA", mimeType: "image/jpeg" });
    assert.equal(noKey.aiConfigured, false);
    assert.equal(noKey.errorCode, "AI_NOT_CONFIGURED");
  } finally {
    if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  }
});

test("All student chat API routes enforce withAuth and never trust client userId", () => {
  const src = fs.readFileSync(path.join(backendRoot, "src/lib/handlers/chat.handlers.js"), "utf8");
  const authMatches = src.match(/withAuth\(/g) || [];
  assert.ok(authMatches.length >= 10, "Expected all student chat route handlers including OCR wrapped in withAuth");
  for (const routeFile of [
    "src/app/api/chat/notifications/route.js",
    "src/app/api/chat/ocr/route.js",
    "src/app/api/chat/push-token/route.js",
    "src/app/api/chat/rooms/route.js",
    "src/app/api/chat/rooms/[id]/join/route.js",
    "src/app/api/chat/rooms/[id]/messages/route.js",
  ]) {
    assert.ok(fs.existsSync(path.join(backendRoot, routeFile)), `Missing route ${routeFile}`);
  }
  assert.ok(
    !src.includes("searchParams.get(\"userId\")") && !src.includes("body.userId"),
    "chat.handlers.js must not trust client-supplied userId"
  );
});

test("correctEnglishChatMessage with force=true still reports clear unavailable message when AI_API_KEY is unset", async () => {
  const prevKey = process.env.AI_API_KEY;
  delete process.env.AI_API_KEY;
  try {
    const res = await correctEnglishChatMessage("I want to go school", { force: true });
    assert.equal(res.status, "unavailable");
    assert.equal(res.hasMistake, false);
    assert.ok(typeof res.explanationBn === "string" && res.explanationBn.length > 0);
  } finally {
    if (prevKey !== undefined) process.env.AI_API_KEY = prevKey;
  }
});

test("Web AI screens surface error/success banners and retry actions", () => {
  const chatPage = fs.readFileSync(path.join(backendRoot, "src/features/dashboard/ChatPage.jsx"), "utf8");
  assert.ok(chatPage.includes("AI grammar correction added!"));
  assert.ok(chatPage.includes("Retry AI Check"));
  assert.ok(chatPage.includes("Handwriting scanned! Review and insert it into chat below."));
  assert.ok(chatPage.includes("setAiConfigured"));

  const speakingPage = fs.readFileSync(path.join(backendRoot, "src/features/dashboard/SpeakingPage.jsx"), "utf8");
  assert.ok(speakingPage.includes("Retry Last Message"));
  assert.ok(speakingPage.includes("onError: (errCode)"));
  assert.ok(speakingPage.includes('tone="success"'));

  const vocabSpeaking = fs.readFileSync(path.join(backendRoot, "src/components/vocabulary/VocabSpeakingPanel.jsx"), "utf8");
  assert.ok(vocabSpeaking.includes("Retry Loading Sessions"));
  assert.ok(vocabSpeaking.includes("onError: (errCode)"));
  assert.ok(vocabSpeaking.includes("setAiConfigured"));

  const vocabPractice = fs.readFileSync(path.join(backendRoot, "src/components/vocabulary/VocabPracticeViews.jsx"), "utf8");
  assert.ok(vocabPractice.includes("Retry Check"));
  assert.ok(vocabPractice.includes("VocabFeedbackBanner"));
});

