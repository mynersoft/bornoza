import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  CEFR_LEVELS,
  buildModuleLevelProgress,
  computeStudentLevelProgress,
  normalizeCefrLevel,
  resolveTierForPercent,
} from "../src/lib/levelProgressUtils.js";
import {
  normalizePatternCsvPayload,
  parsePatternCsv,
} from "../src/lib/patternCsvUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("resolveTierForPercent returns all 6 tiers cleanly and protects against empty totals", () => {
  assert.equal(resolveTierForPercent(95, 0).tier, "starter");
  assert.equal(resolveTierForPercent(0, 10).tier, "starter");
  assert.equal(resolveTierForPercent(10, 10).tier, "bronze");
  assert.equal(resolveTierForPercent(35, 10).tier, "silver");
  assert.equal(resolveTierForPercent(65, 10).tier, "gold");
  assert.equal(resolveTierForPercent(90, 10).tier, "platinum");
  assert.equal(resolveTierForPercent(100, 10).tier, "diamond");
  assert.equal(resolveTierForPercent(65, 10).nextTierLabel, "Platinum");
  assert.equal(resolveTierForPercent(100, 10).nextTierLabel, null);
});

test("normalizeCefrLevel defaults invalid levels safely", () => {
  assert.deepEqual(CEFR_LEVELS, ["A1", "A2", "B1", "B2", "C1", "C2"]);
  assert.equal(normalizeCefrLevel("b2"), "B2");
  assert.equal(normalizeCefrLevel("invalid", "A2"), "A2");
  assert.equal(normalizeCefrLevel("", "bad"), "A1");
});

test("buildModuleLevelProgress calculates per-level percentage, designation, and vocabulary mastery", () => {
  const vocab = buildModuleLevelProgress({
    moduleKey: "vocabulary",
    totalsByLevel: [
      { _id: "A1", total: 20 },
      { _id: "A2", total: 10 },
    ],
    completedByLevel: [
      { _id: "A1", completed: 20 },
      { _id: "A2", completed: 4 },
    ],
    masteredByLevel: [
      { _id: "A1", mastered: 15 },
      { _id: "A2", mastered: 2 },
    ],
  });

  assert.equal(vocab.total, 30);
  assert.equal(vocab.completed, 24);
  assert.equal(vocab.mastered, 17);
  assert.equal(vocab.percent, 80);
  assert.equal(vocab.tier, "gold");
  assert.equal(vocab.designation, "Gold Lexicon Explorer");

  const a1 = vocab.levels.find((l) => l.level === "A1");
  const a2 = vocab.levels.find((l) => l.level === "A2");
  const c1 = vocab.levels.find((l) => l.level === "C1");
  assert.equal(a1.percent, 100);
  assert.equal(a1.tier, "diamond");
  assert.equal(a1.designation, "A1 Diamond");
  assert.equal(a1.mastered, 15);
  assert.equal(a2.percent, 40);
  assert.equal(a2.tier, "silver");
  assert.equal(a2.designation, "A2 Silver");
  assert.equal(c1.percent, 0);
  assert.equal(c1.tier, "starter");
});

test("computeStudentLevelProgress aggregates vocabulary, reading, and patterns into overallRank and earnedBadges", () => {
  const summary = computeStudentLevelProgress({
    vocabulary: {
      totalsByLevel: [{ _id: "A1", total: 10 }],
      completedByLevel: [{ _id: "A1", completed: 10 }],
      masteredByLevel: [{ _id: "A1", mastered: 8 }],
    },
    reading: {
      totalsByLevel: [{ _id: "A1", total: 10 }],
      completedByLevel: [{ _id: "A1", completed: 9 }],
    },
    patterns: {
      totalsByLevel: [{ _id: "A2", total: 10 }],
      completedByLevel: [{ _id: "A2", completed: 2 }],
    },
  });

  // (100 + 90 + 20) / 3 = 70% -> Gold Achiever
  assert.equal(summary.overallRank.averagePercent, 70);
  assert.equal(summary.overallRank.tier, "gold");
  assert.equal(summary.overallRank.designation, "Gold Achiever");
  assert.equal(summary.overallRank.completedLevelsCount, 1);
  assert.equal(summary.modules.reading.designation, "Platinum Reading Scholar");
  assert.equal(summary.modules.patterns.designation, "Bronze Pattern Learner");
  assert.ok(summary.earnedBadges.length >= 6);
  assert.equal(summary.earnedBadges[0].tier, "diamond");
});

