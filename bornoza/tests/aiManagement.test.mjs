import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  AI_PROVIDERS,
  DEFAULT_AI_CONFIG,
  buildChatGrammarSystemPrompt,
  buildDefaultAiConfig,
  buildSpeakingSystemPrompt,
  calculateEstimatedCostUsd,
  classifyAiHttpError,
  dedupeTrailingUserHistory,
  evaluateQuotaDecision,
  extractTokenUsage,
  getProviderKeyStatuses,
  isAiProviderConfigured,
  lookupModelPricing,
  normalizeAiConfigPatch,
  resolveProviderApiKey,
} from "../src/lib/aiConfigUtils.js";
import {
  normalizeSpeakingModelOutput,
  parseAiJsonObject,
} from "../src/lib/speakingJson.js";

test("buildDefaultAiConfig uses env defaults and never exposes API keys", () => {
  const cfg = buildDefaultAiConfig({
    AI_PROVIDER: "groq",
    AI_MODEL: "llama-3.3-70b-versatile",
    AI_API_KEY: "super-secret-key",
  });
  assert.equal(cfg.provider, "groq");
  assert.equal(cfg.model, "llama-3.3-70b-versatile");
  assert.equal(cfg.isEnabled, true);
  assert.equal("AI_API_KEY" in cfg, false);
  assert.equal("apiKey" in cfg, false);
});

test("normalizeAiConfigPatch validates provider, clamps numeric settings, and updates pricing on model switch", () => {
  const base = buildDefaultAiConfig({});
  const updated = normalizeAiConfigPatch(base, {
    provider: "anthropic",
    model: "claude-sonnet-4-5",
    temperature: 2.5,
    maxOutputTokens: 99999,
    requestTimeoutMs: 100,
    conversation: {
      maxHistoryTurns: 100,
      replyMaxSentences: 0,
      defaultTopic: "Job Interviews",
      defaultLevel: "advanced",
      autoCorrectGrammar: false,
    },
    limits: {
      freeDailyTurns: 30,
      premiumDailyTurns: 400,
      dailyCostCapUsd: 12.5,
      rpmPerUser: 15,
      maxMessageChars: 900,
    },
  });

  assert.equal(updated.provider, "anthropic");
  assert.equal(updated.model, "claude-sonnet-4-5");
  assert.equal(updated.temperature, 1.5);
  assert.equal(updated.maxOutputTokens, 4096);
  assert.equal(updated.requestTimeoutMs, 5000);
  assert.equal(updated.conversation.maxHistoryTurns, 30);
  assert.equal(updated.conversation.replyMaxSentences, 1);
  assert.equal(updated.conversation.defaultTopic, "Job Interviews");
  assert.equal(updated.conversation.defaultLevel, "advanced");
  assert.equal(updated.conversation.autoCorrectGrammar, false);
  assert.equal(updated.limits.freeDailyTurns, 30);
  assert.equal(updated.limits.premiumDailyTurns, 400);
  assert.equal(updated.limits.dailyCostCapUsd, 12.5);
  assert.equal(updated.pricing.inputPerMillionUsd, 3.0);
  assert.equal(updated.pricing.outputPerMillionUsd, 15.0);

  assert.throws(
    () => normalizeAiConfigPatch(base, { provider: "invalid-provider" }),
    /Unsupported AI provider/i
  );
  assert.throws(
    () => normalizeAiConfigPatch(base, { model: "   " }),
    /Model ID cannot be empty/i
  );
});

test("buildSpeakingSystemPrompt and buildChatGrammarSystemPrompt inject custom instructions & toggles", () => {
  const cfg = normalizeAiConfigPatch(DEFAULT_AI_CONFIG, {
    instructions: {
      speakingBasePrompt: "Custom coach on {{topic}} ({{level}}): {{levelRule}} max {{replyMaxSentences}}.",
      intermediateRule: "Use practical office expressions.",
      chatGrammarPrompt: "Be super gentle with learners.",
    },
    conversation: {
      replyMaxSentences: 2,
      includeBanglaExplanation: false,
    },
  });

  const speakingPrompt = buildSpeakingSystemPrompt(cfg, { level: "intermediate", topic: "Workplace" });
  assert.equal(speakingPrompt.includes("Custom coach on Workplace (intermediate): Use practical office expressions. max 2."), true);
  assert.equal(speakingPrompt.includes("short, simple explanation in English"), true);
  assert.equal(speakingPrompt.includes('"correction"'), true);

  const chatPrompt = buildChatGrammarSystemPrompt(cfg);
  assert.equal(chatPrompt.includes("Be super gentle with learners."), true);
  assert.equal(chatPrompt.includes("1 short sentence in simple English"), true);
});

