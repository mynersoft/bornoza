import crypto from "node:crypto";
import { normalizeApiError, sanitizeServerText } from "./errorMapper.js";

function buildRequestHeaders(rawHeaders = {}) {
  const headers = new Headers();
  for (const [key, value] of Object.entries(rawHeaders)) {
    if (value === undefined || value === null) continue;
    const lower = key.toLowerCase();
    // Skip hop-by-hop headers that Undici Request rejects or manages automatically.
    if (lower === "connection" || lower === "keep-alive" || lower === "transfer-encoding") {
      continue;
    }
    if (Array.isArray(value)) {
      for (const entry of value) {
        if (entry !== undefined && entry !== null) headers.append(key, String(entry));
      }
    } else {
      headers.set(key, String(value));
    }
  }
  return headers;
}

export function buildFullRequestUrl(req) {
  const proto =
    String(req.headers?.["x-forwarded-proto"] || req.protocol || "http")
      .split(",")[0]
      .trim() || "http";
  const host =
    String(req.headers?.["x-forwarded-host"] || req.headers?.host || "localhost")
      .split(",")[0]
      .trim() || "localhost";
  const rawPath = req.originalUrl || req.url || "/";
  const normalizedPath = rawPath.startsWith("/") ? rawPath : `/${rawPath}`;
  return `${proto}://${host}${normalizedPath}`;
}

export function buildWebRequest(req) {
  const method = String(req.method || "GET").toUpperCase();
  const fullUrl = buildFullRequestUrl(req);
  const headers = buildRequestHeaders(req.headers || {});

  const canHaveBody = method !== "GET" && method !== "HEAD";
  let bodyBuffer = null;

  if (canHaveBody) {
    if (Buffer.isBuffer(req.body)) {
      bodyBuffer = req.body;
    } else if (typeof req.body === "string") {
      bodyBuffer = Buffer.from(req.body, "utf8");
    } else if (req.body instanceof Uint8Array) {
      bodyBuffer = Buffer.from(req.body);
    } else if (req.body && typeof req.body === "object" && Object.keys(req.body).length > 0) {
      bodyBuffer = Buffer.from(JSON.stringify(req.body), "utf8");
      if (!headers.has("content-type")) {
        headers.set("content-type", "application/json");
      }
    }
  }

  const init = {
    method,
    headers,
    ...(canHaveBody && bodyBuffer && bodyBuffer.length > 0 ? { body: bodyBuffer } : {}),
  };

  return new Request(fullUrl, init);
}

export async function writeWebResponse(expressRes, webRes, method = "GET") {
  expressRes.status(webRes.status || 200);

  if (typeof webRes.headers?.getSetCookie === "function") {
    const cookies = webRes.headers.getSetCookie();
    if (cookies.length > 0) {
      expressRes.setHeader("Set-Cookie", cookies);
    }
  }

  if (webRes.headers) {
    for (const [key, value] of webRes.headers.entries()) {
      if (key.toLowerCase() === "set-cookie") continue;
      expressRes.setHeader(key, value);
    }
  }

  if (webRes.status === 204 || webRes.status === 304 || String(method).toUpperCase() === "HEAD") {
    expressRes.end();
    return;
  }

  const ab = await webRes.arrayBuffer();
  expressRes.send(Buffer.from(ab));
}

/**
 * Adapts a Web Request handler (e.g. wrapped with withAuth / withAdmin / apiHandler)
 * into an Express route handler `(req, res, next)`.
 */
export function toExpressHandler(handler) {
  return async (req, res) => {
    try {
      const webRequest = buildWebRequest(req);
      const paramsObj = req.params ? { ...req.params } : {};
      const webResponse = await handler(webRequest, {
        params: Promise.resolve(paramsObj),
      });
      await writeWebResponse(res, webResponse, req.method);
    } catch (err) {
      const mapped = normalizeApiError(err);
      if (mapped.status >= 500) {
        const errorId = crypto.randomBytes(4).toString("hex");
        console.error(
          `Unhandled Express error [${errorId}] (${err?.name || "Error"}):`,
          sanitizeServerText(err?.message),
          err?.stack || ""
        );
      }
      if (mapped.headers) {
        for (const [k, v] of Object.entries(mapped.headers)) {
          res.setHeader(k, v);
        }
      }
      res.status(mapped.status).json({
        success: false,
        data: null,
        error: { code: mapped.code, message: mapped.message },
      });
    }
  };
}
