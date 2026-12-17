import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";

import {
  DEFAULT_SYNC_SETTINGS,
  formatSyncTimeLabel,
  getLocalDateAndTime,
  isScheduledSyncDue,
  msUntilNextSync,
  normalizeSyncSettings,
} from "../src/lib/dailySyncUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, "..");

function readSrc(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), "utf8");
}

test("dailySyncUtils defaults to scheduled mode at 09:00 AM Asia/Dhaka", () => {
  assert.equal(DEFAULT_SYNC_SETTINGS.mode, "scheduled");
  assert.equal(DEFAULT_SYNC_SETTINGS.syncTime, "09:00");
  assert.equal(DEFAULT_SYNC_SETTINGS.timezone, "Asia/Dhaka");
  assert.equal(formatSyncTimeLabel("09:00"), "9:00 AM");
  assert.equal(formatSyncTimeLabel("21:30"), "9:30 PM");

  const normalized = normalizeSyncSettings({
    mode: "INVALID",
    syncTime: "99:99",
    timezone: "Invalid/Zone",
  });
  assert.equal(normalized.mode, "scheduled");
  assert.equal(normalized.syncTime, "09:00");
  assert.equal(normalized.timezone, "Asia/Dhaka");
});

test("isScheduledSyncDue triggers only at or after scheduled time with non-empty queue", () => {
  // 02:30 UTC == 08:30 Asia/Dhaka (before 09:00)
  const before9Am = new Date("2026-12-07T02:30:00.000Z");
  // 03:00 UTC == 09:00 Asia/Dhaka (exact 09:00)
  const at9Am = new Date("2026-12-07T03:00:00.000Z");
  // 05:15 UTC == 11:15 Asia/Dhaka (after 09:00)
  const after9Am = new Date("2026-12-07T05:15:00.000Z");

  assert.equal(getLocalDateAndTime(before9Am, "Asia/Dhaka").time, "08:30");
  assert.equal(getLocalDateAndTime(at9Am, "Asia/Dhaka").time, "09:00");

  assert.equal(
    isScheduledSyncDue({
      settings: DEFAULT_SYNC_SETTINGS,
      queueLength: 4,
      lastScheduledSyncDate: "",
      now: before9Am,
    }),
    false
  );

  assert.equal(
    isScheduledSyncDue({
      settings: DEFAULT_SYNC_SETTINGS,
      queueLength: 0,
      lastScheduledSyncDate: "",
      now: at9Am,
    }),
    false
  );

  assert.equal(
    isScheduledSyncDue({
      settings: DEFAULT_SYNC_SETTINGS,
      queueLength: 3,
      lastScheduledSyncDate: "",
      now: at9Am,
    }),
    true
  );

  assert.equal(
    isScheduledSyncDue({
      settings: DEFAULT_SYNC_SETTINGS,
      queueLength: 3,
      lastScheduledSyncDate: "2026-12-07",
      now: after9Am,
    }),
    false
  );

  assert.equal(
    isScheduledSyncDue({
      settings: { mode: "manual", syncTime: "09:00", timezone: "Asia/Dhaka" },
      queueLength: 5,
      lastScheduledSyncDate: "",
      now: after9Am,
    }),
    false
  );
});

test("msUntilNextSync calculates remaining ms cleanly until next 09:00 AM", () => {
  const before9Am = new Date("2026-12-07T02:30:00.000Z"); // 08:30 Asia/Dhaka
  assert.equal(msUntilNextSync("09:00", before9Am, "Asia/Dhaka"), 30 * 60 * 1000);

  const at9Am = new Date("2026-12-07T03:00:00.000Z"); // 09:00 Asia/Dhaka -> next day
  assert.equal(msUntilNextSync("09:00", at9Am, "Asia/Dhaka"), 24 * 60 * 60 * 1000);
});

