import textToSpeech from "@google-cloud/text-to-speech";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "@/lib/db";
import { isAdmin } from "@/lib/adminGuard";
import { AppError } from "@/lib/errors";
import { listSlots, pickSlots, publicIdFor } from "@/lib/patternSlots";

export { connectDB, isAdmin, listSlots, pickSlots, publicIdFor };

// ---------- Lazy Google TTS singleton ----------
let ttsClient = null;
function getTtsClient() {
  if (!ttsClient) {
    const rawCreds = String(process.env.GOOGLE_TTS_CREDENTIALS || "").trim();
    if (!rawCreds) {
      throw new AppError(
        503,
        "TTS_NOT_CONFIGURED",
        "Google Cloud TTS credentials are not configured on the server."
      );
    }
    let credentials;
    try {
      credentials = JSON.parse(rawCreds);
    } catch {
      throw new AppError(
        500,
        "TTS_MISCONFIGURED",
        "GOOGLE_TTS_CREDENTIALS is not valid JSON."
      );
    }
    if (!credentials?.client_email || !credentials?.private_key) {
      throw new AppError(
        500,
        "TTS_MISCONFIGURED",
        "GOOGLE_TTS_CREDENTIALS is missing client_email or private_key."
      );
    }
    ttsClient = new textToSpeech.TextToSpeechClient({ credentials });
  }
  return ttsClient;
}

const VOICES = {
  en: { languageCode: "en-US", name: "en-US-Neural2-F" },
  bn: { languageCode: "bn-IN", name: "bn-IN-Wavenet-A" },
};

// "I'd like to + Verb" -> "I'd like to, plus Verb"; "আমি ... করতে চাই" -> no "..."
export function cleanForSpeech(text) {
  return String(text || "")
    .replace(/\.\.\./g, " ")
    .replace(/\+/g, ", plus ")
    .replace(/[()]/g, ", ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function synthesize(text, lang) {
  const voice = VOICES[lang];
  if (!voice) {
    throw new AppError(400, "INVALID_LANG", "Audio language must be 'en' or 'bn'.");
  }
  const [res] = await getTtsClient().synthesizeSpeech({
    input: { text: cleanForSpeech(text) },
    voice,
    audioConfig: { audioEncoding: "MP3", speakingRate: lang === "en" ? 0.9 : 0.95 },
  });
  return Buffer.from(res.audioContent);
}

// ---------- Lazy Cloudinary config ----------
let cloudinaryReady = false;
function ensureCloudinary() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  if (!cloudName || !apiKey || !apiSecret) {
    throw new AppError(
      503,
      "STORAGE_NOT_CONFIGURED",
      "Cloudinary media storage is not configured on the server."
    );
  }
  if (!cloudinaryReady) {
    cloudinary.config({
      cloud_name: cloudName,
      api_key: apiKey,
      api_secret: apiSecret,
      secure: true,
    });
    cloudinaryReady = true;
  }
}

// Cloudinary stores audio under resource_type "video"
export function uploadAudio(buffer, publicId) {
  ensureCloudinary();
  return new Promise((resolve, reject) => {
    cloudinary.uploader
      .upload_stream(
        { resource_type: "video", public_id: publicId, overwrite: true, invalidate: true },
        (err, result) => (err ? reject(err) : resolve(result))
      )
      .end(buffer);
  });
}

export async function deleteAudio(publicId) {
  if (!publicId) return;
  try {
    ensureCloudinary();
    await cloudinary.uploader.destroy(publicId, { resource_type: "video", invalidate: true });
  } catch (e) {
    console.error("cloudinary delete failed", e?.message || e);
  }
}
