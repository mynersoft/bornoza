
import { AppError } from "./errors.js";

import {
  PROVIDER_CATALOG,
  calculateEstimatedCostUsd,
  classifyAiHttpError,
  extractTokenUsage,
  getProviderPrimaryEnvVar,
  normalizeAiProviderId,
  resolveProviderApiKey,
} from "./aiConfigUtils.js";

import {
  enforceAiQuota,
  getEffectiveAiConfig,
  recordAiUsageLog,
} from "../modules/ai/aiConfig.service.js";

// ==========================================
// PROVIDER ENDPOINTS
// ==========================================

const OPENAI_COMPATIBLE_ENDPOINTS = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  xai: "https://api.x.ai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
  openai: "https://api.openai.com/v1/chat/completions",
};

const DEFAULT_TIMEOUT_MS = 25_000;

// ==========================================
// ENVIRONMENT CONFIGURATION
// ==========================================

function getEnvNumber(name, fallback) {
  const value = Number(process.env[name]);
  return Number.isFinite(value) ? value : fallback;
}

function getDefaultModelForProvider(provider) {
  return (
    PROVIDER_CATALOG[provider]?.defaultModel ||
    "gemini-2.5-flash"
  );
}

function getProviderHeaders(provider, apiKey) {
  const headers = {
    Authorization: `Bearer ${apiKey}`,
  };

  if (provider === "openrouter") {
    const referer = process.env.BACKEND_BASE_URL?.trim();

    if (referer) {
      headers["HTTP-Referer"] = referer;
    }

    headers["X-Title"] = "EnglishWithAI";
  }

  return headers;
}

// ==========================================
// COMMON HTTP REQUEST HANDLER
// ==========================================

async function postJson(
  url,
  headers,
  body,
  timeoutMs = DEFAULT_TIMEOUT_MS
) {
  const controller = new AbortController();

  const requestedTimeout = Number(timeoutMs);
  const safeTimeout = Math.max(
    5000,
    Math.min(
      60_000,
      Number.isFinite(requestedTimeout)
        ? requestedTimeout
        : DEFAULT_TIMEOUT_MS
    )
  );

  const timer = setTimeout(
    () => controller.abort(),
    safeTimeout
  );

  try {
    const res = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...headers,
      },
      body: JSON.stringify(body),
      signal: controller.signal,
    });

    if (res.status === 429) {
      throw new AppError(
        429,
        "AI_BUSY",
        "The AI teacher is busy right now. Please try again in a minute."
      );
    }

    if (!res.ok) {
      const rawErrText = (await res.text().catch(() => "")).slice(0, 600);
      const classified = classifyAiHttpError(res.status, rawErrText);
      console.error("AI provider error:", res.status, classified.upstreamStatus, classified.upstreamMsg);

      const appErr = new AppError(classified.statusCode, classified.code, classified.message);
      appErr.isModelUnavailable = classified.isModelUnavailable;
      appErr.isGeminiConfigRetryable = classified.isGeminiConfigRetryable;
      throw appErr;
    }

    return await res.json();
  } catch (err) {
    if (err instanceof AppError) {
      throw err;
    }

    if (err?.name === "AbortError") {
      throw new AppError(
        504,
        "AI_TIMEOUT",
        "The AI teacher took too long to answer."
      );
    }

    console.error("AI request failed:", err);

    throw new AppError(
      502,
      "AI_UNAVAILABLE",
      "The AI teacher is not available right now."
    );
  } finally {
    clearTimeout(timer);
  }
}

// ==========================================
// TOKEN FALLBACK
// ==========================================

function buildFallbackInputString(system, messages = []) {
  return [
    String(system || ""),
    ...messages.map((m) => String(m?.content || "")),
  ].join("\n");
}

// ==========================================
// GENERATE TEXT
// ==========================================

/**
 * @param {string} system Instructions
 * @param {{role:"user"|"assistant", content:string}[]} messages
 * @param {{
 *  json?:boolean,
 *  maxTokens?:number,
 *  temperature?:number,
 *  feature?:string,
 *  userId?:string,
 *  isPremium?:boolean,
 *  bypassQuota?:boolean
 * }} opts
 *
 * @returns {Promise<string>}
 */

