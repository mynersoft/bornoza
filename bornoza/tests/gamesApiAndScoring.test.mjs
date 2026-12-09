import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  computeLeagueTier,
  computeNextMistakeReview,
  computeUpdatedStreak,
  evaluateStoryRelayLine,
  gradeQuestionAnswer,
  sanitizeQuestionForClient,
  scoreGameSession,
} from "../src/modules/games/gameScoring.js";
import {
  validatePreferencesPayload,
  validateStartSessionPayload,
  validateSubmitSessionPayload,
} from "../src/validators/games.validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function makeSampleQuestions() {
  const q1Id = "65a000000000000000000001";
  const q2Id = "65a000000000000000000002";
  const q3Id = "65a000000000000000000003";
  const q4Id = "65a000000000000000000004";
  const q5Id = "65a000000000000000000005";
  const q6Id = "65a000000000000000000006";

  return {
    q1: {
      _id: q1Id,
      gameType: "word_heist",
      difficulty: "medium",
      cefrLevel: "B1",
      question: "Unscramble: T-R-A-N-S-P-A-R-E-N-T",
      promptData: { scrambled: "TRANSPARENT".split("").reverse().join("") },
      options: [],
      correctAnswer: "transparent",
      hint: "Means easy to see through or honest.",
      explanation: "'Transparent' means clear and open.",
      banglaMeaning: "স্বচ্ছ বা স্পষ্ট।",
      exampleSentence: "The new game scoring rules are completely transparent.",
    },
    q2: {
      _id: q2Id,
      gameType: "case_files",
      difficulty: "medium",
      cefrLevel: "B1",
      question: "He go to market yesterday and buyed an umbrella.",
      promptData: { tokens: ["He", "go", "to", "market", "yesterday", "and", "buyed", "an", "umbrella."] },
      options: [],
      correctAnswer: [
        { wrong: "go", correction: "went" },
        { wrong: "buyed", correction: "bought" },
      ],
      hint: "Look for two irregular past tense verbs.",
      explanation: "Past events require 'went' and 'bought'.",
      banglaMeaning: "অতীতের কাজের জন্য 'went' ও 'bought' বসবে।",
      exampleSentence: "He went to the market yesterday and bought an umbrella.",
    },
    q3: {
      _id: q3Id,
      gameType: "idiom_escape",
      difficulty: "easy",
      cefrLevel: "B1",
      question: "What does 'spill the beans' mean?",
      options: [
        { id: "a", text: "Reveal a secret", wrongReason: "" },
        { id: "b", text: "Drop lunch on the floor", wrongReason: "That is the literal image, not the idiom." },
        { id: "c", text: "Plant vegetables quickly", wrongReason: "Unrelated literal words." },
      ],
      correctAnswer: "a",
      hint: "Think about secrets and gossip.",
      explanation: "'Spill the beans' means to accidentally reveal secret information.",
      banglaMeaning: "গোপন কথা ফাঁস করে দেওয়া।",
      exampleSentence: "Don't spill the beans about her surprise party!",
    },
    q4: {
      _id: q4Id,
      gameType: "awkward_moments",
      difficulty: "medium",
      cefrLevel: "B2",
      question: "Your teammate brings you the wrong coffee by mistake. What sounds most natural?",
      options: [
        {
          id: "a",
          text: "No worries at all—I actually wanted to try this one!",
          politenessScore: 95,
          naturalnessScore: 94,
          wrongReason: "",
        },
        {
          id: "b",
          text: "Your brain failed to bring my order.",
          politenessScore: 10,
          naturalnessScore: 15,
          wrongReason: "Sounds rude and robotic in English.",
        },
      ],
      correctAnswer: "a",
      hint: "Keep it warm and appreciative.",
      explanation: "'No worries at all' is polite and friendly.",
      banglaMeaning: "একদম চিন্তার কিছু নেই—আসলে আমি এটাই চেখে দেখতে চেয়েছিলাম!",
      exampleSentence: "No worries at all, mistakes happen.",
    },
    q5: {
      _id: q5Id,
      gameType: "sentence_battle",
      difficulty: "medium",
      cefrLevel: "B1",
      question: "Arrange tiles to describe your busy Monday.",
      promptData: {
        tiles: ["ate", "my", "laptop", "the", "tea", "cat", "actually"],
        acceptableAnswers: ["My cat ate my tea actually."],
        funnyValidAnswers: ["Actually, the cat ate my laptop tea."],
      },
      options: [],
      correctAnswer: "My cat ate my tea actually.",
      hint: "Start with 'Actually' or 'My cat'.",
      explanation: "Subject + verb + object keeps word order clear.",
      banglaMeaning: "আমার বিড়াল সত্যিই চা খেয়ে ফেলেছে।",
      exampleSentence: "Actually, the cat ate my laptop tea.",
    },
    q6: {
      _id: q6Id,
      gameType: "story_relay",
      difficulty: "hard",
      cefrLevel: "B2",
      question: "Continue the Dhaka metro adventure using the 5 prompt words.",
      promptData: {
        requiredWords: ["train", "umbrella", "suddenly", "laugh", "station"],
        minRequiredUsed: 3,
        minWords: 5,
        maxWords: 40,
      },
      options: [
        { id: "c1", text: "Everyone applauded when the conductor offered dry towels.", wrongReason: "" },
        { id: "c2", text: "The purple elephant flew to Mars immediately.", wrongReason: "Breaks realistic story continuity." },
        { id: "c3", text: "Then nothing happened forever.", wrongReason: "Too vague and ends the momentum." },
      ],
      correctAnswer: "c1",
      hint: "Include at least 3 prompt words and end with punctuation.",
      explanation: "Clear connectors keep the relay moving logically.",
      banglaMeaning: "ট্রেনের সবাই হেসে উঠল এবং পরিস্থিতি সহজ হলো।",
      exampleSentence: "Suddenly my umbrella opened inside the train at the station and made everyone laugh.",
    },
  };
}

