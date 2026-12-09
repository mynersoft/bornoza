/**
 * Dev-only idempotent seed script for Bornoza Games.
 * Seeds 90 B1-B2 questions (15 per game across all 6 districts) + starter Daily Challenges.
 *
 * Usage:
 *   MONGODB_URI="mongodb+srv://..." node scripts/seed-games.mjs
 */
import mongoose from "mongoose";
import GameQuestion from "../src/models/GameQuestion.js";
import GameDailyChallenge from "../src/models/GameDailyChallenge.js";
import { BORNOZA_DISTRICTS, GAME_XP_RULES, addDaysToDateKey, getDhakaDateKey } from "../src/lib/games/constants.js";
import { BORNOZA_GAMES_SEED_QUESTIONS } from "../src/modules/games/seedQuestionsData.js";
import { validateAdminQuestionPayload } from "../src/validators/games.validator.js";

const uri = process.env.MONGODB_URI?.trim()?.replace(/^["']|["']$/g, "");
if (!uri) {
  console.error("ERROR: MONGODB_URI environment variable is required to run seed-games.");
  process.exit(1);
}

async function runSeed() {
  await mongoose.connect(uri, { bufferCommands: false });
  console.log("Connected to MongoDB for Bornoza Games seed...");

  const validatedOps = BORNOZA_GAMES_SEED_QUESTIONS.map((raw) => {
    const doc = validateAdminQuestionPayload(raw, { partial: false });
    return {
      updateOne: {
        filter: { gameType: doc.gameType, question: doc.question },
        update: { $set: doc },
        upsert: true,
      },
    };
  });

  const bulkResult = await GameQuestion.bulkWrite(validatedOps, { ordered: false });
  console.log(
    `Questions seeded: upserted=${bulkResult.upsertedCount || 0}, modified=${bulkResult.modifiedCount || 0}, matched=${bulkResult.matchedCount || 0}`
  );

  // Seed today + next 2 days of Daily Challenges idempotently if missing
  const todayKey = getDhakaDateKey();
  for (let offset = 0; offset < 3; offset += 1) {
    const dateKey = addDaysToDateKey(todayKey, offset);
    const district = BORNOZA_DISTRICTS[offset % BORNOZA_DISTRICTS.length];
    await GameDailyChallenge.updateOne(
      { dateKey },
      {
        $setOnInsert: {
          dateKey,
          title: `${district.districtName} Daily Challenge`,
          description: `Complete today's ${district.name} round for +${GAME_XP_RULES.DAILY_CHALLENGE_XP} bonus XP!`,
          gameType: district.gameType,
          difficulty: "medium",
          bonusXP: GAME_XP_RULES.DAILY_CHALLENGE_XP,
          isActive: true,
        },
      },
      { upsert: true }
    );
  }

  const perGame = await GameQuestion.aggregate([
    { $match: { isActive: true } },
    { $group: { _id: "$gameType", count: { $sum: 1 } } },
    { $sort: { _id: 1 } },
  ]);
  console.log("Active questions per district:", perGame);

  await mongoose.disconnect();
  console.log("Bornoza Games seed complete.");
}

runSeed().catch(async (err) => {
  console.error("Bornoza Games seed failed:", err);
  await mongoose.disconnect().catch(() => {});
  process.exit(1);
});
