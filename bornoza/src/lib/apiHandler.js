import crypto from "crypto";
import { AppError } from "./errors.js";
import { fail } from "./response.js";
import { clientIp, rateLimit } from "./rateLimit.js";
import { normalizeApiError, sanitizeServerText } from "./errorMapper.js";

export { normalizeApiError };

const SLOW_API_THRESHOLD_MS = 1500;

/** Wraps a route handler: rate limiting + latency diagnostics + consistent structured errors. */
export function apiHandler(handler, { limit = 30 } = {}) {
  return async (request, context) => {
    const startMs = Date.now();
    let pathname = "";
    try {
      pathname = new URL(request.url).pathname;
      const key = `${pathname}:${clientIp(request)}`;
      if (!rateLimit(key, { limit })) {
        throw new AppError(
          429,
          "RATE_LIMITED",
          "Too many requests. Please try again shortly.",
          { "Retry-After": "15" }
        );
      }
      const response = await handler(request, context);
      const durationMs = Date.now() - startMs;
      if (durationMs >= SLOW_API_THRESHOLD_MS) {
        console.warn(`[perf] Slow API ${request.method || "GET"} ${pathname}: ${durationMs}ms`);
      }
      return response;
    } catch (err) {
      const durationMs = Date.now() - startMs;
      if (durationMs >= SLOW_API_THRESHOLD_MS && pathname) {
        console.warn(`[perf] Slow API error ${request.method || "GET"} ${pathname}: ${durationMs}ms`);
      }
      const mapped = normalizeApiError(err);
      if (mapped.status >= 500) {
        const errorId = crypto.randomBytes(4).toString("hex");
        console.error(
          `Unhandled API error [${errorId}] (${err?.name || "Error"}):`,
          sanitizeServerText(err?.message),
          err?.stack || ""
        );
      }
      return fail(mapped.status, mapped.code, mapped.message, mapped.headers);
    }
  };
}
