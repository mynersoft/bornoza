import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { buildSpeakingSystemPrompt } from "../src/lib/aiConfigUtils.js";
import {
  PLACEMENT_QUESTIONS,
  computeFluencyMetrics,
  computeMistakeNextReview,
  deriveLearningLevelFromCefrs,
  evaluateDictationAttempt,
  evaluatePlacementAnswers,
  findUsedTargetWords,
  mapCefrToLearningLevel,
  normalizeCefrChoice,
} from "../src/lib/fourStrandsUtils.js";
import { sortKnownWordsLast } from "../src/lib/dailySyncQueue.js";
import { validateSpeakingTurn } from "../src/validators/speaking.validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("CEFR placement evaluator scores A1-C1 bands accurately", () => {
  const allCorrect = PLACEMENT_QUESTIONS.map((q) => ({
    questionId: q.id,
    selectedId: q.correctId,
  }));
  const c1 = evaluatePlacementAnswers(allCorrect);
  assert.equal(c1.cefrLevel, "C1");
  assert.equal(c1.learningLevel, "advanced");
  assert.equal(c1.scorePercent, 100);
  assert.equal(c1.correctCount, PLACEMENT_QUESTIONS.length);

  const noneCorrect = PLACEMENT_QUESTIONS.map((q) => ({
    questionId: q.id,
    selectedId: "wrong",
  }));
  const a1 = evaluatePlacementAnswers(noneCorrect);
  assert.equal(a1.cefrLevel, "A1");
  assert.equal(a1.learningLevel, "beginner");
  assert.equal(a1.scorePercent, 0);

  // First 3 questions (weights 1+2+3 = 6 out of 18 = 33%) -> A2
  const a2 = evaluatePlacementAnswers([
    { questionId: "q1_a1", selectedId: "b" },
    { questionId: "q2_a2", selectedId: "b" },
    { questionId: "q3_b1", selectedId: "c" },
  ]);
  assert.equal(a2.cefrLevel, "A2");
  assert.equal(mapCefrToLearningLevel("B1"), "intermediate");
  assert.equal(mapCefrToLearningLevel("B2"), "advanced");
});

test("Dictation evaluator detects matched words, missing words, and pass threshold", () => {
  const exact = evaluateDictationAttempt(
    "She goes to college by bus every morning.",
    "she goes to college by bus every morning"
  );
  assert.equal(exact.accuracyPercent, 100);
  assert.equal(exact.passed, true);
  assert.deepEqual(exact.missingWords, []);

  const partial = evaluateDictationAttempt(
    "We arrived at Dhaka airport at midnight.",
    "We arrived at airport"
  );
  assert.equal(partial.matchedCount, 4);
  assert.equal(partial.totalWords, 7);
  assert.equal(partial.passed, false);
  assert.ok(partial.missingWords.includes("Dhaka"));
  assert.ok(partial.missingWords.includes("midnight"));
});

test("Fluency WPM calculator assigns Warming Up, Steady Pace, and Natural Flow bands", () => {
  const slow = computeFluencyMetrics("Hello I went to market today", 60);
  assert.equal(slow.wpm, 6);
  assert.equal(slow.band, "Warming Up");

  const steady = computeFluencyMetrics(new Array(45).fill("word").join(" "), 30);
  assert.equal(steady.wpm, 90);
  assert.equal(steady.band, "Steady Pace");

  const fast = computeFluencyMetrics(new Array(65).fill("word").join(" "), 30);
  assert.equal(fast.wpm, 130);
  assert.equal(fast.band, "Natural Flow");
});

test("Target word detector catches base and inflected words produced by learner", () => {
  const used = findUsedTargetWords(
    "I think this deadline is feasible and I prepared a clear report.",
    ["feasible", "prepare", "collaborate"]
  );
  assert.deepEqual(used, ["feasible", "prepare"]);
});

test("Speaking mistake scheduler applies 1d -> 3d -> resolved (7d) spacing", () => {
  const base = new Date("2026-01-01T00:00:00Z");

  const firstCorrect = computeMistakeNextReview(true, 0, base);
  assert.equal(firstCorrect.reviewCount, 1);
  assert.equal(firstCorrect.intervalDays, 3);
  assert.equal(firstCorrect.resolvedAt, null);

  const secondCorrect = computeMistakeNextReview(true, 1, base);
  assert.equal(secondCorrect.reviewCount, 2);
  assert.equal(secondCorrect.intervalDays, 7);
  assert.ok(secondCorrect.resolvedAt instanceof Date);

  const missed = computeMistakeNextReview(false, 1, base);
  assert.equal(missed.reviewCount, 0);
  assert.equal(missed.intervalDays, 1);
  assert.equal(missed.resolvedAt, null);
});