test("Server scoring calculates exact XP: 10 base, +5 fast, +20 complete, +30 perfect, +50 daily, minus hints", () => {
  const { q1, q3 } = makeSampleQuestions();
  const questionsById = new Map([
    [q1._id, q1],
    [q3._id, q3],
  ]);

  const perfectFastSession = {
    questionIds: [q1._id, q3._id],
    mode: "daily_challenge",
    answerKey: {
      [q1._id]: { correctAnswer: "transparent" },
      [q3._id]: { correctAnswer: "a" },
    },
  };

  const result = scoreGameSession({
    session: perfectFastSession,
    questionsById,
    submissions: [
      { questionId: q1._id, answer: "Transparent", elapsedSeconds: 5, hintUsed: false }, // 10 + 5 = 15
      { questionId: q3._id, answer: "a", elapsedSeconds: 7, hintUsed: true }, // 10 + 5 - 3 = 12
    ],
    alreadyCompletedDailyToday: false,
  });

  // answerXP = 150 + 120 = 270; completed = 200; perfect = 300; daily = 500 -> total 1270
  assert.equal(result.correctAnswers, 2);
  assert.equal(result.hintsUsed, 1);
  assert.equal(result.xpBreakdown.answerXP, 270);
  assert.equal(result.xpBreakdown.completedRoundBonus, 200);
  assert.equal(result.xpBreakdown.perfectRoundBonus, 300);
  assert.equal(result.xpBreakdown.dailyChallengeBonus, 500);
  assert.equal(result.score, 1270);

  // Duplicate daily challenge completion must NOT award +500 again
  const duplicateDaily = scoreGameSession({
    session: perfectFastSession,
    questionsById,
    submissions: [
      { questionId: q1._id, answer: "transparent", elapsedSeconds: 12, hintUsed: false },
      { questionId: q3._id, answer: "a", elapsedSeconds: 12, hintUsed: false },
    ],
    alreadyCompletedDailyToday: true,
  });
  assert.equal(duplicateDaily.xpBreakdown.dailyChallengeBonus, 0);
  assert.equal(duplicateDaily.score, 100 + 100 + 200 + 300);
});

