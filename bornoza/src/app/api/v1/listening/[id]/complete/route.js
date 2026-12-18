import mongoose from "mongoose";
import { NextResponse } from "next/server";
import { connectDB } from "@/lib/connectDB";
import {
  NO_STORE_HEADERS,
  readJsonBody,
  requireStudent,
  serverErrorResponse,
} from "@/lib/routeAuth";
import { syncUserLevelProgress } from "@/lib/studentHelpers";
import { coercePlainString } from "@/lib/youtubeUtils";
import ListeningVideo from "@/models/ListeningVideo";
import UserListeningProgress from "@/models/UserListeningProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// ===============================
// TOGGLE LISTENING VIDEO WATCHED
// ===============================
export async function POST(req, { params }) {
  try {
    const auth = await requireStudent(req, { limit: 60 });
    if (auth.error) return auth.error;

    const resolved = await params;
    const videoId = coercePlainString(resolved?.id, 64);
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return NextResponse.json(
        { success: false, message: "Invalid listening video ID." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    const parsed = await readJsonBody(req);
    if (parsed.error) return parsed.error;

    const completed = parsed.body.completed !== undefined ? parsed.body.completed : true;
    if (typeof completed !== "boolean") {
      return NextResponse.json(
        { success: false, message: "completed must be true or false." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await connectDB();

    const video = await ListeningVideo.findOne({ _id: videoId, isPublished: true })
      .select("_id")
      .lean();
    if (!video) {
      return NextResponse.json(
        { success: false, message: "Listening video not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    const completedAt = completed ? new Date() : null;
    await UserListeningProgress.findOneAndUpdate(
      { userId: auth.user.firebaseUid, videoId: video._id },
      { $set: { completed, completedAt } },
      { upsert: true, new: true }
    );
    await syncUserLevelProgress({ userId: auth.user.firebaseUid, now: new Date() }).catch(() => null);

    return NextResponse.json(
      {
        success: true,
        videoId: String(video._id),
        completed,
        completedAt: completedAt ? completedAt.toISOString() : null,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return serverErrorResponse(
      "POST LISTENING COMPLETE ERROR:",
      error,
      "Failed to update listening progress."
    );
  }
}
