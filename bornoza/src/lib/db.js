import mongoose from "mongoose";

const globalForMongoose = globalThis;

export const MONGO_POOL_CONFIG = Object.freeze({
  maxPoolSize: 3,
  minPoolSize: 0,
  maxConnecting: 2,
  maxIdleTimeMS: 30000,
  waitQueueTimeoutMS: 5000,
  serverSelectionTimeoutMS: 10000,
  connectTimeoutMS: 10000,
  socketTimeoutMS: 45000,
  bufferCommands: false,
  family: 4,
});

const READY_STATE_LABELS = {
  0: "disconnected",
  1: "connected",
  2: "connecting",
  3: "disconnecting",
};

if (!globalForMongoose.mongoose) {
  globalForMongoose.mongoose = {
    conn: null,
    promise: null,
    listenersAttached: false,
    stats: {
      connectAttempts: 0,
      connectSuccesses: 0,
      connectFailures: 0,
      connectionErrors: 0,
      lastConnectMs: null,
      lastConnectedAt: null,
      lastDisconnectedAt: null,
    },
  };
}

if (!globalForMongoose.__bornozaServerCache) {
  globalForMongoose.__bornozaServerCache = {
    entries: new Map(),
    inflight: new Map(),
  };
}

function attachConnectionListeners(cached) {
  if (cached.listenersAttached) return;
  cached.listenersAttached = true;

  mongoose.connection.on("connected", () => {
    cached.conn = mongoose;
    cached.stats.lastConnectedAt = new Date().toISOString();
  });

  mongoose.connection.on("disconnected", () => {
    cached.conn = null;
    cached.promise = null;
    cached.stats.lastDisconnectedAt = new Date().toISOString();
  });

  mongoose.connection.on("close", () => {
    cached.conn = null;
    cached.promise = null;
    cached.stats.lastDisconnectedAt = new Date().toISOString();
  });

  mongoose.connection.on("error", (err) => {
    cached.conn = null;
    if (mongoose.connection.readyState !== 1) {
      cached.promise = null;
    }
    cached.stats.connectionErrors += 1;
    console.error("MongoDB connection error:", err?.name || "Error", err?.code || "");
  });
}

export function getDbDiagnostics() {
  const cached = globalForMongoose.mongoose;
  const readyState = mongoose.connection?.readyState ?? 0;
  return {
    readyState,
    state: READY_STATE_LABELS[readyState] || "unknown",
    pool: {
      maxPoolSize: MONGO_POOL_CONFIG.maxPoolSize,
      minPoolSize: MONGO_POOL_CONFIG.minPoolSize,
      maxConnecting: MONGO_POOL_CONFIG.maxConnecting,
      maxIdleTimeMS: MONGO_POOL_CONFIG.maxIdleTimeMS,
      waitQueueTimeoutMS: MONGO_POOL_CONFIG.waitQueueTimeoutMS,
    },
    ...cached.stats,
  };
}

export async function connectDB() {
  const MONGODB_URI = process.env.MONGODB_URI?.trim();
  if (!MONGODB_URI) {
    throw new Error("MONGODB_URI is not defined");
  }

  const cached = globalForMongoose.mongoose;
  attachConnectionListeners(cached);

  // Fast-path reuse when an active Mongoose connection is open
  if (cached.conn && mongoose.connection.readyState === 1) {
    return cached.conn;
  }

  // If another caller already initiated connect(), wait for that single promise
  if (mongoose.connection.readyState === 2 && cached.promise) {
    cached.conn = await cached.promise;
    if (mongoose.connection.readyState === 1) {
      return cached.conn;
    }
  }

  // Never reuse a stale resolved promise if connection is disconnected/disconnecting
  if (mongoose.connection.readyState !== 1 && mongoose.connection.readyState !== 2) {
    cached.conn = null;
    cached.promise = null;
  }

  if (!cached.promise) {
    const startMs = Date.now();
    cached.stats.connectAttempts += 1;
    cached.promise = mongoose
      .connect(MONGODB_URI, {
        ...MONGO_POOL_CONFIG,
      })
      .then((mongooseInstance) => {
        if (mongoose.connection.readyState !== 1) {
          cached.conn = null;
          cached.promise = null;
          throw new Error("MongoDB connection resolved in non-connected state.");
        }
        cached.stats.connectSuccesses += 1;
        cached.stats.lastConnectMs = Date.now() - startMs;
        cached.stats.lastConnectedAt = new Date().toISOString();
        return mongooseInstance;
      })
      .catch((error) => {
        cached.promise = null;
        cached.conn = null;
        cached.stats.connectFailures += 1;
        console.error("MongoDB connection failed:", error?.name || "Error", error?.message || "");
        throw error;
      });
  }

  cached.conn = await cached.promise;
  return cached.conn;
}

/**
 * Runs an array of lazy async thunks `() => Promise<T>` with bounded concurrency
 * aligned to the per-instance pool size so dashboard aggregations do not trigger
 * waitQueue spikes on MongoDB M0.
 */
export async function runBounded(taskFns, concurrency = MONGO_POOL_CONFIG.maxPoolSize) {
  const list = Array.isArray(taskFns) ? taskFns : [];
  if (list.length === 0) return [];
  const workerCount = Math.max(1, Math.min(Number(concurrency) || 3, list.length));
  const results = new Array(list.length);
  let nextIndex = 0;

  async function worker() {
    while (nextIndex < list.length) {
      const idx = nextIndex++;
      results[idx] = await list[idx]();
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return results;
}

/**
 * Process-local TTL cache with in-flight promise coalescing to avoid thundering-herd
 * Mongo queries inside a warm serverless instance.
 */
export async function getOrSetServerCache(key, ttlMs, loader) {
  const store = globalForMongoose.__bornozaServerCache;
  const now = Date.now();
  const hit = store.entries.get(key);
  if (hit && hit.expiresAt > now) {
    return hit.value;
  }

  const inflight = store.inflight.get(key);
  if (inflight) {
    return inflight;
  }

  const promise = Promise.resolve()
    .then(() => loader())
    .then((value) => {
      store.entries.set(key, {
        value,
        expiresAt: Date.now() + Math.max(1000, Number(ttlMs) || 30_000),
      });
      store.inflight.delete(key);
      return value;
    })
    .catch((err) => {
      store.inflight.delete(key);
      throw err;
    });

  store.inflight.set(key, promise);
  return promise;
}

export function invalidateServerCache(keyOrPrefix) {
  const store = globalForMongoose.__bornozaServerCache;
  if (!keyOrPrefix) {
    store.entries.clear();
    return;
  }
  for (const key of store.entries.keys()) {
    if (key === keyOrPrefix || key.startsWith(keyOrPrefix)) {
      store.entries.delete(key);
    }
  }
}