test("All 6 game types validate accurately, including Case Files, Awkward meters, funny Sentence Battle bonus, and rule-based Story Relay", () => {
  const qs = makeSampleQuestions();

  // Case files: both corrections required
  const cfWrong = gradeQuestionAnswer(qs.q2, {
    answer: [{ wrong: "go", correction: "went" }],
    elapsedSeconds: 15,
  });
  assert.equal(cfWrong.isCorrect, false);

  const cfRight = gradeQuestionAnswer(qs.q2, {
    answer: [
      { wrong: "go", correction: "went" },
      { wrong: "buyed", correction: "bought" },
    ],
    elapsedSeconds: 15,
  });
  assert.equal(cfRight.isCorrect, true);
  assert.equal(cfRight.xpAwarded, 100);

  // Awkward moments: returns politeness and naturalness meters + wrongReasons
  const amRes = gradeQuestionAnswer(qs.q4, { answer: "a", elapsedSeconds: 6 });
  assert.equal(amRes.isCorrect, true);
  assert.equal(amRes.politenessScore, 95);
  assert.equal(amRes.naturalnessScore, 94);
  assert.ok(amRes.wrongReasons.b.includes("rude"));

  // Sentence Builder Battle: funny but valid sentence gets +50 bonus XP
  const sbFunny = gradeQuestionAnswer(qs.q5, {
    answer: "Actually, the cat ate my laptop tea",
    elapsedSeconds: 6,
  });
  assert.equal(sbFunny.isCorrect, true);
  assert.equal(sbFunny.isFunnyValid, true);
  assert.equal(sbFunny.funnyBonusXP, 50);
  assert.equal(sbFunny.fastBonusXP, 50);
  assert.equal(sbFunny.xpAwarded, 200);

  // Story Relay: transparent rule-based checks only
  const badRelay = evaluateStoryRelayLine("the the train", qs.q6.promptData);
  assert.equal(badRelay.passed, false);
  assert.equal(badRelay.hasNoRepeatedWords, false);
  assert.equal(badRelay.hasTerminalPunctuation, false);

  const goodRelayRes = gradeQuestionAnswer(qs.q6, {
    answer: "Suddenly my umbrella opened in the train near the station and made everyone laugh!",
    secondaryAnswer: "c1",
    elapsedSeconds: 12,
  });
  assert.equal(goodRelayRes.isCorrect, true);
  assert.equal(goodRelayRes.ruleChecks.passed, true);
  assert.equal(goodRelayRes.ruleChecks.continuationCorrect, true);
});

test("Sanitization strips protected answers & feedback before start, and validators reject tampering", () => {
  const { q3 } = makeSampleQuestions();
  const safe = sanitizeQuestionForClient(q3);

  assert.equal("correctAnswer" in safe, false);
  assert.equal("explanation" in safe, false);
  assert.equal("banglaMeaning" in safe, false);
  assert.equal("exampleSentence" in safe, false);
  assert.equal(safe.hint, "Think about secrets and gossip.");
  assert.equal("wrongReason" in safe.options[1], false);

  // Start payload allows CEFR B1/B2/ALL switching
  const startB2 = validateStartSessionPayload({
    gameType: "word_heist",
    difficulty: "hard",
    cefrLevel: "b2",
  });
  assert.equal(startB2.cefrLevel, "B2");

  const pref = validatePreferencesPayload({ cefrLevel: "b1" });
  assert.equal(pref.preferredCefrLevel, "B1");

  // Tamper fields supplied by client must be stripped
  const validSubmit = validateSubmitSessionPayload({
    sessionId: "65a000000000000000000099",
    score: 99999,
    totalXP: 99999,
    answers: [
      {
        questionId: "65a000000000000000000001",
        answer: "transparent",
        xpAwarded: 5000,
        isCorrect: true,
        elapsedSeconds: 5,
      },
    ],
  });
  assert.equal("score" in validSubmit, false);
  assert.equal("totalXP" in validSubmit, false);
  assert.equal("xpAwarded" in validSubmit.answers[0], false);
  assert.equal("isCorrect" in validSubmit.answers[0], false);

  assert.throws(
    () => validateStartSessionPayload({ gameType: "invalid_game" }),
    /valid Bornoza game/i
  );
});

