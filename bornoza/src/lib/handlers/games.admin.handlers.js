import { gameOk, withGameAdmin } from "../games/adapters.js";
import {
  adminBulkImportGameQuestions,
  adminCreateGameQuestion,
  adminDeleteGameQuestion,
  adminGetGameQuestion,
  adminGetGameStats,
  adminListDailyChallenges,
  adminListGameQuestions,
  adminRunAutoSync,
  adminUpdateGameQuestion,
  adminUpsertDailyChallenge,
} from "../../modules/games/games.admin.service.js";
import { readJson } from "../../validators/auth.validator.js";
import {
  isValidObjectIdString,
  validatePaginationParams,
} from "../../validators/games.validator.js";
import { AppError } from "../errors.js";

export const getAdminGameQuestionsHandler = withGameAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const { page, limit } = validatePaginationParams(searchParams, { defaultLimit: 20, maxLimit: 60 });
  const rawActive = searchParams.get("isActive");
  const isActive =
    rawActive === "true" ? true : rawActive === "false" ? false : null;

  const data = await adminListGameQuestions({
    gameType: searchParams.get("gameType") || null,
    difficulty: searchParams.get("difficulty") || null,
    cefrLevel: searchParams.get("cefrLevel") || null,
    isActive,
    reportStatus: searchParams.get("reportStatus") || null,
    search: searchParams.get("search") || "",
    page,
    limit,
  });
  return gameOk(data);
});

export const postAdminGameQuestionHandler = withGameAdmin(async (req) => {
  const body = await readJson(req);
  const data = await adminCreateGameQuestion(body);
  return gameOk(data, 201);
});

export const getAdminGameQuestionByIdHandler = withGameAdmin(async (_req, ctx) => {
  const { id } = await ctx.params;
  if (!isValidObjectIdString(id)) {
    throw new AppError(400, "INVALID_QUESTION_ID", "Valid question ID is required.");
  }
  const data = await adminGetGameQuestion(id);
  return gameOk(data);
});

export const patchAdminGameQuestionByIdHandler = withGameAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  if (!isValidObjectIdString(id)) {
    throw new AppError(400, "INVALID_QUESTION_ID", "Valid question ID is required.");
  }
  const body = await readJson(req);
  const data = await adminUpdateGameQuestion(id, body);
  return gameOk(data);
});

export const deleteAdminGameQuestionByIdHandler = withGameAdmin(async (req, ctx) => {
  const { id } = await ctx.params;
  if (!isValidObjectIdString(id)) {
    throw new AppError(400, "INVALID_QUESTION_ID", "Valid question ID is required.");
  }
  const { searchParams } = new URL(req.url);
  const hard = searchParams.get("hard") === "true";
  const data = await adminDeleteGameQuestion(id, { hard });
  return gameOk(data);
});

export const postAdminGamesImportHandler = withGameAdmin(async (req) => {
  const body = await readJson(req);
  const data = await adminBulkImportGameQuestions(body);
  return gameOk(data);
});

export const getAdminDailyChallengesHandler = withGameAdmin(async (req) => {
  const { searchParams } = new URL(req.url);
  const { page, limit } = validatePaginationParams(searchParams, { defaultLimit: 20, maxLimit: 50 });
  const data = await adminListDailyChallenges({ page, limit });
  return gameOk(data);
});

export const postAdminDailyChallengeHandler = withGameAdmin(async (req, ctx) => {
  const body = await readJson(req);
  const adminUid = ctx?.caller?.uid || null;
  const data = await adminUpsertDailyChallenge(body, adminUid);
  return gameOk(data);
});

export const getAdminGameStatsHandler = withGameAdmin(async () => {
  const data = await adminGetGameStats();
  return gameOk(data);
});

export const postAdminGamesAutoSyncHandler = withGameAdmin(async () => {
  const data = await adminRunAutoSync();
  return gameOk(data);
});
