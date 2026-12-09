import mongoose from "mongoose";
import { GAME_DIFFICULTIES, GAME_TYPES, GAME_XP_RULES } from "../lib/games/constants.js";

const gameDailyChallengeSchema = new mongoose.Schema(
  {
    dateKey: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      match: /^\d{4}-\d{2}-\d{2}$/,
    },
    title: {
      type: String,
      required: true,
      trim: true,
      minlength: 3,
      maxlength: 140,
    },
    description: {
      type: String,
      default: "",
      trim: true,
      maxlength: 400,
    },
    gameType: {
      type: String,
      required: true,
      enum: GAME_TYPES,
    },
    difficulty: {
      type: String,
      enum: GAME_DIFFICULTIES,
      default: "medium",
    },
    questionIds: {
      type: [{ type: mongoose.Schema.Types.ObjectId, ref: "GameQuestion" }],
      default: [],
    },
    bonusXP: {
      type: Number,
      default: GAME_XP_RULES.DAILY_CHALLENGE_XP,
      min: 100,
      max: 2000,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    createdByUid: {
      type: String,
      default: null,
      trim: true,
    },
  },
  { timestamps: true }
);

gameDailyChallengeSchema.index({ isActive: 1, dateKey: -1 });
gameDailyChallengeSchema.index({ gameType: 1, dateKey: -1 });

export default mongoose.models.GameDailyChallenge ||
  mongoose.model("GameDailyChallenge", gameDailyChallengeSchema);
