import mongoose from "mongoose";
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
  formatListeningVideo,
  normalizeListeningVideoPayload,
} from "@/lib/youtubeUtils";
import ListeningVideo from "@/models/ListeningVideo";
import UserListeningProgress from "@/models/UserListeningProgress";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

// ===============================
// UPDATE LISTENING VIDEO (ADMIN)
// ===============================
export async function PATCH(req, { params }) {
  try {
    const auth = await requireAdmin(req, { limit: 40 });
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

    const { value, error: validationError } = normalizeListeningVideoPayload(parsed.body, {
      partial: true,
    });
    if (validationError) {
      return NextResponse.json(
        { success: false, message: validationError },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await connectDB();

    const updated = await ListeningVideo.findByIdAndUpdate(
      videoId,
      { $set: value },
      { new: true, runValidators: true }
    ).lean();

    if (!updated) {
      return NextResponse.json(
        { success: false, message: "Listening video not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }
    invalidateServerCache("catalog:level-totals");
    invalidateServerCache("catalog:listening-count");

    return NextResponse.json(
      {
        success: true,
        message: "Listening video updated successfully.",
        video: formatListeningVideo(updated),
      },
      { headers: NO_STORE_HEADERS }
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
      "PATCH ADMIN LISTENING ERROR:",
      error,
      "Failed to update listening video."
    );
  }
}

// ===============================
// DELETE LISTENING VIDEO (ADMIN)
// ===============================
export async function DELETE(req, { params }) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;

    const resolved = await params;
    const videoId = coercePlainString(resolved?.id, 64);
    if (!mongoose.Types.ObjectId.isValid(videoId)) {
      return NextResponse.json(
        { success: false, message: "Invalid listening video ID." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await connectDB();

    const deleted = await ListeningVideo.findByIdAndDelete(videoId).select("_id").lean();
    if (!deleted) {
      return NextResponse.json(
        { success: false, message: "Listening video not found." },
        { status: 404, headers: NO_STORE_HEADERS }
      );
    }

    await UserListeningProgress.deleteMany({ videoId: deleted._id });
    invalidateServerCache("catalog:level-totals");
    invalidateServerCache("catalog:listening-count");

    return NextResponse.json(
      {
        success: true,
        message: "Listening video deleted successfully.",
        deletedId: String(deleted._id),
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (error) {
    return serverErrorResponse(
      "DELETE ADMIN LISTENING ERROR:",
      error,
      "Failed to delete listening video."
    );
  }
}
