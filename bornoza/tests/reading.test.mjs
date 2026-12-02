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

test("ReadingPassage model and reading.service omit removed audioUrl and summary keys", () => {
  const modelSrc = fs.readFileSync(path.join(__dirname, "../src/models/ReadingPassage.js"), "utf8");
  const serviceSrc = fs.readFileSync(path.join(__dirname, "../src/modules/reading/reading.service.js"), "utf8");
  assert.ok(!/\baudioUrl\b/.test(modelSrc), "ReadingPassage schema must not define audioUrl");
  assert.ok(!/\bsummary\b/.test(modelSrc), "ReadingPassage schema must not define summary");
  assert.ok(!/\baudioUrl\b|\bhasAudioUrl\b/.test(serviceSrc), "reading.service must not read/write audioUrl");
  assert.ok(!/body\.summary|norm\.summary/.test(serviceSrc), "reading.service must not read/write summary");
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

test("All student & admin reading routes enforce withAuth / withAdmin and never trust client userId", () => {
  const studentRouteSrc = fs.readFileSync(path.join(__dirname, "../src/routes/reading.routes.js"), "utf8");
  const authMatches = studentRouteSrc.match(/withAuth\(/g) || [];
  assert.ok(authMatches.length >= 9, "reading.routes.js must protect all 9 student reading endpoints with withAuth");
  assert.ok(!/body\.userId|searchParams\.get\(["']userId/.test(studentRouteSrc), "reading.routes.js must not trust client userId");

  const expectedStudentPaths = [
    "/dashboard",
    "/passages",
    "/passages/:id",
    "/passages/:id/progress",
    "/passages/:id/attempt",
    "/word-lookup",
    "/vocabulary/save",
    "/settings",
  ];
  for (const endpoint of expectedStudentPaths) {
    assert.ok(studentRouteSrc.includes(`"${endpoint}"`), `reading.routes.js must define ${endpoint}`);
  }

  const adminRouteSrc = fs.readFileSync(path.join(__dirname, "../src/routes/adminV1.routes.js"), "utf8");
  assert.match(adminRouteSrc, /withAdmin\(/, "adminV1.routes.js must use withAdmin");
  for (const endpoint of [
    "/reading/passages",
    "/reading/passages/import",
    "/reading/passages/:id",
    "/reading/categories",
    "/reading/categories/:id",
  ]) {
    assert.ok(adminRouteSrc.includes(`"${endpoint}"`), `adminV1.routes.js must define ${endpoint}`);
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

  const routeSrc = fs.readFileSync(path.join(__dirname, "../src/routes/reading.routes.js"), "utf8");
  assert.ok(routeSrc.includes('"/passages/:id/sentences/translate"'));
});