export async function generateText({
  system,
  messages,
  json = false,
  maxTokens,
  temperature,
  feature = "speaking_turn",
  userId = "system",
  isPremium = false,
  bypassQuota = false,
}) {
  // ----------------------------------------
  // QUOTA AND CONFIGURATION
  // ----------------------------------------

  const config = bypassQuota
    ? await getEffectiveAiConfig()
    : await enforceAiQuota({
        userId,
        feature,
        isPremium,
      });

  // ----------------------------------------
  // PROVIDER
  // ----------------------------------------

  const provider =
    normalizeAiProviderId(
      config?.provider ||
      process.env.AI_PROVIDER ||
      "gemini"
    ) || "gemini";

  const apiKey = resolveProviderApiKey(
    provider,
    process.env
  );

  if (!apiKey) {
    const envVar = getProviderPrimaryEnvVar(provider);

    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      `AI provider "${provider}" is not configured. Set ${envVar} in backend/Vercel environment variables.`
    );
  }

  // ----------------------------------------
  // MODEL
  // ----------------------------------------

  const model =
    config?.model ||
    process.env.AI_MODEL ||
    getDefaultModelForProvider(provider);

  if (!model) {
    throw new AppError(
      500,
      "AI_NOT_CONFIGURED",
      `Unknown AI provider "${provider}".`
    );
  }

  // ----------------------------------------
  // GENERATION SETTINGS
  // ----------------------------------------

  const effectiveTemp =
    temperature !== undefined
      ? Number(temperature)
      : Number(
          config?.temperature ??
          getEnvNumber("AI_TEMPERATURE", 0.6)
        );

  const effectiveMaxTokens =
    maxTokens !== undefined
      ? Number(maxTokens)
      : Number(
          config?.maxOutputTokens ??
          getEnvNumber("AI_MAX_OUTPUT_TOKENS", 500)
        );

  const timeoutMs = Number(
    config?.requestTimeoutMs ||
    getEnvNumber(
      "AI_REQUEST_TIMEOUT_MS",
      DEFAULT_TIMEOUT_MS
    )
  );

  const startedAt = Date.now();

  let rawData = null;
  let outputText = "";

  let activeModel = model;

  try {
    // ======================================
    // GOOGLE GEMINI
    // ======================================

    if (provider === "gemini") {
      const invokeGemini = async (targetModel, { includeJsonConfig = true } = {}) => {
        return postJson(
          `https://generativelanguage.googleapis.com/v1beta/models/${targetModel}:generateContent`,
          {
            "x-goog-api-key": apiKey,
          },
          {
            systemInstruction: {
              parts: [{ text: system }],
            },

            contents: messages.map((m) => ({
              role: m.role === "assistant" ? "model" : "user",
              parts: [{ text: m.content }],
            })),

            generationConfig: {
              temperature: effectiveTemp,
              maxOutputTokens: effectiveMaxTokens,

              ...(json && includeJsonConfig
                ? {
                    responseMimeType: "application/json",
                  }
                : {}),

              ...(json && includeJsonConfig && targetModel.startsWith("gemini-2.5-flash")
                ? {
                    thinkingConfig: {
                      thinkingBudget: 0,
                    },
                  }
                : {}),
            },
          },
          timeoutMs
        );
      };

      try {
        rawData = await invokeGemini(activeModel, { includeJsonConfig: true });
      } catch (geminiErr) {
        if (geminiErr?.isModelUnavailable && activeModel !== "gemini-2.5-flash") {
          activeModel = "gemini-2.5-flash";
          rawData = await invokeGemini(activeModel, { includeJsonConfig: true });
        } else if (geminiErr?.isGeminiConfigRetryable) {
          rawData = await invokeGemini(activeModel, { includeJsonConfig: false });
        } else {
          throw geminiErr;
        }
      }

      outputText =
        rawData?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text)
          .join("") || "";
    }

    // ======================================
    // OPENAI COMPATIBLE PROVIDERS
    // GROQ / XAI / OPENROUTER / OPENAI
    // ======================================

    else if (OPENAI_COMPATIBLE_ENDPOINTS[provider]) {
      rawData = await postJson(
        OPENAI_COMPATIBLE_ENDPOINTS[provider],
        getProviderHeaders(provider, apiKey),
        {
          model,
          temperature: effectiveTemp,
          max_tokens: effectiveMaxTokens,

          messages: [
            {
              role: "system",
              content: system,
            },
            ...messages,
          ],

          ...(json && provider !== "openrouter"
            ? {
                response_format: {
                  type: "json_object",
                },
              }
            : {}),
        },
        timeoutMs
      );

      outputText =
        rawData?.choices?.[0]?.message?.content || "";
    }

    // ======================================
    // ANTHROPIC CLAUDE
    // ======================================

    else if (provider === "anthropic") {
      rawData = await postJson(
        "https://api.anthropic.com/v1/messages",
        {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        {
          model,
          max_tokens: effectiveMaxTokens,
          temperature: effectiveTemp,
          system,
          messages,
        },
        timeoutMs
      );

      outputText =
        rawData?.content
          ?.map((b) => b.text || "")
          .join("") || "";
    }

    // ======================================
    // UNKNOWN PROVIDER
    // ======================================

    else {
      throw new AppError(
        500,
        "AI_NOT_CONFIGURED",
        `Unknown AI provider "${provider}".`
      );
    }

    // ======================================
    // TOKEN USAGE
    // ======================================

    const usage = extractTokenUsage(
      provider,
      rawData,
      buildFallbackInputString(system, messages),
      outputText
    );

    // ======================================
    // COST CALCULATION
    // ======================================

    const estimatedCostUsd = calculateEstimatedCostUsd({
      provider,
      model: activeModel,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      pricingOverride: config?.pricing,
    });

    // ======================================
    // SUCCESS LOG
    // ======================================

    await recordAiUsageLog({
      userId,
      feature,
      provider,
      model: activeModel,

      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      totalTokens: usage.totalTokens,

      estimatedCostUsd,

      latencyMs: Date.now() - startedAt,
      status: "success",
    });

    return outputText;

  } catch (err) {
    // ======================================
    // ERROR LOG
    // ======================================

    await recordAiUsageLog({
      userId,
      feature,
      provider,
      model: activeModel,

      latencyMs: Date.now() - startedAt,

      status: "error",
      errorCode: err?.code || "AI_ERROR",
    });

    throw err;
  }
}

