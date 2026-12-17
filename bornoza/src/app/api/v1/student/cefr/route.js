import { AppError } from "@/lib/errors";
import { CEFR_CHOICES, deriveLearningLevelFromCefrs, normalizeCefrChoice } from "@/lib/fourStrandsUtils";
import {
  handleRouteError,
  ok,
  readJson,
  requireStudent,
} from "@/lib/routeAuth";
import User from "@/models/User";
import UserSettings from "@/models/UserSettings";

export const runtime = "nodejs";

function learningLevelToFallbackCefr(learningLevel) {
  const raw = String(learningLevel || "").trim().toLowerCase();
  if (raw === "advanced") return "B2";
  if (raw === "intermediate") return "B1";
  return "A1";
}

function resolveUserCefrLevels(settings, userDoc) {
  const fallback = settings?.placement?.cefrLevel || learningLevelToFallbackCefr(userDoc?.learningLevel);
  return {
    vocabularyLevel: normalizeCefrChoice(settings?.vocabulary?.preferredLevel, fallback),
    patternsLevel: normalizeCefrChoice(settings?.patterns?.preferredLevel, fallback),
    readingLevel: normalizeCefrChoice(settings?.reading?.preferredLevel, fallback),
  };
}

async function getStudentCefrPreferences({ userDoc }) {
  const settings = await UserSettings.findOne({ user: userDoc._id })
    .select("placement vocabulary.preferredLevel patterns.preferredLevel reading.preferredLevel")
    .lean();

  const { vocabularyLevel, patternsLevel, readingLevel } = resolveUserCefrLevels(settings, userDoc);
  const derivedLearningLevel = deriveLearningLevelFromCefrs([
    vocabularyLevel,
    patternsLevel,
    readingLevel,
  ]);

  return {
    vocabularyLevel,
    patternsLevel,
    readingLevel,
    learningLevel: userDoc?.learningLevel || derivedLearningLevel,
    placement: {
      completed: Boolean(settings?.placement?.completedAt),
      cefrLevel: settings?.placement?.cefrLevel || null,
      scorePercent: settings?.placement?.scorePercent ?? null,
    },
  };
}

async function updateStudentCefrPreferences({ userDoc, body = {} }) {
  const current = await getStudentCefrPreferences({ userDoc });

  const parseField = (rawVal, prevVal, label) => {
    if (rawVal === undefined) return prevVal;
    const upper = String(rawVal || "").trim().toUpperCase();
    if (!CEFR_CHOICES.includes(upper)) {
      throw new AppError(400, "INVALID_CEFR_LEVEL", `${label} must be ALL or A1..C2.`);
    }
    return upper;
  };

  const vocabularyLevel = parseField(body.vocabularyLevel, current.vocabularyLevel, "vocabularyLevel");
  const patternsLevel = parseField(body.patternsLevel, current.patternsLevel, "patternsLevel");
  const readingLevel = parseField(body.readingLevel, current.readingLevel, "readingLevel");
  const learningLevel = deriveLearningLevelFromCefrs([
    vocabularyLevel,
    patternsLevel,
    readingLevel,
  ]);

  await Promise.all([
    UserSettings.findOneAndUpdate(
      { user: userDoc._id },
      {
        $set: {
          "vocabulary.preferredLevel": vocabularyLevel,
          "patterns.preferredLevel": patternsLevel,
          "reading.preferredLevel": readingLevel,
        },
        $setOnInsert: { user: userDoc._id },
      },
      { upsert: true, new: true }
    ),
    User.updateOne({ _id: userDoc._id }, { $set: { learningLevel } }),
  ]);

  return {
    vocabularyLevel,
    patternsLevel,
    readingLevel,
    learningLevel,
    placement: current.placement,
  };
}

export async function GET(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 60 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const data = await getStudentCefrPreferences({ userDoc: user });
      return ok(data);

  } catch (error) {
    return handleRouteError("GET /api/v1/student/cefr ERROR:", error, "Request failed.");
  }
}

export async function PUT(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 30 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      const body = await readJson(request);
      const data = await updateStudentCefrPreferences({ userDoc: user, body });
      return ok(data);

  } catch (error) {
    return handleRouteError("PUT /api/v1/student/cefr ERROR:", error, "Request failed.");
  }
}