test("Speaking validator accepts UI topics, targetWords, and targetPattern", () => {
  const parsed = validateSpeakingTurn({
    message: "I want to schedule a meeting tomorrow.",
    level: "intermediate",
    topic: "Office Meeting",
    targetWords: ["schedule", "deadline", "feasible"],
    targetPattern: "I would like to...",
  });
  assert.equal(parsed.topic, "Office Meeting");
  assert.equal(parsed.level, "intermediate");
  assert.deepEqual(parsed.targetWords, ["schedule", "deadline", "feasible"]);
  assert.equal(parsed.targetPattern, "I would like to...");

  const prompt = buildSpeakingSystemPrompt(null, {
    level: parsed.level,
    topic: parsed.topic,
    targetWords: parsed.targetWords,
    targetPattern: parsed.targetPattern,
  });
  assert.match(prompt, /schedule, deadline, feasible/);
  assert.match(prompt, /I would like to\.\.\./);
});

test("New Four Strands files maintain JS-only, Node runtime, and Mongoose index conventions", () => {
  for (const rel of [
    "src/app/api/v1/student/cefr/route.js",
    "src/app/api/v1/student/placement/route.js",
    "src/app/api/v1/student/mistakes/route.js",
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/);
  }

  const mistakeModel = fs.readFileSync(
    path.join(rootDir, "src/models/SpeakingMistake.js"),
    "utf8"
  );
  assert.match(mistakeModel, /unique\s*:\s*true/);
  assert.match(
    mistakeModel,
    /mongoose\.models\.SpeakingMistake\s*\|\|\s*mongoose\.model\(\s*["']SpeakingMistake["']/
  );
});

test("Profile CEFR normalization & learning-level derivation helpers follow rules", () => {
  assert.equal(normalizeCefrChoice("b2", "A1"), "B2");
  assert.equal(normalizeCefrChoice("all", "A1"), "ALL");
  assert.equal(normalizeCefrChoice("invalid", "B1"), "B1");

  assert.equal(deriveLearningLevelFromCefrs(["A1", "A2", "A1"]), "beginner");
  assert.equal(deriveLearningLevelFromCefrs(["B1", "B1", "A2"]), "intermediate");
  assert.equal(deriveLearningLevelFromCefrs(["B2", "B2", "C1"]), "advanced");
});

test("Profile owns permanent CEFR levels while VocabSettingsView does not save preferredLevel", () => {
  const userSettingsModel = fs.readFileSync(
    path.join(rootDir, "src/models/UserSettings.js"),
    "utf8"
  );
  assert.match(userSettingsModel, /patterns\s*:\s*\{[\s\S]*preferredLevel/);

  const vocabViews = fs.readFileSync(
    path.join(rootDir, "src/components/vocabulary/VocabExploreAndStatsViews.jsx"),
    "utf8"
  );
  assert.doesNotMatch(vocabViews, /Preferred CEFR Level/);
  assert.match(vocabViews, /Edit in Profile/);

  const accountPages = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/AccountPages.jsx"),
    "utf8"
  );
  assert.match(accountPages, /\/api\/v1\/student\/cefr/);
  assert.match(accountPages, /Vocabulary CEFR/);
  assert.match(accountPages, /Spoken Patterns CEFR/);
  assert.match(accountPages, /Reading Passages CEFR/);
  assert.match(accountPages, /<select[\s\S]*aria-label=\{grp\.label\}/);
});

test("Reading omits search box and level/category filters use mobile-responsive dropdowns", () => {
  const readingPage = fs.readFileSync(
    path.join(rootDir, "src/features/dashboard/ReadingPage.jsx"),
    "utf8"
  );
  assert.doesNotMatch(readingPage, /Search reading passages/);
  assert.doesNotMatch(readingPage, /Word Lookup:/);
  assert.doesNotMatch(readingPage, /Save to My Vocabulary/);
  assert.match(readingPage, /formatLookupWordTitle\(lookupWord\.word\)/);
  assert.match(readingPage, /Add to Bookmark/);
  assert.match(readingPage, /aria-label="Filter by reading CEFR level"/);
  assert.match(readingPage, /aria-label="Filter by reading category"/);

  const readingService = fs.readFileSync(
    path.join(rootDir, "src/modules/reading/reading.service.js"),
    "utf8"
  );
  assert.match(readingService, /isBookmarked/);

  for (const [rel, pattern] of [
    ["src/features/dashboard/PatternsPage.jsx", /aria-label="Filter patterns by CEFR level"/],
    ["src/features/dashboard/PatternsPage.jsx", /aria-label="Filter patterns by category"/],
    ["src/features/website/PublicWebsitePages.jsx", /aria-label="Filter public courses by level"/],
    ["src/components/vocabulary/VocabDashboardView.jsx", /aria-label="Filter vocabulary CEFR level"/],
    ["src/components/vocabulary/VocabLearnAndFlashcards.jsx", /aria-label="Temporary flashcards CEFR level"/],
    ["src/components/vocabulary/VocabLearnAndFlashcards.jsx", /aria-label="Filter flashcards by category"/],
    ["src/components/vocabulary/VocabExploreAndStatsViews.jsx", /aria-label="Filter words by CEFR level"/],
    ["src/components/vocabulary/VocabExploreAndStatsViews.jsx", /aria-label="Filter words by category"/],
  ]) {
    const src = fs.readFileSync(path.join(rootDir, rel), "utf8");
    assert.match(src, pattern, `${rel} should use a responsive <select> dropdown`);
  }

  const vocabDeckViews = fs.readFileSync(
    path.join(rootDir, "src/components/vocabulary/VocabLearnAndFlashcards.jsx"),
    "utf8"
  );
  assert.doesNotMatch(vocabDeckViews, /Profile: \$\{profileLevel\}/);
  assert.doesNotMatch(vocabDeckViews, /Temporary vocabulary CEFR level|Filter learn words by category/);

  const syncQueueSrc = fs.readFileSync(
    path.join(rootDir, "src/lib/dailySyncQueue.js"),
    "utf8"
  );
  assert.match(syncQueueSrc, /sortKnownWordsLast/);

  const sorted = sortKnownWordsLast([
    { id: "1", word: "burn", status: "mastered", progress: { status: "mastered" } },
    { id: "2", word: "beach", status: "new", progress: { status: "new", learnedAt: null } },
    { id: "3", word: "calm", status: "learning", progress: { status: "learning", learnedAt: "2026-01-01" } },
    { id: "4", word: "anchor", status: "new", progress: null },
  ]);
  assert.deepEqual(
    sorted.map((w) => w.word),
    ["beach", "anchor", "burn", "calm"]
  );
});

test("Web sidebar and Home exclude AI Speaking, 10 min Goal, and sidebar Random Video Call while Home retains Random Call", () => {
  const shellSrc = fs.readFileSync(path.join(rootDir, "src/components/layout/AppShell.jsx"), "utf8");
  assert.doesNotMatch(shellSrc, /10 min Goal|\/daily-plan|AI Speaking|\/speaking|Random Video Call|\/random-video-call/);
  assert.match(shellSrc, /grid-cols-5/);

  const homeSrc = fs.readFileSync(path.join(rootDir, "src/features/dashboard/HomePage.jsx"), "utf8");
  assert.doesNotMatch(homeSrc, /10 min Goal|\/daily-plan|AI Speaking|\/speaking/);
  assert.match(homeSrc, /\/random-video-call/);
  assert.match(homeSrc, /Random Call/);
});

test("Video Calls feature is branded as Bornoza Talk across Web and Android", () => {
  const shellSrc = fs.readFileSync(path.join(rootDir, "src/components/layout/AppShell.jsx"), "utf8");
  const homeSrc = fs.readFileSync(path.join(rootDir, "src/features/dashboard/HomePage.jsx"), "utf8");
  const callsSrc = fs.readFileSync(path.join(rootDir, "src/features/dashboard/CallsPage.jsx"), "utf8");
  const progressSrc = fs.readFileSync(path.join(rootDir, "src/features/dashboard/ProgressPage.jsx"), "utf8");
  const studentSvcSrc = fs.readFileSync(path.join(rootDir, "src/modules/student/student.service.js"), "utf8");

  assert.match(shellSrc, /label:\s*"Bornoza Talk"/);
  assert.match(homeSrc, /Bornoza Talk/);
  assert.match(callsSrc, /Bornoza Talk/);
  assert.match(progressSrc, /label:\s*"Bornoza Talk"/);
  assert.match(studentSvcSrc, /title:\s*"Bornoza Talk"/);

  const androidRoot = path.resolve(rootDir, "..");
  const drawerKt = fs.readFileSync(
    path.join(androidRoot, "app/src/main/java/com/example/feature/dashboard/StudentSidebarDrawer.kt"),
    "utf8"
  );
  const dashKt = fs.readFileSync(
    path.join(androidRoot, "app/src/main/java/com/example/feature/dashboard/DashboardScreen.kt"),
    "utf8"
  );
  const lobbyKt = fs.readFileSync(
    path.join(androidRoot, "app/src/main/java/com/example/feature/call/CallLobbyScreen.kt"),
    "utf8"
  );
  assert.match(drawerKt, /label = "Bornoza Talk"/);
  assert.match(dashKt, /text = "Bornoza Talk"/);
  assert.match(lobbyKt, /text = "Bornoza Talk"/);
});

