import { ok } from "../response.js";
import { withAuth } from "../../middleware/auth.js";
import {
  buildDailyFourStrandsPlan,
  getPlacementState,
  getStudentCefrPreferences,
  listDueSpeakingMistakes,
  recordFourStrandProgress,
  reviewSpeakingMistake,
  submitPlacementDiagnostic,
  updateStudentCefrPreferences,
} from "../../modules/student/fourStrands.service.js";
import { readJson } from "../../validators/auth.validator.js";

export const getStudentCefrHandler = withAuth(
  async (_request, { user }) => {
    const data = await getStudentCefrPreferences({ userDoc: user });
    return ok(data);
  },
  { limit: 60 }
);

export const putStudentCefrHandler = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await updateStudentCefrPreferences({ userDoc: user, body });
    return ok(data);
  },
  { limit: 30 }
);

export const getPlacementHandler = withAuth(
  async (_request, { user }) => {
    const data = await getPlacementState({ userDoc: user });
    return ok(data);
  },
  { limit: 60 }
);

export const postPlacementHandler = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await submitPlacementDiagnostic({
      userDoc: user,
      answers: body?.answers || [],
    });
    return ok(data);
  },
  { limit: 20 }
);

export const getDailyPlanHandler = withAuth(
  async (_request, { user }) => {
    const data = await buildDailyFourStrandsPlan({ userDoc: user });
    return ok(data);
  },
  { limit: 60 }
);

export const postDailyPlanProgressHandler = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await recordFourStrandProgress({
      userDoc: user,
      strandId: body?.strandId,
      minutesAdded: body?.minutesAdded ?? 5,
      dictationCount: body?.dictationCount ?? 0,
      wpm: body?.wpm ?? 0,
    });
    return ok(data);
  },
  { limit: 60 }
);

export const getSpeakingMistakesHandler = withAuth(
  async (request, { user }) => {
    const { searchParams } = new URL(request.url);
    const limit = Number(searchParams.get("limit") || 15);
    const data = await listDueSpeakingMistakes({ userId: user.firebaseUid, limit });
    return ok(data);
  },
  { limit: 60 }
);

export const postReviewSpeakingMistakeHandler = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const data = await reviewSpeakingMistake({
      userId: user.firebaseUid,
      mistakeId: body?.mistakeId,
      wasCorrect: Boolean(body?.wasCorrect),
    });
    return ok(data);
  },
  { limit: 60 }
);
