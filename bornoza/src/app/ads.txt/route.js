export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export function GET() {
  const clientId = String(process.env.NEXT_PUBLIC_ADSENSE_CLIENT_ID || "").trim();
  if (!clientId) {
    return new Response("# AdSense publisher ID not configured\n", {
      status: 200,
      headers: {
        "Content-Type": "text/plain; charset=utf-8",
        "Cache-Control": "public, max-age=3600",
      },
    });
  }
  const pubId = clientId.replace(/^ca-/, "");
  return new Response(`google.com, ${pubId}, DIRECT, f08c47fec0942fa0\n`, {
    status: 200,
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "public, max-age=3600",
    },
  });
}