// ==========================================
// GENERATE TEXT FROM IMAGE
// ==========================================

export async function generateTextFromImage({
  system,
  prompt = "Describe or transcribe the image.",
  imageBase64,
  mimeType = "image/jpeg",
  json = false,
  maxTokens = 500,
  temperature = 0.1,
  feature = "chat_ocr",
  userId = "system",
  isPremium = false,
}) {
  // ----------------------------------------
  // QUOTA
  // ----------------------------------------

  const config = await enforceAiQuota({
    userId,
    feature,
    isPremium,
  });

  // ----------------------------------------
  // PROVIDER
  // ----------------------------------------

  const provider =
    normalizeAiProviderId(
      config?.provider ||
      process.env.AI_PROVIDER ||
      "gemini"
    ) || "gemini";

  const apiKey = resolveProviderApiKey(
    provider,
    process.env
  );

  if (!apiKey) {
    const envVar = getProviderPrimaryEnvVar(provider);

    throw new AppError(
      503,
      "AI_NOT_CONFIGURED",
      `AI provider "${provider}" is not configured. Set ${envVar} in backend/Vercel environment variables.`
    );
  }

  // ----------------------------------------
  // MODEL
  // ----------------------------------------

  const model =
    config?.model ||
    process.env.AI_MODEL ||
    getDefaultModelForProvider(provider);

  const timeoutMs = Number(
    config?.requestTimeoutMs ||
    getEnvNumber(
      "AI_REQUEST_TIMEOUT_MS",
      DEFAULT_TIMEOUT_MS
    )
  );

  const startedAt = Date.now();

  let rawData = null;
  let outputText = "";

  try {
    // ======================================
    // GOOGLE GEMINI VISION
    // ======================================

    if (provider === "gemini") {
      rawData = await postJson(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
        {
          "x-goog-api-key": apiKey,
        },
        {
          systemInstruction: {
            parts: [{ text: system }],
          },

          contents: [
            {
              role: "user",
              parts: [
                { text: prompt },
                {
                  inlineData: {
                    mimeType,
                    data: imageBase64,
                  },
                },
              ],
            },
          ],

          generationConfig: {
            temperature,
            maxOutputTokens: maxTokens,

            ...(json
              ? {
                  responseMimeType: "application/json",
                }
              : {}),
          },
        },
        timeoutMs
      );

      outputText =
        rawData?.candidates?.[0]?.content?.parts
          ?.map((p) => p.text)
          .join("") || "";
    }

    // ======================================
    // ANTHROPIC CLAUDE VISION
    // ======================================

    else if (provider === "anthropic") {
      rawData = await postJson(
        "https://api.anthropic.com/v1/messages",
        {
          "x-api-key": apiKey,
          "anthropic-version": "2023-06-01",
        },
        {
          model,
          max_tokens: maxTokens,
          temperature,
          system,

          messages: [
            {
              role: "user",
              content: [
                {
                  type: "image",
                  source: {
                    type: "base64",
                    media_type: mimeType,
                    data: imageBase64,
                  },
                },
                {
                  type: "text",
                  text: prompt,
                },
              ],
            },
          ],
        },
        timeoutMs
      );

      outputText =
        rawData?.content
          ?.map((b) => b.text || "")
          .join("") || "";
    }

    // ======================================
    // OPENROUTER / OPENAI / XAI VISION
    // ======================================

    else if (
      provider === "openrouter" ||
      provider === "openai" ||
      provider === "xai"
    ) {
      rawData = await postJson(
        OPENAI_COMPATIBLE_ENDPOINTS[provider],
        getProviderHeaders(provider, apiKey),
        {
          model,
          temperature,
          max_tokens: maxTokens,

          messages: [
            {
              role: "system",
              content: system,
            },
            {
              role: "user",
              content: [
                {
                  type: "text",
                  text: prompt,
                },
                {
                  type: "image_url",
                  image_url: {
                    url: `data:${mimeType};base64,${imageBase64}`,
                  },
                },
              ],
            },
          ],
        },
        timeoutMs
      );

      outputText =
        rawData?.choices?.[0]?.message?.content || "";
    }

    // ======================================
    // UNSUPPORTED VISION PROVIDER
    // ======================================

    else {
      throw new AppError(
        400,
        "VISION_NOT_SUPPORTED",
        `Handwriting photo OCR requires Gemini, Anthropic, OpenRouter, xAI Vision, or OpenAI (current: ${provider}).`
      );
    }

    // ======================================
    // TOKEN USAGE
    // ======================================

    const usage = extractTokenUsage(
      provider,
      rawData,
      `${system}\n${prompt}`,
      outputText
    );

    // ======================================
    // COST CALCULATION
    // ======================================

    const estimatedCostUsd = calculateEstimatedCostUsd({
      provider,
      model,
      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      pricingOverride: config?.pricing,
    });

    // ======================================
    // SUCCESS LOG
    // ======================================

    await recordAiUsageLog({
      userId,
      feature,
      provider,
      model,

      promptTokens: usage.promptTokens,
      completionTokens: usage.completionTokens,
      totalTokens: usage.totalTokens,

      estimatedCostUsd,

      latencyMs: Date.now() - startedAt,
      status: "success",
    });

    return outputText;

  } catch (err) {
    // ======================================
    // ERROR LOG
    // ======================================

    await recordAiUsageLog({
      userId,
      feature,
      provider,
      model,

      latencyMs: Date.now() - startedAt,

      status: "error",
      errorCode: err?.code || "AI_OCR_ERROR",
    });

    throw err;
  }
}
