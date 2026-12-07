import mongoose from "mongoose";
import { AI_PROVIDERS, DEFAULT_AI_CONFIG } from "../lib/aiConfigUtils.js";

const aiConfigSchema = new mongoose.Schema(
  {
    key: { type: String, default: "default", unique: true },
    isEnabled: { type: Boolean, default: DEFAULT_AI_CONFIG.isEnabled },
    provider: {
      type: String,
      enum: AI_PROVIDERS,
      default: DEFAULT_AI_CONFIG.provider,
    },
    model: { type: String, default: DEFAULT_AI_CONFIG.model, trim: true, maxlength: 120 },
    temperature: { type: Number, default: DEFAULT_AI_CONFIG.temperature, min: 0, max: 2 },
    maxOutputTokens: { type: Number, default: DEFAULT_AI_CONFIG.maxOutputTokens, min: 1, max: 65536 },
    requestTimeoutMs: { type: Number, default: DEFAULT_AI_CONFIG.requestTimeoutMs, min: 500, max: 120000 },
    instructions: {
      speakingBasePrompt: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.speakingBasePrompt,
      },
      beginnerRule: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.beginnerRule,
      },
      intermediateRule: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.intermediateRule,
      },
      advancedRule: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.advancedRule,
      },
      chatGrammarPrompt: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.chatGrammarPrompt,
      },
      vocabSentencePrompt: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.vocabSentencePrompt,
      },
      speakingEvalPrompt: {
        type: String,
        default: DEFAULT_AI_CONFIG.instructions.speakingEvalPrompt,
      },
    },
    conversation: {
      maxHistoryTurns: { type: Number, default: DEFAULT_AI_CONFIG.conversation.maxHistoryTurns, min: 1, max: 50 },
      replyMaxSentences: { type: Number, default: DEFAULT_AI_CONFIG.conversation.replyMaxSentences, min: 1, max: 20 },
      defaultTopic: { type: String, default: DEFAULT_AI_CONFIG.conversation.defaultTopic, trim: true, maxlength: 160 },
      defaultLevel: {
        type: String,
        enum: ["beginner", "intermediate", "advanced"],
        default: DEFAULT_AI_CONFIG.conversation.defaultLevel,
      },
      autoCorrectGrammar: {
        type: Boolean,
        default: DEFAULT_AI_CONFIG.conversation.autoCorrectGrammar,
      },
      includeBanglaExplanation: {
        type: Boolean,
        default: DEFAULT_AI_CONFIG.conversation.includeBanglaExplanation,
      },
      speakingEnabled: { type: Boolean, default: DEFAULT_AI_CONFIG.conversation.speakingEnabled },
      chatGrammarEnabled: {
        type: Boolean,
        default: DEFAULT_AI_CONFIG.conversation.chatGrammarEnabled,
      },
      vocabEvalEnabled: { type: Boolean, default: DEFAULT_AI_CONFIG.conversation.vocabEvalEnabled },
    },
    limits: {
      enforceLimits: { type: Boolean, default: DEFAULT_AI_CONFIG.limits.enforceLimits },
      freeDailyTurns: { type: Number, default: DEFAULT_AI_CONFIG.limits.freeDailyTurns, min: 0 },
      premiumDailyTurns: { type: Number, default: DEFAULT_AI_CONFIG.limits.premiumDailyTurns, min: 0 },
      dailyCostCapUsd: { type: Number, default: DEFAULT_AI_CONFIG.limits.dailyCostCapUsd, min: 0 },
      rpmPerUser: { type: Number, default: DEFAULT_AI_CONFIG.limits.rpmPerUser, min: 1 },
      maxMessageChars: { type: Number, default: DEFAULT_AI_CONFIG.limits.maxMessageChars, min: 10 },
    },
    pricing: {
      inputPerMillionUsd: { type: Number, default: DEFAULT_AI_CONFIG.pricing.inputPerMillionUsd, min: 0 },
      outputPerMillionUsd: { type: Number, default: DEFAULT_AI_CONFIG.pricing.outputPerMillionUsd, min: 0 },
    },
    updatedBy: { type: String, default: "", trim: true, maxlength: 128 },
  },
  { timestamps: true }
);

aiConfigSchema.index({ updatedAt: -1 });

export default mongoose.models.AiConfig || mongoose.model("AiConfig", aiConfigSchema);
