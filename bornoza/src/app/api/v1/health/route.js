import mongoose from "mongoose";
import { connectDB, getDbDiagnostics } from "@/lib/connectDB";
import { sanitizeServerText } from "@/lib/errorMapper";
import { adminAuth } from "@/lib/routeAuth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET() {
  const status = {
    ok: true,
    firebaseAdmin: "ready",
    firebaseProjectId: process.env.FIREBASE_PROJECT_ID?.trim() || null,
    mongodb: "connected",
    mongoPingMs: null,
    dbDiagnostics: null,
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

  status.dbDiagnostics = getDbDiagnostics();

  return Response.json(status, {
    status: status.ok ? 200 : 503,
    headers: { "Cache-Control": "no-store" },
  });
}
