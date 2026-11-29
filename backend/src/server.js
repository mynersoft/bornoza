import app from "./app.js";
import { connectDB } from "./lib/db.js";

const PORT = Number(process.env.PORT || 3000);

const server = app.listen(PORT, () => {
  console.log(`English AI Express backend listening on port ${PORT}`);
  // Warm up MongoDB pool in background on standalone servers.
  if (process.env.MONGODB_URI) {
    connectDB().catch((err) => {
      console.warn("Initial MongoDB warmup deferred:", err?.message || err);
    });
  }
});

function shutdown(signal) {
  console.log(`Received ${signal}, shutting down HTTP server...`);
  server.close(() => {
    process.exit(0);
  });
}

process.on("SIGINT", () => shutdown("SIGINT"));
process.on("SIGTERM", () => shutdown("SIGTERM"));
