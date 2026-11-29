import mongoose from "mongoose";
import { AppError } from "@/lib/errors";

const globalForMongoose = globalThis;

if (!globalForMongoose.__mongooseCache) {
  globalForMongoose.__mongooseCache = {
    conn: null,
    promise: null,
    listenersAttached: false,
  };
}

function attachConnectionListeners(cache) {
  if (cache.listenersAttached) return;
  cache.listenersAttached = true;

  mongoose.connection.on("disconnected", () => {
    cache.conn = null;
  });

  mongoose.connection.on("error", (err) => {
    console.error("🔴 MongoDB runtime error:", err?.message || err);
    if (mongoose.connection.readyState !== 1) {
      cache.conn = null;
    }
  });
}

export async function connectDB() {
  const uri = String(process.env.MONGODB_URI || "").trim();
  if (!uri) {
    throw new AppError(
      500,
      "DB_NOT_CONFIGURED",
      "MONGODB_URI is not configured on the server."
    );
  }

  const cache = globalForMongoose.__mongooseCache;
  attachConnectionListeners(cache);

  // Only reuse cached connection when Mongoose confirms the socket is actively connected.
  if (mongoose.connection.readyState === 1 && cache.conn) {
    return cache.conn;
  }

  // If socket was dropped after a serverless freeze/thaw, clear stale reference before reconnecting.
  if (mongoose.connection.readyState === 0 || mongoose.connection.readyState === 3) {
    cache.conn = null;
  }

  if (!cache.promise) {
    cache.promise = mongoose
      .connect(uri, {
        bufferCommands: false,
        serverSelectionTimeoutMS: 5000,
        connectTimeoutMS: 5000,
        socketTimeoutMS: 25000,
        maxPoolSize: 5,
        minPoolSize: 0,
        maxIdleTimeMS: 30000,
        family: 4,
      })
      .then((mongooseInstance) => {
        cache.conn = mongooseInstance;
        return mongooseInstance;
      })
      .catch((error) => {
        cache.conn = null;
        cache.promise = null;
        console.error("🔴 MongoDB connection failed:", error?.message || error);
        throw error;
      });
  }

  cache.conn = await cache.promise;
  return cache.conn;
}