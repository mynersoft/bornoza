import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import { GAME_TYPES } from "../src/lib/games/constants.js";
import {
  computeUpdatedStreak,
  gradeQuestionAnswer,
  sanitizeQuestionForClient,
} from "../src/modules/games/gameScoring.js";
import { buildVocabWordHeistQuestion } from "../src/modules/games/games.auto.helpers.js";
import { BORNOZA_GAMES_SEED_QUESTIONS } from "../src/modules/games/seedQuestionsData.js";
import {
  extractBulkImportRecords,
  parseGamesCsvText,
  validateAdminDailyChallengePayload,
  validateAdminQuestionPayload,
} from "../src/validators/games.validator.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function sortedLetters(str) {
  return String(str || "")
    .toLowerCase()
    .replace(/[^a-z]/g, "")
    .split("")
    .sort()
    .join("");
}

test("Seed dataset provides >= 15 B1-B2 questions per game and every question validates & grades accurately", () => {
  const counts = Object.fromEntries(GAME_TYPES.map((g) => [g, 0]));

  for (const [idx, raw] of BORNOZA_GAMES_SEED_QUESTIONS.entries()) {
    const validated = validateAdminQuestionPayload(raw, { partial: false });
    counts[validated.gameType] += 1;

    // 1. Check CEFR B1-B2 and learning feedback completeness
    assert.ok(["B1", "B2"].includes(validated.cefrLevel), `Row ${idx} invalid CEFR`);
    assert.ok(validated.explanation.length >= 10, `Row ${idx} explanation too short`);
    assert.ok(validated.banglaMeaning.length >= 2, `Row ${idx} missing Bangla meaning`);
    assert.ok(validated.exampleSentence.length >= 5, `Row ${idx} missing exampleSentence`);

    // 2. Check sanitization strips all protected fields
    const clientQ = sanitizeQuestionForClient({ ...validated, _id: `seed-${idx}` });
    assert.equal("correctAnswer" in clientQ, false);
    assert.equal("explanation" in clientQ, false);
    assert.equal("banglaMeaning" in clientQ, false);

    // 3. Per-game structural + grading verification
    if (validated.gameType === "word_heist") {
      assert.equal(
        sortedLetters(validated.promptData?.scrambled),
        sortedLetters(validated.correctAnswer),
        `Word Heist scrambled letters mismatch for "${validated.correctAnswer}"`
      );
      const graded = gradeQuestionAnswer(
        { ...validated, _id: `seed-${idx}` },
        { answer: validated.correctAnswer, elapsedSeconds: 5, hintUsed: false }
      );
      assert.equal(graded.isCorrect, true, `Word Heist failed grading for ${validated.correctAnswer}`);
    } else if (validated.gameType === "case_files") {
      const cleanTokens = validated.question
        .split(/\s+/)
        .map((t) => t.replace(/^[("']+|[.,!?;:")']+$/g, "").toLowerCase());
      for (const errItem of validated.correctAnswer) {
        assert.ok(
          cleanTokens.includes(errItem.wrong.toLowerCase()),
          `Case Files wrong token "${errItem.wrong}" missing in question: ${validated.question}`
        );
      }
      const graded = gradeQuestionAnswer(
        { ...validated, _id: `seed-${idx}` },
        { answer: validated.correctAnswer, elapsedSeconds: 12, hintUsed: false }
      );
      assert.equal(graded.isCorrect, true, `Case Files failed grading for row ${idx}`);
    } else if (validated.gameType === "idiom_escape" || validated.gameType === "awkward_moments") {
      assert.ok(
        validated.options.some((o) => o.id === validated.correctAnswer),
        `${validated.gameType} correctAnswer "${validated.correctAnswer}" not found in options`
      );
      const graded = gradeQuestionAnswer(
        { ...validated, _id: `seed-${idx}` },
        { answer: validated.correctAnswer, elapsedSeconds: 6, hintUsed: false }
      );
      assert.equal(graded.isCorrect, true);
    } else if (validated.gameType === "sentence_battle") {
      assert.ok(Array.isArray(validated.promptData?.tiles) && validated.promptData.tiles.length >= 4);
      const graded = gradeQuestionAnswer(
        { ...validated, _id: `seed-${idx}` },
        { answer: validated.correctAnswer, elapsedSeconds: 10, hintUsed: false }
      );
      assert.equal(graded.isCorrect, true, `Sentence Battle failed grading for row ${idx}`);
    } else if (validated.gameType === "story_relay") {
      assert.equal(validated.promptData?.requiredWords?.length, 5, `Story Relay needs 5 prompt words`);
      assert.equal(validated.options.length, 3, `Story Relay needs 3 continuations`);
      const sampleLine = `Today we used ${validated.promptData.requiredWords.slice(0, 4).join(" and ")} in our short story.`;
      const graded = gradeQuestionAnswer(
        { ...validated, _id: `seed-${idx}` },
        { answer: sampleLine, secondaryAnswer: validated.correctAnswer, elapsedSeconds: 15, hintUsed: false }
      );
      assert.equal(graded.isCorrect, true, `Story Relay failed grading for row ${idx}`);
    }
  }

  for (const gt of GAME_TYPES) {
    assert.ok(counts[gt] >= 15, `Expected >= 15 seed questions for ${gt}, got ${counts[gt]}`);
  }
});

test("Admin CSV & JSON bulk import parsers and daily challenge validator handle valid & invalid rows", () => {
  const csvSample = [
    "gameType,difficulty,cefrLevel,topic,question,promptData,options,correctAnswer,hint,explanation,banglaMeaning,exampleSentence,xp,isActive",
    'word_heist,easy,B1,Travel,"Unscramble: T I C K E T","{""scrambled"":""T I C K E T""}","[]","ticket","Used on a bus.","Ticket lets you travel.","টিকিট","Buy a train ticket.",100,true',
    'invalid_game,easy,B1,Oops,"Bad row","{}","[]","x","h","Explanation text","বাংলা","Ex.",100,true',
  ].join("\n");

  const parsedCsv = parseGamesCsvText(csvSample);
  assert.equal(parsedCsv.length, 2);

  const records = extractBulkImportRecords({ csv: csvSample });
  assert.equal(records.length, 2);

  const firstValidated = validateAdminQuestionPayload(records[0].raw, { partial: false });
  assert.equal(firstValidated.gameType, "word_heist");
  assert.equal(firstValidated.correctAnswer, "ticket");
  assert.throws(() => validateAdminQuestionPayload(records[1].raw, { partial: false }));

  const daily = validateAdminDailyChallengePayload({
    dateKey: "2026-12-10",
    title: "Friday Riddle Challenge",
    gameType: "idiom_escape",
    difficulty: "medium",
    bonusXP: 500,
  });
  assert.equal(daily.bonusXP, 500);
  assert.throws(() =>
    validateAdminDailyChallengePayload({ dateKey: "bad-date", title: "X", gameType: "word_heist" })
  );
});

test("Stage 5 admin routes, AdminGamesSection wiring, and seed script exist with Node runtime", () => {
  const adminRoutes = [
    ["src/app/api/admin/games/questions/route.js", ["GET", "POST"]],
    ["src/app/api/admin/games/questions/[id]/route.js", ["GET", "PATCH", "DELETE"]],
    ["src/app/api/admin/games/import/route.js", ["POST"]],
    ["src/app/api/admin/games/daily-challenge/route.js", ["GET", "POST"]],
    ["src/app/api/admin/games/stats/route.js", ["GET"]],
    ["src/app/api/admin/games/auto-sync/route.js", ["POST"]],
  ];

  for (const [rel, methods] of adminRoutes) {
    const abs = path.join(rootDir, rel);
    assert.ok(fs.existsSync(abs), `Missing admin route: ${rel}`);
    const src = fs.readFileSync(abs, "utf8");
    assert.match(src, /export\s+const\s+runtime\s*=\s*["']nodejs["']/, `${rel} must specify nodejs runtime`);
    for (const m of methods) {
      assert.match(src, new RegExp(`\\bas\\s+${m}\\b`), `${rel} must export ${m}`);
    }
  }

  const handlersSrc = fs.readFileSync(path.join(rootDir, "src/lib/handlers/games.admin.handlers.js"), "utf8");
  assert.match(handlersSrc, /withGameAdmin/);

  const adminDashSrc = fs.readFileSync(path.join(rootDir, "src/features/admin/AdminDashboardPage.jsx"), "utf8");
  assert.match(adminDashSrc, /AdminGamesSection/);
  assert.ok(fs.existsSync(path.join(rootDir, "src/features/admin/AdminGamesSection.jsx")));
  assert.ok(fs.existsSync(path.join(rootDir, "scripts/seed-games.mjs")));
});

test("Zero-Admin Auto Engine synthesizes Word Heist puzzles from B1-B2 Vocabulary, refills 7-day freezes, and wires service hooks", () => {
  const vocabBuilt = buildVocabWordHeistQuestion({
    word: "resilient",
    meaning: "স্থিতিস্থাপক বা দ্রুত ঘুরে দাঁড়াতে সক্ষম",
    partOfSpeech: "adjective",
    level: "B2",
    examples: [{ en: "Small businesses remained resilient after the storm." }],
  });
  assert.ok(vocabBuilt, "Expected valid B2 Vocabulary doc to produce a Word Heist puzzle");
  assert.equal(vocabBuilt.gameType, "word_heist");
  assert.equal(vocabBuilt.cefrLevel, "B2");
  assert.equal(vocabBuilt.correctAnswer, "resilient");
  assert.equal(sortedLetters(vocabBuilt.promptData?.scrambled), sortedLetters("resilient"));
  assert.notEqual(
    vocabBuilt.promptData?.scrambled.replace(/\s+/g, "").toLowerCase(),
    "resilient"
  );
  assert.ok(vocabBuilt.question.includes("____"), "Expected masked example sentence blank");

  // Rejects short words and multi-word phrases cleanly
  assert.equal(buildVocabWordHeistQuestion({ word: "go", meaning: "যাওয়া", level: "B1" }), null);
  assert.equal(buildVocabWordHeistQuestion({ word: "two words", meaning: "দুই শব্দ", level: "B1" }), null);

  // Natural 7-day streak refills +1 Streak Freeze (up to MAX_STREAK_FREEZES = 3)
  const day7 = computeUpdatedStreak(
    { currentStreak: 6, longestStreak: 6, lastPlayedDate: "2026-12-08", streakFreezes: 0 },
    "2026-12-09"
  );
  assert.equal(day7.currentStreak, 7);
  assert.equal(day7.freezeConsumedNow, false);
  assert.equal(day7.streakFreezes, 1);

  const day7Capped = computeUpdatedStreak(
    { currentStreak: 13, longestStreak: 13, lastPlayedDate: "2026-12-08", streakFreezes: 3 },
    "2026-12-09"
  );
  assert.equal(day7Capped.currentStreak, 14);
  assert.equal(day7Capped.streakFreezes, 3);

  const gameServiceSrc = fs.readFileSync(path.join(rootDir, "src/modules/games/games.service.js"), "utf8");
  assert.match(gameServiceSrc, /ensureGamesAutoPopulated/);
  assert.match(gameServiceSrc, /ensureAutoDailyChallenge/);
  assert.match(gameServiceSrc, /autoModerateReportedQuestion/);
});
