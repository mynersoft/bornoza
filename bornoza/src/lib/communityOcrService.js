import { AppError } from "./errors.js";
import { sanitizeCommunityPlainText, MAX_POST_LENGTH } from "./communityUtils.js";
import { extractHandwritingTextFromImage } from "./chatCorrection.js";

const ALLOWED_IMAGE_MIMES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
]);

const MAX_IMAGE_BYTES = 6 * 1024 * 1024; // 6 MB decoded limit
const OCR_TIMEOUT_MS = 25_000;

const OCR_SYSTEM_PROMPT = `You are a precise English handwriting OCR engine for a student writing app.
Transcribe ONLY the handwritten English text shown in the image into plain text.
Rules:
1. Preserve the student's actual words, spelling, and grammar mistakes verbatim so the Writing Assistant can inspect and help correct them.
2. Join broken line wraps cleanly into readable sentences while keeping clear paragraph breaks if present.
3. Ignore ruled lines, margins, dates, page numbers, and doodles.
4. Output plain text only — no markdown, no bullet decorations, no commentary.`;

function normalizeOcrProviderName(raw) {
  const val = String(raw || "").trim().toLowerCase();
  if (!val) return "auto";
  if (val === "google" || val === "vision" || val === "googlevision") return "google_vision";
  if (val === "ocrspace" || val === "ocr.space") return "ocr_space";
  return val;
}

function inferProviderFromApiKey(apiKey) {
  const key = String(apiKey || "").trim();
  if (!key) return "";
  if (key.startsWith("sk-ant-")) return "anthropic";
  if (key.startsWith("sk-or-")) return "openrouter";
  if (key.startsWith("sk-")) return "openai";
  if (key.startsWith("AIza")) return "gemini";
  return "";
}

async function fetchWithTimeout(url, options, timeoutMs = OCR_TIMEOUT_MS) {
  const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
  const timer = controller ? setTimeout(() => controller.abort(), timeoutMs) : null;
  try {
    return await fetch(url, {
      ...options,
      ...(controller ? { signal: controller.signal } : {}),
    });
  } catch (err) {
    if (err?.name === "AbortError") {
      throw new AppError(504, "OCR_TIMEOUT", "Handwriting recognition timed out. Please try again.");
    }
    throw new AppError(502, "OCR_UNAVAILABLE", "Unable to reach OCR service.");
  } finally {
    if (timer) clearTimeout(timer);
  }
}

function normalizeExtractedText(rawText) {
  const cleaned = sanitizeCommunityPlainText(String(rawText || "").replace(/```[a-z]*\n?|```/gi, ""));
  return cleaned.slice(0, MAX_POST_LENGTH);
}

async function runGeminiOcr({ base64, mimeType, apiKey, model }) {
  const targetModel = model || "gemini-2.5-flash";
  const res = await fetchWithTimeout(
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: OCR_SYSTEM_PROMPT }] },
        contents: [
          {
            role: "user",
            parts: [
              { text: "Transcribe the handwritten English text in this photo as plain text." },
              { inlineData: { mimeType, data: base64 } },
            ],
          },
        ],
        generationConfig: {
          temperature: 0.1,
          maxOutputTokens: 700,
        },
      }),
    }
  );

  if (res.status === 429) {
    throw new AppError(429, "OCR_RATE_LIMITED", "OCR service is busy right now. Please try again shortly.");
  }
  if (!res.ok) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Handwriting recognition failed. Please try again.");
  }
  const data = await res.json();
  const raw =
    data?.candidates?.[0]?.content?.parts
      ?.map((p) => p?.text || "")
      .join("") || "";
  return normalizeExtractedText(raw);
}

async function runGoogleVisionOcr({ base64, apiKey }) {
  const endpoint =
    String(process.env.OCR_API_URL || "").trim() ||
    "https://vision.googleapis.com/v1/images:annotate";

  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-goog-api-key": apiKey,
    },
    body: JSON.stringify({
      requests: [
        {
          image: { content: base64 },
          features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
          imageContext: { languageHints: ["en"] },
        },
      ],
    }),
  });

  if (res.status === 429) {
    throw new AppError(429, "OCR_RATE_LIMITED", "OCR service is busy right now. Please try again shortly.");
  }
  if (!res.ok) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Google Vision handwriting recognition failed.");
  }
  const data = await res.json();
  const responseEntry = data?.responses?.[0];
  if (responseEntry?.error) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Could not recognize text in this image.");
  }
  const raw =
    responseEntry?.fullTextAnnotation?.text ||
    responseEntry?.textAnnotations?.[0]?.description ||
    "";
  return normalizeExtractedText(raw);
}

