export const AI_PROVIDERS = ["gemini", "groq", "anthropic", "xai", "openrouter", "openai"];

export const PROVIDER_KEY_ENV_MAP = {
  gemini: { primary: "GEMINI_API_KEY", aliases: ["GOOGLE_GEMINI_API_KEY", "GOOGLE_API_KEY"] },
  groq: { primary: "GROQ_API_KEY", aliases: [] },
  anthropic: { primary: "ANTHROPIC_API_KEY", aliases: ["CLAUDE_API_KEY"] },
  xai: { primary: "XAI_API_KEY", aliases: ["GROK_API_KEY"] },
  openrouter: { primary: "OPENROUTER_API_KEY", aliases: [] },
  openai: { primary: "OPENAI_API_KEY", aliases: [] },
};

export const PROVIDER_CATALOG = {
  gemini: {
    label: "Google Gemini",
    envVar: "GEMINI_API_KEY",
    supportsFreeTier: true,
    defaultModel: "gemini-2.5-flash",
    models: [
      { id: "gemini-2.5-flash", label: "Gemini 2.5 Flash", inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
      { id: "gemini-2.0-flash", label: "Gemini 2.0 Flash", inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 },
      { id: "gemini-2.5-pro", label: "Gemini 2.5 Pro", inputPerMillionUsd: 1.25, outputPerMillionUsd: 10.0 },
      { id: "gemini-1.5-flash", label: "Gemini 1.5 Flash", inputPerMillionUsd: 0.075, outputPerMillionUsd: 0.3 },
    ],
  },
  groq: {
    label: "Groq Cloud",
    envVar: "GROQ_API_KEY",
    supportsFreeTier: true,
    defaultModel: "llama-3.3-70b-versatile",
    models: [
      { id: "llama-3.3-70b-versatile", label: "Llama 3.3 70B Versatile", inputPerMillionUsd: 0.59, outputPerMillionUsd: 0.79 },
      { id: "llama-3.1-8b-instant", label: "Llama 3.1 8B Instant", inputPerMillionUsd: 0.05, outputPerMillionUsd: 0.08 },
      { id: "meta-llama/llama-4-scout-17b-16e-instruct", label: "Llama 4 Scout 17B", inputPerMillionUsd: 0.11, outputPerMillionUsd: 0.34 },
    ],
  },
  openrouter: {
    label: "OpenRouter (Free/All)",
    envVar: "OPENROUTER_API_KEY",
    supportsFreeTier: true,
    defaultModel: "google/gemini-2.0-flash-exp:free",
    models: [
      { id: "google/gemini-2.0-flash-exp:free", label: "Gemini 2.0 Flash (Free)", inputPerMillionUsd: 0.0, outputPerMillionUsd: 0.0 },
      { id: "meta-llama/llama-3.3-70b-instruct:free", label: "Llama 3.3 70B (Free)", inputPerMillionUsd: 0.0, outputPerMillionUsd: 0.0 },
      { id: "deepseek/deepseek-chat-v3-0324:free", label: "DeepSeek V3 (Free)", inputPerMillionUsd: 0.0, outputPerMillionUsd: 0.0 },
      { id: "anthropic/claude-3.5-haiku", label: "Claude 3.5 Haiku (OR)", inputPerMillionUsd: 0.8, outputPerMillionUsd: 4.0 },
    ],
  },
  xai: {
    label: "xAI Grok",
    envVar: "XAI_API_KEY",
    supportsFreeTier: false,
    defaultModel: "grok-3-mini",
    models: [
      { id: "grok-3-mini", label: "Grok 3 Mini", inputPerMillionUsd: 0.3, outputPerMillionUsd: 0.5 },
      { id: "grok-3-fast", label: "Grok 3 Fast", inputPerMillionUsd: 5.0, outputPerMillionUsd: 25.0 },
      { id: "grok-2-vision-1212", label: "Grok 2 Vision", inputPerMillionUsd: 2.0, outputPerMillionUsd: 10.0 },
    ],
  },
  anthropic: {
    label: "Anthropic Claude",
    envVar: "ANTHROPIC_API_KEY",
    supportsFreeTier: false,
    defaultModel: "claude-haiku-4-5-20251001",
    models: [
      { id: "claude-haiku-4-5-20251001", label: "Claude Haiku 4.5", inputPerMillionUsd: 0.8, outputPerMillionUsd: 4.0 },
      { id: "claude-sonnet-4-5", label: "Claude Sonnet 4.5", inputPerMillionUsd: 3.0, outputPerMillionUsd: 15.0 },
      { id: "claude-3-5-haiku-latest", label: "Claude 3.5 Haiku", inputPerMillionUsd: 0.8, outputPerMillionUsd: 4.0 },
    ],
  },
  openai: {
    label: "OpenAI",
    envVar: "OPENAI_API_KEY",
    supportsFreeTier: false,
    defaultModel: "gpt-4o-mini",
    models: [
      { id: "gpt-4o-mini", label: "GPT-4o Mini", inputPerMillionUsd: 0.15, outputPerMillionUsd: 0.6 },
      { id: "gpt-4.1-mini", label: "GPT-4.1 Mini", inputPerMillionUsd: 0.4, outputPerMillionUsd: 1.6 },
      { id: "gpt-4o", label: "GPT-4o", inputPerMillionUsd: 2.5, outputPerMillionUsd: 10.0 },
    ],
  },
};

export function normalizeAiProviderId(rawProvider) {
  const cleaned = String(rawProvider || "").trim().toLowerCase();
  if (cleaned === "grok") return "xai";
  if (cleaned === "claude") return "anthropic";
  return cleaned;
}

function detectProviderFromKeyPrefix(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) return null;
  if (key.startsWith("AIza")) return "gemini";
  if (key.startsWith("gsk_")) return "groq";
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("xai-")) return "xai";
  if (key.startsWith("sk-or-")) return "openrouter";
  return null;
}

