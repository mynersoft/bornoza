import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  sentenceContainsTargetWord,
  validateSentenceWithRules,
} from "../src/lib/sentenceRules.js";
import { evaluateSentenceWithTools } from "../src/lib/sentenceChecker.js";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const backendRoot = path.resolve(__dirname, "..");

test("Rule-based validator matches target word inflections and detects capitalization, punctuation, and repetition", () => {
  assert.equal(sentenceContainsTargetWord("She closed the window quietly.", "close"), true);
  assert.equal(sentenceContainsTargetWord("They went home early.", "go"), true);
  assert.equal(sentenceContainsTargetWord("I saw a movie.", "close"), false);

  const res = validateSentenceWithRules({
    targetWord: "close",
    targetMeaning: "বন্ধ করা",
    sentence: "please close the the door",
  });

  assert.equal(res.containsWord, true);
  assert.equal(res.isValidBasic, true);
  assert.ok(res.issues.some((i) => i.ruleId === "CAPITALIZE_START"));
  assert.ok(res.issues.some((i) => i.ruleId === "REPEATED_WORD"));
  assert.ok(res.issues.some((i) => i.ruleId === "MISSING_END_PUNCTUATION"));
  assert.equal(res.correctedSentence, "Please close the door.");
});

test("Custom grammar rules catch a/an, pronoun i, 3rd-person singular, modal base verb, plurals, and missing be", () => {
  const art = validateSentenceWithRules({
    targetWord: "apple",
    sentence: "i eat a apple every day.",
  });
  assert.ok(art.issues.some((i) => i.ruleId === "ARTICLE_A_AN"));
  assert.equal(art.correctedSentence, "I eat an apple every day.");

  const univ = validateSentenceWithRules({
    targetWord: "university",
    sentence: "She goes to an university.",
  });
  assert.ok(univ.issues.some((i) => i.ruleId === "ARTICLE_A_AN"));
  assert.equal(univ.correctedSentence, "She goes to a university.");

  const sv = validateSentenceWithRules({
    targetWord: "close",
    sentence: "he close the shop at nine",
  });
  assert.ok(sv.issues.some((i) => i.ruleId === "THIRD_PERSON_SINGULAR_VERB"));
  assert.ok(sv.issues.some((i) => i.ruleId === "CAPITALIZE_START"));
  assert.equal(sv.correctedSentence, "He closes the shop at nine.");

  const modal = validateSentenceWithRules({
    targetWord: "close",
    sentence: "Did you closed the window?",
  });
  // Question with auxiliary followed by past verb? Let's test "He did not closed the window."
  const auxNeg = validateSentenceWithRules({
    targetWord: "close",
    sentence: "He did not closed the window.",
  });
  assert.ok(auxNeg.issues.some((i) => i.ruleId === "MODAL_AUX_BASE_VERB"));
  assert.equal(auxNeg.correctedSentence, "He did not close the window.");

  const plural = validateSentenceWithRules({
    targetWord: "apple",
    sentence: "I bought two apple today.",
  });
  assert.ok(plural.issues.some((i) => i.ruleId === "PLURAL_AFTER_QUANTIFIER"));
  assert.equal(plural.correctedSentence, "I bought two apples today.");
});

