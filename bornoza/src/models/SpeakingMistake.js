import mongoose from "mongoose";

const speakingMistakeSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, index: true },
    original: { type: String, required: true, trim: true, maxlength: 500 },
    corrected: { type: String, required: true, trim: true, maxlength: 500 },
    explanationBn: { type: String, default: "", trim: true, maxlength: 600 },
    topic: { type: String, default: "Daily Life", trim: true, maxlength: 100 },
    source: { type: String, enum: ["ai_speaking", "chat"], default: "ai_speaking" },
    mistakeCount: { type: Number, default: 1, min: 1 },
    reviewCount: { type: Number, default: 0, min: 0 },
    nextReviewAt: { type: Date, default: Date.now, index: true },
    lastReviewedAt: { type: Date, default: null },
    resolvedAt: { type: Date, default: null },
  },
  { timestamps: true }
);

speakingMistakeSchema.index({ userId: 1, corrected: 1 }, { unique: true });
speakingMistakeSchema.index({ userId: 1, resolvedAt: 1, nextReviewAt: 1 });

export default mongoose.models.SpeakingMistake ||
  mongoose.model("SpeakingMistake", speakingMistakeSchema);