test("parsePatternCsv & normalizePatternCsvPayload support CEFR level aliases and defaultLevel fallback", () => {
  const csv = [
    "title,meaning,categoryName,cefrLevel,example1En,example1Bn",
    '"Had better + Verb","... করা ভালো","Advice","b1","You had better go now.","তোমার এখন যাওয়াই ভালো।"',
    '"Need to + Verb","... করা দরকার","Basics","","I need to study.","আমার পড়া দরকার।"',
  ].join("\n");

  const { records } = parsePatternCsv(csv);
  const first = normalizePatternCsvPayload(records[0], { defaultLevel: "A1" });
  const second = normalizePatternCsvPayload(records[1], { defaultLevel: "A2" });

  assert.equal(first.level, "B1");
  assert.equal(second.level, "A2");
});

test("Backend models, helpers, and App Router routes wire UserLevelProgress and Pattern level", () => {
  const patternModel = fs.readFileSync(path.join(__dirname, "../src/models/Pattern.js"), "utf8");
  const levelModel = fs.readFileSync(path.join(__dirname, "../src/models/UserLevelProgress.js"), "utf8");
  const studentHelper = fs.readFileSync(path.join(__dirname, "../src/lib/studentHelpers.js"), "utf8");
  const vocabHelper = fs.readFileSync(path.join(__dirname, "../src/lib/vocabHelpers.js"), "utf8");
  const readingHelper = fs.readFileSync(path.join(__dirname, "../src/lib/readingHelpers.js"), "utf8");
  const patternsImportRoute = fs.readFileSync(
    path.join(__dirname, "../src/app/api/v1/patterns/import/route.js"),
    "utf8"
  );
  const patternProgressRoute = fs.readFileSync(
    path.join(__dirname, "../src/app/api/v1/patterns/[id]/progress/route.js"),
    "utf8"
  );

  assert.match(patternModel, /enum:\s*\["A1",\s*"A2",\s*"B1",\s*"B2",\s*"C1",\s*"C2"\]/);
  assert.match(levelModel, /mongoose\.model\("UserLevelProgress"/);
  assert.match(studentHelper, /syncUserLevelProgress/);
  assert.match(studentHelper, /levelProgress/);
  assert.match(vocabHelper, /syncUserLevelProgress/);
  assert.match(readingHelper, /syncUserLevelProgress/);
  assert.match(patternProgressRoute, /syncUserLevelProgress/);
  assert.match(patternProgressRoute, /export async function POST\b/);
  assert.match(patternsImportRoute, /defaultLevel/);
  assert.match(patternsImportRoute, /export async function POST\b/);

  const listeningCompleteRoute = fs.readFileSync(
    path.join(__dirname, "../src/app/api/v1/listening/[id]/complete/route.js"),
    "utf8"
  );
  assert.match(levelModel, /listening:\s*\{\s*type:\s*ModuleLevelSummarySchema/);
  assert.match(studentHelper, /listeningTotals/);
  assert.match(studentHelper, /listeningActive/);
  assert.match(listeningCompleteRoute, /syncUserLevelProgress/);
});

test("computeStudentLevelProgress includes listening module, activeLevel, and version 2", () => {
  const summary = computeStudentLevelProgress({
    vocabulary: {
      totalsByLevel: [{ _id: "A1", total: 20 }],
      completedByLevel: [{ _id: "A1", completed: 2 }],
    },
    reading: {
      totalsByLevel: [{ _id: "A1", total: 10 }],
      completedByLevel: [{ _id: "A1", completed: 5 }],
    },
    patterns: {
      totalsByLevel: [{ _id: "B1", total: 10 }],
      completedByLevel: [{ _id: "B1", completed: 0 }],
    },
    listening: {
      totalsByLevel: [
        { _id: "A1", total: 4 },
        { _id: "A2", total: 5 },
      ],
      completedByLevel: [{ _id: "A2", completed: 2 }],
    },
  });

  assert.equal(summary.version, 2);
  assert.equal(summary.modules.vocabulary.activeLevel, "A1");
  assert.equal(summary.modules.vocabulary.percent, 10);
  assert.equal(summary.modules.patterns.activeLevel, "B1");
  assert.equal(summary.modules.listening.title, "Listening");
  assert.equal(summary.modules.listening.activeLevel, "A2");
  assert.equal(summary.modules.listening.completed, 2);
  assert.equal(summary.modules.listening.total, 9);
  assert.equal(summary.modules.listening.percent, 22);
  // (10 + 50 + 0 + 22) / 4 = 20.5 -> 21%
  assert.equal(summary.overallRank.averagePercent, 21);
});

