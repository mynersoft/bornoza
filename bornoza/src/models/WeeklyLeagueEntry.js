import mongoose from "mongoose";
import { LEAGUE_TIERS } from "../lib/games/constants.js";

const weeklyLeagueEntrySchema = new mongoose.Schema(
  {
    userId: {
      type: String,
      required: true,
      trim: true,
    },
    weekKey: {
      type: String,
      required: true,
      trim: true,
      match: /^\d{4}-W\d{2}$/,
    },
    tier: {
      type: String,
      required: true,
      enum: LEAGUE_TIERS,
      default: "bronze",
    },
    groupId: {
      type: String,
      required: true,
      trim: true,
      maxlength: 80,
    },
    weeklyXP: {
      type: Number,
      default: 0,
      min: 0,
    },
  },
  { timestamps: true }
);

weeklyLeagueEntrySchema.index({ userId: 1, weekKey: 1 }, { unique: true });
weeklyLeagueEntrySchema.index({ weekKey: 1, tier: 1, groupId: 1, weeklyXP: -1 });
weeklyLeagueEntrySchema.index({ weekKey: 1, weeklyXP: -1 });

export default mongoose.models.WeeklyLeagueEntry ||
  mongoose.model("WeeklyLeagueEntry", weeklyLeagueEntrySchema);
