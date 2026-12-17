import crypto from "node:crypto";
import { put } from "@vercel/blob";
import { v2 as cloudinary } from "cloudinary";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, readJson, requireStudent } from "@/lib/routeAuth";
import { synthesizeSpeech } from "@/lib/tts/googleTts";
import { ttsSpeakRequestSchema } from "@/lib/validation/schemas";
import TtsCache from "@/models/TtsCache";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function buildTtsCacheKey({ text, languageCode, voiceName, speakingRate }) {
  const payload = JSON.stringify({
    text: String(text || "").trim(),
    languageCode: String(languageCode || "en-US").trim(),
    voiceName: String(voiceName || "en-US-Neural2-F").trim(),
    speakingRate: Number(speakingRate || 1.0).toFixed(2),
  });
  return crypto.createHash("sha256").update(payload).digest("hex");
}

function configureCloudinaryIfPresent() {
  const cloudName = String(process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  const apiKey = String(process.env.CLOUDINARY_API_KEY || "").trim();
  const apiSecret = String(process.env.CLOUDINARY_API_SECRET || "").trim();
  if (!cloudName || !apiKey || !apiSecret) return false;
  cloudinary.config({ cloud_name: cloudName, api_key: apiKey, api_secret: apiSecret, secure: true });
  return true;
}

async function storeAudioBuffer({ buffer, cacheKey }) {
  const blobToken = String(process.env.BLOB_READ_WRITE_TOKEN || "").trim();
  if (blobToken) {
    const blob = await put(`tts/${cacheKey}.mp3`, buffer, {
      access: "public",
      contentType: "audio/mpeg",
      addRandomSuffix: false,
      allowOverwrite: true,
      token: blobToken,
    });
    return {
      audioUrl: blob.url,
      provider: "blob",
      publicId: blob.pathname || `tts/${cacheKey}.mp3`,
    };
  }

  if (configureCloudinaryIfPresent()) {
    const uploaded = await new Promise((resolve, reject) => {
      const stream = cloudinary.uploader.upload_stream(
        {
          resource_type: "video",
          public_id: `bornoza/tts/${cacheKey}`,
          format: "mp3",
          overwrite: true,
        },
        (err, res) => (err ? reject(err) : resolve(res))
      );
      stream.end(buffer);
    });
    return {
      audioUrl: uploaded.secure_url,
      provider: "cloudinary",
      publicId: uploaded.public_id || `bornoza/tts/${cacheKey}`,
    };
  }

  return {
    audioUrl: `data:audio/mpeg;base64,${buffer.toString("base64")}`,
    provider: "inline",
    publicId: "",
  };
}

export async function POST(req) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;

    const rawBody = await readJson(req);
    const parsed = ttsSpeakRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid TTS request payload."
      );
    }

    const {
      text,
      languageCode = "en-US",
      voiceName = "en-US-Neural2-F",
      speakingRate = 1.0,
    } = parsed.data;
    const cleanText = String(text || "").trim();
    const cacheKey = buildTtsCacheKey({ text: cleanText, languageCode, voiceName, speakingRate });

    let dbReady = false;
    if (process.env.MONGODB_URI) {
      try {
        await connectDB();
        dbReady = true;
        const existing = await TtsCache.findOne({ cacheKey })
          .select("audioUrl provider publicId mimeType sizeBytes cacheKey")
          .lean();
        if (existing?.audioUrl) {
          return ok(
            {
              audioUrl: existing.audioUrl,
              cached: true,
              provider: existing.provider || "blob",
              cacheKey: existing.cacheKey,
              mimeType: existing.mimeType || "audio/mpeg",
              sizeBytes: Number(existing.sizeBytes || 0),
            },
            200,
            { "Cache-Control": "public, max-age=3600, s-maxage=86400" }
          );
        }
      } catch {
        dbReady = false;
      }
    }

    const audioBuffer = await synthesizeSpeech({
      text: cleanText,
      languageCode,
      voiceName,
      speakingRate,
    });

    const stored = await storeAudioBuffer({ buffer: audioBuffer, cacheKey });

    if (dbReady && stored.provider !== "inline") {
      await TtsCache.findOneAndUpdate(
        { cacheKey },
        {
          $setOnInsert: {
            cacheKey,
            textPreview: cleanText.slice(0, 200),
            languageCode,
            voiceName,
            speakingRate,
            audioUrl: stored.audioUrl,
            provider: stored.provider,
            publicId: stored.publicId,
            mimeType: "audio/mpeg",
            sizeBytes: audioBuffer.length,
          },
        },
        { upsert: true, new: true }
      ).catch(() => {});
    }

    return ok(
      {
        audioUrl: stored.audioUrl,
        cached: false,
        provider: stored.provider,
        cacheKey,
        mimeType: "audio/mpeg",
        sizeBytes: audioBuffer.length,
      },
      200,
      { "Cache-Control": "public, max-age=3600, s-maxage=86400" }
    );
  } catch (error) {
    return handleRouteError("POST TTS ERROR:", error, "Failed to synthesize speech.");
  }
}
