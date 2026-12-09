import { GAME_XP_RULES } from "../../lib/games/constants.js";
import { validateAdminQuestionPayload } from "../../validators/games.validator.js";

export function deterministicScrambleLetters(word) {
  const clean = String(word || "").trim().toLowerCase().replace(/[^a-z]/g, "");
  if (clean.length < 2) return clean.toUpperCase();
  const chars = clean.split("");

  let seed = 2166136261;
  for (let i = 0; i < chars.length; i += 1) {
    seed ^= chars[i].charCodeAt(0);
    seed = Math.imul(seed, 16777619);
  }
  const scrambled = [...chars];
  for (let i = scrambled.length - 1; i > 0; i -= 1) {
    seed = Math.imul(seed ^ (i + 1), 16777619) >>> 0;
    const j = seed % (i + 1);
    [scrambled[i], scrambled[j]] = [scrambled[j], scrambled[i]];
  }
  if (scrambled.join("") === clean) {
    [scrambled[0], scrambled[scrambled.length - 1]] = [
      scrambled[scrambled.length - 1],
      scrambled[0],
    ];
  }
  return scrambled.map((c) => c.toUpperCase()).join(" ");
}

export function maskWordInSentence(sentence, word) {
  const raw = String(sentence || "").trim();
  const cleanWord = String(word || "").trim();
  if (!raw || !cleanWord) return "";
  const escaped = cleanWord.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const replaced = raw.replace(new RegExp(`\\b${escaped}[a-z]*\\b`, "gi"), "____");
  return replaced === raw ? "" : replaced;
}

/**
 * Pure deterministic converter: turns a published B1/B2 Vocabulary entry into a Word Heist puzzle.
 */
export function buildVocabWordHeistQuestion(vocabDoc) {
  const rawWord = String(vocabDoc?.word || "").trim().toLowerCase();
  if (!/^[a-z]{5,12}$/.test(rawWord)) return null;

  const meaning = String(vocabDoc?.meaning || "").trim();
  if (meaning.length < 2) return null;

  const cefrLevel = vocabDoc?.level === "B2" ? "B2" : "B1";
  const partOfSpeech = String(vocabDoc?.partOfSpeech || "word").trim();
  const firstExample = Array.isArray(vocabDoc?.examples) ? vocabDoc.examples[0] : null;
  const masked = maskWordInSentence(firstExample?.en, rawWord);

  const questionText = masked
    ? `Vault Clue (${partOfSpeech}): Fill the blank by unscrambling — "${masked}"`
    : `Vault Clue (${partOfSpeech}): Unscramble the ${rawWord.length}-letter ${cefrLevel} word meaning "${meaning}".`;

  const upper = rawWord.toUpperCase();
  const difficulty = rawWord.length >= 9 ? "hard" : rawWord.length >= 7 ? "medium" : "easy";

  return validateAdminQuestionPayload(
    {
      gameType: "word_heist",
      difficulty,
      cefrLevel,
      topic: "Vocabulary Sync",
      question: questionText,
      promptData: {
        scrambled: deterministicScrambleLetters(rawWord),
        lengthHint: rawWord.length,
        source: "auto_vocabulary_sync",
      },
      options: [],
      correctAnswer: rawWord,
      hint: `Starts with ${upper[0]}, ends with ${upper[upper.length - 1]} (${rawWord.length} letters).`,
      explanation: `'${rawWord}' (${partOfSpeech}, ${cefrLevel}) means "${meaning}".`,
      banglaMeaning: meaning,
      exampleSentence: String(firstExample?.en || "").trim(),
      xp: GAME_XP_RULES.CORRECT_BASE_XP,
      isActive: true,
    },
    { partial: false }
  );
}
