import mongoose from "mongoose";

const TtsCacheSchema = new mongoose.Schema(
  {
    cacheKey: { type: String, required: true, unique: true, index: true, trim: true },
    textPreview: { type: String, default: "", trim: true, maxlength: 200 },
    languageCode: { type: String, default: "en-US", trim: true },
    voiceName: { type: String, default: "en-US-Neural2-F", trim: true },
    speakingRate: { type: Number, default: 1.0, min: 0.5, max: 2.0 },
    audioUrl: { type: String, required: true, trim: true },
    provider: { type: String, enum: ["blob", "cloudinary", "inline"], default: "blob" },
    publicId: { type: String, default: "", trim: true },
    mimeType: { type: String, default: "audio/mpeg", trim: true },
    sizeBytes: { type: Number, default: 0, min: 0 },
  },
  {
    timestamps: true,
    collection: "tts_cache",
  }
);

TtsCacheSchema.index({ createdAt: -1 });

export default mongoose.models.TtsCache || mongoose.model("TtsCache", TtsCacheSchema);