export function getProviderPrimaryEnvVar(provider) {
  const normalized = normalizeAiProviderId(provider) || "gemini";
  return PROVIDER_KEY_ENV_MAP[normalized]?.primary || "AI_API_KEY";
}

export function resolveProviderApiKey(provider, env = process.env) {
  const normalized = normalizeAiProviderId(provider) || "gemini";
  const mapping = PROVIDER_KEY_ENV_MAP[normalized];
  if (mapping && env && typeof env === "object") {
    const candidates = [mapping.primary, ...(mapping.aliases || [])];
    for (const envName of candidates) {
      const val = String(env[envName] || "").trim();
      if (val) return val;
    }
  }

  // Backward-compatible fallback for legacy single AI_API_KEY deployments.
  const sharedKey = String(env?.AI_API_KEY || "").trim();
  if (!sharedKey) return "";

  const detectedProvider = detectProviderFromKeyPrefix(sharedKey);
  if (detectedProvider) {
    return detectedProvider === normalized ? sharedKey : "";
  }

  const rawEnvProvider = normalizeAiProviderId(env?.AI_PROVIDER);
  if (rawEnvProvider && AI_PROVIDERS.includes(rawEnvProvider)) {
    return rawEnvProvider === normalized ? sharedKey : "";
  }

  return sharedKey;
}

export function isAiProviderConfigured(provider, env = process.env) {
  return Boolean(resolveProviderApiKey(provider, env));
}

export function hasAnyAiProviderKey(env = process.env) {
  return AI_PROVIDERS.some((provider) => isAiProviderConfigured(provider, env));
}

export function getProviderKeyStatuses(env = process.env) {
  const statuses = {};
  for (const id of AI_PROVIDERS) {
    const mapping = PROVIDER_KEY_ENV_MAP[id];
    statuses[id] = {
      configured: isAiProviderConfigured(id, env),
      envVar: mapping.primary,
      aliases: [...mapping.aliases],
    };
  }
  return statuses;
}

export const SPEAKING_TOPICS = [
  "Daily Life",
  "Self Introduction",
  "Family",
  "Education",
  "Shopping",
  "Travel",
  "Food",
  "Job Interviews",
  "Workplace",
  "Social Communication",
  "Business Communication",
];

export const AI_FEATURE_LABELS = {
  speaking_turn: "AI Speaking Partner",
  speaking_eval: "Speaking Evaluation",
  chat_grammar: "Chat Grammar Check",
  vocab_sentence: "Vocab Sentence Check",
  chat_ocr: "Handwriting OCR",
};

