import { NextResponse } from "next/server";
import mongoose from "mongoose";
import { connectDB } from "@/lib/db";
import { adminAuth } from "@/lib/firebaseAdmin";
import { sanitizeServerText } from "@/lib/errorMapper";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

// GET /api/v1/health -> verifies Firebase Admin & MongoDB connectivity without exposing secrets.
export async function GET() {
  const status = {
    ok: true,
    firebaseAdmin: "ready",
    mongodb: "connected",
    mongoPingMs: null,
    region: process.env.VERCEL_REGION || "local",
  };

  try {
    adminAuth();
  } catch (err) {
    status.ok = false;
    status.firebaseAdmin = sanitizeServerText(err?.message || "misconfigured");
  }

  try {
    const start = Date.now();
    await connectDB();
    if (mongoose.connection?.db) {
      await mongoose.connection.db.admin().ping();
    }
    status.mongoPingMs = Date.now() - start;
  } catch (err) {
    status.ok = false;
    status.mongodb = sanitizeServerText(err?.message || "connection failed");
  }

  return NextResponse.json(status, {
    status: status.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
