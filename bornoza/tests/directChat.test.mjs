import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import {
  containsBlockedLink,
  formatCallDurationShort,
  validateDirectTextMessage,
} from "../src/lib/chatTextValidation.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("direct chat validator allows normal English/Bangla text and blocks all links/URLs/emails", () => {
  const allowed = [
    "Hello! How are you today?",
    "Let's practice English with Mr. Rahman at 5 p.m.",
    "Good morning.How are you doing?",
    "I'm studying A1 vocabulary. It is fun!",
    "আমি ইংরেজি শিখছি। তুমি কেমন আছো?",
    "Can we call at 8:30 tonight?",
  ];
  for (const text of allowed) {
    assert.equal(containsBlockedLink(text), false, `Should allow plain text: ${text}`);
    const res = validateDirectTextMessage(text);
    assert.equal(res.ok, true, `Should validate plain text: ${text}`);
  }

  const blocked = [
    "https://google.com",
    "http://bornoza.vercel.app/courses",
    "Check www.youtube.com now",
    "Watch youtu.be/abc123",
    "Visit bornoza.vercel.app",
    "Join t.me/englishclub",
    "Message me on wa.me/8801700000000",
    "Go to example.com",
    "Email me at user@example.com",
    "Click bit.ly/free-course",
    "javascript:alert(1)",
    "mailto:hello@bornoza.com",
    "http://127.0.0.1:3000/secret",
    "[click here](https://example.com)",
  ];
  for (const text of blocked) {
    assert.equal(containsBlockedLink(text), true, `Should block link text: ${text}`);
    const res = validateDirectTextMessage(text);
    assert.equal(res.ok, false, `Should reject link text: ${text}`);
    assert.equal(res.code, "LINKS_NOT_ALLOWED");
  }

  assert.equal(validateDirectTextMessage("   ").code, "MESSAGE_REQUIRED");
  assert.equal(validateDirectTextMessage("a".repeat(1001)).code, "MESSAGE_TOO_LONG");
});

test("formatCallDurationShort formats call durations cleanly", () => {
  assert.equal(formatCallDurationShort(0), "");
  assert.equal(formatCallDurationShort(1), "1 sec");
  assert.equal(formatCallDurationShort(54), "54 secs");
  assert.equal(formatCallDurationShort(60), "1 min");
  assert.equal(formatCallDurationShort(300), "5 mins");
  assert.equal(formatCallDurationShort(95), "1m 35s");
  assert.equal(formatCallDurationShort(3600), "1 hr");
});

test("Bornoza Talk student row opens WhatsApp-style text-only DirectChatStage with server enforcement", () => {
  const callsSrc = fs.readFileSync(path.join(rootDir, "src/features/dashboard/CallsPage.jsx"), "utf8");
  assert.match(callsSrc, /import \{ DirectChatStage \} from "@\/components\/calls\/DirectChatStage"/);
  assert.match(callsSrc, /onClick=\{\(\) => openDirectChat\(st\)\}/);
  assert.match(callsSrc, /<DirectChatStage/);

  const stageSrc = fs.readFileSync(path.join(rootDir, "src/components/calls/DirectChatStage.jsx"), "utf8");
  assert.match(stageSrc, /validateDirectTextMessage/);
  assert.match(stageSrc, /containsBlockedLink/);
  assert.doesNotMatch(stageSrc, /dangerouslySetInnerHTML/);
  assert.doesNotMatch(stageSrc, /type="file"/);

  const helpersSrc = fs.readFileSync(path.join(rootDir, "src/lib/chatHelpers.js"), "utf8");
  assert.match(helpersSrc, /validateDirectTextMessage\(rawText\)/);
  assert.match(helpersSrc, /callEvents/);
  assert.match(helpersSrc, /peer: peerInfo/);
});

test("VocabularyPage uses pushState and popstate so back from /vocabulary/cut returns to /vocabulary/warm", () => {
  const vocabSrc = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/VocabularyPage.jsx"),
    "utf8"
  );
  assert.doesNotMatch(vocabSrc, /window\.history\.replaceState\(/);
  assert.match(vocabSrc, /window\.history\.pushState\(/);
  assert.match(vocabSrc, /window\.addEventListener\("popstate", handlePopState\)/);
});

test("AppShell hides the global header only on /bornoza-talk and DirectChatStage sends WhatsApp-style", () => {
  const shellSrc = fs.readFileSync(
    path.join(rootDir, "src/components/layout/AppShell.jsx"),
    "utf8"
  );
  assert.match(
    shellSrc,
    /const hideHeader = pathname === "\/bornoza-talk" \|\| pathname\.startsWith\("\/bornoza-talk\/"\);/
  );
  assert.match(shellSrc, /\{!hideHeader && \(/);

  const stageSrc = fs.readFileSync(
    path.join(rootDir, "src/components/calls/DirectChatStage.jsx"),
    "utf8"
  );
  assert.match(stageSrc, /deliveryStatus:\s*"sending"/);
  assert.match(stageSrc, /deliveryStatus:\s*"failed"/);
  assert.match(stageSrc, /handleRetryMessage/);
  assert.match(stageSrc, /<textarea/);
  assert.match(stageSrc, /handleComposerKeyDown/);
  assert.match(stageSrc, /SendHorizontal/);
  assert.match(stageSrc, /<Clock/);
  assert.match(stageSrc, /<CheckCheck/);
  assert.doesNotMatch(stageSrc, /type="file"/);
  assert.doesNotMatch(stageSrc, /dangerouslySetInnerHTML/);
});