test("Vocabulary Learn Word updates UI immediately and keeps known words local without DB queue", () => {
  const detailViewSrc = readSrc("src/components/vocabulary/VocabLearnAndFlashcards.jsx");
  assert.doesNotMatch(detailViewSrc, /Saving\.\.\./);
  assert.match(detailViewSrc, /onClick=\{\(\) => onKnowWord\(currentWord\.id, true\)\}/);
  assert.match(detailViewSrc, /syncStatus && syncStatus\.pendingCount > 0/);

  const vocabPageSrc = readSrc("src/features/dashboard/VocabularyPage.jsx");
  assert.match(vocabPageSrc, /markLocalKnownWord\(uid, wordId\)/);
  assert.match(vocabPageSrc, /queueVocabLearn\(uid, wordId, false\)/);
  assert.match(vocabPageSrc, /applyPendingVocabCacheToDaily\(uid, dailyQuery\.data\)/);
  assert.match(vocabPageSrc, /syncSettings\.mode === "realtime"/);

  const accountSrc = readSrc("src/features/dashboard/AccountPages.jsx");
  assert.match(accountSrc, /DataSyncSettingsCard/);

  const vocabSettingsSrc = readSrc("src/components/vocabulary/VocabExploreAndStatsViews.jsx");
  assert.match(vocabSettingsSrc, /DataSyncSettingsCard/);
});

test("Temporary level/category and browser decks stay read-only and do not mark words known on Next", () => {
  const detailViewSrc = readSrc("src/components/vocabulary/VocabLearnAndFlashcards.jsx");
  assert.match(detailViewSrc, /readOnlyMode\s*=\s*false/);
  assert.match(detailViewSrc, /Reading mode — clicking Next will not mark words as known/);
  assert.match(detailViewSrc, /onClick=\{\(\) => \(isLastWord \? onBack\(\) : onMove\(1\)\)\}/);

  const vocabPageSrc = readSrc("src/features/dashboard/VocabularyPage.jsx");
  assert.match(vocabPageSrc, /isTempFilterActive\s*=\s*Boolean\(activeTempDailyParam\s*\|\|\s*tempCategoryId\)/);
  assert.match(vocabPageSrc, /isReadOnlyLearnDeck\s*=\s*isTempFilterActive\s*\|\|\s*deckSource\s*===\s*"custom"/);
  assert.match(vocabPageSrc, /if\s*\(isReadOnlyLearnDeck\s*&&\s*knowsWord\s*!==\s*false\s*&&\s*screen\s*===\s*"word_detail"\)/);
  assert.match(vocabPageSrc, /readOnlyMode=\{isReadOnlyLearnDeck\}/);
});

test("Patterns and Reading keep temporary level/category browsing read-only without counting completion", () => {
  const patternsSrc = readSrc("src/features/dashboard/PatternsPage.jsx");
  assert.match(patternsSrc, /isReadOnlyPatternMode\s*=\s*Boolean/);
  assert.match(patternsSrc, /if\s*\(!isReadOnlyPatternMode\)\s*\{\s*persistPatternDone\(currentId\)/);
  assert.match(patternsSrc, /if\s*\(!isReadOnlyPatternMode\s*&&\s*selectedPattern\?\.id\)/);
  assert.match(patternsSrc, /Next Pattern will not mark as completed/);

  const readingSrc = readSrc("src/features/dashboard/ReadingPage.jsx");
  assert.match(readingSrc, /isTempReadingFilter\s*=\s*Boolean/);
  assert.match(readingSrc, /if\s*\(readOnlyReader\)\s*return;/);
  assert.match(readingSrc, /if\s*\(!readOnlyReader\s*&&\s*activePassage\.sentences\.length\s*>\s*0\)/);
  assert.doesNotMatch(readingSrc, /handleSubmitComprehension/);
  assert.doesNotMatch(readingSrc, /evaluateComprehensionLocally/);
  assert.doesNotMatch(readingSrc, /Read-only mode \(selected level\/category\)/);
  assert.doesNotMatch(readingSrc, />Dictation</);
  assert.doesNotMatch(readingSrc, />Shadowing</);
  assert.doesNotMatch(readingSrc, />Read Aloud</);
  assert.doesNotMatch(readingSrc, />All Bangla</);
  assert.match(readingSrc, /Next Passage/);
  assert.match(readingSrc, /openPassage\(p\.id,\s*\{\s*readOnly:\s*isTempReadingFilter\s*\}\)/);
  assert.match(readingSrc, /openPassage\(dash\.continueReading\.id,\s*\{\s*readOnly:\s*false\s*\}\)/);

  const adminReadingSrc = readSrc("src/features/admin/AdminReadingSection.jsx");
  assert.doesNotMatch(adminReadingSrc, /Comprehension Exercises/);
  assert.doesNotMatch(adminReadingSrc, /\+ Add Question/);
});

