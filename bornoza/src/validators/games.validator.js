import { AppError } from "../lib/errors.js";
import {
  GAME_CEFR_FILTER_OPTIONS,
  GAME_CEFR_LEVELS,
  GAME_DIFFICULTIES,
  GAME_REPORT_STATUSES,
  GAME_SESSION_DIFFICULTIES,
  GAME_SESSION_MODES,
  GAME_TYPES,
  GAME_XP_RULES,
  getDhakaDateKey,
} from "../lib/games/constants.js";

const OBJECT_ID_REGEX = /^[a-f\d]{24}$/i;

export function isValidObjectIdString(value) {
  return OBJECT_ID_REGEX.test(String(value || "").trim());
}

export function validateStartSessionPayload(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "VALIDATION_ERROR", "Request body must be a JSON object.");
  }

  const mode = String(body.mode || "standard").trim().toLowerCase();
  if (!GAME_SESSION_MODES.includes(mode)) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid game session mode.");
  }

  let gameType = body.gameType ? String(body.gameType).trim().toLowerCase() : "";
  if (mode === "standard") {
    if (!GAME_TYPES.includes(gameType)) {
      throw new AppError(400, "VALIDATION_ERROR", "Please select a valid Bornoza game district.");
    }
  } else if (gameType && !GAME_TYPES.includes(gameType)) {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid gameType filter.");
  }

  const difficulty = String(body.difficulty || "medium").trim().toLowerCase();
  if (!GAME_SESSION_DIFFICULTIES.includes(difficulty)) {
    throw new AppError(400, "VALIDATION_ERROR", "Difficulty must be easy, medium, hard, or mixed.");
  }

  let cefrLevel = null;
  if (body.cefrLevel !== undefined && body.cefrLevel !== null && String(body.cefrLevel).trim() !== "") {
    const upper = String(body.cefrLevel).trim().toUpperCase();
    if (!GAME_CEFR_FILTER_OPTIONS.includes(upper)) {
      throw new AppError(400, "VALIDATION_ERROR", "CEFR level must be B1, B2, or ALL.");
    }
    cefrLevel = upper;
  }

  let count = null;
  if (body.count !== undefined && body.count !== null) {
    const parsed = Number(body.count);
    if (!Number.isFinite(parsed)) {
      throw new AppError(400, "VALIDATION_ERROR", "Question count must be a number.");
    }
    count = Math.max(1, Math.min(15, Math.floor(parsed)));
  }

  return { gameType: gameType || null, difficulty, cefrLevel, mode, count };
}

export function validateSubmitSessionPayload(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "VALIDATION_ERROR", "Request body must be a JSON object.");
  }

  const sessionId = String(body.sessionId || "").trim();
  if (!isValidObjectIdString(sessionId)) {
    throw new AppError(400, "INVALID_SESSION_ID", "Valid sessionId is required.");
  }

  if (!Array.isArray(body.answers) || body.answers.length === 0) {
    throw new AppError(400, "VALIDATION_ERROR", "answers must be a non-empty array.");
  }
  if (body.answers.length > 30) {
    throw new AppError(400, "VALIDATION_ERROR", "Too many answers submitted in one session.");
  }

  // Strictly whitelist fields: any client-supplied xp/score/isCorrect fields are discarded
  const answers = body.answers.map((entry, idx) => {
    if (!entry || typeof entry !== "object") {
      throw new AppError(400, "VALIDATION_ERROR", `Answer at index ${idx} is invalid.`);
    }
    const questionId = String(entry.questionId || "").trim();
    if (!isValidObjectIdString(questionId)) {
      throw new AppError(400, "VALIDATION_ERROR", `Invalid questionId at index ${idx}.`);
    }
    const rawElapsed = Number(entry.elapsedSeconds);
    const elapsedSeconds = Number.isFinite(rawElapsed)
      ? Math.max(0, Math.min(600, Math.round(rawElapsed)))
      : 0;

    return {
      questionId,
      answer: entry.answer ?? null,
      secondaryAnswer: entry.secondaryAnswer ?? null,
      elapsedSeconds,
      hintUsed: Boolean(entry.hintUsed),
    };
  });

  return { sessionId, answers };
}

export function validatePreferencesPayload(body = {}) {
  const cefr = String(body?.preferredCefrLevel || body?.cefrLevel || "").trim().toUpperCase();
  if (!GAME_CEFR_FILTER_OPTIONS.includes(cefr)) {
    throw new AppError(400, "VALIDATION_ERROR", "preferredCefrLevel must be B1, B2, or ALL.");
  }
  return { preferredCefrLevel: cefr };
}

