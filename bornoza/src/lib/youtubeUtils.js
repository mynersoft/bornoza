export const LISTENING_LEVELS = ["A1", "A2", "B1", "B2", "C1", "C2"];

export const LISTENING_CATEGORY_SUGGESTIONS = [
  "Daily English",
  "Conversation",
  "IELTS Listening",
  "Pronunciation",
  "Stories & News",
  "Job & Interview",
];

const YOUTUBE_ID_REGEX = /^[A-Za-z0-9_-]{11}$/;

const ALLOWED_YOUTUBE_HOSTS = new Set([
  "youtube.com",
  "www.youtube.com",
  "m.youtube.com",
  "music.youtube.com",
  "youtu.be",
  "youtube-nocookie.com",
  "www.youtube-nocookie.com",
]);

/**
 * Extracts and validates an 11-character YouTube video ID from a canonical YouTube
 * URL or raw video ID. Rejects non-YouTube hosts and unsafe schemes.
 */
export function extractYouTubeVideoId(raw) {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!trimmed || trimmed.length > 500) return null;

  if (YOUTUBE_ID_REGEX.test(trimmed)) {
    return trimmed;
  }

  let parsed;
  try {
    parsed = new URL(trimmed);
  } catch {
    return null;
  }

  if (parsed.protocol !== "https:" && parsed.protocol !== "http:") {
    return null;
  }
  if (parsed.username || parsed.password) {
    return null;
  }

  const host = parsed.hostname.toLowerCase();
  if (!ALLOWED_YOUTUBE_HOSTS.has(host)) {
    return null;
  }

  const segments = parsed.pathname.split("/").filter(Boolean);
  let candidate = "";

  if (host === "youtu.be") {
    candidate = segments[0] || "";
  } else if (parsed.pathname === "/watch" || parsed.pathname === "/watch/") {
    candidate = parsed.searchParams.get("v") || "";
  } else if (
    segments.length >= 2 &&
    (segments[0] === "embed" ||
      segments[0] === "shorts" ||
      segments[0] === "live" ||
      segments[0] === "v")
  ) {
    candidate = segments[1] || "";
  }

  return YOUTUBE_ID_REGEX.test(candidate) ? candidate : null;
}

export function isValidYouTubeVideoId(videoId) {
  return typeof videoId === "string" && YOUTUBE_ID_REGEX.test(videoId);
}

export function buildYouTubeEmbedUrl(videoId) {
  if (!isValidYouTubeVideoId(videoId)) return "";
  return `https://www.youtube-nocookie.com/embed/${videoId}?rel=0&modestbranding=1`;
}

export function buildYouTubeWatchUrl(videoId) {
  if (!isValidYouTubeVideoId(videoId)) return "";
  return `https://www.youtube.com/watch?v=${videoId}`;
}

export function buildYouTubeThumbnailUrl(videoId) {
  if (!isValidYouTubeVideoId(videoId)) return "";
  return `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`;
}

export function escapeRegex(value) {
  if (typeof value !== "string") return "";
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export function coercePlainString(raw, maxLen) {
  if (typeof raw !== "string") return "";
  return raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/\r\n?/g, "\n")
    .trim()
    .slice(0, maxLen);
}

/**
 * Validates and normalizes create/update payloads for admin listening videos.
 * Blocks non-object bodies, unsafe URLs, and arbitrary operator-object values.
 */
export function normalizeListeningVideoPayload(body, { partial = false } = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return { value: null, error: "Invalid request body." };
  }

  const out = {};

  if (!partial || Object.prototype.hasOwnProperty.call(body, "title")) {
    const title = coercePlainString(body.title, 160);
    if (title.length < 2) {
      return { value: null, error: "Title must be at least 2 characters." };
    }
    out.title = title;
  }

  const hasYoutubeInput =
    Object.prototype.hasOwnProperty.call(body, "youtubeUrl") ||
    Object.prototype.hasOwnProperty.call(body, "youtubeId");

  if (!partial || hasYoutubeInput) {
    const rawYoutube =
      typeof body.youtubeUrl === "string" && body.youtubeUrl.trim()
        ? body.youtubeUrl
        : body.youtubeId;
    const videoId = extractYouTubeVideoId(rawYoutube);
    if (!videoId) {
      return {
        value: null,
        error: "Please enter a valid YouTube video URL or 11-character video ID.",
      };
    }
    out.youtubeId = videoId;
    out.youtubeUrl = buildYouTubeWatchUrl(videoId);
    out.thumbnailUrl = buildYouTubeThumbnailUrl(videoId);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "level")) {
    const level = coercePlainString(body.level || "A2", 10).toUpperCase();
    if (!LISTENING_LEVELS.includes(level)) {
      return {
        value: null,
        error: `Level must be one of: ${LISTENING_LEVELS.join(", ")}.`,
      };
    }
    out.level = level;
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "category")) {
    const category = coercePlainString(body.category, 60) || "Daily English";
    out.category = category;
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "durationLabel")) {
    out.durationLabel = coercePlainString(body.durationLabel, 24);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "description")) {
    out.description = coercePlainString(body.description, 1500);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "banglaNote")) {
    out.banglaNote = coercePlainString(body.banglaNote, 1500);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "transcript")) {
    out.transcript = coercePlainString(body.transcript, 12000);
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "sortOrder")) {
    const parsed = Number(body.sortOrder ?? 0);
    if (!Number.isFinite(parsed)) {
      out.sortOrder = 0;
    } else {
      out.sortOrder = Math.max(-1000, Math.min(100000, Math.trunc(parsed)));
    }
  }

  if (!partial || Object.prototype.hasOwnProperty.call(body, "isPublished")) {
    if (body.isPublished === undefined) {
      out.isPublished = true;
    } else if (typeof body.isPublished === "boolean") {
      out.isPublished = body.isPublished;
    } else {
      return { value: null, error: "isPublished must be true or false." };
    }
  }

  if (partial && Object.keys(out).length === 0) {
    return { value: null, error: "No valid fields provided to update." };
  }

  return { value: out, error: null };
}

/**
 * Maps a lean ListeningVideo Mongoose document to the plain JSON shape
 * consumed by both the Next.js web app and the Android app.
 */
export function formatListeningVideo(doc, completedSet = null) {
  const id = String(doc._id);
  const youtubeId = isValidYouTubeVideoId(doc.youtubeId) ? doc.youtubeId : "";
  return {
    id,
    title: doc.title || "",
    youtubeId,
    youtubeUrl: buildYouTubeWatchUrl(youtubeId),
    thumbnailUrl: buildYouTubeThumbnailUrl(youtubeId),
    level: doc.level || "A2",
    category: doc.category || "Daily English",
    durationLabel: doc.durationLabel || "",
    description: doc.description || "",
    banglaNote: doc.banglaNote || "",
    transcript: doc.transcript || "",
    sortOrder: Number.isFinite(Number(doc.sortOrder)) ? Number(doc.sortOrder) : 0,
    isPublished: Boolean(doc.isPublished),
    completed: completedSet ? completedSet.has(id) : false,
    createdAt: doc.createdAt ? new Date(doc.createdAt).toISOString() : null,
    updatedAt: doc.updatedAt ? new Date(doc.updatedAt).toISOString() : null,
  };
}

