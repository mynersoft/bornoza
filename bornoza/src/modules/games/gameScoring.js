import {
  GAME_XP_RULES,
  addDaysToDateKey,
  getDhakaDateKey,
} from "../../lib/games/constants.js";

export function normalizeText(value) {
  return String(value ?? "")
    .trim()
    .replace(/\s+/g, " ")
    .toLowerCase();
}

export function normalizeSentence(value) {
  return normalizeText(value).replace(/[.!?]+$/g, "").trim();
}

function tokenizeWords(text) {
  const matches = String(text || "").toLowerCase().match(/[a-z']+/g);
  return matches || [];
}

function matchesWordWithInflection(token, required) {
  const t = normalizeText(token).replace(/[^a-z']/g, "");
  const r = normalizeText(required).replace(/[^a-z']/g, "");
  if (!t || !r) return false;
  if (t === r) return true;
  if (t === `${r}s` || t === `${r}es` || t === `${r}ed` || t === `${r}d` || t === `${r}ing`) {
    return true;
  }
  if (r.endsWith("e") && (t === `${r.slice(0, -1)}ing` || t === `${r.slice(0, -1)}ed`)) {
    return true;
  }
  if (r.endsWith("y") && (t === `${r.slice(0, -1)}ies` || t === `${r.slice(0, -1)}ied`)) {
    return true;
  }
  return false;
}

/**
 * Transparent rule-based checks ONLY (no AI claim) for Story Relay lines:
 * - word count bounds
 * - required 5-word prompt usage
 * - basic grammar patterns (clean start, no consecutive duplicate words, terminal punctuation)
 */
export function evaluateStoryRelayLine(writtenLine, promptData = {}) {
  const raw = String(writtenLine ?? "").trim().replace(/\s+/g, " ");
  const words = tokenizeWords(raw);
  const wordCount = words.length;

  const minWords = Math.max(3, Number(promptData?.minWords) || 5);
  const maxWords = Math.max(minWords + 5, Number(promptData?.maxWords) || 45);
  const wordCountOk = wordCount >= minWords && wordCount <= maxWords;

  const requiredWords = Array.isArray(promptData?.requiredWords)
    ? promptData.requiredWords.map((w) => String(w || "").trim()).filter(Boolean)
    : [];
  const minRequiredUsed = Math.min(
    requiredWords.length,
    Math.max(1, Number(promptData?.minRequiredUsed) || Math.min(3, requiredWords.length))
  );

  const matchedWords = [];
  const missingWords = [];
  for (const reqWord of requiredWords) {
    const found = words.some((tok) => matchesWordWithInflection(tok, reqWord));
    if (found) matchedWords.push(reqWord);
    else missingWords.push(reqWord);
  }
  const requiredWordsOk = requiredWords.length === 0 || matchedWords.length >= minRequiredUsed;

  const hasValidStart = /^[A-Za-z"'(\[]/.test(raw);
  const startsCapitalized = /^[A-Z"'(\[]/.test(raw);
  const hasTerminalPunctuation = /[.!?]$/.test(raw);
  const repeatedMatch = raw.match(/\b([a-z]+)\s+\1\b/i);
  const hasNoRepeatedWords = !repeatedMatch;
  const meaningfulWordsCount = words.filter((w) => w.length >= 2).length;
  const hasEnoughRealWords = meaningfulWordsCount >= 3;

  const basicGrammarPassed =
    hasValidStart && hasNoRepeatedWords && hasTerminalPunctuation && hasEnoughRealWords;

  const grammarNotes = [];
  if (!wordCountOk) {
    grammarNotes.push(`Write between ${minWords} and ${maxWords} words (you wrote ${wordCount}).`);
  }
  if (!requiredWordsOk) {
    grammarNotes.push(
      `Use at least ${minRequiredUsed} prompt words (matched ${matchedWords.length}/${requiredWords.length}).`
    );
  }
  if (!startsCapitalized) {
    grammarNotes.push("Tip: Start your sentence with a capital letter.");
  }
  if (!hasTerminalPunctuation) {
    grammarNotes.push("End your sentence with ., !, or ?.");
  }
  if (!hasNoRepeatedWords) {
    grammarNotes.push(`Avoid repeating the word "${repeatedMatch[1]}" twice in a row.`);
  }
  if (!hasEnoughRealWords) {
    grammarNotes.push("Include at least 3 meaningful English words.");
  }

  const passed = wordCountOk && requiredWordsOk && basicGrammarPassed;

  return {
    passed,
    wordCount,
    minWords,
    maxWords,
    matchedWords,
    missingWords,
    minRequiredUsed,
    wordCountOk,
    requiredWordsOk,
    hasValidStart,
    startsCapitalized,
    hasTerminalPunctuation,
    hasNoRepeatedWords,
    basicGrammarPassed,
    grammarNotes,
  };
}

function resolveCaseFilesExpectedErrors(correctAnswer) {
  if (Array.isArray(correctAnswer)) return correctAnswer;
  if (correctAnswer && Array.isArray(correctAnswer.errors)) return correctAnswer.errors;
  return [];
}

function normalizeCaseFilesSubmission(answer) {
  if (Array.isArray(answer)) return answer;
  if (answer && Array.isArray(answer.fixes)) return answer.fixes;
  if (answer && typeof answer === "object") {
    return Object.entries(answer).map(([wrong, correction]) => ({ wrong, correction }));
  }
  return [];
}

function buildWrongReasonsMap(options = []) {
  const map = {};
  for (const opt of Array.isArray(options) ? options : []) {
    if (!opt || !opt.wrongReason) continue;
    map[opt.id || opt.text] = opt.wrongReason;
  }
  return map;
}

function findMatchingOption(options = [], candidate) {
  const norm = normalizeText(candidate);
  if (!norm) return null;
  return (
    (Array.isArray(options) ? options : []).find(
      (opt) => normalizeText(opt?.id) === norm || normalizeText(opt?.text) === norm
    ) || null
  );
}

/**
 * Grade a single question strictly server-side using question doc + protected answerKey entry.
 */
export function gradeQuestionAnswer(question, submission = {}, protectedKey = null) {
  const gameType = question.gameType;
  const options = Array.isArray(question.options) ? question.options : [];
  const authoritativeAnswer =
    protectedKey && protectedKey.correctAnswer !== undefined
      ? protectedKey.correctAnswer
      : question.correctAnswer;
  const promptData = question.promptData || {};

  const elapsedSeconds = Math.max(0, Number(submission?.elapsedSeconds) || 0);
  const hintUsed = Boolean(submission?.hintUsed);

  let isCorrect = false;
  let isFunnyValid = false;
  let politenessScore = null;
  let naturalnessScore = null;
  let ruleChecks = null;
  let feedbackSummary = "";

  if (gameType === "word_heist") {
    const userAns = normalizeText(submission?.answer);
    const acceptable = Array.isArray(authoritativeAnswer)
      ? authoritativeAnswer
      : [authoritativeAnswer];
    isCorrect = Boolean(userAns) && acceptable.some((a) => normalizeText(a) === userAns);
    feedbackSummary = isCorrect
      ? "Vault code cracked!"
      : `Expected "${Array.isArray(authoritativeAnswer) ? authoritativeAnswer[0] : authoritativeAnswer}".`;
  } else if (gameType === "case_files") {
    const expected = resolveCaseFilesExpectedErrors(authoritativeAnswer);
    const submitted = normalizeCaseFilesSubmission(submission?.answer);

    if (expected.length > 0 && submitted.length >= expected.length) {
      const matchedAll = expected.every((exp) => {
        const expWrong = normalizeText(exp.wrong);
        const expCorrections = Array.isArray(exp.acceptableCorrections)
          ? [exp.correction, ...exp.acceptableCorrections]
          : [exp.correction];

        return submitted.some((sub) => {
          const subWrong = normalizeText(sub?.wrong ?? sub?.token ?? sub?.target);
          const subFix = normalizeText(sub?.correction ?? sub?.fix ?? sub?.value);
          const wrongMatches = expWrong ? subWrong === expWrong : true;
          const fixMatches = expCorrections.some((c) => normalizeText(c) === subFix);
          return wrongMatches && fixMatches;
        });
      });
      isCorrect = matchedAll;
    }
    feedbackSummary = isCorrect
      ? "All grammar errors spotted and corrected!"
      : `Check all ${expected.length} grammar corrections in the report.`;
  } else if (gameType === "idiom_escape") {
    const chosen = findMatchingOption(options, submission?.answer);
    const expectedOpt = findMatchingOption(options, authoritativeAnswer);
    const chosenNorm = normalizeText(chosen?.id ?? submission?.answer);
    const expectedNorm = normalizeText(expectedOpt?.id ?? authoritativeAnswer);
    isCorrect = Boolean(chosenNorm) && chosenNorm === expectedNorm;
    feedbackSummary = isCorrect
      ? "Door unlocked with the right idiom!"
      : `The correct idiom choice was "${expectedOpt?.text || authoritativeAnswer}".`;
  } else if (gameType === "awkward_moments") {
    const chosen = findMatchingOption(options, submission?.answer);
    const expectedOpt = findMatchingOption(options, authoritativeAnswer);
    const chosenNorm = normalizeText(chosen?.id ?? submission?.answer);
    const expectedNorm = normalizeText(expectedOpt?.id ?? authoritativeAnswer);
    isCorrect = Boolean(chosenNorm) && chosenNorm === expectedNorm;

    politenessScore =
      chosen && typeof chosen.politenessScore === "number"
        ? chosen.politenessScore
        : isCorrect
          ? 90
          : 40;
    naturalnessScore =
      chosen && typeof chosen.naturalnessScore === "number"
        ? chosen.naturalnessScore
        : isCorrect
          ? 92
          : 38;
    feedbackSummary = isCorrect
      ? `Natural & polite (${politenessScore}% polite, ${naturalnessScore}% natural).`
      : `More natural reply: "${expectedOpt?.text || authoritativeAnswer}".`;
  } else if (gameType === "sentence_battle") {
    const rawAns = Array.isArray(submission?.answer)
      ? submission.answer.join(" ")
      : String(submission?.answer ?? "");
    const userNorm = normalizeSentence(rawAns);

    const standardList = [
      authoritativeAnswer,
      ...(Array.isArray(promptData.acceptableAnswers) ? promptData.acceptableAnswers : []),
      ...(Array.isArray(protectedKey?.acceptableAnswers) ? protectedKey.acceptableAnswers : []),
    ].filter(Boolean);

    const funnyList = [
      ...(Array.isArray(promptData.funnyValidAnswers) ? promptData.funnyValidAnswers : []),
      ...(Array.isArray(protectedKey?.funnyValidAnswers) ? protectedKey.funnyValidAnswers : []),
    ].filter(Boolean);

    const matchedFunny = Boolean(userNorm) && funnyList.some((s) => normalizeSentence(s) === userNorm);
    const matchedStandard = Boolean(userNorm) && standardList.some((s) => normalizeSentence(s) === userNorm);

    isFunnyValid = matchedFunny;
    isCorrect = matchedStandard || matchedFunny;
    feedbackSummary = matchedFunny
      ? "Funny & grammatically valid! Bonus XP unlocked!"
      : isCorrect
        ? "Clean sentence victory against the rival bot!"
        : `Winning sentence: "${authoritativeAnswer}".`;
  } else if (gameType === "story_relay") {
    ruleChecks = evaluateStoryRelayLine(submission?.answer, promptData);
    const chosenCont = findMatchingOption(options, submission?.secondaryAnswer);
    const expectedCont = findMatchingOption(options, authoritativeAnswer);
    const chosenNorm = normalizeText(chosenCont?.id ?? submission?.secondaryAnswer);
    const expectedNorm = normalizeText(expectedCont?.id ?? authoritativeAnswer);
    const continuationCorrect = Boolean(chosenNorm) && chosenNorm === expectedNorm;

    ruleChecks = { ...ruleChecks, continuationCorrect };
    isCorrect = Boolean(ruleChecks.passed && continuationCorrect);

    if (isCorrect) {
      feedbackSummary = "Great story line and twist choice!";
    } else if (!ruleChecks.passed) {
      feedbackSummary = ruleChecks.grammarNotes[0] || "Check word count, prompt words, and grammar.";
    } else {
      feedbackSummary = `Best continuation was "${expectedCont?.text || authoritativeAnswer}".`;
    }
  }

  let fastBonusXP = 0;
  let funnyBonusXP = 0;
  let hintPenalty = 0;
  let xpAwarded = 0;

  if (isCorrect) {
    const baseXP = GAME_XP_RULES.CORRECT_BASE_XP;
    fastBonusXP =
      elapsedSeconds > 0 && elapsedSeconds <= GAME_XP_RULES.FAST_ANSWER_MAX_SECONDS
        ? GAME_XP_RULES.FAST_CORRECT_BONUS_XP
        : 0;
    funnyBonusXP = isFunnyValid ? GAME_XP_RULES.FUNNY_VALID_BONUS_XP : 0;
    hintPenalty = hintUsed ? GAME_XP_RULES.HINT_XP_PENALTY : 0;
    xpAwarded = Math.max(10, baseXP + fastBonusXP + funnyBonusXP - hintPenalty);
  } else if (hintUsed) {
    hintPenalty = GAME_XP_RULES.HINT_XP_PENALTY;
  }

  return {
    questionId: String(question._id || question.id),
    gameType,
    isCorrect,
    isFunnyValid,
    xpAwarded,
    fastBonusXP,
    funnyBonusXP,
    hintUsed,
    hintPenalty,
    politenessScore,
    naturalnessScore,
    ruleChecks,
    feedbackSummary,
    correctAnswer: authoritativeAnswer,
    explanation: question.explanation || "",
    banglaMeaning: question.banglaMeaning || "",
    exampleSentence: question.exampleSentence || "",
    wrongReasons: buildWrongReasonsMap(options),
  };
}

/**
 * Score an entire batched session strictly server-side.
 * Never trusts client scores, handles omitted/duplicate answers cleanly.
 */
export function scoreGameSession({
  session,
  questionsById,
  submissions = [],
  alreadyCompletedDailyToday = false,
  dailyChallengeBonusXP = GAME_XP_RULES.DAILY_CHALLENGE_XP,
}) {
  const submissionByQid = new Map();
  for (const sub of Array.isArray(submissions) ? submissions : []) {
    const qid = String(sub?.questionId || "").trim();
    if (qid && !submissionByQid.has(qid)) {
      submissionByQid.set(qid, sub);
    }
  }

  const orderedIds = (session.questionIds || []).map((id) => String(id));
  const answerKey = session.answerKey || {};

  let answerXP = 0;
  let fastBonusXP = 0;
  let funnyBonusXP = 0;
  let correctAnswers = 0;
  let hintsUsed = 0;
  const gradedAnswers = [];

  for (const qid of orderedIds) {
    const qDoc = questionsById.get(qid);
    if (!qDoc) continue;
    const sub = submissionByQid.get(qid) || {
      questionId: qid,
      answer: null,
      secondaryAnswer: null,
      elapsedSeconds: 0,
      hintUsed: false,
    };
    const graded = gradeQuestionAnswer(qDoc, sub, answerKey[qid] || null);
    gradedAnswers.push({ ...graded, userAnswer: sub.answer ?? null, secondaryAnswer: sub.secondaryAnswer ?? null });
    answerXP += graded.xpAwarded;
    fastBonusXP += graded.fastBonusXP;
    funnyBonusXP += graded.funnyBonusXP;
    if (graded.isCorrect) correctAnswers += 1;
    if (graded.hintUsed) hintsUsed += 1;
  }

  const totalQuestions = orderedIds.length;
  const completedRoundBonus =
    totalQuestions > 0 && gradedAnswers.length === totalQuestions
      ? GAME_XP_RULES.COMPLETED_ROUND_XP
      : 0;
  const perfectRoundBonus =
    totalQuestions > 0 && correctAnswers === totalQuestions
      ? GAME_XP_RULES.PERFECT_ROUND_XP
      : 0;
  const dailyChallengeBonus =
    session.mode === "daily_challenge" && !alreadyCompletedDailyToday && correctAnswers > 0
      ? Number(dailyChallengeBonusXP) || GAME_XP_RULES.DAILY_CHALLENGE_XP
      : 0;

  // Apply net hint reduction cleanly while never dropping below 0
  const uncreditedHintDeduction = gradedAnswers.reduce(
    (sum, g) => sum + (!g.isCorrect && g.hintUsed ? GAME_XP_RULES.HINT_XP_PENALTY : 0),
    0
  );

  const rawTotal =
    answerXP + completedRoundBonus + perfectRoundBonus + dailyChallengeBonus - uncreditedHintDeduction;
  const score = Math.max(0, rawTotal);

  return {
    gradedAnswers,
    score,
    correctAnswers,
    totalQuestions,
    hintsUsed,
    xpBreakdown: {
      answerXP,
      fastBonusXP,
      funnyBonusXP,
      completedRoundBonus,
      perfectRoundBonus,
      dailyChallengeBonus,
      hintPenaltyApplied:
        hintsUsed * GAME_XP_RULES.HINT_XP_PENALTY,
      totalXP: score,
    },
  };
}

/**
 * Pure daily streak calculation with 1-day Streak Freeze protection.
 */
export function computeUpdatedStreak(stats = {}, todayDateKey = getDhakaDateKey()) {
  const prevDate = stats.lastPlayedDate || null;
  let currentStreak = Math.max(0, Number(stats.currentStreak) || 0);
  let longestStreak = Math.max(0, Number(stats.longestStreak) || 0);
  let streakFreezes = Math.max(0, Number(stats.streakFreezes ?? GAME_XP_RULES.DEFAULT_STREAK_FREEZES));
  let lastFreezeUsedDate = stats.lastFreezeUsedDate || null;
  let freezeConsumedNow = false;

  if (!prevDate) {
    currentStreak = 1;
  } else if (prevDate === todayDateKey) {
    if (currentStreak === 0) currentStreak = 1;
  } else if (prevDate === addDaysToDateKey(todayDateKey, -1)) {
    currentStreak += 1;
  } else if (prevDate === addDaysToDateKey(todayDateKey, -2) && streakFreezes >= 1 && currentStreak > 0) {
    streakFreezes -= 1;
    currentStreak += 1;
    lastFreezeUsedDate = addDaysToDateKey(todayDateKey, -1);
    freezeConsumedNow = true;
  } else {
    currentStreak = 1;
  }

  if (!freezeConsumedNow && prevDate && prevDate !== todayDateKey && currentStreak > 0 && currentStreak % 7 === 0) {
    if (streakFreezes < GAME_XP_RULES.MAX_STREAK_FREEZES) {
      streakFreezes += 1;
    }
  }

  longestStreak = Math.max(longestStreak, currentStreak);

  return {
    currentStreak,
    longestStreak,
    lastPlayedDate: todayDateKey,
    streakFreezes,
    lastFreezeUsedDate,
    freezeConsumedNow,
  };
}

export function computeLeagueTier(totalXP = 0) {
  const xp = Math.max(0, Number(totalXP) || 0);
  if (xp >= 10000) return "gold";
  if (xp >= 3000) return "silver";
  return "bronze";
}

export function computeNextMistakeReview(wasCorrect, currentReviewCount = 0, now = new Date()) {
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

/**
 * Strip all protected answer & post-submit learning feedback fields before sending a session to client.
 * Hint is included so active gameplay stays strictly in local React state.
 */
export function sanitizeQuestionForClient(question) {
  const opts = Array.isArray(question.options)
    ? question.options.map((opt) => ({
        id: opt.id,
        text: opt.text,
      }))
    : [];

  return {
    id: String(question._id || question.id),
    gameType: question.gameType,
    difficulty: question.difficulty,
    cefrLevel: question.cefrLevel || "B1",
    topic: question.topic || "General",
    xp: question.xp || GAME_XP_RULES.CORRECT_BASE_XP,
    question: question.question,
    promptData: question.promptData || {},
    options: opts,
    hint: question.hint || "",
  };
}