async function runOcrSpace({ base64, mimeType, apiKey }) {
  const endpoint =
    String(process.env.OCR_API_URL || "").trim() ||
    "https://api.ocr.space/parse/image";
  const engine = String(process.env.OCR_SPACE_ENGINE || "2").trim() || "2";

  const form = new URLSearchParams();
  form.set("apikey", apiKey);
  form.set("base64Image", `data:${mimeType};base64,${base64}`);
  form.set("language", "eng");
  form.set("OCREngine", engine);
  form.set("scale", "true");
  form.set("detectOrientation", "true");

  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/x-www-form-urlencoded",
      Accept: "application/json",
    },
    body: form.toString(),
  });

  if (res.status === 429) {
    throw new AppError(429, "OCR_RATE_LIMITED", "OCR service rate limit reached. Please try again shortly.");
  }
  if (!res.ok) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "OCR service returned an error.");
  }
  const data = await res.json();
  if (data?.IsErroredOnProcessing) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Unable to read handwriting from this image.");
  }
  const raw = Array.isArray(data?.ParsedResults)
    ? data.ParsedResults.map((item) => item?.ParsedText || "").join("\n")
    : "";
  return normalizeExtractedText(raw);
}

async function runOpenAiCompatibleOcr({ provider, base64, mimeType, apiKey, model }) {
  const endpointMap = {
    openai: "https://api.openai.com/v1/chat/completions",
    openrouter: "https://openrouter.ai/api/v1/chat/completions",
  };
  const defaultModelMap = {
    openai: "gpt-4o-mini",
    openrouter: "google/gemini-2.5-flash",
  };
  const endpoint = String(process.env.OCR_API_URL || "").trim() || endpointMap[provider];
  const targetModel = model || defaultModelMap[provider];

  const res = await fetchWithTimeout(endpoint, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify({
      model: targetModel,
      temperature: 0.1,
      max_tokens: 700,
      messages: [
        { role: "system", content: OCR_SYSTEM_PROMPT },
        {
          role: "user",
          content: [
            { type: "text", text: "Transcribe the handwritten English text in this photo." },
            { type: "image_url", image_url: { url: `data:${mimeType};base64,${base64}` } },
          ],
        },
      ],
    }),
  });

  if (res.status === 429) {
    throw new AppError(429, "OCR_RATE_LIMITED", "OCR service is busy right now. Please try again shortly.");
  }
  if (!res.ok) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Handwriting recognition failed. Please try again.");
  }
  const data = await res.json();
  return normalizeExtractedText(data?.choices?.[0]?.message?.content || "");
}

async function runAnthropicOcr({ base64, mimeType, apiKey, model }) {
  const targetModel = model || "claude-3-5-haiku-latest";
  const res = await fetchWithTimeout("https://api.anthropic.com/v1/messages", {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      "x-api-key": apiKey,
      "anthropic-version": "2023-06-01",
    },
    body: JSON.stringify({
      model: targetModel,
      max_tokens: 700,
      temperature: 0.1,
      system: OCR_SYSTEM_PROMPT,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image",
              source: { type: "base64", media_type: mimeType, data: base64 },
            },
            { type: "text", text: "Transcribe the handwritten English text in this photo." },
          ],
        },
      ],
    }),
  });

  if (res.status === 429) {
    throw new AppError(429, "OCR_RATE_LIMITED", "OCR service is busy right now. Please try again shortly.");
  }
  if (!res.ok) {
    throw new AppError(502, "OCR_PROVIDER_ERROR", "Handwriting recognition failed. Please try again.");
  }
  const data = await res.json();
  const raw = Array.isArray(data?.content)
    ? data.content.map((b) => b?.text || "").join("")
    : "";
  return normalizeExtractedText(raw);
}

/**
 * Processes an in-memory image buffer/base64 for handwriting recognition.
 * Never persists images to disk, database, or object storage.
 */
