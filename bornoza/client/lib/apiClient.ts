import { auth } from "../config/firebase";

const DEFAULT_BACKEND_URL = "";

export function getBackendBaseUrl(): string {
  let configured = (import.meta.env.VITE_BACKEND_BASE_URL ?? DEFAULT_BACKEND_URL)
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
  code: string;
  status: number;

  constructor(message: string, code = "API_ERROR", status = 500) {
    super(message);
    this.name = "ApiError";
    this.code = code;
    this.status = status;
  }
}

async function getIdToken(forceRefresh = false): Promise<string | null> {
  const user = auth?.currentUser;
  if (!user) return null;
  return user.getIdToken(forceRefresh);
}

interface RequestOptions {
  method?: "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
  body?: unknown;
  skipAuth?: boolean;
  directJson?: boolean;
  signal?: AbortSignal;
}

async function rawFetch(
  path: string,
  options: RequestOptions,
  token: string | null
): Promise<Response> {
  const baseUrl = getBackendBaseUrl();
  const url = path.startsWith("http") ? path : `${baseUrl}${path}`;
  const headers: Record<string, string> = {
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
          ? (options.body as FormData)
          : JSON.stringify(options.body),
    signal: options.signal,
  });
}

async function parseErrorResponse(res: Response): Promise<ApiError> {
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

async function parseSuccessJson<T>(res: Response, path: string): Promise<T> {
  const text = await res.text().catch(() => "");
  const trimmed = text.trim();
  if (trimmed.startsWith("<")) {
    throw new ApiError(
      `API (${res.url || path}) returned an HTML page instead of JSON. Check Vercel Root Directory ('bornoza'), /api rewrite, and VITE_BACKEND_BASE_URL.`,
      "INVALID_API_RESPONSE",
      res.status
    );
  }
  try {
    return JSON.parse(text) as T;
  } catch {
    throw new ApiError(
      "Invalid JSON response from server.",
      "INVALID_JSON",
      res.status
    );
  }
}

export async function apiRequest<T>(
  path: string,
  options: RequestOptions = {}
): Promise<T> {
  let token = options.skipAuth ? null : await getIdToken(false);
  let res = await rawFetch(path, options, token);

  // Refresh Firebase ID token once on 401
  if (res.status === 401 && !options.skipAuth && auth?.currentUser) {
    token = await getIdToken(true);
    res = await rawFetch(path, options, token);
  }

  // Auto-sync MongoDB user record if backend returns USER_NOT_FOUND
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
    throw await parseErrorResponse(res);
  }

  if (options.directJson) {
    return parseSuccessJson<T>(res, path);
  }

  const envelope = await parseSuccessJson<
    T | { success: boolean; data?: T; error?: { message?: string; code?: string } }
  >(res, path);
  if (envelope && typeof envelope === "object" && "success" in envelope) {
    if (!envelope.success) {
      throw new ApiError(
        envelope.error?.message || "Request failed.",
        envelope.error?.code || "API_ERROR",
        res.status
      );
    }
    return envelope.data as T;
  }

  return envelope as T;
}

export async function fetchAuthorizedBlobUrl(path: string): Promise<string> {
  let token = await getIdToken(false);
  let res = await rawFetch(path, { method: "GET" }, token);
  if (res.status === 401 && auth?.currentUser) {
    token = await getIdToken(true);
    res = await rawFetch(path, { method: "GET" }, token);
  }
  if (!res.ok) {
    throw await parseErrorResponse(res);
  }
  const blob = await res.blob();
  return URL.createObjectURL(blob);
}
