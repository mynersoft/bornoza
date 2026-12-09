import mongoose from "mongoose";
import {
  GAME_CEFR_FILTER_OPTIONS,
  GAME_SESSION_DIFFICULTIES,
  GAME_SESSION_MODES,
  GAME_SESSION_STATUSES,
  GAME_TYPES,
} from "../lib/games/constants.js";

const submittedAnswerSchema = new mongoose.Schema(
  {
    questionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "GameQuestion",
      required: true,
    },
    answer: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    secondaryAnswer: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    elapsedSeconds: {
      type: Number,
      default: 0,
      min: 0,
      max: 600,
    },
    hintUsed: {
      type: Boolean,
      default: false,
    },
    isCorrect: {
      type: Boolean,
      default: false,
    },
    xpAwarded: {
      type: Number,
      default: 0,
      min: 0,
    },
    feedbackSummary: {
      type: String,
      default: "",
      maxlength: 600,
    },
  },
  { _id: false }
);

const sessionParticipantSchema = new mongoose.Schema(
  {
    userId: { type: String, required: true, trim: true, maxlength: 128 },
    score: { type: Number, default: 0, min: 0 },
    joinedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const gameSessionSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    gameType: {
      type: String,
      required: true,
      enum: GAME_TYPES,
    },
    difficulty: {
      type: String,
      enum: GAME_SESSION_DIFFICULTIES,
      default: "medium",
    },
    cefrLevel: {
      type: String,
      enum: GAME_CEFR_FILTER_OPTIONS,
      default: "ALL",
    },
    mode: {
      type: String,
      enum: GAME_SESSION_MODES,
      default: "standard",
    },
    challengeDateKey: {
      type: String,
      default: null,
      trim: true,
    },
    questionIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "GameQuestion", required: true }],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 30,
        message: "A game session must contain between 1 and 30 questions.",
      },
    },
    // Protected server-only answer key: never selected by default or returned in start payload
    answerKey: {
      type: mongoose.Schema.Types.Mixed,
      required: true,
      select: false,
    },
    submittedAnswers: {
      type: [submittedAnswerSchema],
      default: [],
    },
    hintsUsed: {
      type: Number,
      default: 0,
      min: 0,
    },
    score: {
      type: Number,
      default: 0,
      min: 0,
    },
    xpBreakdown: {
      type: mongoose.Schema.Types.Mixed,
      default: null,
    },
    correctAnswers: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalQuestions: {
      type: Number,
      required: true,
      min: 1,
      max: 30,
    },
    startedAt: {
      type: Date,
      required: true,
      default: Date.now,
    },
    completedAt: {
      type: Date,
      default: null,
    },
    status: {
      type: String,
      enum: GAME_SESSION_STATUSES,
      default: "active",
      index: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    // Reserved for future multiplayer / co-op extensions
    participants: {
      type: [sessionParticipantSchema],
      default: [],
    },
  },
  { timestamps: true }
);

// Auto-expire unsubmitted/abandoned active sessions via MongoDB TTL while retaining completed history
gameSessionSchema.index(
  { expiresAt: 1 },
  { expireAfterSeconds: 0, partialFilterExpression: { status: "active" } }
);
gameSessionSchema.index({ userId: 1, status: 1, createdAt: -1 });
gameSessionSchema.index({ userId: 1, gameType: 1, completedAt: -1 });
gameSessionSchema.index({ userId: 1, mode: 1, challengeDateKey: 1, status: 1 });

export default mongoose.models.GameSession ||
  mongoose.model("GameSession", gameSessionSchema);