export async function recognizeHandwritingImage({
  imageBase64,
  mimeType = "image/jpeg",
  userId = "system",
  isPremium = false,
}) {
  const normalizedMime = String(mimeType || "image/jpeg").trim().toLowerCase();
  const safeMime = normalizedMime === "image/jpg" ? "image/jpeg" : normalizedMime;

  if (!ALLOWED_IMAGE_MIMES.has(normalizedMime)) {
    throw new AppError(
      400,
      "INVALID_IMAGE_TYPE",
      "Unsupported image format. Please use a JPEG, PNG, or WebP photo."
    );
  }

  let cleanB64 = String(imageBase64 || "")
    .replace(/^data:image\/[a-z0-9.+-]+;base64,/i, "")
    .replace(/\s+/g, "");

  if (!cleanB64) {
    throw new AppError(400, "IMAGE_REQUIRED", "Please capture or select an image first.");
  }

  const approxBytes = Math.floor((cleanB64.length * 3) / 4);
  if (approxBytes > MAX_IMAGE_BYTES) {
    cleanB64 = "";
    throw new AppError(
      400,
      "IMAGE_TOO_LARGE",
      "Image is too large (max 6 MB). Please crop closer to the handwritten text or take a smaller photo."
    );
  }

  const configuredProvider = normalizeOcrProviderName(process.env.OCR_PROVIDER);
  const ocrApiKey = String(process.env.OCR_API_KEY || "").trim();
  const ocrModel = String(process.env.OCR_MODEL || "").trim();

  try {
    let provider = configuredProvider;
    if (provider === "auto" && ocrApiKey) {
      provider = inferProviderFromApiKey(ocrApiKey) || "ocr_space";
    }

    if (provider === "google_vision") {
      const key = ocrApiKey || String(process.env.GOOGLE_VISION_API_KEY || "").trim();
      if (!key) {
        throw new AppError(
          503,
          "OCR_NOT_CONFIGURED",
          "Handwriting OCR is not configured. Set OCR_API_KEY on the server."
        );
      }
      const text = await runGoogleVisionOcr({ base64: cleanB64, apiKey: key });
      return { text, provider: "google_vision" };
    }

    if (provider === "ocr_space") {
      if (!ocrApiKey) {
        throw new AppError(
          503,
          "OCR_NOT_CONFIGURED",
          "Handwriting OCR is not configured. Set OCR_API_KEY on the server."
        );
      }
      const text = await runOcrSpace({ base64: cleanB64, mimeType: safeMime, apiKey: ocrApiKey });
      return { text, provider: "ocr_space" };
    }

    if (provider === "gemini" && (ocrApiKey || process.env.GEMINI_API_KEY)) {
      const key = ocrApiKey || String(process.env.GEMINI_API_KEY || "").trim();
      const text = await runGeminiOcr({
        base64: cleanB64,
        mimeType: safeMime,
        apiKey: key,
        model: ocrModel,
      });
      return { text, provider: "gemini" };
    }

    if ((provider === "openai" || provider === "openrouter") && ocrApiKey) {
      const text = await runOpenAiCompatibleOcr({
        provider,
        base64: cleanB64,
        mimeType: safeMime,
        apiKey: ocrApiKey,
        model: ocrModel,
      });
      return { text, provider };
    }

    if (provider === "anthropic" && ocrApiKey) {
      const text = await runAnthropicOcr({
        base64: cleanB64,
        mimeType: safeMime,
        apiKey: ocrApiKey,
        model: ocrModel,
      });
      return { text, provider: "anthropic" };
    }

    // Fallback to Bornoza's configured server AI vision provider (e.g. GEMINI_API_KEY via AiConfig)
    const fallbackResult = await extractHandwritingTextFromImage({
      imageBase64: cleanB64,
      mimeType: safeMime,
      userId,
      isPremium,
    });

    if (
      fallbackResult.errorCode === "AI_NOT_CONFIGURED" ||
      fallbackResult.errorCode === "AI_DISABLED" ||
      fallbackResult.errorCode === "AI_FEATURE_DISABLED"
    ) {
      throw new AppError(
        503,
        "OCR_NOT_CONFIGURED",
        "Handwriting OCR is not configured on the server yet. Set OCR_PROVIDER & OCR_API_KEY (or GEMINI_API_KEY) in environment variables."
      );
    }

    if (fallbackResult.errorCode) {
      throw new AppError(400, fallbackResult.errorCode, fallbackResult.errorMessage);
    }

    return {
      text: normalizeExtractedText(fallbackResult.text),
      provider: "ai_vision",
    };
  } finally {
    // Drop base64 reference immediately after OCR completes so temporary image data is never retained
    cleanB64 = "";
  }
}
