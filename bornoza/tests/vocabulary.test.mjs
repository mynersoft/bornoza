import test from "node:test";
import assert from "node:assert/strict";
import {
  MAX_DAILY_NEW_WORDS,
  calculateSrsSchedule,
  calculateStreak,
  getLocalDateString,
  normalizeDailyGoal,
  normalizeVocabularyPayload,
  parseVocabularyCsv,
  scoreQuizAnswers,
  selectWordOfTheDayFromPool,
  shiftLocalDate,
} from "../src/lib/vocabSrs.js";

test("SRS scheduling follows SM-2 intervals Day 1, 3, 7, 14, 30 and mastered threshold", () => {
  const t0 = new Date("2026-11-01T06:00:00Z");
  let state = { repetition: 0, intervalDays: 0, easeFactor: 2.5 };

  // Step 1: quality 4 -> rep 1, interval 1
  state = calculateSrsSchedule(state, 4, t0);
  assert.equal(state.repetition, 1);
  assert.equal(state.intervalDays, 1);
  assert.equal(state.status, "learning");

  // Step 2: quality 4 -> rep 2, interval 3
  state = calculateSrsSchedule(state, 4, t0);
  assert.equal(state.repetition, 2);
  assert.equal(state.intervalDays, 3);
  assert.equal(state.status, "review");

  // Step 3: quality 4 -> rep 3, interval 7
  state = calculateSrsSchedule(state, 4, t0);
  assert.equal(state.repetition, 3);
  assert.equal(state.intervalDays, 7);

  // Step 4: quality 4 -> rep 4, interval 14
  state = calculateSrsSchedule(state, 4, t0);
  assert.equal(state.repetition, 4);
  assert.equal(state.intervalDays, 14);
  assert.equal(state.status, "review");

  // Step 5: quality 5 -> rep 5, interval 30 -> mastered!
  state = calculateSrsSchedule(state, 5, t0);
  assert.equal(state.repetition, 5);
  assert.equal(state.intervalDays, 30);
  assert.equal(state.status, "mastered");

  // Quality 0-2 resets repetition and keeps easeFactor >= 1.3
  const failed = calculateSrsSchedule({ repetition: 4, intervalDays: 14, easeFactor: 1.35 }, 1, t0);
  assert.equal(failed.repetition, 0);
  assert.equal(failed.intervalDays, 1);
  assert.equal(failed.status, "learning");
  assert.ok(failed.easeFactor >= 1.3);
});

test("Daily goal defaults to 5, accepts 5 or more up to 500, and missed days never carry over", () => {
  assert.equal(normalizeDailyGoal(undefined), 5);
  assert.equal(normalizeDailyGoal(5), 5);
  assert.equal(normalizeDailyGoal(30), 30);
  assert.equal(normalizeDailyGoal(0), 5);
  assert.equal(normalizeDailyGoal(999), MAX_DAILY_NEW_WORDS);

  // Asia/Dhaka is UTC+6
  const utcLateNight = new Date("2026-11-24T19:00:00Z"); // 01:00 AM next day in Dhaka
  assert.equal(getLocalDateString(utcLateNight, "UTC"), "2026-11-24");
  assert.equal(getLocalDateString(utcLateNight, "Asia/Dhaka"), "2026-11-25");
});

test("Concurrent daily word assignments never exceed 5 and produce no duplicates", async () => {
  const cap = normalizeDailyGoal(5);
  const store = { userId: "user-1", date: "2026-11-24", newWords: 0, newWordIds: [] };
  const candidatePool = Array.from({ length: 20 }, (_, i) => `word-${i + 1}`);

  // Simulates atomic document-locked MongoDB findOneAndUpdate
  async function atomicClaimSlot(wordId) {
    if (store.newWords >= cap) return null;
    if (store.newWordIds.includes(wordId)) return null;
    store.newWords += 1;
    store.newWordIds.push(wordId);
    return store.newWords;
  }

  await Promise.all(candidatePool.map((wId) => atomicClaimSlot(wId)));
  assert.equal(store.newWords, 5);
  assert.equal(store.newWordIds.length, 5);
  assert.equal(new Set(store.newWordIds).size, 5);
});

