import { ok } from "../response.js";
import { withAuth } from "../../middleware/auth.js";
import { readJson } from "../../validators/auth.validator.js";
import {
  getStudentSyncSettings,
  processStudentDailySyncBatch,
  updateStudentSyncSettings,
} from "../../modules/student/studentSync.service.js";

export const getStudentSync = withAuth(
  async (_request, { user }) => {
    const settings = await getStudentSyncSettings(user);
    return ok({ settings });
  },
  { limit: 60 }
);

export const putStudentSync = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const settings = await updateStudentSyncSettings(user, body);
    return ok({ settings });
  },
  { limit: 30 }
);

export const postStudentSync = withAuth(
  async (request, { user }) => {
    const body = await readJson(request);
    const result = await processStudentDailySyncBatch({
      userDoc: user,
      body,
      now: new Date(),
    });
    return ok(result);
  },
  { limit: 30 }
);
