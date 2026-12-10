/**
 * Pure Second Language Acquisition (SLA) & Paul Nation "Four Strands" helpers:
 * - Adaptive 6-item CEFR & Vocabulary-Range Placement Diagnostic (A1-C1)
 * - Dictation word-level accuracy evaluator
 * - 4/3/2 Fluency WPM & target-word usage detector
 * - Speaking mistake spaced-repetition interval scheduler (1d -> 3d -> 7d)
 */

export const FOUR_STRAND_IDS = ["strand1", "strand2", "strand3", "strand4"];
export const CEFR_LEVELS_ONLY = ["A1", "A2", "B1", "B2", "C1", "C2"];
export const CEFR_CHOICES = ["ALL", ...CEFR_LEVELS_ONLY];

const CEFR_RANK = { A1: 1, A2: 2, B1: 3, B2: 4, C1: 5, C2: 6 };

export function normalizeCefrChoice(value, fallback = "A1") {
  const upper = String(value || "").trim().toUpperCase();
  if (CEFR_CHOICES.includes(upper)) return upper;
  return CEFR_CHOICES.includes(fallback) ? fallback : "A1";
}

export function deriveLearningLevelFromCefrs(levels = []) {
  const ranks = (Array.isArray(levels) ? levels : [])
    .map((lvl) => CEFR_RANK[String(lvl || "").trim().toUpperCase()] || 0)
    .filter((r) => r > 0);
  if (ranks.length === 0) return "beginner";
  const avg = ranks.reduce((a, b) => a + b, 0) / ranks.length;
  if (avg >= 4.0) return "advanced";
  if (avg >= 2.6) return "intermediate";
  return "beginner";
}

export const PLACEMENT_QUESTIONS = [
  {
    id: "q1_a1",
    level: "A1",
    weight: 1,
    skill: "Basic Tense & Daily Routine",
    prompt: "Choose the correct sentence for a daily habit:",
    options: [
      { id: "a", text: "She go to college by bus every morning." },
      { id: "b", text: "She goes to college by bus every morning." },
      { id: "c", text: "She going to college by bus every morning." },
    ],
    correctId: "b",
  },
  {
    id: "q2_a2",
    level: "A2",
    weight: 2,
    skill: "Past Time & Prepositions",
    prompt: "Complete the sentence: 'We arrived ___ Dhaka airport ___ midnight.'",
    options: [
      { id: "a", text: "in / on" },
      { id: "b", text: "at / at" },
      { id: "c", text: "to / in" },
    ],
    correctId: "b",
  },
  {
    id: "q3_b1",
    level: "B1",
    weight: 3,
    skill: "Present Perfect vs. Past Simple",
    prompt: "Which reply sounds most natural at an office meeting?",
    options: [
      { id: "a", text: "I have sent the report two hours ago." },
      { id: "b", text: "I already send the report yesterday." },
      { id: "c", text: "I have already sent the report—you can check your inbox now." },
    ],
    correctId: "c",
  },
  {
    id: "q4_b1_vocab",
    level: "B1",
    weight: 3,
    skill: "Practical Vocabulary Nuance",
    prompt: "If a deadline is 'feasible', what does it mean?",
    options: [
      { id: "a", text: "Practical and realistically possible to finish on time" },
      { id: "b", text: "Impossible to change under any condition" },
      { id: "c", text: "Delayed until next year" },
    ],
    correctId: "a",
  },
  {
    id: "q5_b2",
    level: "B2",
    weight: 4,
    skill: "Conditionals & Polite Workplace Fluency",
    prompt: "Choose the most natural B2 sentence for turning down an invitation politely:",
    options: [
      { id: "a", text: "If I wouldn't have a deadline, I join you." },
      { id: "b", text: "Had I known earlier, I would have happily joined you." },
      { id: "c", text: "Despite I am busy, I cannot come." },
    ],
    correctId: "b",
  },
  {
    id: "q6_c1",
    level: "C1",
    weight: 5,
    skill: "Precision Collocation & Idiomatic Register",
    prompt: "Pick the sentence with the most natural C1 collocation:",
    options: [
      { id: "a", text: "Her clear presentation helped bridge the gap between engineering and sales." },
      { id: "b", text: "Her clear presentation helped make a bridge of distance between teams." },
      { id: "c", text: "Her presentation did a big solution on communication." },
    ],
    correctId: "a",
  },
];