export function validateReportPayload(body = {}) {
  const questionId = String(body?.questionId || "").trim();
  if (!isValidObjectIdString(questionId)) {
    throw new AppError(400, "VALIDATION_ERROR", "Valid questionId is required.");
  }
  const reason = String(body?.reason || "").trim().replace(/\s+/g, " ");
  if (reason.length < 3 || reason.length > 400) {
    throw new AppError(400, "VALIDATION_ERROR", "Report reason must be between 3 and 400 characters.");
  }
  return { questionId, reason };
}

export function validatePaginationParams(searchParams, { defaultLimit = 20, maxLimit = 50 } = {}) {
  const rawPage = Number(searchParams.get("page") || 1);
  const rawLimit = Number(searchParams.get("limit") || defaultLimit);
  const page = Number.isFinite(rawPage) ? Math.max(1, Math.min(500, Math.floor(rawPage))) : 1;
  const limit = Number.isFinite(rawLimit)
    ? Math.max(1, Math.min(maxLimit, Math.floor(rawLimit)))
    : defaultLimit;
  return { page, limit, skip: (page - 1) * limit };
}

function normalizeOptionsList(rawOptions) {
  if (!rawOptions) return [];
  let list = rawOptions;
  if (typeof rawOptions === "string") {
    const trimmed = rawOptions.trim();
    if (!trimmed) return [];
    try {
      list = JSON.parse(trimmed);
    } catch {
      throw new AppError(400, "VALIDATION_ERROR", "options string must be valid JSON array.");
    }
  }
  if (!Array.isArray(list)) {
    throw new AppError(400, "VALIDATION_ERROR", "options must be an array.");
  }
  if (list.length > 12) {
    throw new AppError(400, "VALIDATION_ERROR", "options cannot exceed 12 items.");
  }

  return list.map((opt, idx) => {
    if (!opt || typeof opt !== "object") {
      throw new AppError(400, "VALIDATION_ERROR", `Option at index ${idx} must be an object.`);
    }
    const id = String(opt.id ?? `opt-${idx + 1}`).trim();
    const text = String(opt.text ?? "").trim();
    if (!id || !text) {
      throw new AppError(400, "VALIDATION_ERROR", `Option at index ${idx} requires non-empty id and text.`);
    }
    const cleanOpt = {
      id: id.slice(0, 64),
      text: text.slice(0, 400),
      wrongReason: String(opt.wrongReason ?? "").trim().slice(0, 600),
      humorBonus: Boolean(opt.humorBonus),
    };
    if (opt.politenessScore !== undefined && opt.politenessScore !== null && opt.politenessScore !== "") {
      const p = Number(opt.politenessScore);
      if (!Number.isFinite(p) || p < 0 || p > 100) {
        throw new AppError(400, "VALIDATION_ERROR", `Option "${id}" politenessScore must be 0-100.`);
      }
      cleanOpt.politenessScore = Math.round(p);
    } else {
      cleanOpt.politenessScore = null;
    }
    if (opt.naturalnessScore !== undefined && opt.naturalnessScore !== null && opt.naturalnessScore !== "") {
      const n = Number(opt.naturalnessScore);
      if (!Number.isFinite(n) || n < 0 || n > 100) {
        throw new AppError(400, "VALIDATION_ERROR", `Option "${id}" naturalnessScore must be 0-100.`);
      }
      cleanOpt.naturalnessScore = Math.round(n);
    } else {
      cleanOpt.naturalnessScore = null;
    }
    return cleanOpt;
  });
}

function parseMaybeJson(val, fallback) {
  if (val === undefined || val === null || val === "") return fallback;
  if (typeof val !== "string") return val;
  const trimmed = val.trim();
  if (!trimmed) return fallback;
  if (
    (trimmed.startsWith("{") && trimmed.endsWith("}")) ||
    (trimmed.startsWith("[") && trimmed.endsWith("]"))
  ) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return val;
    }
  }
  return val;
}

