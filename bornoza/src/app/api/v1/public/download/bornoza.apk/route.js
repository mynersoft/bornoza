import { getStoredAndroidAppDoc } from "@/lib/apkRelease";
import { buildPublicApkDownloadTarget } from "@/lib/apkReleaseUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  let target = buildPublicApkDownloadTarget(null);
  try {
    const info = await getStoredAndroidAppDoc();
    target = buildPublicApkDownloadTarget(info);
  } catch {
    // Fallback cleanly to official GitHub release if DB is unreachable
  }
  return new Response(null, {
    status: 302,
    headers: {
      Location: target,
      "Cache-Control": "no-store",
    },
  });
}
