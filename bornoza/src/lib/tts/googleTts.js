import textToSpeech from "@google-cloud/text-to-speech";
import { AppError } from "../errors.js";

let cachedTtsClient = null;

function parseGoogleTtsCredentials() {
  const rawJson = String(process.env.GOOGLE_CLOUD_TTS_CREDENTIALS_JSON || "").trim();
  if (rawJson) {
    try {
      const parsed = JSON.parse(rawJson);
      if (parsed?.client_email && parsed?.private_key) {
        return {
          client_email: parsed.client_email,
          private_key: String(parsed.private_key).replace(/\\n/g, "\n"),
          projectId: parsed.project_id || process.env.GOOGLE_CLOUD_PROJECT_ID || undefined,
        };
      }
    } catch {
      return null;
    }
  }

  const clientEmail = String(process.env.GOOGLE_CLOUD_TTS_CLIENT_EMAIL || "").trim();
  const privateKeyRaw = String(process.env.GOOGLE_CLOUD_TTS_PRIVATE_KEY || "").trim();
  if (clientEmail && privateKeyRaw) {
    return {
      client_email: clientEmail,
      private_key: privateKeyRaw.replace(/^["']|["']$/g, "").replace(/\\n/g, "\n"),
      projectId: process.env.GOOGLE_CLOUD_PROJECT_ID || undefined,
    };
  }

  return null;
}

export function isGoogleTtsConfigured() {
  return Boolean(parseGoogleTtsCredentials() || process.env.GOOGLE_APPLICATION_CREDENTIALS);
}

export function getGoogleTtsClient() {
  if (cachedTtsClient) return cachedTtsClient;

  const credentials = parseGoogleTtsCredentials();
  if (credentials) {
    cachedTtsClient = new textToSpeech.TextToSpeechClient({
      credentials: {
        client_email: credentials.client_email,
        private_key: credentials.private_key,
      },
      projectId: credentials.projectId,
    });
    return cachedTtsClient;
  }

  if (process.env.GOOGLE_APPLICATION_CREDENTIALS) {
    cachedTtsClient = new textToSpeech.TextToSpeechClient();
    return cachedTtsClient;
  }

  throw new AppError(
    503,
    "TTS_NOT_CONFIGURED",
    "Google Cloud Text-to-Speech credentials are not configured on the server."
  );
}

export async function synthesizeSpeech({
  text,
  languageCode = "en-US",
  voiceName = "en-US-Neural2-F",
  speakingRate = 1.0,
} = {}) {
  const cleanText = String(text || "").trim();
  if (!cleanText) {
    throw new AppError(400, "INVALID_TEXT", "Text is required for speech synthesis.");
  }

  const client = getGoogleTtsClient();
  const [response] = await client.synthesizeSpeech({
    input: { text: cleanText.slice(0, 2000) },
    voice: {
      languageCode,
      name: voiceName,
    },
    audioConfig: {
      audioEncoding: "MP3",
      speakingRate: Math.min(2.0, Math.max(0.5, Number(speakingRate) || 1.0)),
    },
  });

  if (!response?.audioContent) {
    throw new AppError(502, "TTS_SYNTHESIS_FAILED", "No audio content returned from Google TTS.");
  }

  return Buffer.isBuffer(response.audioContent)
    ? response.audioContent
    : Buffer.from(response.audioContent);
}
