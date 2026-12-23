import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  alignSentenceTranslations,
  buildEnglishWordCandidates,
  evaluateComprehensionAnswers,
  normalizeAccent,
  normalizeReadingGoalMinutes,
  normalizeSpeed,
  splitBengaliText,
  splitTextIntoSentences,
} from "../src/lib/readingUtils.js";
import {
  normalizeReadingCsvPayload,
  parseReadingCsv,
} from "../src/lib/readingCsvUtils.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

test("ReadingPassage model and reading helpers/routes omit removed audioUrl and summary keys", () => {
  const modelSrc = fs.readFileSync(path.join(__dirname, "../src/models/ReadingPassage.js"), "utf8");
  const helperSrc = fs.readFileSync(path.join(__dirname, "../src/lib/readingHelpers.js"), "utf8");
  const passagesSrc = fs.readFileSync(path.join(__dirname, "../src/app/api/v1/admin/reading/passages/route.js"), "utf8");
  assert.ok(!/\baudioUrl\b/.test(modelSrc), "ReadingPassage schema must not define audioUrl");
  assert.ok(!/\bsummary\b/.test(modelSrc), "ReadingPassage schema must not define summary");
  assert.ok(!/\baudioUrl\b|\bhasAudioUrl\b/.test(helperSrc + passagesSrc), "reading code must not read/write audioUrl");
  assert.ok(!/body\.summary|norm\.summary/.test(helperSrc + passagesSrc), "reading code must not read/write summary");
});

test("splitTextIntoSentences creates stable IDs and preserves abbreviations", () => {
  const text = "Mr. Karim wakes up early. He drinks tea at 7.30 a.m.! Does he read books?";
  const first = splitTextIntoSentences(text);
  assert.equal(first.length, 3);
  assert.equal(first[0].en, "Mr. Karim wakes up early.");
  assert.equal(first[1].en, "He drinks tea at 7.30 a.m.!");
  assert.equal(first[2].en, "Does he read books?");

  // Preserves existing stable IDs and Bengali translations on re-save
  const withBn = first.map((s, i) => ({ ...s, bn: `bn_${i}` }));
  const second = splitTextIntoSentences(
    "Mr. Karim wakes up early. A brand new sentence. Does he read books?",
    withBn
  );
  assert.equal(second[0].sentenceId, first[0].sentenceId);
  assert.equal(second[0].bn, "bn_0");
  assert.equal(second[2].sentenceId, first[2].sentenceId);
});

test("evaluateComprehensionAnswers grades MCQ, True/False, and Short Answer accurately", () => {
  const questions = [
    {
      questionId: "q1",
      type: "mcq",
      prompt: "Where does she work?",
      options: ["Hospital", "School", "Bank"],
      correctAnswer: "School",
      explanationBn: "তিনি একটি স্কুলে কাজ করেন।",
    },
    {
      questionId: "q2",
      type: "true_false",
      prompt: "She walks to work.",
      options: ["True", "False"],
      correctAnswer: "True",
      explanationBn: "তিনি হেঁটে স্কুলে যান।",
    },
    {
      questionId: "q3",
      type: "short_answer",
      prompt: "What time does class start?",
      options: [],
      correctAnswer: "9 am|9:00 am",
      explanationBn: "ক্লাস সকাল ৯টায় শুরু হয়।",
    },
  ];

  const evalRes = evaluateComprehensionAnswers(questions, [
    { questionId: "q1", answer: "school" },
    { questionId: "q2", answer: "False" },
    { questionId: "q3", answer: "9:00 AM!" },
  ]);

  assert.equal(evalRes.totalCount, 3);
  assert.equal(evalRes.correctCount, 2);
  assert.equal(evalRes.scorePercent, 67);
  assert.equal(evalRes.answers[0].isCorrect, true);
  assert.equal(evalRes.answers[1].isCorrect, false);
  assert.equal(evalRes.answers[2].isCorrect, true);
});

test("Reading normalization helpers enforce valid speeds, accents, and goals", () => {
  assert.equal(normalizeSpeed(0.8), 0.75);
  assert.equal(normalizeSpeed(1.4), 1.5);
  assert.equal(normalizeAccent("en-BD"), "en-BD");
  assert.equal(normalizeAccent("bangladeshi"), "en-BD");
  assert.equal(normalizeAccent("en-GB"), "en-GB");
  assert.equal(normalizeAccent("british"), "en-GB");
  assert.equal(normalizeAccent("fr-FR"), "en-US");
  assert.equal(normalizeReadingGoalMinutes(2), 5);
  assert.equal(normalizeReadingGoalMinutes(200), 120);
});

