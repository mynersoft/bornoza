import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  PATTERN_CSV_MAX_BYTES,
  PATTERN_CSV_MAX_ROWS,
  normalizePatternCsvPayload,
  normalizePatternTitleKey,
  parsePatternCsv,
} from "../src/lib/patternCsvUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("parsePatternCsv & normalizePatternCsvPayload handle aliases, UTF-8 BOM, quotes, and numbered examples", () => {
  const csv = [
    "\uFEFFPattern,BanglaMeaning,Topic,Grammar,Premium,SortOrder,example1En,example1Bn,example_2_en,ex2bn",
    '"I would like to + Verb","আমি ... করতে চাই","Daily Life","Polite way to express a wish, e.g. ""I would like to go"".","false","1","I would like to drink tea.","আমি চা পান করতে চাই।","I would like to meet you.","আমি আপনার সাথে দেখা করতে চাই।"',
    '"Used to + Verb","অতীতে করতাম","","Past repeated habit.","true","2","He used to live here.","সে আগে এখানে থাকত।","",""',
  ].join("\n");

  const { records } = parsePatternCsv(csv);
  assert.equal(records.length, 2);

  const first = normalizePatternCsvPayload(records[0], {
    defaultCategoryName: "Spoken Basics",
    defaultIsPremium: true,
  });
  assert.equal(first.title, "I would like to + Verb");
  assert.equal(first.meaning, "আমি ... করতে চাই");
  assert.equal(first.categoryName, "Daily Life");
  assert.match(first.explanation, /Polite way to express a wish/);
  assert.equal(first.isPremium, false);
  assert.equal(first.order, 1);
  assert.equal(first.examples.length, 2);
  assert.deepEqual(first.examples[0], {
    en: "I would like to drink tea.",
    bn: "আমি চা পান করতে চাই।",
  });
  assert.deepEqual(first.examples[1], {
    en: "I would like to meet you.",
    bn: "আমি আপনার সাথে দেখা করতে চাই।",
  });

  // Fallback to defaultCategoryName when row omits topic/category
  const second = normalizePatternCsvPayload(records[1], {
    defaultCategoryName: "Spoken Basics",
    defaultIsPremium: false,
  });
  assert.equal(second.categoryName, "Spoken Basics");
  assert.equal(second.isPremium, true);
  assert.equal(second.examples.length, 1);
});

test("normalizePatternCsvPayload supports pipe-separated and JSON array examples", () => {
  const csv = [
    "title,meaning,examples",
    '"How about + Verb-ing?","... করলে কেমন হয়?","How about going home?|বাড়ি গেলে কেমন হয়? ;; How about taking a break?|একটু বিরতি নিলে কেমন হয়?"',
    '"Let me + Verb","আমাকে ... করতে দাও","[{""en"":""Let me help you."",""bn"":""আমাকে তোমাকে সাহায্য করতে দাও।""}]"',
  ].join("\n");

  const { records } = parsePatternCsv(csv);
  assert.equal(records.length, 2);

  const first = normalizePatternCsvPayload(records[0]);
  assert.equal(first.examples.length, 2);
  assert.equal(first.examples[0].en, "How about going home?");
  assert.equal(first.examples[1].bn, "একটু বিরতি নিলে কেমন হয়?");

  const second = normalizePatternCsvPayload(records[1]);
  assert.equal(second.examples.length, 1);
  assert.equal(second.examples[0].en, "Let me help you.");
});

test("parsePatternCsv & normalizePatternCsvPayload support unnumbered exampleEn and exampleBn headers", () => {
  const csv = [
    "title,meaning,categoryName,explanation,isPremium,order,exampleEn,exampleBn",
    '"Would you mind + V-ing?","আপনি কি ... কিছু মনে করবেন?","Polite Requests","ভদ্রভাবে অনুরোধ করতে ব্যবহৃত হয়।",false,1,"Would you mind opening the window?","জানালাটা একটু খুলে দিলে কি কিছু মনে করবেন?"',
  ].join("\n");

  const { records } = parsePatternCsv(csv);
  assert.equal(records.length, 1);
  const norm = normalizePatternCsvPayload(records[0]);
  assert.deepEqual(norm.examples, [
    {
      en: "Would you mind opening the window?",
      bn: "জানালাটা একটু খুলে দিলে কি কিছু মনে করবেন?",
    },
  ]);
});

test("normalizePatternTitleKey normalizes spacing and case for deduplication", () => {
  assert.equal(
    normalizePatternTitleKey("  I   would   LIKE  to + Verb "),
    "i would like to + verb"
  );
  assert.ok(PATTERN_CSV_MAX_BYTES >= 2_000_000);
  assert.ok(PATTERN_CSV_MAX_ROWS >= 100);
});

test("Pattern CSV import route enforces requireAdmin and size/row guards", () => {
  const importSrc = fs.readFileSync(
    path.join(__dirname, "../src/app/api/v1/patterns/import/route.js"),
    "utf8"
  );
  assert.match(importSrc, /\bawait\s+requireAdmin\(/);
  assert.match(importSrc, /PATTERN_CSV_MAX_BYTES/);
  assert.match(importSrc, /PATTERN_CSV_MAX_ROWS/);
  assert.match(importSrc, /INVALID_FILE_TYPE/);
});

test("Pattern model and routes omit audio keys and audio endpoints", () => {
  const modelSrc = fs.readFileSync(path.join(__dirname, "../src/models/Pattern.js"), "utf8");
  const routeSrc = [
    "../src/app/api/v1/patterns/route.js",
    "../src/app/api/v1/patterns/[id]/route.js",
    "../src/app/api/v1/patterns/import/route.js",
  ]
    .map((rel) => fs.readFileSync(path.join(__dirname, rel), "utf8"))
    .join("\n");
  const forbidden = /\b(titleAudio|meaningAudio|enAudio|bnAudio|audioTotal|audioReady|audioStale|titleAudioUrl|meaningAudioUrl)\b/;
  assert.doesNotMatch(modelSrc, forbidden);
  assert.doesNotMatch(routeSrc, forbidden);
  assert.equal(fs.existsSync(path.join(__dirname, "../src/app/api/v1/patterns/[id]/audio/route.js")), false);
});

