const SCHEME_LINK_RE = /(?:https?|ftp):\/\/\S+/i;
const SPECIAL_PROTOCOL_RE = /\b(?:javascript|vbscript|data|mailto|tel)\s*:/i;
const WWW_LINK_RE = /\bwww\.[a-z0-9-]+(?:\.[a-z0-9-]+)+/i;
const MARKDOWN_LINK_RE = /\[[^\]]+\]\(\s*(?:https?:|www\.|mailto:|tel:)[^)]*\)/i;
const EMAIL_RE = /\b[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}\b/i;
const IPV4_URL_RE = /\b(?:\d{1,3}\.){3}\d{1,3}(?::\d{2,5})?(?:\/\S*)?\b/;

// Match bare domains like example.com, youtu.be/abc, t.me/user, bornoza.vercel.app
// Requires at least 2 characters before the dot so abbreviations like "U.S." or "a.m." do not trigger.
const BARE_DOMAIN_RE =
  /(?:^|[\s([{"'<,;!?])([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?(?:\.[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?)*\.(?:com|org|net|edu|gov|io|co|bd|me|info|biz|app|dev|xyz|site|online|shop|store|club|live|tech|pro|link|click|top|tv|gg|ly|be|gl|gd|cc|tk|ml|ga|cf|gq|uk|us|in|de|fr|jp|au|ca|ai|vercel\.app|netlify\.app|blogspot\.com|github\.io|pages\.dev|web\.app))(?=$|[\s)\]}"'>,;!?/:#])/i;

export function containsBlockedLink(rawText) {
  const text = String(rawText || "").trim();
  if (!text) return false;
  return (
    SCHEME_LINK_RE.test(text) ||
    SPECIAL_PROTOCOL_RE.test(text) ||
    WWW_LINK_RE.test(text) ||
    MARKDOWN_LINK_RE.test(text) ||
    EMAIL_RE.test(text) ||
    IPV4_URL_RE.test(text) ||
    BARE_DOMAIN_RE.test(text)
  );
}

export function validateDirectTextMessage(rawText) {
  const text = String(rawText || "").trim();
  if (!text) {
    return {
      ok: false,
      code: "MESSAGE_REQUIRED",
      message: "Write a message before sending.",
    };
  }
  if (text.length > 1000) {
    return {
      ok: false,
      code: "MESSAGE_TOO_LONG",
      message: "Message must be 1000 characters or fewer.",
    };
  }
  if (containsBlockedLink(text)) {
    return {
      ok: false,
      code: "LINKS_NOT_ALLOWED",
      message: "Links, URLs, and emails are not allowed. Send plain text only.",
    };
  }
  return { ok: true, text };
}

export function formatCallDurationShort(totalSeconds) {
  const secs = Math.max(0, Math.round(Number(totalSeconds) || 0));
  if (secs <= 0) return "";
  if (secs < 60) return `${secs} ${secs === 1 ? "sec" : "secs"}`;
  const mins = Math.floor(secs / 60);
  const rem = secs % 60;
  if (mins < 60) {
    return rem > 0 ? `${mins}m ${rem}s` : `${mins} ${mins === 1 ? "min" : "mins"}`;
  }
  const hrs = Math.floor(mins / 60);
  const remMins = mins % 60;
  return remMins > 0 ? `${hrs}h ${remMins}m` : `${hrs} ${hrs === 1 ? "hr" : "hrs"}`;
}
