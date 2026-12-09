import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  BORNOZA_DISTRICTS,
  GAME_CEFR_LEVELS,
  GAME_DIFFICULTIES,
  GAME_TYPES,
  GAME_XP_RULES,
  GAMES_ROUTE_BASE,
  LEAGUE_GROUP_TARGET_SIZE,
  LEAGUE_TIERS,
  addDaysToDateKey,
  getDhakaDateKey,
  getDhakaWeekKey,
} from "../src/lib/games/constants.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

test("Bornoza Games constants define 6 districts, B1-B2 range, and authoritative XP rules", () => {
  assert.equal(GAMES_ROUTE_BASE, "/bornoza-games");
  assert.equal(GAME_TYPES.length, 6);
  assert.equal(BORNOZA_DISTRICTS.length, 6);
  assert.deepEqual(GAME_DIFFICULTIES, ["easy", "medium", "hard"]);
  assert.deepEqual(GAME_CEFR_LEVELS, ["B1", "B2"]);
  assert.deepEqual(LEAGUE_TIERS, ["bronze", "silver", "gold"]);
  assert.equal(LEAGUE_GROUP_TARGET_SIZE, 30);

  assert.equal(GAME_XP_RULES.CORRECT_BASE_XP, 100);
  assert.equal(GAME_XP_RULES.FAST_CORRECT_BONUS_XP, 50);
  assert.equal(GAME_XP_RULES.COMPLETED_ROUND_XP, 200);
  assert.equal(GAME_XP_RULES.PERFECT_ROUND_XP, 300);
  assert.equal(GAME_XP_RULES.DAILY_CHALLENGE_XP, 500);

  const districtGameTypes = BORNOZA_DISTRICTS.map((d) => d.gameType);
  assert.deepEqual(new Set(districtGameTypes), new Set(GAME_TYPES));
});

test("Dhaka calendar dateKey and weekKey helpers compute deterministic keys", () => {
  const sample = new Date("2026-12-08T20:30:00.000Z"); // 2026-12-09 02:30 Asia/Dhaka
  const dateKey = getDhakaDateKey(sample);
  assert.equal(dateKey, "2026-12-09");
  assert.equal(addDaysToDateKey(dateKey, -1), "2026-12-08");
  assert.equal(addDaysToDateKey(dateKey, 1), "2026-12-10");
  assert.match(getDhakaWeekKey(sample), /^\d{4}-W\d{2}$/);
});

test("Stage 1 Mongoose models define schemas, timestamps, required indexes, and safe protections", () => {
  const models = [
    "GameQuestion",
    "GameSession",
    "GameStats",
    "MistakeBank",
    "WeeklyLeagueEntry",
    "GameDailyChallenge",
  ];

  for (const name of models) {
    const filePath = path.join(rootDir, "src/models", `${name}.js`);
    assert.ok(fs.existsSync(filePath), `Missing model ${name}.js`);
    const src = fs.readFileSync(filePath, "utf8");
    assert.match(src, /new\s+mongoose\.Schema\(/);
    assert.match(src, /timestamps\s*:\s*true/);
    assert.match(
      src,
      new RegExp(`mongoose\\.models\\.${name}\\s*\\|\\|\\s*mongoose\\.model\\(\\s*["']${name}["']`)
    );
  }

  const sessionSrc = fs.readFileSync(path.join(rootDir, "src/models/GameSession.js"), "utf8");
  assert.match(sessionSrc, /answerKey\s*:\s*\{[\s\S]*?select\s*:\s*false/);
  assert.match(sessionSrc, /expireAfterSeconds\s*:\s*0/);
  assert.match(sessionSrc, /participants\s*:/);

  const statsSrc = fs.readFileSync(path.join(rootDir, "src/models/GameStats.js"), "utf8");
  assert.match(statsSrc, /userId\s*:\s*\{[\s\S]*?unique\s*:\s*true/);
  assert.match(statsSrc, /streakFreezes/);

  const mistakeSrc = fs.readFileSync(path.join(rootDir, "src/models/MistakeBank.js"), "utf8");
  assert.match(mistakeSrc, /\{\s*userId\s*:\s*1\s*,\s*questionId\s*:\s*1\s*\}\s*,\s*\{\s*unique\s*:\s*true\s*\}/);

  const leagueSrc = fs.readFileSync(path.join(rootDir, "src/models/WeeklyLeagueEntry.js"), "utf8");
  assert.match(leagueSrc, /\{\s*userId\s*:\s*1\s*,\s*weekKey\s*:\s*1\s*\}\s*,\s*\{\s*unique\s*:\s*true\s*\}/);
});

test("Game adapters expose expected host hooks and sanitize leaderboard user projection", () => {
  const adapterSrc = fs.readFileSync(path.join(rootDir, "src/lib/games/adapters.js"), "utf8");
  for (const symbol of [
    "connectGameDB",
    "withGameAuth",
    "withGameAdmin",
    "gameOk",
    "gameFail",
    "enforceGameRateLimit",
    "resolveGameUserId",
    "loadPublicLearnerProfiles",
  ]) {
    assert.match(adapterSrc, new RegExp(`export\\s+(?:async\\s+)?function\\s+${symbol}\\b`));
  }
  assert.match(adapterSrc, /\.select\("firebaseUid name photoUrl learningLevel"\)/);
  assert.doesNotMatch(adapterSrc, /\.select\([^)]*email/);
});
