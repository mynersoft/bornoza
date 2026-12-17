import { getServerPublicCatalog } from "@/lib/publicCatalog";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const data = await getServerPublicCatalog();
  return Response.json(
    {
      success: true,
      data,
    },
    {
      headers: {
        "Cache-Control": "public, max-age=60, s-maxage=300, stale-while-revalidate=600",
      },
    }
  );
}
