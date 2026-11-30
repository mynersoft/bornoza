import { Router } from "express";
import mongoose from "mongoose";
import { connectDB } from "../lib/db.js";
import { adminAuth } from "../lib/firebaseAdmin.js";
import { sanitizeServerText } from "../lib/errorMapper.js";
import { toExpressHandler } from "../lib/expressAdapter.js";

const router = Router();

// GET /api/v1/health -> verifies Firebase Admin & MongoDB connectivity without exposing secrets.
router.get(
  "/health",
  toExpressHandler(async () => {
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

    return Response.json(status, {
      status: status.ok ? 200 : 503,
      headers: { "Cache-Control": "no-store" },
    });
  })
);

export default router;
