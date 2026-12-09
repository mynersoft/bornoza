import mongoose from "mongoose";
import { GAME_TYPES } from "../lib/games/constants.js";

const mistakeBankSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
    },
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GameQuestion",
      required: true,
    },
    gameType: {
      type: String,
      required: true,
      enum: GAME_TYPES,
    },
    wrongCount: {
      type: Number,
      default: 1,
      min: 1,
    },
    reviewCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    intervalDays: {
      type: Number,
      default: 1,
      min: 0,
    },
    nextReviewAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    lastWrongAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    resolvedAt: {
      type: Date,
      default: null,
    },
  },
  { timestamps: true }
);

mistakeBankSchema.index({ userId: 1, questionId: 1 }, { unique: true });
mistakeBankSchema.index({ userId: 1, resolvedAt: 1, nextReviewAt: 1 });
mistakeBankSchema.index({ userId: 1, gameType: 1, lastWrongAt: -1 });

export default mongoose.models.MistakeBank ||
  mongoose.model("MistakeBank", mistakeBankSchema);
