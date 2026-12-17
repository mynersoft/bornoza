import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

test("All student chat API routes enforce requireStudent and never trust client userId", () => {
  const routes = [
    ["src/app/api/chat/notifications/route.js", 1],
    ["src/app/api/chat/push-token/route.js", 2],
    ["src/app/api/chat/rooms/route.js", 2],
    ["src/app/api/chat/rooms/[id]/join/route.js", 1],
    ["src/app/api/chat/rooms/[id]/messages/route.js", 2],
    ["src/app/api/chat/students/route.js", 1],
  ];
  for (const [routeFile, expectedGuards] of routes) {
    const full = path.join(backendRoot, routeFile);
    assert.ok(fs.existsSync(full), `Missing route ${routeFile}`);
    const src = fs.readFileSync(full, "utf8");
    const authMatches = src.match(/\bawait\s+requireStudent\(/g) || [];
    assert.ok(authMatches.length >= expectedGuards, `${routeFile} must enforce requireStudent`);
    assert.ok(
      !src.includes('searchParams.get("userId")') && !src.includes("body.userId"),
      `${routeFile} must not trust client-supplied userId`
    );
  }
  assert.equal(fs.existsSync(path.join(backendRoot, "src/app/api/chat/ocr/route.js")), false);
  assert.equal(
    fs.existsSync(path.join(backendRoot, "src/app/api/chat/messages/[id]/correct/route.js")),
    false
  );
  assert.equal(fs.existsSync(path.join(backendRoot, "src/lib/chatCorrection.js")), false);
});

test("Standalone ChatPage and AI speaking panel are removed while vocabulary practice retains feedback banners", () => {
  assert.equal(
    fs.existsSync(path.join(backendRoot, "src/features/dashboard/ChatPage.jsx")),
    false,
    "Standalone ChatPage.jsx should be removed in favor of Bornoza Talk rooms"
  );
  assert.equal(
    fs.existsSync(path.join(backendRoot, "src/components/vocabulary/VocabSpeakingPanel.jsx")),
    false,
    "VocabSpeakingPanel.jsx should be removed"
  );

  const vocabPractice = fs.readFileSync(
    path.join(backendRoot, "src/components/vocabulary/VocabPracticeViews.jsx"),
    "utf8"
  );
  assert.ok(vocabPractice.includes("Retry Check"));
  assert.ok(vocabPractice.includes("VocabFeedbackBanner"));
});
