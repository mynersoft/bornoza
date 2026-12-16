import { auth, configuredFirebaseProjectId } from "@/lib/firebase/client";

const DEFAULT_BACKEND_URL = "";

export function getBackendBaseUrl() {
  let configured = String(process.env.NEXT_PUBLIC_BACKEND_BASE_URL ?? DEFAULT_BACKEND_URL)
    .trim()
    .replace(/\/+$/, "");

  if (!configured) return "";

  if (!/^https?:\/\//i.test(configured)) {
    const isLocal =
      configured.startsWith("localhost") || configured.startsWith("127.0.0.1");
    configured = `${isLocal ? "http" : "https"}://${configured}`;
  }

  try {
    const parsed = new URL(configured);
    if (parsed.hostname.endsWith(".vercel.cpp")) {
      parsed.hostname = parsed.hostname.replace(/\.vercel\.cpp$/i, ".vercel.app");
    }
    if (parsed.hostname.toLowerCase() === "engwithai.vercel.app") {
      parsed.hostname = "bornoza.vercel.app";
    }
    const cleanPath = parsed.pathname.replace(/\/+$/, "").replace(/\/api$/i, "");
    if (typeof window !== "undefined" && parsed.hostname === window.location.hostname) {
      return "";
    }
    return `${parsed.origin}${cleanPath}`;
  } catch {
    return "";
  }
}

export class ApiError extends Error {
  constructor(message, code = "API_ERROR", status = 500) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

export async function getIdToken(forceRefresh = false) {
  if (!auth) return null;
  if (!auth.currentUser && typeof auth.authStateReady === "function") {
    await auth.authStateReady().catch(() => {});
  }
  const user = auth.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

async function rawFetch(path, options, token) {
  const baseUrl = getBackendBaseUrl();
  const url = path.startsWith("http") ? path : `${baseUrl}${path}`;
  const headers = {
    Accept: "application/json",
  };
  if (token && !options.skipAuth) {
    headers.Authorization = `Bearer ${token}`;
  }
  const isFormData = typeof FormData !== "undefined" && options.body instanceof FormData;
  if (options.body !== undefined && !isFormData) {
    headers["Content-Type"] = "application/json";
  }

  return fetch(url, {
    method: options.method || "GET",
    headers,
    body:
      options.body === undefined
        ? undefined
        : isFormData
          ? options.body
          : JSON.stringify(options.body),
    signal: options.signal,
    keepalive: options.keepalive,
  });
}

async function parseErrorResponse(res) {
  const text = await res.text().catch(() => "");
  try {
    const json = JSON.parse(text);
    const code = json?.error?.code || json?.code || `HTTP_${res.status}`;
    const msg =
      json?.error?.message ||
      json?.message ||
      json?.error ||
      `Request failed (${res.status})`;
    return new ApiError(String(msg), String(code), res.status);
  } catch {
    return new ApiError(
      text && !text.startsWith("<") ? text.slice(0, 160) : `Server error (${res.status})`,
      `HTTP_${res.status}`,
      res.status
    );
  }
}

async function parseSuccessJson(res, path) {
  const text = await res.text().catch(() => "");
  const trimmed = text.trim();
  if (trimmed.startsWith("<")) {
    throw new ApiError(
      `API (${res.url || path}) returned an HTML page instead of JSON. Check Vercel Root Directory ('bornoza') and NEXT_PUBLIC_BACKEND_BASE_URL.`,
      "INVALID_API_RESPONSE",
      res.status
    );
  }
  try {
    return JSON.parse(text);
  } catch {
    throw new ApiError(
      "Invalid JSON response from server.",
      "INVALID_JSON",
      res.status
    );
  }
}

let cachedHealthProjectId;
let cachedHealthCheckedAt = 0;

async function detectFirebaseProjectMismatch() {
  if (!configuredFirebaseProjectId) return null;
  const now = Date.now();
  if (cachedHealthProjectId === undefined || now - cachedHealthCheckedAt > 30_000) {
    cachedHealthCheckedAt = now;
    try {
      const baseUrl = getBackendBaseUrl();
      const healthRes = await fetch(`${baseUrl}/api/v1/health`, {
        headers: { Accept: "application/json" },
      });
      if (healthRes.ok) {
        const json = await healthRes.json().catch(() => null);
        cachedHealthProjectId = json?.firebaseProjectId || null;
      }
    } catch {
      cachedHealthProjectId = null;
    }
  }
  if (cachedHealthProjectId && cachedHealthProjectId !== configuredFirebaseProjectId) {
    return new ApiError(
      `Firebase project mismatch: website is using "${configuredFirebaseProjectId}" but API server is using "${cachedHealthProjectId}". Update NEXT_PUBLIC_FIREBASE_* in Vercel and redeploy.`,
      "FIREBASE_PROJECT_MISMATCH",
      401
    );
  }
  return null;
}

export async function apiRequest(path, options = {}) {
  let token = options.skipAuth ? null : await getIdToken(false);
  let res = await rawFetch(path, options, token);

  if (res.status === 401 && !options.skipAuth && auth?.currentUser) {
    const previewErr = await parseErrorResponse(res.clone());
    if (previewErr.code === "FIREBASE_PROJECT_MISMATCH") {
      throw (await detectFirebaseProjectMismatch()) || previewErr;
    }
    token = await getIdToken(true);
    res = await rawFetch(path, options, token);
  }

  if (res.status === 404 && !options.skipAuth && auth?.currentUser) {
    const cloned = res.clone();
    const err = await parseErrorResponse(cloned);
    if (err.code === "USER_NOT_FOUND") {
      await rawFetch(
        "/api/v1/auth/sync",
        { method: "POST", body: { name: auth.currentUser.displayName || undefined } },
        token
      );
      res = await rawFetch(path, options, token);
    }
  }

  if (!res.ok) {
    const apiErr = await parseErrorResponse(res);
    if (res.status === 401 && !options.skipAuth && path !== "/api/v1/health") {
      const mismatchErr = await detectFirebaseProjectMismatch();
      if (mismatchErr) throw mismatchErr;
    }
    throw apiErr;
  }

  if (options.directJson) {
    return parseSuccessJson(res, path);
  }

  const envelope = await parseSuccessJson(res, path);
  if (envelope && typeof envelope === "object" && "success" in envelope) {
    if (!envelope.success) {
      throw new ApiError(
        envelope.error?.message || envelope.message || "Request failed.",
        envelope.error?.code || envelope.code || "API_ERROR",
        res.status
      );
    }
    return "data" in envelope ? envelope.data : envelope;
  }

  return envelope;
}

export async function fetchAuthorizedBlobUrl(path, signal) {
  let token = await getIdToken(false);
  let res = await rawFetch(path, { method: "GET", signal }, token);
  if (res.status === 401 && auth?.currentUser) {
    token = await getIdToken(true);
    res = await rawFetch(path, { method: "GET", signal }, token);
  }
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