test("evaluateSentenceWithTools combines rules, LanguageTool API, and Dictionary API without AI", async () => {
  const mockFetch = async (url) => {
    if (String(url).includes("languagetool.org")) {
      return {
        ok: true,
        status: 200,
        json: async () => ({
          matches: [
            {
              message: "Possible spelling mistake found.",
              shortMessage: "Spelling mistake",
              offset: 13,
              length: 6,
              replacements: [{ value: "window" }],
              rule: {
                id: "MORFOLOGIK_RULE_EN_US",
                category: { id: "TYPOS", name: "Possible Typo" },
              },
            },
          ],
        }),
      };
    }
    if (String(url).includes("dictionaryapi.dev/api/v2/entries/en/close")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            word: "close",
            phonetic: "/kloʊz/",
            meanings: [
              {
                partOfSpeech: "verb",
                definitions: [{ definition: "To shut or move so as to block an opening." }],
              },
            ],
          },
        ],
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const out = await evaluateSentenceWithTools({
    wordObj: { word: "close", meaning: "বন্ধ করা" },
    sentence: "Please close windwo now.",
    fetchImpl: mockFetch,
    enableExternalApis: true,
  });

  assert.equal(out.usesAi, false);
  assert.equal(out.checkerMode, "rule_and_tool");
  assert.equal(out.containsWord, true);
  assert.equal(out.isCorrect, false);
  assert.equal(out.correctedSentence, "Please close window now.");
  assert.equal(out.toolsUsed.ruleValidator, "active");
  assert.equal(out.toolsUsed.customGrammar, "active");
  assert.equal(out.toolsUsed.languageTool, "active");
  assert.equal(out.toolsUsed.dictionaryApi, "active");
  assert.equal(out.dictionaryInfo?.word, "close");
  assert.equal(out.dictionaryInfo?.phonetic, "/kloʊz/");
  assert.ok(out.issues.some((i) => i.source === "languagetool" && i.suggestion === "window"));

  // Clean sentence scores 100
  const cleanOut = await evaluateSentenceWithTools({
    wordObj: { word: "close", meaning: "বন্ধ করা" },
    sentence: "Please close the window quietly.",
    fetchImpl: async (url) => {
      if (String(url).includes("languagetool.org")) {
        return { ok: true, status: 200, json: async () => ({ matches: [] }) };
      }
      return {
        ok: true,
        status: 200,
        json: async () => [{ word: "close", meanings: [{ partOfSpeech: "verb", definitions: [{ definition: "To shut." }] }] }],
      };
    },
    enableExternalApis: true,
  });
  assert.equal(cleanOut.usesAi, false);
  assert.equal(cleanOut.isCorrect, true);
  assert.equal(cleanOut.score, 100);
});

test("Vocabulary sentence check handler and web UI contain no AI evaluation path", () => {
  const handlerSrc = fs.readFileSync(
    path.join(backendRoot, "src/lib/handlers/vocabulary.handlers.js"),
    "utf8"
  );
  assert.match(handlerSrc, /evaluateSentenceWithRulesAndTools/);
  assert.doesNotMatch(handlerSrc, /evaluateSentenceWithAi/);

  const practiceSrc = fs.readFileSync(
    path.join(backendRoot, "src/components/vocabulary/VocabPracticeViews.jsx"),
    "utf8"
  );
  assert.doesNotMatch(practiceSrc, /AI evaluation not configured/);
  assert.match(practiceSrc, /LanguageTool/);
  assert.match(practiceSrc, /Dictionary API/);
});

