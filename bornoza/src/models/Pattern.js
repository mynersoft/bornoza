import mongoose from "mongoose";

const ExampleSchema = new mongoose.Schema({
  en: { type: String, required: true },
  bn: { type: String, required: true },
});

const PatternSchema = new mongoose.Schema(
  {
    title: { type: String, required: true }, // I'd like to + Verb
    meaning: { type: String, required: true }, // আমি ... করতে চাই
    categoryName: { type: String, trim: true, default: "All" },
    level: {
      type: String,
      enum: ["A1", "A2", "B1", "B2", "C1", "C2"],
      default: "A1",
      index: true,
    },
    explanation: String,
    isPremium: { type: Boolean, default: false },
    order: { type: Number, default: 0 },
    examples: [ExampleSchema],
  },
  { timestamps: true }
);

PatternSchema.index({ order: 1, createdAt: 1 });
PatternSchema.index({ level: 1, order: 1 });

export default mongoose.models.Pattern ||
  mongoose.model("Pattern", PatternSchema);
