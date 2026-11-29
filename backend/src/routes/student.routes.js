import { Router } from "express";
import { AppError } from "../lib/errors.js";
import { ok } from "../lib/response.js";
import { uploadStudentAvatar } from "../lib/cloudinaryMedia.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { withAuth } from "../middleware/auth.js";
import User from "../models/User.js";
import {
  buildStudentDashboardData,
  recordStudentActivity,
} from "../modules/student/student.service.js";
import { readJson } from "../validators/auth.validator.js";

const router = Router();

// GET /api/v1/student/dashboard
router.get(
  "/dashboard",
  toExpressHandler(
    withAuth(
      async (_request, { user }) => {
        const data = await buildStudentDashboardData({ userDoc: user });
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

// POST /api/v1/student/activity
router.post(
  "/activity",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const body = await readJson(request);
        const data = await recordStudentActivity({
          userDoc: user,
          type: body?.type || "pattern",
          patternId: body?.patternId || null,
          durationSeconds: Number(body?.durationSeconds || 0),
        });
        return ok(data);
      },
      { limit: 60 }
    )
  )
);

// POST /api/v1/student/avatar
router.post(
  "/avatar",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        let formData;
        try {
          formData = await request.formData();
        } catch {
          throw new AppError(400, "INVALID_FORM_DATA", "Expected multipart/form-data file upload.");
        }

        const file = formData.get("file");
        if (!file || typeof file.arrayBuffer !== "function") {
          throw new AppError(400, "MISSING_FILE", "A photo file is required.");
        }

        const arrayBuffer = await file.arrayBuffer();
        const buffer = Buffer.from(arrayBuffer);

        const uploaded = await uploadStudentAvatar({
          buffer,
          mimeType: file.type || "",
          fileName: file.name || "avatar.jpg",
          userId: user.firebaseUid || String(user._id),
        });

        await User.findByIdAndUpdate(
          user._id,
          { $set: { photoUrl: uploaded.url } },
          { new: true }
        );

        return ok({
          photoUrl: uploaded.url,
          publicId: uploaded.publicId,
          storage: uploaded.storage,
          bytes: uploaded.bytes,
        });
      },
      { limit: 20 }
    )
  )
);

// DELETE /api/v1/student/avatar
router.delete(
  "/avatar",
  toExpressHandler(
    withAuth(
      async (_request, { user }) => {
        await User.findByIdAndUpdate(
          user._id,
          { $set: { photoUrl: null } },
          { new: true }
        );
        return ok({ photoUrl: null });
      },
      { limit: 20 }
    )
  )
);

export default router;
