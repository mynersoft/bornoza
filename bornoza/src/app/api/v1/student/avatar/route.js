import { uploadStudentAvatar } from "@/lib/cloudinaryMedia";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, requireStudent } from "@/lib/routeAuth";
import User from "@/models/User";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(request, context) {
  try {
    const auth = await requireStudent(request, { limit: 20 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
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

  } catch (error) {
    return handleRouteError("POST /api/v1/student/avatar ERROR:", error, "Request failed.");
  }
}

export async function DELETE(_request, context) {
  try {
    const auth = await requireStudent(_request, { limit: 20 });
    if (auth.error) return auth.error;
    const { user } = { ...(context || {}), user: auth.user, decoded: auth.decoded };
      await User.findByIdAndUpdate(
        user._id,
        { $set: { photoUrl: null } },
        { new: true }
      );
      return ok({ photoUrl: null });

  } catch (error) {
    return handleRouteError("DELETE /api/v1/student/avatar ERROR:", error, "Request failed.");
  }
}
