import mongoose from "mongoose";
import { GAME_CEFR_FILTER_OPTIONS, GAME_XP_RULES, LEAGUE_TIERS } from "../lib/games/constants.js";

const gameStatsSchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    preferredCefrLevel: {
      type: String,
      enum: GAME_CEFR_FILTER_OPTIONS,
      default: "ALL",
    },
    totalXP: {
      type: Number,
      default: 0,
      min: 0,
    },
    districtXP: {
      type: Map,
      of: Number,
      default: {},
    },
    gamesPlayed: {
      type: Number,
      default: 0,
      min: 0,
    },
    correctAnswers: {
      type: Number,
      default: 0,
      min: 0,
    },
    totalAnswers: {
      type: Number,
      default: 0,
      min: 0,
    },
    bestScore: {
      type: Number,
      default: 0,
      min: 0,
    },
    currentStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    longestStreak: {
      type: Number,
      default: 0,
      min: 0,
    },
    lastPlayedDate: {
      type: String,
      default: null,
      trim: true,
    },
    streakFreezes: {
      type: Number,
      default: GAME_XP_RULES.DEFAULT_STREAK_FREEZES,
      min: 0,
      max: GAME_XP_RULES.MAX_STREAK_FREEZES,
    },
    lastFreezeUsedDate: {
      type: String,
      default: null,
      trim: true,
    },
    leagueTier: {
      type: String,
      enum: LEAGUE_TIERS,
      default: "bronze",
    },
    dailyChallengesCompleted: {
      type: [String],
      default: [],
    },
  },
  { timestamps: true }
);

gameStatsSchema.index({ totalXP: -1, updatedAt: 1 });
gameStatsSchema.index({ leagueTier: 1, totalXP: -1 });
gameStatsSchema.index({ currentStreak: -1, totalXP: -1 });

export default mongoose.models.GameStats ||
  mongoose.model("GameStats", gameStatsSchema);
