import mongoose from "mongoose";

const ExampleSchema = new mongoose.Schema({
  en: { type: String, required: true, trim: true, maxlength: 500 },
  bn: { type: String, required: true, trim: true, maxlength: 500 },
});

const PatternSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 }, // I'd like to + Verb
    meaning: { type: String, required: true, trim: true, maxlength: 400 }, // আমি ... করতে চাই
    categoryName: { type: String, trim: true, maxlength: 80, default: "All", index: true },
    level: {
      type: String,
      enum: ["A1", "A2", "B1", "B2", "C1", "C2"],
      default: "A1",
      index: true,
    },
    explanation: { type: String, default: "", trim: true, maxlength: 4000 },
    isPremium: { type: Boolean, default: false, index: true },
    order: { type: Number, default: 0, min: 0 },
    examples: { type: [ExampleSchema], default: [] },
  },
  { timestamps: true }
);

PatternSchema.index({ order: 1, createdAt: 1 });
PatternSchema.index({ level: 1, order: 1 });
PatternSchema.index({ categoryName: 1, level: 1, order: 1 });

export default mongoose.models.Pattern ||
  mongoose.model("Pattern", PatternSchema);