test("parseReadingCsv & normalizeReadingCsvPayload handle quoted passages, vocab, questions, and ignore audioUrl", () => {
  const csv = [
    "\uFEFFTitle,CEFR,Topic,English,Bangla,AudioUrl,Vocabulary,Quiz,Published",
    '"Morning Walk","a2","Daily Life","Rina wakes up early. She walks in the park.","রিনা সকালে ঘুম থেকে ওঠে। সে পার্কে হাঁটে।","https://ignored.example.com/a.mp3","park:পার্ক|noun|She walks in the park.","mcq|When does Rina walk?|Morning;Noon;Night|Morning|সকালে","true"',
    '"Invalid Level","","General","Hello world.","","","","","false"',
  ].join("\n");

  const { records } = parseReadingCsv(csv);
  assert.equal(records.length, 2);

  const first = normalizeReadingCsvPayload(records[0]);
  assert.equal(first.title, "Morning Walk");
  assert.equal(first.level, "A2");
  assert.equal(first.category, "Daily Life");
  assert.equal(first.sentences.length, 2);
  assert.equal(first.vocabulary.length, 1);
  assert.equal(first.vocabulary[0].word, "park");
  assert.equal(first.vocabulary[0].meaningBn, "পার্ক");
  assert.equal(first.questions.length, 1);
  assert.equal(first.questions[0].correctAnswer, "Morning");
  assert.equal(first.isPublished, true);
  assert.equal("audioUrl" in first, false);
  assert.equal("summary" in first, false);

  const second = normalizeReadingCsvPayload(records[1]);
  assert.equal(second.title, "Invalid Level");
  assert.equal(second.level, "A1");
  assert.equal(second.isPublished, false);
});

test("All student & admin reading routes enforce requireStudent / requireAdmin and never trust client userId", () => {
  const expectedStudentRoutes = [
    ["../src/app/api/v1/reading/dashboard/route.js", 1],
    ["../src/app/api/v1/reading/passages/route.js", 1],
    ["../src/app/api/v1/reading/passages/[id]/route.js", 1],
    ["../src/app/api/v1/reading/passages/[id]/progress/route.js", 1],
    ["../src/app/api/v1/reading/passages/[id]/attempt/route.js", 1],
    ["../src/app/api/v1/reading/vocabulary/save/route.js", 1],
    ["../src/app/api/v1/reading/settings/route.js", 2],
  ];
  for (const [routeFile, expected] of expectedStudentRoutes) {
    const full = path.join(__dirname, routeFile);
    assert.ok(fs.existsSync(full), `Missing student reading route ${routeFile}`);
    const src = fs.readFileSync(full, "utf8");
    assert.ok((src.match(/\bawait\s+requireStudent\(/g) || []).length >= expected, `${routeFile} must use requireStudent`);
    assert.ok(!/body\.userId|searchParams\.get\(["']userId/.test(src), `${routeFile} must not trust client userId`);
  }

  const lookupFull = path.join(__dirname, "../src/app/api/v1/reading/word-lookup/route.js");
  assert.ok(fs.existsSync(lookupFull), "Missing word-lookup route");
  const lookupSrc = fs.readFileSync(lookupFull, "utf8");
  assert.ok(lookupSrc.includes("requireRateLimit("), "word-lookup must enforce rate limiting");
  assert.ok(lookupSrc.includes("resolveOptionalStudent("), "word-lookup must use resolveOptionalStudent for optional auth");
  assert.ok(!/body\.userId|searchParams\.get\(["']userId/.test(lookupSrc), "word-lookup must not trust client userId");

  for (const [routeFile, expected] of [
    ["../src/app/api/v1/admin/reading/passages/route.js", 2],
    ["../src/app/api/v1/admin/reading/passages/import/route.js", 1],
    ["../src/app/api/v1/admin/reading/passages/[id]/route.js", 3],
    ["../src/app/api/v1/admin/reading/categories/route.js", 2],
    ["../src/app/api/v1/admin/reading/categories/[id]/route.js", 2],
  ]) {
    const full = path.join(__dirname, routeFile);
    assert.ok(fs.existsSync(full), `Missing admin reading route ${routeFile}`);
    const src = fs.readFileSync(full, "utf8");
    assert.ok((src.match(/\bawait\s+requireAdmin\(/g) || []).length >= expected, `${routeFile} must use requireAdmin`);
  }
});

test("buildEnglishWordCandidates resolves inflected, possessive, and irregular English words to base vocabulary forms", () => {
  assert.ok(buildEnglishWordCandidates("brushes").includes("brush"));
  assert.ok(buildEnglishWordCandidates("walked").includes("walk"));
  assert.ok(buildEnglishWordCandidates("stopped").includes("stop"));
  assert.ok(buildEnglishWordCandidates("writing").includes("write"));
  assert.ok(buildEnglishWordCandidates("studies").includes("study"));
  assert.ok(buildEnglishWordCandidates("friend's").includes("friend"));
  assert.ok(buildEnglishWordCandidates("went").includes("go"));
  assert.ok(buildEnglishWordCandidates("children").includes("child"));
  assert.equal(buildEnglishWordCandidates("walks")[0], "walks");
});

test("splitBengaliText and alignSentenceTranslations map passage Bengali onto each sentence", () => {
  const english = "I was born in a small town called Mymensingh. It is famous for the Brahmaputra River and delicious sweets.";
  const bangla = "আমার জন্ম ময়মনসিংহ নামের একটি ছোট শহরে। এটি ব্রহ্মপুত্র নদ এবং সুস্বাদু মিষ্টির জন্য বিখ্যাত।";

  const bnParts = splitBengaliText(bangla);
  assert.equal(bnParts.length, 2);

  const aligned = alignSentenceTranslations(splitTextIntoSentences(english), bangla);
  assert.equal(aligned.length, 2);
  assert.equal(aligned[0].bn, "আমার জন্ম ময়মনসিংহ নামের একটি ছোট শহরে।");
  assert.equal(aligned[1].bn, "এটি ব্রহ্মপুত্র নদ এবং সুস্বাদু মিষ্টির জন্য বিখ্যাত।");

  assert.ok(
    fs.existsSync(path.join(__dirname, "../src/app/api/v1/reading/passages/[id]/sentences/translate/route.js"))
  );
});


