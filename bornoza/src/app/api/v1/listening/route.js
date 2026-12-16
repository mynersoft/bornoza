import { NextResponse } from "next/server";
import { connectDB } from "@/lib/connectDB";
import { NO_STORE_HEADERS, requireStudent, serverErrorResponse } from "@/lib/routeAuth";
import {
  coercePlainString,
  escapeRegex,
  formatListeningVideo,
  LISTENING_LEVELS,
} from "@/lib/youtubeUtils";
import ListeningVideo from "@/models/ListeningVideo";
import UserListeningProgress from "@/models/UserListeningProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// ===============================
// GET PUBLISHED LISTENING VIDEOS
// ===============================
export async function GET(req) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;

    await connectDB();

    const { searchParams } = new URL(req.url);
    const level = coercePlainString(searchParams.get("level") || "ALL", 10).toUpperCase();
    const category = coercePlainString(searchParams.get("category") || "", 60);
    const search = coercePlainString(searchParams.get("search") || "", 80);
    const limit = Math.max(1, Math.min(200, Math.trunc(Number(searchParams.get("limit")) || 100)));

    const filter = { isPublished: true };
    if (level && level !== "ALL" && LISTENING_LEVELS.includes(level)) {
      filter.level = level;
    }
    if (category && category.toUpperCase() !== "ALL") {
      filter.category = category;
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

    const userId = auth.user.firebaseUid;
    const [docs, allPublishedCount, distinctCategories, progressDocs] = await Promise.all([
      ListeningVideo.find(filter).sort({ sortOrder: 1, createdAt: -1 }).limit(limit).lean(),
      ListeningVideo.countDocuments({ isPublished: true }),
      ListeningVideo.distinct("category", { isPublished: true }),
      UserListeningProgress.find({ userId, completed: true }).select("videoId").lean(),
    ]);

    const completedIds = progressDocs.map((p) => p.videoId).filter(Boolean);
    const completedSet = new Set(completedIds.map((id) => String(id)));
    const videos = docs.map((doc) => formatListeningVideo(doc, completedSet));
    const categories = distinctCategories
      .map((c) => String(c || "").trim())
      .filter(Boolean)
      .sort((a, b) => a.localeCompare(b));

    const completed =
      completedIds.length > 0
        ? await ListeningVideo.countDocuments({
            isPublished: true,
            _id: { $in: completedIds },
          })
        : 0;

    return NextResponse.json(
      {
        success: true,
        videos,
        categories,
        summary: {
          total: allPublishedCount,
          completed,
          remaining: Math.max(0, allPublishedCount - completed),
        },
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return serverErrorResponse(
      "GET LISTENING VIDEOS ERROR:",
      error,
      "Failed to fetch listening videos."
    );
  }
}
