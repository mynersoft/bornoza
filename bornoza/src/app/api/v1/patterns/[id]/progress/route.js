import mongoose from "mongoose";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import { recordStudentActivity, syncUserLevelProgress } from "@/lib/studentHelpers";
import { hasActivePremiumSubscription } from "@/lib/subscriptionUtils";
import Pattern from "@/models/Pattern";
import UserPatternProgress from "@/models/UserPatternProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req, context) {
  try {
    const auth = await requireStudent(req);
    if (auth.error) return auth.error;
    const { params, user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
    const { id } = await params;
    if (!id || !mongoose.Types.ObjectId.isValid(id)) {
      throw new AppError(400, "INVALID_PATTERN_ID", "Invalid pattern ID.");
    }

    const body = await req.json().catch(() => ({}));
    const completed = body?.completed === undefined ? true : Boolean(body.completed);

    const pattern = await Pattern.findById(id).select("isPremium").lean();
    if (!pattern) {
      throw new AppError(404, "PATTERN_NOT_FOUND", "Sentence pattern not found.");
    }
    if (pattern.isPremium && !hasActivePremiumSubscription(user)) {
      throw new AppError(
        402,
        "SUBSCRIPTION_REQUIRED",
        "An active subscription is required to complete this premium pattern."
      );
    }

    const userId = user.firebaseUid;
    const now = new Date();

    await UserPatternProgress.findOneAndUpdate(
      { userId, patternId: id },
      {
        $set: {
          isCompleted: completed,
          completedAt: completed ? now : null,
        },
      },
      { upsert: true, new: true }
    );

    if (completed) {
      await recordStudentActivity({ userDoc: user, type: "pattern", patternId: id, now });
    }
    await syncUserLevelProgress({ userId, now }).catch(() => null);

    const completedCount = await UserPatternProgress.countDocuments({
      userId,
      isCompleted: true,
    });

    return Response.json({
      ok: true,
      patternId: id,
      isCompleted: completed,
      completedCount,
    });
  } catch (error) {
    return handleRouteError("POST /api/v1/patterns/[id]/progress ERROR:", error, "Request failed.");
  }
}
