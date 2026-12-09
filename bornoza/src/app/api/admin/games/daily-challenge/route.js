export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;
export {
  getAdminDailyChallengesHandler as GET,
  postAdminDailyChallengeHandler as POST,
} from "../../../../../lib/handlers/games.admin.handlers.js";
