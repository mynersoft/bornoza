import { NextResponse } from "next/server";
import { isAdmin } from "@/lib/adminGuard";
import { apiHandler } from "@/lib/apiHandler";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/v1/admin/me -> checks whether the signed-in caller has admin access
export const GET = apiHandler(async (req) => {
  const admin = await isAdmin(req);
  return NextResponse.json(
    { admin },
    { headers: { "Cache-Control": "no-store" } }
  );
}, { limit: 60 });