export function validateAdminQuestionPayload(body = {}, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "VALIDATION_ERROR", "Question payload must be an object.");
  }

  const out = {};

  if (!partial || body.gameType !== undefined) {
    const gameType = String(body.gameType || "").trim().toLowerCase();
    if (!GAME_TYPES.includes(gameType)) {
      throw new AppError(400, "VALIDATION_ERROR", `gameType must be one of: ${GAME_TYPES.join(", ")}.`);
    }
    out.gameType = gameType;
  }

  if (!partial || body.difficulty !== undefined) {
    const difficulty = String(body.difficulty || "medium").trim().toLowerCase();
    if (!GAME_DIFFICULTIES.includes(difficulty)) {
      throw new AppError(400, "VALIDATION_ERROR", "difficulty must be easy, medium, or hard.");
    }
    out.difficulty = difficulty;
  }

  if (!partial || body.cefrLevel !== undefined) {
    const cefrLevel = String(body.cefrLevel || "B1").trim().toUpperCase();
    if (!GAME_CEFR_LEVELS.includes(cefrLevel)) {
      throw new AppError(400, "VALIDATION_ERROR", "cefrLevel must be B1 or B2.");
    }
    out.cefrLevel = cefrLevel;
  }

  if (!partial || body.question !== undefined) {
    const question = String(body.question || "").trim();
    if (question.length < 3 || question.length > 1200) {
      throw new AppError(400, "VALIDATION_ERROR", "question must be between 3 and 1200 characters.");
    }
    out.question = question;
  }

  if (!partial || body.promptData !== undefined) {
    const parsedPrompt = parseMaybeJson(body.promptData, {});
    if (parsedPrompt !== null && typeof parsedPrompt !== "object") {
      throw new AppError(400, "VALIDATION_ERROR", "promptData must be a JSON object.");
    }
    out.promptData = parsedPrompt || {};
  }

  if (!partial || body.options !== undefined) {
    out.options = normalizeOptionsList(body.options);
  }

  if (!partial || body.correctAnswer !== undefined) {
    const parsedAns = parseMaybeJson(body.correctAnswer, undefined);
    const isMissing =
      parsedAns === undefined ||
      parsedAns === null ||
      (typeof parsedAns === "string" && parsedAns.trim().length === 0) ||
      (Array.isArray(parsedAns) && parsedAns.length === 0);
    if (isMissing) {
      throw new AppError(400, "VALIDATION_ERROR", "correctAnswer is required.");
    }
    out.correctAnswer = parsedAns;
  }

  if (!partial || body.hint !== undefined) {
    out.hint = String(body.hint ?? "").trim().slice(0, 500);
  }

  if (!partial || body.explanation !== undefined) {
    const explanation = String(body.explanation || "").trim();
    if (explanation.length < 3 || explanation.length > 1500) {
      throw new AppError(400, "VALIDATION_ERROR", "explanation must be between 3 and 1500 characters.");
    }
    out.explanation = explanation;
  }

  if (!partial || body.banglaMeaning !== undefined) {
    const banglaMeaning = String(body.banglaMeaning || "").trim();
    if (banglaMeaning.length < 2 || banglaMeaning.length > 1500) {
      throw new AppError(400, "VALIDATION_ERROR", "banglaMeaning must be between 2 and 1500 characters.");
    }
    out.banglaMeaning = banglaMeaning;
  }

  if (!partial || body.exampleSentence !== undefined) {
    out.exampleSentence = String(body.exampleSentence ?? "").trim().slice(0, 600);
  }

  if (!partial || body.xp !== undefined) {
    const rawXp = body.xp ?? GAME_XP_RULES.CORRECT_BASE_XP;
    const xp = Number(rawXp);
    if (!Number.isFinite(xp) || xp < 50 || xp > 1000) {
      throw new AppError(400, "VALIDATION_ERROR", "xp must be between 50 and 1000.");
    }
    out.xp = Math.round(xp);
  }

  if (!partial || body.topic !== undefined) {
    out.topic = String(body.topic || "General").trim().slice(0, 120) || "General";
  }

  if (!partial || body.isActive !== undefined) {
    if (typeof body.isActive === "string") {
      out.isActive = body.isActive.trim().toLowerCase() !== "false";
    } else {
      out.isActive = body.isActive !== false;
    }
  }

  if (partial && body.reportStatus !== undefined) {
    const rs = String(body.reportStatus || "").trim().toLowerCase();
    if (!GAME_REPORT_STATUSES.includes(rs)) {
      throw new AppError(400, "VALIDATION_ERROR", "Invalid reportStatus.");
    }
    out.reportStatus = rs;
    if (rs === "resolved" || rs === "none") {
      out.reportCount = 0;
    }
  }

  return out;
}

