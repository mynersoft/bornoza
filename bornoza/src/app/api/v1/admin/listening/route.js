import { NextResponse } from "next/server";
import { connectDB, invalidateServerCache } from "@/lib/connectDB";
import {
  NO_STORE_HEADERS,
  readJsonBody,
  requireAdmin,
  serverErrorResponse,
} from "@/lib/routeAuth";
import {
  coercePlainString,
  escapeRegex,
  formatListeningVideo,
  LISTENING_LEVELS,
  normalizeListeningVideoPayload,
} from "@/lib/youtubeUtils";
import ListeningVideo from "@/models/ListeningVideo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// ===============================
// GET ALL LISTENING VIDEOS (ADMIN)
// ===============================
export async function GET(req) {
  try {
    const auth = await requireAdmin(req, { limit: 60 });
    if (auth.error) return auth.error;

    await connectDB();

    const { searchParams } = new URL(req.url);
    const level = coercePlainString(searchParams.get("level") || "ALL", 10).toUpperCase();
    const status = coercePlainString(searchParams.get("status") || "all", 20).toLowerCase();
    const search = coercePlainString(searchParams.get("search") || "", 80);
    const limit = Math.max(1, Math.min(300, Math.trunc(Number(searchParams.get("limit")) || 200)));

    const filter = {};
    if (level && level !== "ALL" && LISTENING_LEVELS.includes(level)) {
      filter.level = level;
    }
    if (status === "published") {
      filter.isPublished = true;
    } else if (status === "draft") {
      filter.isPublished = false;
    }
    if (search) {
      const regex = new RegExp(escapeRegex(search), "i");
      filter.$or = [
        { title: regex },
        { category: regex },
        { description: regex },
        { banglaNote: regex },
        { youtubeId: regex },
      ];
    }

    const [docs, total, published] = await Promise.all([
      ListeningVideo.find(filter).sort({ sortOrder: 1, createdAt: -1 }).limit(limit).lean(),
      ListeningVideo.countDocuments({}),
      ListeningVideo.countDocuments({ isPublished: true }),
    ]);

    return NextResponse.json(
      {
        success: true,
        videos: docs.map((doc) => formatListeningVideo(doc)),
        summary: {
          total,
          published,
          draft: Math.max(0, total - published),
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return serverErrorResponse(
      "GET ADMIN LISTENING ERROR:",
      error,
      "Failed to fetch listening videos."
    );
  }
}

// ===============================
// CREATE LISTENING VIDEO (ADMIN)
// ===============================
export async function POST(req) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;

    const parsed = await readJsonBody(req);
    if (parsed.error) return parsed.error;

    const { value, error: validationError } = normalizeListeningVideoPayload(parsed.body, {
      partial: false,
    });
    if (validationError) {
      return NextResponse.json(
        { success: false, message: validationError },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await connectDB();

    const created = await ListeningVideo.create({
      ...value,
      createdByUid: coercePlainString(auth.adminUid, 128) || null,
    });
    invalidateServerCache("catalog:level-totals");
    invalidateServerCache("catalog:listening-count");

    return NextResponse.json(
      {
        success: true,
        message: "Listening video created successfully.",
        video: formatListeningVideo(created.toObject()),
      },
      { status: 201, headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    if (error?.code === 11000) {
      return NextResponse.json(
        { success: false, message: "This listening video already exists." },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }
    if (error?.name === "ValidationError") {
      return NextResponse.json(
        { success: false, message: "Please check the video fields and try again." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }
    return serverErrorResponse(
      "POST ADMIN LISTENING ERROR:",
      error,
      "Failed to create listening video."
    );
  }
}