export function mapCefrToLearningLevel(cefrLevel = "A1") {
  const upper = String(cefrLevel || "A1").trim().toUpperCase();
  if (upper === "C1" || upper === "C2" || upper === "B2") return "advanced";
  if (upper === "B1") return "intermediate";
  return "beginner";
}

export function evaluatePlacementAnswers(submittedAnswers = []) {
  const answerMap = new Map();
  if (Array.isArray(submittedAnswers)) {
    for (const item of submittedAnswers) {
      if (item?.questionId) {
        answerMap.set(String(item.questionId), String(item.selectedId || "").trim().toLowerCase());
      }
    }
  } else if (submittedAnswers && typeof submittedAnswers === "object") {
    for (const [k, v] of Object.entries(submittedAnswers)) {
      answerMap.set(String(k), String(v || "").trim().toLowerCase());
    }
  }

  let correctCount = 0;
  let weightedScore = 0;
  let maxWeightedScore = 0;
  const breakdown = [];

  for (const q of PLACEMENT_QUESTIONS) {
    maxWeightedScore += q.weight;
    const chosen = answerMap.get(q.id) || "";
    const isCorrect = Boolean(chosen) && chosen === q.correctId;
    if (isCorrect) {
      correctCount += 1;
      weightedScore += q.weight;
    }
    breakdown.push({
      questionId: q.id,
      level: q.level,
      skill: q.skill,
      isCorrect,
      correctId: q.correctId,
    });
  }

  const totalCount = PLACEMENT_QUESTIONS.length;
  const scorePercent = Math.round((weightedScore / Math.max(1, maxWeightedScore)) * 100);

  let cefrLevel = "A1";
  let summaryBn = "আপনার শুরুটা দারুণ হবে A1 বেসিক শব্দ ও সহজ বাক্য দিয়ে।";
  if (scorePercent >= 88 && correctCount >= 5) {
    cefrLevel = "C1";
    summaryBn = "অসাধারণ! আপনি জটিল ইংরেজি ও স্বাভাবিক কলিউকেশন ভালোভাবেই বোঝেন (C1 লক্ষ্য)।";
  } else if (scorePercent >= 68) {
    cefrLevel = "B2";
    summaryBn = "চমৎকার ভিত্তি! এখন B2 ফ্লুয়েন্সি, স্বাভাবিক অভিব্যক্তি ও দ্রুত বলার অনুশীলন দরকার।";
  } else if (scorePercent >= 45) {
    cefrLevel = "B1";
    summaryBn = "ভালো মধ্যম স্তর (B1)! দৈনন্দিন প্যাসেজ ও স্পোকেন প্যাটার্নে আত্মবিশ্বাস বাড়ান।";
  } else if (scorePercent >= 22) {
    cefrLevel = "A2";
    summaryBn = "আপনার মৌলিক ধারণা আছে (A2)—নিয়মিত সহজ পড়া ও শ্রবণ অনুশীলনে দ্রুত এগোবেন।";
  }

  return {
    cefrLevel,
    learningLevel: mapCefrToLearningLevel(cefrLevel),
    correctCount,
    totalCount,
    scorePercent,
    summaryBn,
    breakdown,
  };
}

