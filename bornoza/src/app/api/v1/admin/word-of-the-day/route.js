import mongoose from "mongoose";
import { connectDB } from "@/lib/connectDB";
import { AppError } from "@/lib/errors";
import {
  adminMessaging,
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";
import {
  WOTD_SLOTS,
  dispatchWordOfTheDayNotifications,
  formatAdminWordSummary,
  getLocalClockInTimezone,
  getWotdConfigFromDb,
  normalizeCefrFilter,
  normalizeTimeHHMM,
  normalizeWotdConfig,
  normalizeWotdTimezone,
  resolveWordOfTheDayData,
} from "@/lib/wordOfTheDayService";
import SiteSettings from "@/models/SiteSettings";
import Vocabulary from "@/models/Vocabulary";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

function escapeRegex(value = "") {
  return String(value).replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export async function GET(request) {
  try {
    const auth = await requireAdmin(request, { limit: 40 });
    if (auth.error) return auth.error;
    await connectDB();

    const { searchParams } = new URL(request.url);
    const cefr = normalizeCefrFilter(searchParams.get("cefr") || "ALL");
    const search = String(searchParams.get("search") || "").trim();
    const limit = Math.max(10, Math.min(80, Number(searchParams.get("limit")) || 40));

    const config = await getWotdConfigFromDb();
    const clock = getLocalClockInTimezone(new Date(), config.timezone);

    const filter = { isPublished: true };
    if (cefr !== "ALL") filter.level = cefr;
    if (search) {
      const rx = new RegExp(escapeRegex(search), "i");
      filter.$or = [{ word: rx }, { meaning: rx }];
    }

    const [words, activeWordRes, pinnedDoc] = await Promise.all([
      Vocabulary.find(filter)
        .sort({ level: 1, sortOrder: 1, word: 1 })
        .limit(limit)
        .populate("categoryId", "name")
        .lean(),
      resolveWordOfTheDayData({ userId: "", settings: { timezone: config.timezone } }),
      config.selectedWordId && mongoose.Types.ObjectId.isValid(config.selectedWordId)
        ? Vocabulary.findById(config.selectedWordId).populate("categoryId", "name").lean()
        : Promise.resolve(null),
    ]);

    return ok({
      config,
      pinnedWord: pinnedDoc ? formatAdminWordSummary(pinnedDoc, clock.dateStr) : null,
      activeWord: activeWordRes.wordOfTheDay,
      activeSource: activeWordRes.source,
      words: words.map((doc) => formatAdminWordSummary(doc, clock.dateStr)),
    });
  } catch (error) {
    return handleRouteError("GET /api/v1/admin/word-of-the-day ERROR:", error, "Failed to load Word of the Day config.");
  }
}

export async function PATCH(request) {
  try {
    const auth = await requireAdmin(request, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();

    const body = await readJson(request);
    const current = await getWotdConfigFromDb();

    let nextSelectedWordId = current.selectedWordId;
    if (Object.prototype.hasOwnProperty.call(body, "selectedWordId")) {
      const rawId = body.selectedWordId;
      if (!rawId) {
        nextSelectedWordId = null;
      } else {
        const cleanId = String(rawId).trim();
        if (!mongoose.Types.ObjectId.isValid(cleanId)) {
          throw new AppError(400, "INVALID_WORD_ID", "Selected word ID is invalid.");
        }
        const exists = await Vocabulary.findOne({ _id: cleanId, isPublished: true })
          .select("_id")
          .lean();
        if (!exists) {
          throw new AppError(404, "WORD_NOT_FOUND", "Selected vocabulary word was not found or is unpublished.");
        }
        nextSelectedWordId = cleanId;
      }
    }

    const updatedConfig = {
      enabled:
        typeof body.enabled === "boolean" ? body.enabled : current.enabled,
      selectedWordId: nextSelectedWordId,
      selectedCefrLevel:
        body.selectedCefrLevel !== undefined
          ? normalizeCefrFilter(body.selectedCefrLevel)
          : current.selectedCefrLevel,
      morningTime:
        body.morningTime !== undefined
          ? normalizeTimeHHMM(body.morningTime, current.morningTime)
          : current.morningTime,
      lunchTime:
        body.lunchTime !== undefined
          ? normalizeTimeHHMM(body.lunchTime, current.lunchTime)
          : current.lunchTime,
      eveningTime:
        body.eveningTime !== undefined
          ? normalizeTimeHHMM(body.eveningTime, current.eveningTime)
          : current.eveningTime,
      timezone:
        body.timezone !== undefined
          ? normalizeWotdTimezone(body.timezone)
          : current.timezone,
    };

    const saved = await SiteSettings.findOneAndUpdate(
      { key: "default" },
      {
        $set: {
          "wordOfTheDayConfig.enabled": updatedConfig.enabled,
          "wordOfTheDayConfig.selectedWordId": updatedConfig.selectedWordId,
          "wordOfTheDayConfig.selectedCefrLevel": updatedConfig.selectedCefrLevel,
          "wordOfTheDayConfig.morningTime": updatedConfig.morningTime,
          "wordOfTheDayConfig.lunchTime": updatedConfig.lunchTime,
          "wordOfTheDayConfig.eveningTime": updatedConfig.eveningTime,
          "wordOfTheDayConfig.timezone": updatedConfig.timezone,
          updatedBy: String(auth.adminUid || ""),
        },
        $setOnInsert: { key: "default" },
      },
      { upsert: true, new: true }
    )
      .select("wordOfTheDayConfig")
      .lean();

    return ok({
      config: normalizeWotdConfig(saved?.wordOfTheDayConfig),
    });
  } catch (error) {
    return handleRouteError("PATCH /api/v1/admin/word-of-the-day ERROR:", error, "Failed to save Word of the Day settings.");
  }
}

export async function POST(request) {
  try {
    const auth = await requireAdmin(request, { limit: 15 });
    if (auth.error) return auth.error;
    await connectDB();

    const body = await readJson(request);
    const slot = WOTD_SLOTS.includes(body?.slot) ? body.slot : "morning";
    const wordIdOverride = body?.wordId ? String(body.wordId).trim() : null;
    if (wordIdOverride && !mongoose.Types.ObjectId.isValid(wordIdOverride)) {
      throw new AppError(400, "INVALID_WORD_ID", "Word ID is invalid.");
    }

    const result = await dispatchWordOfTheDayNotifications({
      slot,
      wordIdOverride,
      force: true,
      actor: { uid: auth.adminUid || "admin" },
      messagingFactory: () => adminMessaging(),
      now: new Date(),
    });

    return ok(result);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/word-of-the-day ERROR:", error, "Failed to send Word of the Day notification.");
  }
}