test("extractTokenUsage and calculateEstimatedCostUsd handle Gemini, Groq, Anthropic, and fallback", () => {
  const geminiUsage = extractTokenUsage("gemini", {
    usageMetadata: { promptTokenCount: 1200, candidatesTokenCount: 300 },
  });
  assert.deepEqual(geminiUsage, { promptTokens: 1200, completionTokens: 300, totalTokens: 1500 });

  const groqUsage = extractTokenUsage("groq", {
    usage: { prompt_tokens: 500, completion_tokens: 150 },
  });
  assert.deepEqual(groqUsage, { promptTokens: 500, completionTokens: 150, totalTokens: 650 });

  const anthropicUsage = extractTokenUsage("anthropic", {
    usage: { input_tokens: 1000, output_tokens: 250 },
  });
  assert.deepEqual(anthropicUsage, { promptTokens: 1000, completionTokens: 250, totalTokens: 1250 });

  const fallback = extractTokenUsage("gemini", null, "12345678", "1234");
  assert.deepEqual(fallback, { promptTokens: 2, completionTokens: 1, totalTokens: 3 });

  const cost = calculateEstimatedCostUsd({
    provider: "gemini",
    model: "gemini-2.0-flash",
    promptTokens: 1_000_000,
    completionTokens: 1_000_000,
  });
  assert.equal(cost, 0.5); // 0.10 + 0.40
  assert.equal(AI_PROVIDERS.includes("gemini"), true);
  assert.equal(lookupModelPricing("groq", "llama-3.1-8b-instant").inputPerMillionUsd, 0.05);
});

test("evaluateQuotaDecision enforces global pause, feature toggles, cost cap, and free vs premium limits", () => {
  const paused = evaluateQuotaDecision({
    config: { ...DEFAULT_AI_CONFIG, isEnabled: false },
    feature: "speaking_turn",
  });
  assert.equal(paused.allowed, false);
  assert.equal(paused.statusCode, 503);
  assert.equal(paused.code, "AI_DISABLED");

  const featureOff = evaluateQuotaDecision({
    config: {
      ...DEFAULT_AI_CONFIG,
      conversation: { ...DEFAULT_AI_CONFIG.conversation, chatGrammarEnabled: false },
    },
    feature: "chat_grammar",
  });
  assert.equal(featureOff.allowed, false);
  assert.equal(featureOff.code, "AI_FEATURE_DISABLED");

  const budgetHit = evaluateQuotaDecision({
    config: DEFAULT_AI_CONFIG,
    feature: "speaking_turn",
    todayTotalCostUsd: 25.01,
  });
  assert.equal(budgetHit.allowed, false);
  assert.equal(budgetHit.statusCode, 429);
  assert.equal(budgetHit.code, "AI_DAILY_BUDGET_REACHED");

  const freeHit = evaluateQuotaDecision({
    config: DEFAULT_AI_CONFIG,
    feature: "speaking_turn",
    userIsPremium: false,
    userTodayCalls: 20,
    todayTotalCostUsd: 1.0,
  });
  assert.equal(freeHit.allowed, false);
  assert.equal(freeHit.code, "AI_DAILY_LIMIT_REACHED");

  const premiumOk = evaluateQuotaDecision({
    config: DEFAULT_AI_CONFIG,
    feature: "speaking_turn",
    userIsPremium: true,
    userTodayCalls: 20,
    todayTotalCostUsd: 1.0,
  });
  assert.equal(premiumOk.allowed, true);
});