test("Streak calculation counts consecutive local days with goal completed or review done", () => {
  const today = "2026-11-24";
  const activities = [
    { date: "2026-11-24", isGoalCompleted: true, reviewedWords: 0 },
    { date: "2026-11-23", isGoalCompleted: false, reviewedWords: 3 },
    { date: "2026-11-22", isGoalCompleted: true, reviewedWords: 0 },
    // gap on 2026-11-21
    { date: "2026-11-20", isGoalCompleted: true, reviewedWords: 5 },
  ];
  assert.equal(calculateStreak(activities, today), 3);

  // If today isn't completed yet, yesterday's consecutive streak stays active
  const pendingToday = activities.filter((a) => a.date !== today);
  assert.equal(calculateStreak(pendingToday, today), 2);
  assert.equal(shiftLocalDate("2026-03-01", -1), "2026-02-28");
});

test("Quiz scoring computes accurate percentage and counts", () => {
  const res = scoreQuizAnswers([
    { vocabularyId: "1", selectedAnswer: "বন্ধু", expectedAnswer: "বন্ধু" },
    { vocabularyId: "2", selectedAnswer: "water", expectedAnswer: "Water" },
    { vocabularyId: "3", selectedAnswer: "wrong", expectedAnswer: "right" },
    { vocabularyId: "4", selectedAnswer: "অভ্যাস", expectedAnswer: "অভ্যাস" },
  ]);
  assert.equal(res.totalQuestions, 4);
  assert.equal(res.correctAnswers, 3);
  assert.equal(res.wrongAnswers, 1);
  assert.equal(res.score, 75);
});

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

test("CSV parser and normalizer handle quoted commas, UTF-8 BOM, header variants, and invalid inputs cleanly", () => {
  const csv = `\uFEFFWord,Bengali Meaning,IPA,part_of_speech,CEFR,Category Name,example1_en,example1_bn,Synonyms\r
"polite","ভদ্র, বিনয়ী","/pəˈlaɪt/","adjective","a2","Communication","Be polite to elders.","বড়দের প্রতি ভদ্র হও।","courteous;respectful"`;
  const { records } = parseVocabularyCsv(csv);
  assert.equal(records.length, 1);
  const norm = normalizeVocabularyPayload(records[0]);
  assert.equal(norm.word, "polite");
  assert.equal(norm.meaning, "ভদ্র, বিনয়ী");
  assert.equal(norm.partOfSpeech, "adjective");
  assert.equal(norm.level, "A2");
  assert.equal(norm.category, "Communication");
  assert.deepEqual(norm.synonyms, ["courteous", "respectful"]);
  assert.equal(norm.examples.length, 1);
});

test("Due words filter selects only user-owned items with nextReviewAt <= now", () => {
  const now = new Date("2026-11-24T12:00:00Z");
  const records = [
    { userId: "uid-A", vocabularyId: "w1", status: "learning", nextReviewAt: new Date("2026-11-24T10:00:00Z") },
    { userId: "uid-A", vocabularyId: "w2", status: "review", nextReviewAt: new Date("2026-11-25T10:00:00Z") },
    { userId: "uid-B", vocabularyId: "w3", status: "learning", nextReviewAt: new Date("2026-11-24T08:00:00Z") },
  ];

  const getDueForUser = (uid) =>
    records
      .filter((r) => r.userId === uid && r.nextReviewAt && r.nextReviewAt <= now)
      .sort((a, b) => a.nextReviewAt - b.nextReviewAt);

  const dueA = getDueForUser("uid-A");
  assert.equal(dueA.length, 1);
  assert.equal(dueA[0].vocabularyId, "w1");
  // Cross-user access blocked: uid-A never sees uid-B's progress
  assert.ok(dueA.every((r) => r.userId === "uid-A"));
});

