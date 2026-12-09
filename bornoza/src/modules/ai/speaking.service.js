import { generateText } from "../../lib/aiProvider.js";
import { buildSpeakingSystemPrompt, dedupeTrailingUserHistory } from "../../lib/aiConfigUtils.js";
import { normalizeSpeakingModelOutput } from "../../lib/speakingJson.js";
import { recordSpeakingMistake } from "../student/fourStrands.service.js";
import { getEffectiveAiConfig } from "./aiConfig.service.js";

/** One conversation turn: AI reply + grammar correction of the student's message. */
export async function speakingTurn({
  message,
  level,
  topic,
  targetWords = [],
  targetPattern = "",
  history = [],
  userId = "system",
  isPremium = false,
}) {
  const config = await getEffectiveAiConfig();
  const maxTurns = Math.max(1, Number(config?.conversation?.maxHistoryTurns || 10));
  const dedupedHistory = dedupeTrailingUserHistory(history, message, maxTurns);
  const resolvedLevel = level || config?.conversation?.defaultLevel || "beginner";
  const resolvedTopic = topic || config?.conversation?.defaultTopic || "Daily Life";

  const configuredMaxTokens = Number(config?.maxOutputTokens || 0);
  const effectiveMaxTokens = Math.max(1024, Number.isFinite(configuredMaxTokens) ? configuredMaxTokens : 0);

  const raw = await generateText({
    system: buildSpeakingSystemPrompt(config, {
      level: resolvedLevel,
      topic: resolvedTopic,
      targetWords,
      targetPattern,
    }),
    messages: [...dedupedHistory, { role: "user", content: message }],
    json: true,
    maxTokens: effectiveMaxTokens,
    temperature: config?.temperature ?? 0.6,
    feature: "speaking_turn",
    userId,
    isPremium,
  });

  const allowCorrection = config?.conversation?.autoCorrectGrammar !== false;
  const output = normalizeSpeakingModelOutput({
    raw,
    originalMessage: message,
    allowCorrection,
  });

  if (
    userId &&
    userId !== "system" &&
    output?.correction?.hasMistake &&
    output?.correction?.corrected
  ) {
    void recordSpeakingMistake({
      userId,
      original: output.correction.original || message,
      corrected: output.correction.corrected,
      explanationBn: output.correction.explanationBn || "",
      topic: resolvedTopic,
      source: "ai_speaking",
    });
  }

  return output;
}