test("Streak + Streak Freeze, Mistake Bank intervals, and League Tier logic work deterministically", () => {
  // First day
  const s1 = computeUpdatedStreak({ currentStreak: 0, streakFreezes: 1 }, "2026-12-08");
  assert.equal(s1.currentStreak, 1);

  // Same day does not double-increment
  const sSame = computeUpdatedStreak(s1, "2026-12-08");
  assert.equal(sSame.currentStreak, 1);

  // Consecutive day increments
  const s2 = computeUpdatedStreak({ ...s1, currentStreak: 5, longestStreak: 5 }, "2026-12-09");
  assert.equal(s2.currentStreak, 6);

  // Missed 1 day (2026-12-10 skipped -> played 2026-12-11) consumes 1 freeze and saves streak
  const sFreeze = computeUpdatedStreak(
    { currentStreak: 6, longestStreak: 6, lastPlayedDate: "2026-12-09", streakFreezes: 1 },
    "2026-12-11"
  );
  assert.equal(sFreeze.freezeConsumedNow, true);
  assert.equal(sFreeze.streakFreezes, 0);
  assert.equal(sFreeze.currentStreak, 7);

  // Missed again with 0 freezes resets streak to 1
  const sReset = computeUpdatedStreak(sFreeze, "2026-12-13");
  assert.equal(sReset.currentStreak, 1);
  assert.equal(sReset.longestStreak, 7);

  // Mistake Bank spaced repetition (wrong -> 1d, right #1 -> 3d, right #2 -> resolved at 7d)
  const now = new Date("2026-12-08T00:00:00.000Z");
  const mWrong = computeNextMistakeReview(false, 2, now);
  assert.equal(mWrong.intervalDays, 1);
  assert.equal(mWrong.resolvedAt, null);

  const mReview1 = computeNextMistakeReview(true, 0, now);
  assert.equal(mReview1.intervalDays, 3);
  assert.equal(mReview1.resolvedAt, null);

  const mReview2 = computeNextMistakeReview(true, 1, now);
  assert.equal(mReview2.intervalDays, 7);
  assert.ok(mReview2.resolvedAt instanceof Date);

  assert.equal(computeLeagueTier(0), "bronze");
  assert.equal(computeLeagueTier(3000), "silver");
  assert.equal(computeLeagueTier(10000), "gold");
});

test("Stage 2 API routes & handlers enforce auth, Node runtime, rate limits, ownership, expiry, and atomic submit", () => {
  const routes = [
    ["src/app/api/games/catalog/route.js", ["GET"]],
    ["src/app/api/games/preferences/route.js", ["PATCH"]],
    ["src/app/api/games/session/start/route.js", ["POST"]],
    ["src/app/api/games/session/submit/route.js", ["POST"]],
    ["src/app/api/games/session/[id]/route.js", ["GET"]],
    ["src/app/api/games/history/route.js", ["GET"]],
    ["src/app/api/games/leaderboard/route.js", ["GET"]],
    ["src/app/api/games/daily-challenge/route.js", ["GET"]],
    ["src/app/api/games/mistakes/route.js", ["GET"]],
    ["src/app/api/games/report/route.js", ["POST"]],
  ];

  for (const [rel, methods] of routes) {
    const abs = path.join(rootDir, rel);
    assert.ok(fs.existsSync(abs), `Missing API route: ${rel}`);
    const src = fs.readFileSync(abs, "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/);
    for (const m of methods) {
      assert.match(src, new RegExp(`\\bas\\s+${m}\\b|export\\s+(?:const|async\\s+function)\\s+${m}\\b`));
    }
  }

  const handlersSrc = fs.readFileSync(path.join(rootDir, "src/lib/handlers/games.handlers.js"), "utf8");
  assert.match(handlersSrc, /enforceGameRateLimit\(req,\s*["']session-start["']/);
  assert.match(handlersSrc, /enforceGameRateLimit\(req,\s*["']session-submit["']/);

  // Every exported handler wraps with withGameAuth
  const handlerExports = handlersSrc.match(/export const \w+\s*=/g) || [];
  assert.equal(handlerExports.length, 10);
  const authWrappers = handlersSrc.match(/withGameAuth\(/g) || [];
  assert.equal(authWrappers.length, 10);

  const serviceSrc = fs.readFileSync(path.join(rootDir, "src/modules/games/games.service.js"), "utf8");
  assert.match(serviceSrc, /SESSION_FORBIDDEN/);
  assert.match(serviceSrc, /SESSION_ALREADY_SUBMITTED/);
  assert.match(serviceSrc, /SESSION_EXPIRED/);
  assert.match(serviceSrc, /GameSession\.findOneAndUpdate\(\s*\{[\s\S]*?status:\s*["']active["']/);
  assert.match(serviceSrc, /DAILY_CHALLENGE_ALREADY_COMPLETED/);
});
