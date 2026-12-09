import {
  enforceGameRateLimit,
  gameOk,
  resolveGameUserId,
  withGameAuth,
} from "../games/adapters.js";
import { GAME_CEFR_FILTER_OPTIONS, LEAGUE_TIERS } from "../games/constants.js";
import {
  getCatalog,
  getDailyChallengeSummary,
  getGameHistory,
  getLeaderboard,
  getMistakeQueue,
  getSessionDetail,
  reportQuestion,
  startGameSession,
  submitGameSession,
  updatePreferences,
} from "../../modules/games/games.service.js";
import { readJson } from "../../validators/auth.validator.js";
import {
  isValidObjectIdString,
  validatePaginationParams,
  validatePreferencesPayload,
  validateReportPayload,
  validateStartSessionPayload,
  validateSubmitSessionPayload,
} from "../../validators/games.validator.js";
import { AppError } from "../errors.js";

export const getGamesCatalogHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const { searchParams } = new URL(req.url);
  const rawCefr = searchParams.get("cefrLevel");
  const cefrLevelOverride =
    rawCefr && GAME_CEFR_FILTER_OPTIONS.includes(rawCefr.trim().toUpperCase())
      ? rawCefr.trim().toUpperCase()
      : null;

  const data = await getCatalog({ userId, cefrLevelOverride });
  return gameOk(data);
}, { limit: 60 });

export const patchGamesPreferencesHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const body = await readJson(req);
  const { preferredCefrLevel } = validatePreferencesPayload(body);
  const data = await updatePreferences({ userId, preferredCefrLevel });
  return gameOk(data);
}, { limit: 30 });

export const postGameSessionStartHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  enforceGameRateLimit(req, "session-start", { userId, limit: 20, windowMs: 60_000 });
  const body = await readJson(req);
  const payload = validateStartSessionPayload(body);
  const data = await startGameSession({ userId, ...payload });
  return gameOk(data, 201);
}, { limit: 25 });

export const postGameSessionSubmitHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  enforceGameRateLimit(req, "session-submit", { userId, limit: 15, windowMs: 60_000 });
  const body = await readJson(req);
  const payload = validateSubmitSessionPayload(body);
  const data = await submitGameSession({ userId, ...payload });
  return gameOk(data);
}, { limit: 20 });

export const getGameSessionByIdHandler = withGameAuth(async (_req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const { id } = await authCtx.params;
  if (!isValidObjectIdString(id)) {
    throw new AppError(400, "INVALID_SESSION_ID", "Invalid game session ID.");
  }
  const data = await getSessionDetail({ userId, sessionId: id });
  return gameOk(data);
}, { limit: 60 });

export const getGameHistoryHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const { searchParams } = new URL(req.url);
  const { page, limit } = validatePaginationParams(searchParams, { defaultLimit: 15, maxLimit: 50 });
  const gameType = searchParams.get("gameType") || null;
  const data = await getGameHistory({ userId, gameType, page, limit });
  return gameOk(data);
}, { limit: 60 });

export const getGamesLeaderboardHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const { searchParams } = new URL(req.url);
  const rawScope = String(searchParams.get("scope") || "weekly").trim().toLowerCase();
  const scope = rawScope === "all_time" || rawScope === "all-time" ? "all_time" : "weekly";
  const rawTier = String(searchParams.get("tier") || "").trim().toLowerCase();
  const tier = LEAGUE_TIERS.includes(rawTier) ? rawTier : null;
  const { page, limit } = validatePaginationParams(searchParams, { defaultLimit: 30, maxLimit: 50 });

  const data = await getLeaderboard({ userId, scope, tier, page, limit });
  return gameOk(data);
}, { limit: 60 });

export const getGamesDailyChallengeHandler = withGameAuth(async (_req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const data = await getDailyChallengeSummary({ userId });
  return gameOk(data);
}, { limit: 60 });

export const getGamesMistakesHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  const { searchParams } = new URL(req.url);
  const gameType = searchParams.get("gameType") || null;
  const dueOnly = searchParams.get("dueOnly") === "true";
  const { page, limit } = validatePaginationParams(searchParams, { defaultLimit: 20, maxLimit: 50 });

  const data = await getMistakeQueue({ userId, gameType, dueOnly, page, limit });
  return gameOk(data);
}, { limit: 60 });

export const postGameReportQuestionHandler = withGameAuth(async (req, authCtx) => {
  const userId = resolveGameUserId(authCtx);
  enforceGameRateLimit(req, "report-question", { userId, limit: 10, windowMs: 60_000 });
  const body = await readJson(req);
  const payload = validateReportPayload(body);
  const data = await reportQuestion({ userId, ...payload });
  return gameOk(data);
}, { limit: 15 });
