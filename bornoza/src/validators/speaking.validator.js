import { AppError } from "../lib/errors.js";

const LEVELS = ["beginner", "intermediate", "advanced"];
const TOPICS = [
  "Daily Life", "Daily Conversation", "Self Introduction", "Family", "Education", "Shopping",
  "Travel", "Travel & Airport", "Food", "Restaurant & Ordering", "Job Interviews", "Job Interview",
  "Workplace", "Office Meeting", "Social Communication", "Business Communication", "Academic Study",
];

export function validateSpeakingTurn(body) {
  const message = typeof body?.message === "string" ? body.message.trim().replace(/\s+/g, " ") : "";
  if (!message) throw new AppError(400, "VALIDATION_ERROR", "Message is required.");
  if (message.length > 500) throw new AppError(400, "VALIDATION_ERROR", "Message is too long (max 500 characters).");

  const level = LEVELS.includes(body?.level) ? body.level : "beginner";
  const topic = TOPICS.includes(body?.topic) ? body.topic : "Daily Life";

  const targetWords = (Array.isArray(body?.targetWords) ? body.targetWords : [])
    .filter((w) => typeof w === "string" && w.trim())
    .slice(0, 8)
    .map((w) => w.trim().slice(0, 48));

  const targetPattern =
    typeof body?.targetPattern === "string" ? body.targetPattern.trim().slice(0, 160) : "";

  // Only the last 10 turns are used, to keep cost low.
  const history = (Array.isArray(body?.history) ? body.history : [])
    .filter((h) => (h?.role === "user" || h?.role === "assistant") && typeof h?.content === "string" && h.content.trim())
    .slice(-10)
    .map((h) => ({ role: h.role, content: h.content.trim().slice(0, 500) }));

  return { message, level, topic, targetWords, targetPattern, history };
}
