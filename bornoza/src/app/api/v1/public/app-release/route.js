import { getPublicAppRelease } from "@/lib/apkRelease";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const release = await getPublicAppRelease();
  return Response.json(
    { success: true, data: release },
    {
      headers: {
        "Cache-Control": "public, max-age=15, stale-while-revalidate=30",
      },
    }
  );
}