function normalizeToken(raw = "") {
  return String(raw || "")
    .toLowerCase()
    .replace(/[’‘]/g, "'")
    .replace(/[^a-z0-9']/g, "")
    .replace(/^'+|'+$/g, "");
}

/**
 * Evaluates a learner's dictation typing against the spoken English sentence.
 */
export function evaluateDictationAttempt(expectedText = "", typedText = "") {
  const expectedRaw = String(expectedText || "").trim().split(/\s+/).filter(Boolean);
  const typedRaw = String(typedText || "").trim().split(/\s+/).filter(Boolean);

  if (expectedRaw.length === 0) {
    return {
      accuracyPercent: 0,
      matchedCount: 0,
      totalWords: 0,
      missingWords: [],
      tokens: [],
      passed: false,
    };
  }

  const typedPool = new Map();
  for (const tok of typedRaw) {
    const norm = normalizeToken(tok);
    if (norm) typedPool.set(norm, (typedPool.get(norm) || 0) + 1);
  }

  let matchedCount = 0;
  const missingWords = [];
  const tokens = expectedRaw.map((raw, idx) => {
    const norm = normalizeToken(raw);
    if (!norm) return { text: raw, status: "matched" };
    const exactAtPos = normalizeToken(typedRaw[idx] || "") === norm;
    const count = typedPool.get(norm) || 0;
    if (exactAtPos || count > 0) {
      if (count > 0) typedPool.set(norm, count - 1);
      matchedCount += 1;
      return { text: raw, status: "matched" };
    }
    missingWords.push(raw.replace(/^[^a-zA-Z0-9]+|[^a-zA-Z0-9]+$/g, "") || raw);
    return { text: raw, status: "missing" };
  });

  const accuracyPercent = Math.round((matchedCount / expectedRaw.length) * 100);
  return {
    accuracyPercent,
    matchedCount,
    totalWords: expectedRaw.length,
    missingWords,
    tokens,
    passed: accuracyPercent >= 75,
  };
}

/**
 * Computes WPM fluency band for 4/3/2 timed retelling & speaking sprints.
 */
export function computeFluencyMetrics(transcriptOrText = "", durationSeconds = 30) {
  const words = String(transcriptOrText || "")
    .trim()
    .split(/\s+/)
    .filter((w) => normalizeToken(w).length > 0);
  const cleanSeconds = Math.max(5, Number(durationSeconds) || 30);
  const wpm = Math.round((words.length / cleanSeconds) * 60);

  let band = "Warming Up";
  if (wpm >= 115) band = "Natural Flow";
  else if (wpm >= 75) band = "Steady Pace";

  return {
    wordCount: words.length,
    durationSeconds: cleanSeconds,
    wpm,
    band,
  };
}

/**
 * Detects which target vocabulary words the learner actively produced in speech or writing.
 */
export function findUsedTargetWords(text = "", targetWords = []) {
  const cleanText = String(text || "").toLowerCase();
  if (!cleanText || !Array.isArray(targetWords)) return [];

  const matched = [];
  for (const raw of targetWords) {
    const w = String(raw || "").trim().toLowerCase();
    if (!w) continue;
    const escaped = w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`\\b${escaped}[a-z]*\\b`, "i");
    if (regex.test(cleanText)) {
      matched.push(raw);
    }
  }
  return matched;
}

/**
 * Spaced-repetition interval scheduler for AI-caught speaking mistakes:
 * Wrong -> 1 day | Correct #1 -> 3 days | Correct #2 -> resolved (7d).
 */
export function computeMistakeNextReview(wasCorrect, currentReviewCount = 0, now = new Date()) {
  const nowDate = now instanceof Date ? now : new Date(now);
  if (!wasCorrect) {
    return {
      reviewCount: 0,
      intervalDays: 1,
      nextReviewAt: new Date(nowDate.getTime() + 86_400_000),
      resolvedAt: null,
    };
  }
  const nextCount = Math.max(0, Number(currentReviewCount) || 0) + 1;
  if (nextCount >= 2) {
    return {
      reviewCount: nextCount,
      intervalDays: 7,
      nextReviewAt: new Date(nowDate.getTime() + 7 * 86_400_000),
      resolvedAt: nowDate,
    };
  }
  return {
    reviewCount: nextCount,
    intervalDays: 3,
    nextReviewAt: new Date(nowDate.getTime() + 3 * 86_400_000),
    resolvedAt: null,
  };
}