export const DEFAULT_AI_CONFIG = {
  isEnabled: true,
  provider: "gemini",
  model: "gemini-2.5-flash",
  temperature: 0.6,
  maxOutputTokens: 500,
  requestTimeoutMs: 25_000,
  instructions: {
    speakingBasePrompt:
      'You are "English AI", a friendly English speaking partner for Bangla-speaking learners.\nTopic: {{topic}}. Student level: {{level}}.\n{{levelRule}}\n\nEach turn, do two jobs:\n1. Reply naturally to the student in 1-{{replyMaxSentences}} short sentences and end with ONE easy question to keep the conversation going.\n2. Check the student\'s LAST message for grammar, tense, article, preposition or word-order mistakes.\n   The message comes from speech-to-text, so IGNORE capitalization and punctuation. Do not mark a sentence wrong for style only.',
    beginnerRule:
      "Use very simple words and short sentences (max 12 words). Speak slowly and clearly.",
    intermediateRule:
      "Use everyday English with natural sentences. Introduce one useful new word or phrase sometimes.",
    advancedRule:
      "Use natural, rich English with idioms and longer sentences. Challenge the student a little.",
    chatGrammarPrompt:
      "You are a helpful English grammar corrector for Bengali-speaking students chatting in an English practice room.\nCheck the student's chat message for spelling mistakes, wrong verb forms, missing/wrong prepositions, tense errors, or unnatural grammar.\nKeep the student's intended meaning and casual chat tone. Do NOT change messages just for formality or missing trailing punctuation.",
    vocabSentencePrompt:
      'You are a friendly English teacher for Bengali-speaking beginners.\nEvaluate the student\'s English sentence using the target word "{{word}}" (Bengali meaning: "{{meaning}}").',
    speakingEvalPrompt:
      'You are "English AI", an encouraging spoken-English coach for Bengali learners.\nEvaluate the student\'s spoken transcript. Target words to practice: {{words}}.\nIgnore missing punctuation from speech-to-text.',
  },
  conversation: {
    maxHistoryTurns: 10,
    replyMaxSentences: 3,
    defaultTopic: "Daily Life",
    defaultLevel: "beginner",
    autoCorrectGrammar: true,
    includeBanglaExplanation: true,
    speakingEnabled: true,
    chatGrammarEnabled: true,
    vocabEvalEnabled: true,
  },
  limits: {
    enforceLimits: true,
    freeDailyTurns: 20,
    premiumDailyTurns: 200,
    dailyCostCapUsd: 25.0,
    rpmPerUser: 20,
    maxMessageChars: 500,
  },
  pricing: {
    inputPerMillionUsd: 0.1,
    outputPerMillionUsd: 0.4,
  },
};

export function resolveEnvDefaultProviderAndModel(env = process.env) {
  const rawProvider = normalizeAiProviderId(env?.AI_PROVIDER || "gemini");
  const provider = AI_PROVIDERS.includes(rawProvider) ? rawProvider : "gemini";
  const catalog = PROVIDER_CATALOG[provider] || PROVIDER_CATALOG.gemini;
  const rawModel = String(env?.AI_MODEL || "").trim();
  const model = rawModel || catalog.defaultModel;
  const modelEntry = catalog.models.find((m) => m.id === model);
  return {
    provider,
    model,
    inputPerMillionUsd: modelEntry ? modelEntry.inputPerMillionUsd : 0.1,
    outputPerMillionUsd: modelEntry ? modelEntry.outputPerMillionUsd : 0.4,
    apiKeyConfigured: isAiProviderConfigured(provider, env),
  };
}

export function buildDefaultAiConfig(env = process.env) {
  const envDefaults = resolveEnvDefaultProviderAndModel(env);
  return {
    ...DEFAULT_AI_CONFIG,
    provider: envDefaults.provider,
    model: envDefaults.model,
    instructions: { ...DEFAULT_AI_CONFIG.instructions },
    conversation: { ...DEFAULT_AI_CONFIG.conversation },
    limits: { ...DEFAULT_AI_CONFIG.limits },
    pricing: {
      inputPerMillionUsd: envDefaults.inputPerMillionUsd,
      outputPerMillionUsd: envDefaults.outputPerMillionUsd,
    },
  };
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function clampInt(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, Math.round(n)));
}