test("Custom grammar catches broken ESL literal translations while preserving valid sentences", async () => {
  const brokenHaveGo = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "I not have go teacher.",
    enableExternalApis: false,
  });
  assert.equal(brokenHaveGo.isCorrect, false);
  assert.ok(brokenHaveGo.score < 100);
  assert.ok(brokenHaveGo.issues.some((i) => i.ruleId === "MISSING_AUX_WITH_NOT"));
  assert.ok(brokenHaveGo.issues.some((i) => i.ruleId === "HAVE_VERB_FORM_ERROR"));
  assert.ok(brokenHaveGo.issues.some((i) => i.ruleId === "MISSING_PREPOSITION_TO"));
  assert.equal(brokenHaveGo.correctedSentence, "I do not have to go to the teacher.");

  const missingArticle = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "I am teacher.",
    enableExternalApis: false,
  });
  assert.equal(missingArticle.isCorrect, false);
  assert.ok(missingArticle.issues.some((i) => i.ruleId === "MISSING_ARTICLE_A_AN"));
  assert.equal(missingArticle.correctedSentence, "I am a teacher.");

  const beBareVerb = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "I am go to the teacher.",
    enableExternalApis: false,
  });
  assert.equal(beBareVerb.isCorrect, false);
  assert.ok(beBareVerb.issues.some((i) => i.ruleId === "BE_PLUS_BARE_VERB"));

  const noHave = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "I no have a teacher.",
    enableExternalApis: false,
  });
  assert.equal(noHave.isCorrect, false);
  assert.ok(noHave.issues.some((i) => i.ruleId === "NO_INSTEAD_OF_NOT_VERB"));

  const missingBe = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "My teacher very kind.",
    enableExternalApis: false,
  });
  assert.equal(missingBe.isCorrect, false);
  assert.ok(missingBe.issues.some((i) => i.ruleId === "MISSING_COPULA_BE"));
  assert.equal(missingBe.correctedSentence, "My teacher is very kind.");

  const modalWithTo = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "I can to help my teacher.",
    enableExternalApis: false,
  });
  assert.equal(modalWithTo.isCorrect, false);
  assert.ok(modalWithTo.issues.some((i) => i.ruleId === "MODAL_WITH_TO"));
  assert.equal(modalWithTo.correctedSentence, "I can help my teacher.");

  const wantGo = await evaluateSentenceWithTools({
    wordObj: { word: "school", meaning: "বিদ্যালয়" },
    sentence: "I want go to school.",
    enableExternalApis: false,
  });
  assert.equal(wantGo.isCorrect, false);
  assert.ok(wantGo.issues.some((i) => i.ruleId === "MISSING_TO_BETWEEN_VERBS"));
  assert.equal(wantGo.correctedSentence, "I want to go to school.");

  // Valid English sentences should NOT trigger false positives
  for (const [targetWord, validSentence] of [
    ["teacher", "My teacher is kind."],
    ["teacher", "I do not have a teacher."],
    ["like", "She is like my sister."],
    ["teacher", "The teacher explained the lesson clearly."],
    ["teacher", "Not only did my teacher help, she inspired us."],
  ]) {
    const res = await evaluateSentenceWithTools({
      wordObj: { word: targetWord, meaning: "" },
      sentence: validSentence,
      enableExternalApis: false,
    });
    assert.equal(res.isCorrect, true, `Expected valid sentence to pass: "${validSentence}"`);
    assert.equal(res.score, 100);
  }
});

test("evaluateSentenceWithTools falls back to Datamuse when dictionaryapi.dev returns 503", async () => {
  const mockFetch = async (url) => {
    const s = String(url);
    if (s.includes("languagetool.org")) {
      return { ok: true, status: 200, json: async () => ({ matches: [] }) };
    }
    if (s.includes("dictionaryapi.dev")) {
      return { ok: false, status: 503, json: async () => ({}) };
    }
    if (s.includes("api.datamuse.com")) {
      return {
        ok: true,
        status: 200,
        json: async () => [
          {
            word: "teacher",
            tags: ["n"],
            defs: ["n\tA person whose occupation is teaching."],
          },
        ],
      };
    }
    return { ok: false, status: 404, json: async () => ({}) };
  };

  const out = await evaluateSentenceWithTools({
    wordObj: { word: "teacher", meaning: "শিক্ষক" },
    sentence: "The teacher explained the lesson clearly.",
    fetchImpl: mockFetch,
    enableExternalApis: true,
  });

  assert.equal(out.usesAi, false);
  assert.equal(out.toolsUsed.languageTool, "active");
  assert.equal(out.toolsUsed.dictionaryApi, "active");
  assert.equal(out.dictionaryInfo?.word, "teacher");
  assert.deepEqual(out.dictionaryInfo?.partsOfSpeech, ["noun"]);
  assert.equal(out.dictionaryInfo?.definition, "A person whose occupation is teaching.");
  assert.equal(out.isCorrect, true);
  assert.equal(out.score, 100);
});