test("Admin AI route uses withAdmin guard and never reads client-sent secret keys", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const handlerPath = path.join(root, "src/lib/handlers/admin.handlers.js");
  const routePath = path.join(root, "src/app/api/admin/ai/route.js");
  const handlerSrc = fs.readFileSync(handlerPath, "utf8");
  const routeSrc = fs.readFileSync(routePath, "utf8");
  assert.equal(routeSrc.includes("getAdminAi"), true);
  assert.equal(handlerSrc.includes("withAdmin("), true);
  assert.equal(handlerSrc.includes("AI_API_KEY"), false);
});

test("normalizeSpeakingModelOutput recovers truncated JSON with escaped Bangla text", () => {
  const truncatedRaw = `{
  "reply": "I think you mean you wake up and brush your teeth! What do you eat for breakfast?",
  "correction": {
    "hasMistake": true,
    "original": "I get a really in the morning and press my trip",
    "corrected": "I get up early in the morning and brush my teeth.",
    "explanationBn": "\\u09b8\\u0995\\u09be\\u09b2\\u09c7 \\u0998\\u09c1\\u09ae \\u09a5\\u09c7\\u0995\\u09c7 \\u0993\\u09a0\\u09be 'get up'\\u0964\\u09b`;

  const result = normalizeSpeakingModelOutput({
    raw: truncatedRaw,
    originalMessage: "I get a really in the morning and press my trip",
    allowCorrection: true,
  });

  assert.equal(
    result.reply,
    "I think you mean you wake up and brush your teeth! What do you eat for breakfast?"
  );
  assert.equal(result.correction.hasMistake, true);
  assert.equal(result.correction.corrected, "I get up early in the morning and brush my teeth.");
  assert.equal(result.correction.explanationBn.includes("সকালে"), true);
  assert.equal(result.correction.explanationBn.includes("\\u09"), false);
});

test("parseAiJsonObject repairs fenced and truncated chat grammar JSON", () => {
  const fencedTruncated = '```json\n{"hasMistake": true, "correctedText": "I feel like going", "explanationBn": "ঠিক বাক্য: I feel like going';
  const parsed = parseAiJsonObject(fencedTruncated);
  assert.equal(parsed.hasMistake, true);
  assert.equal(parsed.correctedText, "I feel like going");
  assert.equal(parsed.explanationBn, "ঠিক বাক্য: I feel like going");
});

test("resolveProviderApiKey resolves separate Vercel env keys per provider without cross-provider leakage", () => {
  const env = {
    GEMINI_API_KEY: "AIza-gemini-test-key",
    GROQ_API_KEY: "gsk_groq_test_key",
    ANTHROPIC_API_KEY: "sk-ant-claude-test-key",
    XAI_API_KEY: "xai-grok-test-key",
    OPENROUTER_API_KEY: "sk-or-openrouter-test-key",
    OPENAI_API_KEY: "sk-proj-openai-test-key",
  };

  assert.equal(resolveProviderApiKey("gemini", env), "AIza-gemini-test-key");
  assert.equal(resolveProviderApiKey("groq", env), "gsk_groq_test_key");
  assert.equal(resolveProviderApiKey("anthropic", env), "sk-ant-claude-test-key");
  assert.equal(resolveProviderApiKey("xai", env), "xai-grok-test-key");
  assert.equal(resolveProviderApiKey("grok", env), "xai-grok-test-key");
  assert.equal(resolveProviderApiKey("openrouter", env), "sk-or-openrouter-test-key");
  assert.equal(resolveProviderApiKey("openai", env), "sk-proj-openai-test-key");

  // Alias keys work too (e.g. GROK_API_KEY, GOOGLE_API_KEY)
  assert.equal(resolveProviderApiKey("xai", { GROK_API_KEY: "xai-alias" }), "xai-alias");
  assert.equal(resolveProviderApiKey("gemini", { GOOGLE_API_KEY: "AIza-google" }), "AIza-google");

  // Prefix isolation prevents sending a Gemini AI_API_KEY to Anthropic/Grok
  const legacyGeminiOnly = { AI_API_KEY: "AIza-legacy-gemini" };
  assert.equal(isAiProviderConfigured("gemini", legacyGeminiOnly), true);
  assert.equal(isAiProviderConfigured("anthropic", legacyGeminiOnly), false);
  assert.equal(isAiProviderConfigured("xai", legacyGeminiOnly), false);

  // Key status helper never exposes actual API key strings
  const statuses = getProviderKeyStatuses(env);
  const serialized = JSON.stringify(statuses);
  for (const secret of Object.values(env)) {
    assert.equal(serialized.includes(secret), false);
  }
  assert.equal(statuses.openrouter.configured, true);
  assert.equal(statuses.openrouter.envVar, "OPENROUTER_API_KEY");
});

