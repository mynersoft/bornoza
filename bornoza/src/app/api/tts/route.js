import { apiHandler } from "@/lib/apiHandler";
import { AppError } from "@/lib/errors";
import { ok } from "@/lib/response";
import { ttsSpeakRequestSchema } from "@/lib/validation/schemas";
import { withAuth } from "@/middleware/auth";
import { generateAndCacheTts } from "@/modules/tts/tts.service";
import { readJson } from "@/validators/auth.validator";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export const POST = apiHandler(
  withAuth(async (req) => {
    const rawBody = await readJson(req);
    const parsed = ttsSpeakRequestSchema.safeParse(rawBody);
    if (!parsed.success) {
      throw new AppError(
        400,
        "VALIDATION_ERROR",
        parsed.error.issues[0]?.message || "Invalid TTS request payload."
      );
    }

    const result = await generateAndCacheTts(parsed.data);
    return ok(result, 200, {
      "Cache-Control": "public, max-age=3600, s-maxage=86400",
    });
  }),
  { limit: 60 }
);
