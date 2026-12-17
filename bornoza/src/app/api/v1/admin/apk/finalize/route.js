import { finalizeApkRelease } from "@/lib/apkRelease";
import { APK_FIXED_FILENAME } from "@/lib/apkReleaseUtils";
import { connectDB } from "@/lib/connectDB";
import {
  handleRouteError,
  ok,
  readJson,
  requireAdmin,
} from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req, context) {
  try {
    const auth = await requireAdmin(req, { limit: 30 });
    if (auth.error) return auth.error;
    await connectDB();
    const { adminUid } = { ...(context || {}), adminUid: auth.adminUid };
    const body = await readJson(req);
    const data = await finalizeApkRelease({
      adminUid,
      blobUrl: body?.blobUrl || body?.url,
      downloadUrl: body?.downloadUrl,
      pathname: body?.pathname || APK_FIXED_FILENAME,
      versionName: body?.versionName,
      versionCode: body?.versionCode,
      releaseNotes: body?.releaseNotes,
      fileSizeBytes: body?.fileSizeBytes,
    });
    return ok(data);
  } catch (error) {
    return handleRouteError("POST /api/v1/admin/apk/finalize ERROR:", error, "Request failed.");
  }
}