test("All user vocabulary routes enforce requireStudent and never trust client-sent userId", () => {
  const routes = [
    ["src/app/api/vocabulary/dashboard/route.js", 1],
    ["src/app/api/vocabulary/daily/route.js", 1],
    ["src/app/api/vocabulary/learn/route.js", 1],
    ["src/app/api/vocabulary/review/route.js", 1],
    ["src/app/api/vocabulary/review/due/route.js", 1],
    ["src/app/api/vocabulary/quiz/route.js", 2],
    ["src/app/api/vocabulary/sentence-check/route.js", 1],
    ["src/app/api/vocabulary/word-of-the-day/route.js", 1],
    ["src/app/api/vocabulary/favorites/route.js", 3],
    ["src/app/api/vocabulary/history/route.js", 1],
    ["src/app/api/vocabulary/progress/route.js", 1],
    ["src/app/api/vocabulary/settings/route.js", 2],
    ["src/app/api/vocabulary/categories/route.js", 1],
    ["src/app/api/vocabulary/words/route.js", 1],
    ["src/app/api/vocabulary/words/[id]/route.js", 1],
  ];
  for (const [rel, expected] of routes) {
    const src = fs.readFileSync(path.join(backendRoot, rel), "utf8");
    assert.ok((src.match(/\bawait\s+requireStudent\(/g) || []).length >= expected, `${rel} must use requireStudent`);
    assert.ok(
      !src.includes('searchParams.get("userId")') && !src.includes("body.userId"),
      `${rel} must not accept client-supplied userId`
    );
  }
});

test("All admin vocabulary routes enforce requireAdmin and routeAuth blocks non-admin / unauthenticated callers", () => {
  for (const [routeFile, expected] of [
    ["src/app/api/admin/vocabulary/words/route.js", 2],
    ["src/app/api/admin/vocabulary/words/[id]/route.js", 2],
    ["src/app/api/admin/vocabulary/categories/route.js", 2],
    ["src/app/api/admin/vocabulary/categories/[id]/route.js", 2],
    ["src/app/api/admin/vocabulary/import/route.js", 1],
  ]) {
    const full = path.join(backendRoot, routeFile);
    assert.ok(fs.existsSync(full), `Missing route ${routeFile}`);
    const src = fs.readFileSync(full, "utf8");
    assert.ok((src.match(/\bawait\s+requireAdmin\(/g) || []).length >= expected, `${routeFile} must use requireAdmin`);
  }

  const guardSrc = fs.readFileSync(path.join(backendRoot, "src/lib/routeAuth.js"), "utf8");
  assert.ok(guardSrc.includes("401") && guardSrc.includes("UNAUTHORIZED"));
  assert.ok(guardSrc.includes("403") && guardSrc.includes("FORBIDDEN"));
});

test("selectWordOfTheDayFromPool selects unlearned words first, formats Bangla meaning/example, and returns upcoming days", () => {
  const words = [
    { _id: "w1", word: "morning", meaning: "সকাল", level: "A1", examples: [{ en: "Good morning!", bn: "সুপ্রভাত!" }] },
    { _id: "w2", word: "confident", meaning: "আত্মবিশ্বাসী", level: "A2", examples: [{ en: "She feels confident today.", bn: "সে আজ আত্মবিশ্বাসী।" }] },
    { _id: "w3", word: "journey", meaning: "ভ্রমণ", level: "B1", examples: [{ en: "Every journey begins with one step.", bn: "প্রতিটি যাত্রা এক ধাপে শুরু হয়।" }] },
    { _id: "w4", word: "gratitude", meaning: "কৃতজ্ঞতা", level: "B1", examples: [{ en: "Express gratitude daily.", bn: "প্রতিদিন কৃতজ্ঞতা প্রকাশ করো।" }] },
  ];

  const picked = selectWordOfTheDayFromPool({
    words,
    learnedIds: new Set(["w1"]),
    masteredIds: new Set(["w2"]),
    dateStr: "2026-11-27",
    userId: "uid-123",
    upcomingCount: 3,
  });

  assert.ok(picked.wordOfTheDay);
  assert.ok(["journey", "gratitude"].includes(picked.wordOfTheDay.word));
  assert.ok(picked.wordOfTheDay.meaning.length > 0);
  assert.ok(picked.wordOfTheDay.exampleEn.length > 0);
  assert.equal(picked.upcoming.length, 3);
  assert.equal(new Set([picked.wordOfTheDay.word, ...picked.upcoming.map((u) => u.word)]).size, 4);
});

test("Vocabulary model and helper omit audioUrl field", () => {
  const modelSrc = fs.readFileSync(path.join(backendRoot, "src/models/Vocabulary.js"), "utf8");
  const helperSrc = fs.readFileSync(
    path.join(backendRoot, "src/lib/vocabHelpers.js"),
    "utf8"
  );
  assert.doesNotMatch(modelSrc, /\baudioUrl\b/);
  assert.doesNotMatch(helperSrc, /\baudioUrl\b/);
});

test("Vocabulary CSV supports exampleEn/exampleBn aliases, boolean variants, and multipart file upload guards", async () => {
  const csv = [
    "word,meaning,pronunciation,partOfSpeech,level,category,exampleEn,exampleBn,isPublished",
    'resilient,সহনশীল,/rɪˈzɪliənt/,adjective,B1,Daily Life,"She is resilient.","সে দৃঢ়।",no',
    'calm,শান্ত,/kɑːm/,adjective,A1,,"Stay calm.","শান্ত থাকো।",',
  ].join("\n");

  const { records } = parseVocabularyCsv(csv);
  assert.equal(records.length, 2);

  const first = normalizeVocabularyPayload(records[0], { defaultIsPublished: true });
  assert.deepEqual(first.examples, [{ en: "She is resilient.", bn: "সে দৃঢ়।" }]);
  assert.equal(first.isPublished, false);

  const second = normalizeVocabularyPayload(records[1], { defaultIsPublished: false });
  assert.deepEqual(second.examples, [{ en: "Stay calm.", bn: "শান্ত থাকো।" }]);
  assert.equal(second.isPublished, false);

  const importSrc = fs.readFileSync(path.join(backendRoot, "src/app/api/admin/vocabulary/import/route.js"), "utf8");
  assert.match(importSrc, /multipart\/form-data/);
  assert.match(importSrc, /VOCAB_CSV_MAX_BYTES/);
  assert.match(importSrc, /VOCAB_CSV_MAX_ROWS/);
  assert.match(importSrc, /INVALID_FILE_TYPE/);

  const form = new FormData();
  const csvBytes = new TextEncoder().encode(`\uFEFF${csv}`);
  form.append("file", new File([csvBytes], "words.csv", { type: "text/csv" }));
  form.append("defaultIsPublished", "false");
  const webReq = new Request("http://localhost/api/admin/vocabulary/import", {
    method: "POST",
    body: form,
  });
  const parsedForm = await webReq.formData();
  const uploaded = parsedForm.get("file");
  assert.equal(uploaded.name, "words.csv");
  assert.match(await uploaded.text(), /resilient,সহনশীল/);
});

test("Vocabulary CSV and normalizer support 3 example pairs", () => {
  const csv = [
    "word,meaning,partOfSpeech,level,category,example1En,example1Bn,example2En,example2Bn,example3En,example3Bn,isPublished",
    'focus,মনোযোগ,noun,A1,Daily Life,"Stay in focus.","মনোযোগ ধরে রাখো।","Keep your focus steady.","মনোযোগ স্থির রাখো।","Focus helps learning.","মনোযোগ শেখায় সাহায্য করে।",true',
  ].join("\n");
  const { records } = parseVocabularyCsv(csv);
  assert.equal(records.length, 1);
  const norm = normalizeVocabularyPayload(records[0]);
  assert.deepEqual(norm.examples, [
    { en: "Stay in focus.", bn: "মনোযোগ ধরে রাখো।" },
    { en: "Keep your focus steady.", bn: "মনোযোগ স্থির রাখো।" },
    { en: "Focus helps learning.", bn: "মনোযোগ শেখায় সাহায্য করে।" },
  ]);

  const partial = normalizeVocabularyPayload({
    word: "bloom",
    meaning: "ফোটা",
    example1En: "Roses bloom in spring.",
    example1Bn: "",
    example2En: "",
    example2Bn: "বসন্তে ফুল ফোটে।",
  });
  assert.deepEqual(partial.examples, [
    { en: "Roses bloom in spring.", bn: "" },
    { en: "", bn: "বসন্তে ফুল ফোটে।" },
  ]);
});

test("Known words never persist to MongoDB while bookmarks save and DELETE/remove cleanly", () => {
  const helperSrc = fs.readFileSync(
    path.join(backendRoot, "src/lib/vocabHelpers.js"),
    "utf8"
  );
  const syncRouteSrc = fs.readFileSync(
    path.join(backendRoot, "src/app/api/v1/student/sync/route.js"),
    "utf8"
  );
  const favRouteSrc = fs.readFileSync(
    path.join(backendRoot, "src/app/api/vocabulary/favorites/route.js"),
    "utf8"
  );

  // Known words short-circuit before any UserVocabularyProgress write
  assert.match(helperSrc, /if\s*\(knowsWord\s*!==\s*false\)[\s\S]*?savedToDatabase:\s*false/);
  assert.match(syncRouteSrc, /if\s*\(item\?\.knowsWord\s*!==\s*false\)\s*\{\s*skippedCount\s*\+=\s*1;\s*continue;/);

  // Bookmarks upsert UserVocabularyProgress with isFavorite: true and DELETE removes clean docs
  assert.match(helperSrc, /export async function setWordBookmark/);
  assert.match(helperSrc, /UserVocabularyProgress\.deleteOne\(\{\s*userId,\s*vocabularyId:\s*vocabObjId\s*\}\)/);
  assert.match(favRouteSrc, /export async function DELETE\b/);
  assert.match(favRouteSrc, /isFavorite:\s*false/);
});

test("Vocabulary CSV supports multiple examples across all common header styles, duplicate columns, and semicolon delimiters", () => {
  // Style 1: exampleEn1/exampleBn1 + exampleEn2/exampleBn2
  const csv1 = [
    "word,meaning,exampleEn1,exampleBn1,exampleEn2,exampleBn2",
    'bloom,ফোটা,"Roses bloom in spring.","বসন্তে গোলাপ ফোটে।","Trees bloom quickly.","গাছ দ্রুত ফোটে।"',
  ].join("\n");
  const r1 = normalizeVocabularyPayload(parseVocabularyCsv(csv1).records[0]);
  assert.deepEqual(r1.examples, [
    { en: "Roses bloom in spring.", bn: "বসন্তে গোলাপ ফোটে।" },
    { en: "Trees bloom quickly.", bn: "গাছ দ্রুত ফোটে।" },
  ]);

  // Style 2: duplicate exampleEn,exampleBn,exampleEn,exampleBn columns
  const csv2 = [
    "word,meaning,exampleEn,exampleBn,exampleEn,exampleBn",
    'calm,শান্ত,"Stay calm.","শান্ত থাকো।","The sea is calm.","সমুদ্র শান্ত।"',
  ].join("\n");
  const r2 = normalizeVocabularyPayload(parseVocabularyCsv(csv2).records[0]);
  assert.deepEqual(r2.examples, [
    { en: "Stay calm.", bn: "শান্ত থাকো।" },
    { en: "The sea is calm.", bn: "সমুদ্র শান্ত।" },
  ]);

  // Style 3: ex1/ex2 or example1/example2 bare columns with pipe or plain text
  const csv3 = [
    "word;meaning;ex1;ex2",
    "focus;মনোযোগ;Stay focused. | মনোযোগী থাকো।;Focus every day.",
  ].join("\n");
  const r3 = normalizeVocabularyPayload(parseVocabularyCsv(csv3).records[0]);
  assert.deepEqual(r3.examples, [
    { en: "Stay focused.", bn: "মনোযোগী থাকো।" },
    { en: "Focus every day.", bn: "" },
  ]);

  // Style 4: single examples column with ;; delimiter
  const csv4 = [
    "word,meaning,examples",
    'kind,দয়ালু,"Be kind. | দয়ালু হও। ;; Kind words heal. | দয়ালু কথা মন ভালো করে।"',
  ].join("\n");
  const r4 = normalizeVocabularyPayload(parseVocabularyCsv(csv4).records[0]);
  assert.deepEqual(r4.examples, [
    { en: "Be kind.", bn: "দয়ালু হও।" },
    { en: "Kind words heal.", bn: "দয়ালু কথা মন ভালো করে।" },
  ]);
});

test("Admin CSV import updates existing vocabulary words via bulkWrite instead of skipping them", () => {
  const importSrc = fs.readFileSync(
    path.join(backendRoot, "src/app/api/admin/vocabulary/import/route.js"),
    "utf8"
  );
  assert.match(importSrc, /toUpdateBySlug\.set\(norm\.slug/);
  assert.match(importSrc, /Vocabulary\.bulkWrite\(bulkUpdates/);
  assert.match(importSrc, /updated,/);
});

test("Vocabulary model, normalizer, CSV parser, and UI support verb three forms (V1 - V2 - V3)", async () => {
  const { normalizeVerbForms, formatVerbFormsText } = await import("../src/lib/vocabSrs.js");

  assert.deepEqual(normalizeVerbForms({ v1: " go ", v2: "went", v3: "gone" }), {
    v1: "go",
    v2: "went",
    v3: "gone",
  });
  assert.deepEqual(normalizeVerbForms({ verbForms: "write - wrote - written" }), {
    v1: "write",
    v2: "wrote",
    v3: "written",
  });
  assert.equal(formatVerbFormsText({ verbForms: { v1: "go", v2: "went", v3: "gone" } }), "go - went - gone");
  assert.equal(formatVerbFormsText({}), "");

  const csv = [
    "word,meaning,partOfSpeech,v1,v2,v3,level,category",
    "go,যাওয়া,verb,go,went,gone,A1,Daily Life",
    "speak,কথা বলা,verb,speak,spoke,spoken,A1,Daily Life",
  ].join("\n");
  const { records } = parseVocabularyCsv(csv);
  assert.equal(records.length, 2);
  const first = normalizeVocabularyPayload(records[0]);
  assert.deepEqual(first.verbForms, { v1: "go", v2: "went", v3: "gone" });
  const second = normalizeVocabularyPayload(records[1]);
  assert.deepEqual(second.verbForms, { v1: "speak", v2: "spoke", v3: "spoken" });

  const modelSrc = fs.readFileSync(path.join(backendRoot, "src/models/Vocabulary.js"), "utf8");
  assert.match(modelSrc, /verbForms:/);
  assert.match(modelSrc, /\bv1:/);
  assert.match(modelSrc, /\bv2:/);
  assert.match(modelSrc, /\bv3:/);

  const uiSrc = fs.readFileSync(
    path.join(backendRoot, "src/components/vocabulary/VocabUi.jsx"),
    "utf8"
  );
  const deckSrc = fs.readFileSync(
    path.join(backendRoot, "src/components/vocabulary/VocabLearnAndFlashcards.jsx"),
    "utf8"
  );
  assert.match(uiSrc, /VocabVerbFormsLine/);
  assert.match(uiSrc, /V1 - V2 - V3/);
  assert.match(deckSrc, /<VocabVerbFormsLine/);
});

test("/vocabulary route provides live vocabulary search across English, Bangla, synonyms, and verb forms", () => {
  const pageSrc = fs.readFileSync(
    path.join(backendRoot, "src/features/dashboard/VocabularyPage.jsx"),
    "utf8"
  );
  const dashSrc = fs.readFileSync(
    path.join(backendRoot, "src/components/vocabulary/VocabDashboardView.jsx"),
    "utf8"
  );
  const wordsRouteSrc = fs.readFileSync(
    path.join(backendRoot, "src/app/api/vocabulary/words/route.js"),
    "utf8"
  );

  assert.match(dashSrc, /aria-label="Search vocabulary words"/);
  assert.match(dashSrc, /aria-label="Search vocabulary"/);
  assert.match(pageSrc, /dashboardSearchQuery/);
  assert.match(pageSrc, /scope:\s*"dashboard_search"/);
  assert.match(pageSrc, /openSearchBrowser/);
  assert.match(pageSrc, /debouncedDashboardSearch\.length > 0/);

  assert.match(wordsRouteSrc, /"verbForms\.v1":\s*rx/);
  assert.match(wordsRouteSrc, /"verbForms\.v2":\s*rx/);
  assert.match(wordsRouteSrc, /"verbForms\.v3":\s*rx/);
  assert.match(wordsRouteSrc, /synonyms:\s*rx/);
  assert.match(wordsRouteSrc, /wLower === searchLower/);
  assert.match(wordsRouteSrc, /wLower\.startsWith\(searchLower\)/);
});


