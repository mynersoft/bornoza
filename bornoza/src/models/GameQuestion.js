import mongoose from "mongoose";
import {
  GAME_CEFR_LEVELS,
  GAME_DIFFICULTIES,
  GAME_REPORT_STATUSES,
  GAME_TYPES,
} from "../lib/games/constants.js";

const gameOptionSchema = new mongoose.Schema(
  {
    id: { type: String, required: true, trim: true, maxlength: 64 },
    text: { type: String, required: true, trim: true, maxlength: 400 },
    wrongReason: { type: String, default: "", trim: true, maxlength: 600 },
    politenessScore: { type: Number, default: null, min: 0, max: 100 },
    naturalnessScore: { type: Number, default: null, min: 0, max: 100 },
    humorBonus: { type: Boolean, default: false },
  },
  { _id: false }
);

const gameQuestionReportSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    reason: { type: String, required: true, trim: true, maxlength: 400 },
    createdAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const gameQuestionSchema = new mongoose.Schema(
  {
    gameType: {
      type: String,
      required: true,
      enum: GAME_TYPES,
      index: true,
    },
    difficulty: {
      type: String,
      required: true,
      enum: GAME_DIFFICULTIES,
      default: "medium",
      index: true,
    },
    cefrLevel: {
      type: String,
      enum: GAME_CEFR_LEVELS,
      default: "B1",
    },
    question: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1200,
    },
    // Structured per-game payload (e.g. scrambled letters, error spans, 5 prompt words, word tiles)
    promptData: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    options: {
      type: [gameOptionSchema],
      default: [],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length <= 12,
        message: "Options cannot exceed 12 entries.",
      },
    },
    // Protected answer key used server-side during submission grading
    correctAnswer: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
    },
    hint: {
      type: String,
      default: "",
      trim: true,
      maxlength: 500,
    },
    explanation: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 1500,
    },
    banglaMeaning: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 1500,
    },
    exampleSentence: {
      type: String,
      default: "",
      trim: true,
      maxlength: 600,
    },
    xp: {
      type: Number,
      default: 100,
      min: 50,
      max: 1000,
    },
    topic: {
      type: String,
      default: "General",
      trim: true,
      maxlength: 120,
    },
    isActive: {
      type: Boolean,
      default: true,
      index: true,
    },
    reportCount: {
      type: Number,
      default: 0,
      min: 0,
    },
    reportStatus: {
      type: String,
      enum: GAME_REPORT_STATUSES,
      default: "none",
    },
    reports: {
      type: [gameQuestionReportSchema],
      default: [],
    },
  },
  { timestamps: true }
);

gameQuestionSchema.index({ gameType: 1, difficulty: 1, isActive: 1 });
gameQuestionSchema.index({ topic: 1, isActive: 1 });
gameQuestionSchema.index({ reportStatus: 1, reportCount: -1, updatedAt: -1 });
gameQuestionSchema.index({ createdAt: -1 });

export default mongoose.models.GameQuestion ||
  mongoose.model("GameQuestion", gameQuestionSchema);
