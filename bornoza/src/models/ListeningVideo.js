import mongoose from "mongoose";

const listeningVideoSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 160 },
    youtubeId: {
      type: String,
      required: true,
      trim: true,
      match: /^[A-Za-z0-9_-]{11}$/,
      index: true,
    },
    youtubeUrl: { type: String, required: true, trim: true, maxlength: 200 },
    thumbnailUrl: { type: String, required: true, trim: true, maxlength: 240 },
    level: {
      type: String,
      enum: ["A1", "A2", "B1", "B2", "C1", "C2"],
      default: "A2",
      index: true,
    },
    category: {
      type: String,
      default: "Daily English",
      trim: true,
      maxlength: 60,
      index: true,
    },
    durationLabel: { type: String, default: "", trim: true, maxlength: 24 },
    description: { type: String, default: "", trim: true, maxlength: 1500 },
    banglaNote: { type: String, default: "", trim: true, maxlength: 1500 },
    transcript: { type: String, default: "", trim: true, maxlength: 12000 },
    sortOrder: { type: Number, default: 0, min: -1000, max: 100000 },
    isPublished: { type: Boolean, default: true, index: true },
    createdByUid: { type: String, default: null },
  },
  { timestamps: true }
);

listeningVideoSchema.index({ isPublished: 1, sortOrder: 1, createdAt: -1 });
listeningVideoSchema.index({ isPublished: 1, level: 1, category: 1, sortOrder: 1 });

export default mongoose.models.ListeningVideo ||
  mongoose.model("ListeningVideo", listeningVideoSchema);