export function validateAdminDailyChallengePayload(body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "VALIDATION_ERROR", "Daily challenge payload must be an object.");
  }

  const dateKey = String(body.dateKey || getDhakaDateKey()).trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateKey)) {
    throw new AppError(400, "VALIDATION_ERROR", "dateKey must use YYYY-MM-DD format.");
  }

  const title = String(body.title || "").trim();
  if (title.length < 3 || title.length > 140) {
    throw new AppError(400, "VALIDATION_ERROR", "title must be between 3 and 140 characters.");
  }

  const gameType = String(body.gameType || "").trim().toLowerCase();
  if (!GAME_TYPES.includes(gameType)) {
    throw new AppError(400, "VALIDATION_ERROR", "Please choose a valid gameType.");
  }

  const difficulty = String(body.difficulty || "medium").trim().toLowerCase();
  if (!GAME_DIFFICULTIES.includes(difficulty)) {
    throw new AppError(400, "VALIDATION_ERROR", "difficulty must be easy, medium, or hard.");
  }

  const rawBonus = body.bonusXP ?? GAME_XP_RULES.DAILY_CHALLENGE_XP;
  const bonusXP = Number(rawBonus);
  if (!Number.isFinite(bonusXP) || bonusXP < 100 || bonusXP > 2000) {
    throw new AppError(400, "VALIDATION_ERROR", "bonusXP must be between 100 and 2000.");
  }

  const questionIds = Array.isArray(body.questionIds)
    ? body.questionIds
        .map((id) => String(id || "").trim())
        .filter((id) => isValidObjectIdString(id))
    : [];

  return {
    dateKey,
    title,
    description: String(body.description || "").trim().slice(0, 400),
    gameType,
    difficulty,
    questionIds,
    bonusXP: Math.round(bonusXP),
    isActive: body.isActive !== false,
  };
}

/**
 * RFC-4180 compliant CSV parser for Bornoza Games bulk import.
 */
export function parseGamesCsvText(csvText = "") {
  const clean = String(csvText || "").replace(/^\uFEFF/, "").trim();
  if (!clean) return [];

  const rows = [];
  let row = [];
  let field = "";
  let inQuotes = false;

  for (let i = 0; i < clean.length; i += 1) {
    const ch = clean[i];
    const next = clean[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === ",") {
      row.push(field.trim());
      field = "";
    } else if (ch === "\r" && next === "\n") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
      i += 1;
    } else if (ch === "\n" || ch === "\r") {
      row.push(field.trim());
      if (row.some((cell) => cell.length > 0)) rows.push(row);
      row = [];
      field = "";
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell.length > 0)) {
    rows.push(row);
  }

  if (rows.length < 2) return [];
  const headers = rows[0].map((h) => h.trim());
  const records = [];

  for (let r = 1; r < rows.length; r += 1) {
    const values = rows[r];
    const rec = { _rowNumber: r + 1 };
    for (let c = 0; c < headers.length; c += 1) {
      const key = headers[c];
      if (!key) continue;
      rec[key] = values[c] ?? "";
    }
    records.push(rec);
  }
  return records;
}

export function extractBulkImportRecords(body = {}) {
  if (!body || typeof body !== "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Bulk import payload must be an object.");
  }

  if (Array.isArray(body.questions) || Array.isArray(body.items)) {
    const list = body.questions || body.items;
    if (list.length === 0) {
      throw new AppError(400, "VALIDATION_ERROR", "questions array cannot be empty.");
    }
    if (list.length > 250) {
      throw new AppError(400, "VALIDATION_ERROR", "Maximum 250 questions per import batch.");
    }
    return list.map((item, idx) => ({ rowNumber: idx + 1, raw: item }));
  }

  if (typeof body.csv === "string" && body.csv.trim().length > 0) {
    const parsed = parseGamesCsvText(body.csv);
    if (parsed.length === 0) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        "CSV must include a header row and at least one question row."
      );
    }
    if (parsed.length > 250) {
      throw new AppError(400, "VALIDATION_ERROR", "Maximum 250 CSV rows per import batch.");
    }
    return parsed.map((rec) => ({ rowNumber: rec._rowNumber, raw: rec }));
  }

  throw new AppError(
    400,
    "VALIDATION_ERROR",
    "Provide either a non-empty questions JSON array or csv text."
  );
}