test("xai, openrouter, and openai providers normalize cleanly and extract OpenAI-style usage", () => {
  const base = buildDefaultAiConfig({});
  const openrouterCfg = normalizeAiConfigPatch(base, {
    provider: "openrouter",
    model: "google/gemini-2.0-flash-exp:free",
  });
  assert.equal(openrouterCfg.provider, "openrouter");
  assert.equal(openrouterCfg.pricing.inputPerMillionUsd, 0);
  assert.equal(openrouterCfg.pricing.outputPerMillionUsd, 0);

  const grokCfg = normalizeAiConfigPatch(base, {
    provider: "grok", // alias normalizes to xai
    model: "grok-3-mini",
  });
  assert.equal(grokCfg.provider, "xai");
  assert.equal(grokCfg.model, "grok-3-mini");

  const xaiUsage = extractTokenUsage("xai", {
    usage: { prompt_tokens: 320, completion_tokens: 80 },
  });
  assert.deepEqual(xaiUsage, { promptTokens: 320, completionTokens: 80, totalTokens: 400 });

  assert.equal(AI_PROVIDERS.includes("xai"), true);
  assert.equal(AI_PROVIDERS.includes("openrouter"), true);
  assert.equal(AI_PROVIDERS.includes("openai"), true);
});

test("classifyAiHttpError maps invalid API keys and retired models clearly instead of opaque 502", () => {
  const badKey = classifyAiHttpError(
    400,
    JSON.stringify({
      error: {
        code: 400,
        message: "API key not valid. Please pass a valid API key.",
        status: "INVALID_ARGUMENT",
      },
    })
  );
  assert.equal(badKey.statusCode, 503);
  assert.equal(badKey.code, "AI_NOT_CONFIGURED");
  assert.equal(badKey.message.includes("AIza"), true);

  const missingModel = classifyAiHttpError(
    404,
    JSON.stringify({
      error: {
        code: 404,
        message: "models/gemini-2.0-flash is not found for API version v1beta",
        status: "NOT_FOUND",
      },
    })
  );
  assert.equal(missingModel.code, "AI_MODEL_UNAVAILABLE");
  assert.equal(missingModel.isModelUnavailable, true);

  const thinkingErr = classifyAiHttpError(
    400,
    JSON.stringify({
      error: {
        message: "Thinking budget is not supported for this model",
      },
    })
  );
  assert.equal(thinkingErr.isGeminiConfigRetryable, true);
});

test("dedupeTrailingUserHistory prevents duplicate consecutive user turn before appending message", () => {
  const deduped = dedupeTrailingUserHistory(
    [
      { role: "user", content: "Hi" },
      { role: "assistant", content: "Hello!" },
      { role: "user", content: "Hello" },
    ],
    "Hello",
    10
  );
  assert.deepEqual(deduped, [
    { role: "user", content: "Hi" },
    { role: "assistant", content: "Hello!" },
  ]);

  const untouched = dedupeTrailingUserHistory(
    [{ role: "assistant", content: "Welcome!" }],
    "Hello",
    10
  );
  assert.deepEqual(untouched, [{ role: "assistant", content: "Welcome!" }]);
});

test("SpeakingPage keeps min-w-0 composer input and Speaking Studio vibe controls", () => {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
  const speakingSrc = fs.readFileSync(path.join(root, "src/features/dashboard/SpeakingPage.jsx"), "utf8");
  const providerSrc = fs.readFileSync(path.join(root, "src/lib/aiProvider.js"), "utf8");
  assert.equal(speakingSrc.includes("min-w-0 flex-1"), true);
  assert.equal(speakingSrc.includes("AI Speaking Studio"), true);
  assert.equal(speakingSrc.includes("Quick Conversation Starters"), true);
  assert.equal(providerSrc.includes("gemini-2.5-flash"), true);
});


