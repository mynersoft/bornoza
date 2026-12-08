import compression from "compression";
import cors from "cors";
import express from "express";
import { buildPublicApkDownloadTarget } from "./lib/apkReleaseUtils.js";
import { normalizeApiError, sanitizeServerText } from "./lib/errorMapper.js";
import { getStoredAndroidAppDoc } from "./modules/admin/adminApk.service.js";
import apiRouter from "./routes/index.js";

const app = express();

app.disable("x-powered-by");
app.set("trust proxy", 1);

app.use(
  cors({
    origin: true,
    credentials: true,
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allowedHeaders: ["Content-Type", "Authorization", "x-admin-key"],
  })
);

app.use(compression());

// Keep raw body Buffer intact so both JSON handlers and Web Request.formData() multipart uploads work seamlessly.
app.use(
  express.raw({
    type: "*/*",
    limit: "105mb",
  })
);

app.get("/", (_req, res) => {
  res.status(200).json({
    ok: true,
    service: "English AI Express API",
    health: "/api/v1/health",
  });
});

app.get("/bornoza.apk", async (_req, res) => {
  let target = buildPublicApkDownloadTarget(null);
  try {
    const info = await getStoredAndroidAppDoc();
    target = buildPublicApkDownloadTarget(info);
  } catch {
    // Fallback cleanly to official GitHub release if DB is temporarily unreachable
  }
  res.setHeader("Cache-Control", "no-store");
  res.redirect(302, target);
});

app.use("/api", apiRouter);

app.use((req, res) => {
  res.status(404).json({
    success: false,
    data: null,
    error: {
      code: "NOT_FOUND",
      message: `Route not found: ${req.method} ${req.originalUrl || req.url}`,
    },
  });
});

app.use((err, _req, res, _next) => {
  const mapped = normalizeApiError(err);
  if (mapped.status >= 500) {
    console.error("Express middleware error:", sanitizeServerText(err?.message));
  }
  if (mapped.headers) {
    for (const [k, v] of Object.entries(mapped.headers)) {
      res.setHeader(k, v);
    }
  }
  res.status(mapped.status).json({
    success: false,
    data: null,
    error: {
      code: mapped.code,
      message: mapped.message,
    },
  });
});

export default app;
