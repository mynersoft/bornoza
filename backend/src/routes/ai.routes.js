import { Router } from "express";
import { AppError } from "../lib/errors.js";
import { ok } from "../lib/response.js";
import { toExpressHandler } from "../lib/expressAdapter.js";
import { withAuth } from "../middleware/auth.js";
import { getEffectiveAiConfig } from "../modules/ai/aiConfig.service.js";
import { speakingTurn } from "../modules/ai/speaking.service.js";
import { readJson } from "../validators/auth.validator.js";
import { validateSpeakingTurn } from "../validators/speaking.validator.js";

const router = Router();

// POST /api/v1/ai/speaking/turn
router.post(
  "/speaking/turn",
  toExpressHandler(
    withAuth(
      async (request, { user }) => {
        const input = validateSpeakingTurn(await readJson(request));
        const config = await getEffectiveAiConfig();
        const maxChars = Math.max(100, Number(config?.limits?.maxMessageChars || 500));
        if (input.message.length > maxChars) {
          throw new AppError(
            400,
            "VALIDATION_ERROR",
            `Message is too long (max ${maxChars} characters).`
          );
        }
        const isPremium =
          user?.subscriptionStatus === "active" || user?.subscriptionStatus === "trial";
        const result = await speakingTurn({
          ...input,
          userId: user?.firebaseUid || "system",
          isPremium,
        });
        return ok(result);
      },
      { limit: 20 }
    )
  )
);

export default router;