function cleanText(value, fallback, maxLen = 4000) {
  if (typeof value !== "string") return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

export function lookupModelPricing(provider, model) {
  const normalized = normalizeAiProviderId(provider);
  const catalog = PROVIDER_CATALOG[normalized];
  if (!catalog) return { inputPerMillionUsd: 0.1, outputPerMillionUsd: 0.4 };
  const found = catalog.models.find((m) => m.id === model);
  if (found) {
    return {
      inputPerMillionUsd: found.inputPerMillionUsd,
      outputPerMillionUsd: found.outputPerMillionUsd,
    };
  }
  const fallback = catalog.models[0];
  return {
    inputPerMillionUsd: fallback?.inputPerMillionUsd ?? 0.1,
    outputPerMillionUsd: fallback?.outputPerMillionUsd ?? 0.4,
  };
}

export function normalizeAiConfigPatch(currentConfig, patch = {}, env = process.env) {
  const base = currentConfig ? { ...buildDefaultAiConfig(env), ...currentConfig } : buildDefaultAiConfig(env);
  const nextProviderRaw = patch.provider !== undefined ? normalizeAiProviderId(patch.provider) : normalizeAiProviderId(base.provider);
  if (!AI_PROVIDERS.includes(nextProviderRaw)) {
    throw new Error(`Unsupported AI provider "${nextProviderRaw}". Allowed: ${AI_PROVIDERS.join(", ")}.`);
  }
  const providerChanged = nextProviderRaw !== base.provider;
  const catalog = PROVIDER_CATALOG[nextProviderRaw];

  let nextModel = base.model;
  if (patch.model !== undefined) {
    const trimmedModel = String(patch.model || "").trim();
    if (!trimmedModel) {
      throw new Error("Model ID cannot be empty.");
    }
    if (trimmedModel.length > 120) {
      throw new Error("Model ID must be 120 characters or fewer.");
    }
    nextModel = trimmedModel;
  } else if (providerChanged) {
    nextModel = catalog.defaultModel;
  }

  const instrPatch = patch.instructions && typeof patch.instructions === "object" ? patch.instructions : {};
  const convPatch = patch.conversation && typeof patch.conversation === "object" ? patch.conversation : {};
  const limitsPatch = patch.limits && typeof patch.limits === "object" ? patch.limits : {};
  const pricingPatch = patch.pricing && typeof patch.pricing === "object" ? patch.pricing : {};

  const autoPricing = lookupModelPricing(nextProviderRaw, nextModel);
  const modelChanged = nextModel !== base.model || providerChanged;

  const nextLevel = convPatch.defaultLevel !== undefined
    ? String(convPatch.defaultLevel || "").trim().toLowerCase()
    : base.conversation.defaultLevel;
  const safeLevel = ["beginner", "intermediate", "advanced"].includes(nextLevel)
    ? nextLevel
    : "beginner";

  const nextTopic = convPatch.defaultTopic !== undefined
    ? String(convPatch.defaultTopic || "").trim()
    : base.conversation.defaultTopic;
  const safeTopic = SPEAKING_TOPICS.includes(nextTopic) ? nextTopic : "Daily Life";

  return {
    isEnabled: patch.isEnabled !== undefined ? Boolean(patch.isEnabled) : Boolean(base.isEnabled),
    provider: nextProviderRaw,
    model: nextModel,
    temperature: Number(
      clampNumber(
        patch.temperature !== undefined ? patch.temperature : base.temperature,
        0.0,
        1.5,
        0.6
      ).toFixed(2)
    ),
    maxOutputTokens: clampInt(
      patch.maxOutputTokens !== undefined ? patch.maxOutputTokens : base.maxOutputTokens,
      64,
      4096,
      500
    ),
    requestTimeoutMs: clampInt(
      patch.requestTimeoutMs !== undefined ? patch.requestTimeoutMs : base.requestTimeoutMs,
      5000,
      60000,
      25000
    ),
    instructions: {
      speakingBasePrompt: cleanText(
        instrPatch.speakingBasePrompt,
        base.instructions.speakingBasePrompt,
        3500
      ),
      beginnerRule: cleanText(instrPatch.beginnerRule, base.instructions.beginnerRule, 800),
      intermediateRule: cleanText(instrPatch.intermediateRule, base.instructions.intermediateRule, 800),
      advancedRule: cleanText(instrPatch.advancedRule, base.instructions.advancedRule, 800),
      chatGrammarPrompt: cleanText(instrPatch.chatGrammarPrompt, base.instructions.chatGrammarPrompt, 2500),
      vocabSentencePrompt: cleanText(instrPatch.vocabSentencePrompt, base.instructions.vocabSentencePrompt, 1500),
      speakingEvalPrompt: cleanText(instrPatch.speakingEvalPrompt, base.instructions.speakingEvalPrompt, 1500),
    },
    conversation: {
      maxHistoryTurns: clampInt(
        convPatch.maxHistoryTurns !== undefined ? convPatch.maxHistoryTurns : base.conversation.maxHistoryTurns,
        1,
        30,
        10
      ),
      replyMaxSentences: clampInt(
        convPatch.replyMaxSentences !== undefined ? convPatch.replyMaxSentences : base.conversation.replyMaxSentences,
        1,
        6,
        3
      ),
      defaultTopic: safeTopic,
      defaultLevel: safeLevel,
      autoCorrectGrammar:
        convPatch.autoCorrectGrammar !== undefined
          ? Boolean(convPatch.autoCorrectGrammar)
          : Boolean(base.conversation.autoCorrectGrammar),
      includeBanglaExplanation:
        convPatch.includeBanglaExplanation !== undefined
          ? Boolean(convPatch.includeBanglaExplanation)
          : Boolean(base.conversation.includeBanglaExplanation),
      speakingEnabled:
        convPatch.speakingEnabled !== undefined
          ? Boolean(convPatch.speakingEnabled)
          : Boolean(base.conversation.speakingEnabled),
      chatGrammarEnabled:
        convPatch.chatGrammarEnabled !== undefined
          ? Boolean(convPatch.chatGrammarEnabled)
          : Boolean(base.conversation.chatGrammarEnabled),
      vocabEvalEnabled:
        convPatch.vocabEvalEnabled !== undefined
          ? Boolean(convPatch.vocabEvalEnabled)
          : Boolean(base.conversation.vocabEvalEnabled),
    },
    limits: {
      enforceLimits:
        limitsPatch.enforceLimits !== undefined
          ? Boolean(limitsPatch.enforceLimits)
          : Boolean(base.limits.enforceLimits),
      freeDailyTurns: clampInt(
        limitsPatch.freeDailyTurns !== undefined ? limitsPatch.freeDailyTurns : base.limits.freeDailyTurns,
        0,
        50000,
        20
      ),
      premiumDailyTurns: clampInt(
        limitsPatch.premiumDailyTurns !== undefined ? limitsPatch.premiumDailyTurns : base.limits.premiumDailyTurns,
        0,
        50000,
        200
      ),
      dailyCostCapUsd: Number(
        clampNumber(
          limitsPatch.dailyCostCapUsd !== undefined ? limitsPatch.dailyCostCapUsd : base.limits.dailyCostCapUsd,
          0,
          10000,
          25
        ).toFixed(2)
      ),
      rpmPerUser: clampInt(
        limitsPatch.rpmPerUser !== undefined ? limitsPatch.rpmPerUser : base.limits.rpmPerUser,
        1,
        300,
        20
      ),
      maxMessageChars: clampInt(
        limitsPatch.maxMessageChars !== undefined ? limitsPatch.maxMessageChars : base.limits.maxMessageChars,
        100,
        4000,
        500
      ),
    },
    pricing: {
      inputPerMillionUsd: Number(
        clampNumber(
          pricingPatch.inputPerMillionUsd !== undefined
            ? pricingPatch.inputPerMillionUsd
            : modelChanged
              ? autoPricing.inputPerMillionUsd
              : base.pricing.inputPerMillionUsd,
          0,
          500,
          autoPricing.inputPerMillionUsd
        ).toFixed(4)
      ),
      outputPerMillionUsd: Number(
        clampNumber(
          pricingPatch.outputPerMillionUsd !== undefined
            ? pricingPatch.outputPerMillionUsd
            : modelChanged
              ? autoPricing.outputPerMillionUsd
              : base.pricing.outputPerMillionUsd,
          0,
          500,
          autoPricing.outputPerMillionUsd
        ).toFixed(4)
      ),
    },
  };
}

export function buildSpeakingSystemPrompt(
  config,
  { level, topic, targetWords = [], targetPattern = "" }
) {
  const effective = config || DEFAULT_AI_CONFIG;
  const instr = effective.instructions || DEFAULT_AI_CONFIG.instructions;
  const conv = effective.conversation || DEFAULT_AI_CONFIG.conversation;
  const resolvedLevel = ["beginner", "intermediate", "advanced"].includes(level)
    ? level
    : conv.defaultLevel || "beginner";
  const resolvedTopic = topic || conv.defaultTopic || "Daily Life";
  const levelRuleMap = {
    beginner: instr.beginnerRule || DEFAULT_AI_CONFIG.instructions.beginnerRule,
    intermediate: instr.intermediateRule || DEFAULT_AI_CONFIG.instructions.intermediateRule,
    advanced: instr.advancedRule || DEFAULT_AI_CONFIG.instructions.advancedRule,
  };
  const levelRule = levelRuleMap[resolvedLevel];
  const replyMaxSentences = conv.replyMaxSentences || 3;

  let promptBody = String(instr.speakingBasePrompt || DEFAULT_AI_CONFIG.instructions.speakingBasePrompt)
    .replace(/\{\{topic\}\}/g, resolvedTopic)
    .replace(/\{\{level\}\}/g, resolvedLevel)
    .replace(/\{\{levelRule\}\}/g, levelRule)
    .replace(/\{\{replyMaxSentences\}\}/g, String(replyMaxSentences));

  if (!promptBody.includes(resolvedTopic)) {
    promptBody += `\nTopic: ${resolvedTopic}. Student level: ${resolvedLevel}.\n${levelRule}`;
  }

  const cleanTargets = Array.isArray(targetWords) ? targetWords.filter(Boolean).slice(0, 8) : [];
  if (cleanTargets.length > 0 || targetPattern) {
    promptBody += `\nLearner's active targets today:${
      cleanTargets.length > 0 ? ` vocabulary words [${cleanTargets.join(", ")}]` : ""
    }${targetPattern ? ` | spoken pattern "${targetPattern}"` : ""}. Encourage the learner to try using them naturally in your follow-up question.`;
  }

  const explanationInstruction = conv.includeBanglaExplanation !== false
    ? '"short, simple explanation in Bangla (empty string if no mistake)"'
    : '"short, simple explanation in English (empty string if no mistake)"';

  return `${promptBody}

Return ONLY valid JSON in exactly this shape:
{
  "reply": "your spoken reply in English",
  "correction": {
    "hasMistake": true or false,
    "original": "the student's sentence",
    "corrected": "the corrected sentence (empty string if no mistake)",
    "explanationBn": ${explanationInstruction}
  }
}
If the student's message is correct, set hasMistake to false and keep the other correction fields empty.
Write plain UTF-8 characters (never \\uXXXX escapes), keep explanationBn under 15 words, and never add text outside the JSON.`;
}

export function buildChatGrammarSystemPrompt(config) {
  const effective = config || DEFAULT_AI_CONFIG;
  const instr = effective.instructions || DEFAULT_AI_CONFIG.instructions;
  const conv = effective.conversation || DEFAULT_AI_CONFIG.conversation;
  const basePrompt = String(instr.chatGrammarPrompt || DEFAULT_AI_CONFIG.instructions.chatGrammarPrompt).trim();
  const explanationLine = conv.includeBanglaExplanation !== false
    ? '"explanationBn": "1 short sentence in simple Bangla explaining the fix (empty string if no mistake)"'
    : '"explanationBn": "1 short sentence in simple English explaining the fix (empty string if no mistake)"';

  return `${basePrompt}
Examples:
- "I foel like to go" -> "I feel like going"
- "Where are you live?" -> "Where do you live?"
- "Yes" -> no mistake.

Return ONLY valid JSON:
{
  "hasMistake": true or false,
  "correctedText": "natural corrected English sentence (empty string if no mistake)",
  ${explanationLine}
}`;
}

export function buildVocabSentenceSystemPrompt(
  config,
  { word = "", meaning = "", partOfSpeech = "", level = "" } = {}
) {
  const effective = config || DEFAULT_AI_CONFIG;
  const instr = effective.instructions || DEFAULT_AI_CONFIG.instructions;
  const conv = effective.conversation || DEFAULT_AI_CONFIG.conversation;

  const cleanWord = String(word || "").trim();
  const cleanMeaning = String(meaning || "").trim();
  const cleanPos = String(partOfSpeech || "").trim();
  const cleanLevel = String(level || "").trim();

  let basePrompt = String(
    instr.vocabSentencePrompt || DEFAULT_AI_CONFIG.instructions.vocabSentencePrompt
  )
    .replace(/\{\{word\}\}/g, cleanWord)
    .replace(/\{\{meaning\}\}/g, cleanMeaning)
    .trim();

  if (cleanWord && !basePrompt.includes(cleanWord)) {
    basePrompt += `\nTarget word: "${cleanWord}" (Bengali meaning: "${cleanMeaning}").`;
  }

  const metaParts = [];
  if (cleanPos) metaParts.push(`part of speech: ${cleanPos}`);
  if (cleanLevel) metaParts.push(`level: ${cleanLevel}`);
  const metaLine = metaParts.length ? `Word info: ${metaParts.join(", ")}.` : "";

  const banglaMode = conv.includeBanglaExplanation !== false;
  const feedbackInstruction = banglaMode
    ? '"1-2 short, encouraging sentences in simple Bangla (explain mistakes clearly if incorrect, or praise if correct)"'
    : '"1-2 short, encouraging sentences in simple English"';
  const issueMessageBnInstruction = banglaMode
    ? '"short, clear explanation of this mistake in simple Bangla"'
    : '"short explanation in English"';

  return `${basePrompt}
${metaLine}

Check the student's English sentence carefully for:
1. Target word usage: Did the student use "${cleanWord}" (or a valid grammatical inflection like plural/past/gerund) accurately and meaningfully?
2. English grammar & syntax: Check missing auxiliaries (do/does/did/am/is/are), wrong verb tense/forms, missing prepositions (e.g., "go to"), missing articles (a/an/the), subject-verb agreement, spelling, punctuation, and Bengali-to-English literal translation mistakes (for example, "I not have go teacher." is severely wrong and must be marked incorrect with low score).
3. Do NOT mark a valid, natural English sentence wrong over optional style preferences.

Return ONLY valid JSON matching this exact structure:
{
  "isCorrect": true or false,
  "containsWord": true or false,
  "score": 0-100 integer,
  "correctedSentence": "clean, natural, grammatically correct English sentence (keep the student's intended meaning)",
  "feedbackBn": ${feedbackInstruction},
  "issues": [
    {
      "category": "Grammar | Spelling | Word Usage | Meaning | Punctuation",
      "title": "short English issue title",
      "message": "concise English explanation",
      "messageBn": ${issueMessageBnInstruction},
      "original": "incorrect word or phrase from student's sentence",
      "suggestion": "corrected replacement",
      "severity": "error"
    }
  ]
}
If the sentence is completely correct and uses the target word naturally, set "isCorrect": true, "containsWord": true, "score": 100, and "issues": [].
If the sentence has any grammar, spelling, missing-word, or usage error, set "isCorrect": false, score appropriately below 95 (below 50 for broken grammar like "I not have go teacher."), and list concrete issues.
Write plain UTF-8 characters (never \\uXXXX escapes) and output nothing outside the JSON object.`;
}

export function extractTokenUsage(provider, rawResponse, fallbackInputText = "", fallbackOutputText = "") {
  let promptTokens = 0;
  let completionTokens = 0;
  const normalized = normalizeAiProviderId(provider);

  if (rawResponse && typeof rawResponse === "object") {
    if (normalized === "gemini" && rawResponse.usageMetadata) {
      promptTokens = Number(rawResponse.usageMetadata.promptTokenCount || 0);
      completionTokens = Number(rawResponse.usageMetadata.candidatesTokenCount || 0);
    } else if (
      ["groq", "xai", "openrouter", "openai"].includes(normalized) &&
      rawResponse.usage
    ) {
      promptTokens = Number(rawResponse.usage.prompt_tokens || 0);
      completionTokens = Number(rawResponse.usage.completion_tokens || 0);
    } else if (normalized === "anthropic" && rawResponse.usage) {
      promptTokens = Number(rawResponse.usage.input_tokens || 0);
      completionTokens = Number(rawResponse.usage.output_tokens || 0);
    }
  }

  if (!Number.isFinite(promptTokens) || promptTokens <= 0) {
    promptTokens = Math.max(1, Math.ceil(String(fallbackInputText || "").length / 4));
  }
  if (!Number.isFinite(completionTokens) || completionTokens < 0) {
    completionTokens = Math.ceil(String(fallbackOutputText || "").length / 4);
  }
  if (completionTokens === 0 && String(fallbackOutputText || "").length > 0) {
    completionTokens = Math.max(1, Math.ceil(String(fallbackOutputText || "").length / 4));
  }

  return {
    promptTokens: Math.round(promptTokens),
    completionTokens: Math.round(completionTokens),
    totalTokens: Math.round(promptTokens + completionTokens),
  };
}

export function calculateEstimatedCostUsd({
  provider,
  model,
  promptTokens = 0,
  completionTokens = 0,
  pricingOverride = null,
}) {
  const pricing =
    pricingOverride &&
    Number.isFinite(Number(pricingOverride.inputPerMillionUsd)) &&
    Number.isFinite(Number(pricingOverride.outputPerMillionUsd))
      ? pricingOverride
      : lookupModelPricing(provider, model);

  const inputCost = (Math.max(0, Number(promptTokens || 0)) / 1_000_000) * Number(pricing.inputPerMillionUsd || 0);
  const outputCost = (Math.max(0, Number(completionTokens || 0)) / 1_000_000) * Number(pricing.outputPerMillionUsd || 0);
  return Number((inputCost + outputCost).toFixed(6));
}

export function evaluateQuotaDecision({
  config,
  feature,
  userIsPremium = false,
  userTodayCalls = 0,
  todayTotalCostUsd = 0,
}) {
  const effective = config || DEFAULT_AI_CONFIG;
  if (effective.isEnabled === false) {
    return {
      allowed: false,
      statusCode: 503,
      code: "AI_DISABLED",
      message: "AI features are temporarily paused by the admin.",
    };
  }

  const conv = effective.conversation || {};
  if ((feature === "speaking_turn" || feature === "speaking_eval") && conv.speakingEnabled === false) {
    return {
      allowed: false,
      statusCode: 503,
      code: "AI_FEATURE_DISABLED",
      message: "AI speaking practice is currently paused by the admin",
    };
  }
  if ((feature === "chat_grammar" || feature === "chat_ocr") && conv.chatGrammarEnabled === false) {
    return {
      allowed: false,
      statusCode: 503,
      code: "AI_FEATURE_DISABLED",
      message: "AI chat grammar features are currently paused by the admin.",
    };
  }
  if (feature === "vocab_sentence" && conv.vocabEvalEnabled === false) {
    return {
      allowed: false,
      statusCode: 503,
      code: "AI_FEATURE_DISABLED",
      message: "AI vocabulary sentence evaluation is currently paused by the admin",
    };
  }

  const limits = effective.limits || DEFAULT_AI_CONFIG.limits;
  if (limits.enforceLimits === false) {
    return { allowed: true, statusCode: 200, code: null, message: null };
  }

  const costCap = Number(limits.dailyCostCapUsd || 0);
  if (costCap > 0 && Number(todayTotalCostUsd || 0) >= costCap) {
    return {
      allowed: false,
      statusCode: 429,
      code: "AI_DAILY_BUDGET_REACHED",
      message: "Daily AI budget cap has been reached. Please try again tomorrow or try premium.",
    };
  }

  const userDailyLimit = userIsPremium
    ? Number(limits.premiumDailyTurns ?? 200)
    : Number(limits.freeDailyTurns ?? 20);

  if (userDailyLimit > 0 && Number(userTodayCalls || 0) >= userDailyLimit) {
    return {
      allowed: false,
      statusCode: 429,
      code: "AI_DAILY_LIMIT_REACHED",
      message: userIsPremium
        ? `You have reached today's AI limit (${userDailyLimit} requests). Try again tomorrow or try premium`
        : `Daily free AI limit (${userDailyLimit} requests) reached. Upgrade or try again tomorrow.`,
    };
  }

  return { allowed: true, statusCode: 200, code: null, message: null };
}

export function classifyAiHttpError(status, rawErrText = "") {
  let upstreamMsg = "";
  let upstreamStatus = "";
  try {
    const parsed = JSON.parse(String(rawErrText || ""));
    upstreamMsg = String(parsed?.error?.message || parsed?.message || "").trim();
    upstreamStatus = String(parsed?.error?.status || parsed?.error?.code || "").trim();
  } catch {
    upstreamMsg = String(rawErrText || "");
  }

  const combined = `${upstreamStatus} ${upstreamMsg}`.toLowerCase();
  if (
    status === 401 ||
    status === 403 ||
    combined.includes("api_key_invalid") ||
    combined.includes("api key not valid") ||
    combined.includes("invalid api key") ||
    combined.includes("incorrect api key") ||
    combined.includes("permission_denied")
  ) {
    return {
      statusCode: 503,
      code: "AI_NOT_CONFIGURED",
      message:
        "AI API key was rejected by the provider. Set a valid key (Google AI Studio keys start with AIza...) in Vercel or switch provider in Admin AI Settings.",
      isModelUnavailable: false,
      isGeminiConfigRetryable: false,
      upstreamStatus,
      upstreamMsg: upstreamMsg.slice(0, 240),
    };
  }

  if (
    status === 404 ||
    combined.includes("is not found") ||
    combined.includes("not supported for generatecontent") ||
    combined.includes("model_not_found") ||
    combined.includes("does not exist")
  ) {
    return {
      statusCode: 502,
      code: "AI_MODEL_UNAVAILABLE",
      message:
        "Selected AI model is unavailable. Switch to a supported model (such as gemini-2.5-flash) in Admin AI Settings.",
      isModelUnavailable: true,
      isGeminiConfigRetryable: false,
      upstreamStatus,
      upstreamMsg: upstreamMsg.slice(0, 240),
    };
  }

  if (status === 400 && (combined.includes("thinking") || combined.includes("responsemimetype"))) {
    return {
      statusCode: 502,
      code: "AI_UNAVAILABLE",
      message: "The AI teacher could not format this response right now.",
      isModelUnavailable: false,
      isGeminiConfigRetryable: true,
      upstreamStatus,
      upstreamMsg: upstreamMsg.slice(0, 240),
    };
  }

  return {
    statusCode: 502,
    code: "AI_UNAVAILABLE",
    message: "The AI teacher is not available right now.",
    isModelUnavailable: false,
    isGeminiConfigRetryable: false,
    upstreamStatus,
    upstreamMsg: upstreamMsg.slice(0, 240),
  };
}

export function dedupeTrailingUserHistory(history = [], message = "", maxTurns = 10) {
  const safeMax = Math.max(1, Number(maxTurns || 10));
  const trimmedHistory = Array.isArray(history) ? history.slice(-safeMax) : [];
  const lastHist = trimmedHistory[trimmedHistory.length - 1];
  if (
    lastHist &&
    lastHist.role === "user" &&
    String(lastHist.content || "").trim() === String(message || "").trim()
  ) {
    return trimmedHistory.slice(0, -1);
  }
  return trimmedHistory;
}
