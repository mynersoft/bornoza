import { Router } from "express";
import { ok } from "../lib/response.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { withAuth } from "../middleware/auth.js";
import {
  getReadingDashboard,
  getReadingPassageDetail,
  getUserReadingSettings,
  listReadingPassages,
  lookupReadingWord,
  saveReadingProgress,
  saveReadingWordToVocabulary,
  submitReadingAttempt,
  translateReadingSentence,
  updateUserReadingSettings,
} from "../modules/reading/reading.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

// GET /api/v1/reading/dashboard
router.get(
  "/dashboard",
  toExpressHandler(
    withAuth(async (_req, { user }) => {
      const data = await getReadingDashboard({ userDoc: user });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/v1/reading/passages
router.get(
  "/passages",
  toExpressHandler(
    withAuth(async (req, { user }) => {
      const { searchParams } = new URL(req.url);
      const page = Number(searchParams.get("page")) || 1;
      const limit = Number(searchParams.get("limit")) || 15;
      const level = searchParams.get("level") || "ALL";
      const categoryId = searchParams.get("categoryId") || "";
      const search = searchParams.get("search") || "";

      const data = await listReadingPassages({
        userId: user.firebaseUid,
        page,
        limit,
        level,
        categoryId,
        search,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/v1/reading/passages/:id
router.get(
  "/passages/:id",
  toExpressHandler(
    withAuth(async (_req, { params, user }) => {
      const { id } = await params;
      const data = await getReadingPassageDetail({
        userId: user.firebaseUid,
        passageId: id,
        includeUnpublished: false,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// POST /api/v1/reading/passages/:id/progress
router.post(
  "/passages/:id/progress",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await saveReadingProgress({
        userDoc: user,
        passageId: id,
        body,
      });
      return ok(data);
    }, { limit: 90 })
  )
);

// POST /api/v1/reading/passages/:id/attempt
router.post(
  "/passages/:id/attempt",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await submitReadingAttempt({
        userDoc: user,
        passageId: id,
        body,
      });
      return ok(data);
    }, { limit: 40 })
  )
);

// POST /api/v1/reading/passages/:id/sentences/translate
router.post(
  "/passages/:id/sentences/translate",
  toExpressHandler(
    withAuth(async (req, { params, user }) => {
      const { id } = await params;
      const body = await readJson(req);
      const data = await translateReadingSentence({
        userDoc: user,
        passageId: id,
        sentenceId: body?.sentenceId || "",
        sentenceIndex: body?.sentenceIndex ?? -1,
        sentenceText: body?.sentenceText || "",
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/v1/reading/word-lookup
router.get(
  "/word-lookup",
  toExpressHandler(
    withAuth(async (req, { user }) => {
      const { searchParams } = new URL(req.url);
      const word = searchParams.get("word") || "";
      const passageId = searchParams.get("passageId") || null;
      const data = await lookupReadingWord({
        userId: user.firebaseUid,
        rawWord: word,
        passageId,
      });
      return ok(data);
    }, { limit: 90 })
  )
);

// POST /api/v1/reading/vocabulary/save
router.post(
  "/vocabulary/save",
  toExpressHandler(
    withAuth(async (req, { user }) => {
      const body = await readJson(req);
      const data = await saveReadingWordToVocabulary({
        userId: user.firebaseUid,
        body,
      });
      return ok(data);
    }, { limit: 60 })
  )
);

// GET /api/v1/reading/settings
router.get(
  "/settings",
  toExpressHandler(
    withAuth(async (_req, { user }) => {
      const settings = await getUserReadingSettings(user);
      return ok({ settings });
    }, { limit: 60 })
  )
);

// PUT /api/v1/reading/settings
router.put(
  "/settings",
  toExpressHandler(
    withAuth(async (req, { user }) => {
      const body = await readJson(req);
      const settings = await updateUserReadingSettings(user, body);
      return ok({ settings });
    }, { limit: 30 })
  )
);

export default router;
