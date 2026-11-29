import { AppError } from "./errors.js";

const PRIVATE_IP_PATTERNS = [
  /^127\./,
  /^10\./,
  /^0\./,
  /^169\.254\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[0-1])\./,
  /^fc00:/i,
  /^fd00:/i,
  /^fe80:/i,
];

export function isSafeExternalPdfUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return false;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return false;
  }
  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return false;
  }
  const host = parsed.hostname.toLowerCase().replace(/^\[|\]$/g, "");
  if (!host || host === "localhost" || host === "::1" || host.endsWith(".local") || host.endsWith(".internal")) {
    return false;
  }
  if (PRIVATE_IP_PATTERNS.some((rx) => rx.test(host))) {
    return false;
  }
  return true;
}

export function parseCloudinaryUrl(rawUrl) {
  const raw = String(rawUrl || "").trim();
  if (!raw) return null;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    return null;
  }
  if (parsed.hostname.toLowerCase() !== "res.cloudinary.com") {
    return null;
  }
  const parts = parsed.pathname.split("/").filter(Boolean);
  // Expected: /<cloudName>/<resourceType>/<deliveryType>/[transforms/][v1234/]<publicId...>
  if (parts.length < 4) return null;
  const [cloudName, resourceType, deliveryType, ...rest] = parts;
  if (!["raw", "image", "video"].includes(resourceType)) return null;
  if (!["upload", "authenticated", "private"].includes(deliveryType)) return null;

  // Strip optional version segment and transformation segments before folder/public_id
  let startIdx = 0;
  const versionIdx = rest.findIndex((seg) => /^v\d{6,}$/.test(seg));
  if (versionIdx !== -1) {
    startIdx = versionIdx + 1;
  } else {
    while (startIdx < rest.length - 1 && /^[a-z]{1,4}_[^/]+(?:,[a-z]{1,4}_[^/]+)*$/i.test(rest[startIdx])) {
      startIdx += 1;
    }
  }

  const joined = rest.slice(startIdx).join("/");
  if (!joined) return null;

  const decoded = decodeURIComponent(joined);
  if (resourceType === "raw") {
    return {
      cloudName,
      resourceType: "raw",
      deliveryType,
      publicId: decoded,
      format: "",
    };
  }

  const extMatch = decoded.match(/\.([a-z0-9]+)$/i);
  const format = extMatch ? extMatch[1].toLowerCase() : "";
  const publicId = extMatch ? decoded.slice(0, -extMatch[0].length) : decoded;
  return {
    cloudName,
    resourceType,
    deliveryType,
    publicId,
    format,
  };
}

export function buildSafePdfFilename(title = "lesson_document") {
  const withoutExt = String(title || "lesson_document")
    .trim()
    .replace(/\.pdf$/i, "");
  const slug = withoutExt
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 64) || "lesson_document";
  return `${slug}.pdf`;
}

export function hasPdfMagicBytes(bufferLike) {
  if (!bufferLike) return false;
  const bytes = bufferLike instanceof Uint8Array ? bufferLike : new Uint8Array(bufferLike);
  if (bytes.length < 5) return false;
  const limit = Math.min(bytes.length, 1024);
  const header = Buffer.from(bytes.subarray(0, limit)).toString("latin1");
  return header.includes("%PDF-");
}

export function assertValidPdfBuffer(bufferLike) {
  if (!bufferLike || bufferLike.length === 0) {
    throw new AppError(502, "PDF_EMPTY", "PDF file is empty.");
  }
  if (!hasPdfMagicBytes(bufferLike)) {
    throw new AppError(502, "INVALID_PDF_CONTENT", "Downloaded resource is not a valid PDF document.");
  }
}
