import { auth } from "../config/firebase";

const DEFAULT_BACKEND_URL = "";

export function getBackendBaseUrl(): string {
  const configured = (import.meta.env.VITE_BACKEND_BASE_URL ?? DEFAULT_BACKEND_URL)
    .trim()
    .replace(/\/+$/, "");
  return configured;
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

async function parseSuccessJson<T>(res: Response): Promise<T> {
  const text = await res.text().catch(() => "");
  const trimmed = text.trim();
  if (trimmed.startsWith("<")) {
    throw new ApiError(
      "API returned an HTML page instead of JSON. Make sure Vercel Root Directory is set to 'bornoza' and /api routes to the backend.",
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
    return parseSuccessJson<T>(res);
  }

  const envelope = await parseSuccessJson<
    T | { success: boolean; data?: T; error?: { message?: string; code?: string } }
  >(res);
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
