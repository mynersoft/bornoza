import { AppError } from "./errors.js";

export const MAX_POST_LENGTH = 1000;
export const MAX_COMMENT_LENGTH = 500;
export const DEFAULT_FEED_LIMIT = 10;
export const MAX_FEED_LIMIT = 20;

/**
 * Sanitizes plain user-generated English practice text:
 * - Normalizes line breaks and strips zero-width/control characters
 * - Removes script/style blocks, inline event patterns, and raw HTML tags
 */
export function sanitizeCommunityPlainText(raw) {
  if (typeof raw !== "string") return "";

  let text = raw
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, "")
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/\r\n?/g, "\n")
    .replace(/<\s*(script|style|iframe|object|embed)\b[^>]*>[\s\S]*?<\/\s*\1\s*>/gi, "")
    .replace(/<[^>]+>/g, "")
    .replace(/javascript\s*:/gi, "")
    .replace(/vbscript\s*:/gi, "");

  // Collapse excessive blank lines & trailing spaces on lines while keeping intentional paragraphs
  text = text
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return text;
}

export function validatePostContent(raw) {
  const content = sanitizeCommunityPlainText(raw);
  if (!content) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Please write something in English before posting."
    );
  }
  if (content.length > MAX_POST_LENGTH) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Post must be ${MAX_POST_LENGTH} characters or fewer.`
    );
  }
  return content;
}

export function validateCommentContent(raw) {
  const content = sanitizeCommunityPlainText(raw);
  if (!content) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      "Please enter a comment before submitting."
    );
  }
  if (content.length > MAX_COMMENT_LENGTH) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `Comment must be ${MAX_COMMENT_LENGTH} characters or fewer.`
    );
  }
  return content;
}

export function normalizeWritingLanguage(rawLanguage) {
  const val = String(rawLanguage || "").trim();
  return val === "en-GB" ? "en-GB" : "en-US";
}

export function getBanglaExplanationForMatch(match) {
  if (typeof match?.explanationBn === "string" && match.explanationBn.trim()) {
    return match.explanationBn.trim();
  }
  const rule = match?.rule?.id || "";
  const issue = match?.rule?.issueType || "";
  const category = match?.rule?.category?.name || "";

  if (issue === "meaning" || rule.includes("MEANING")) {
    return "বাক্যটি সম্পূর্ণ বা অর্থবহ মনে হচ্ছে না। পরিষ্কার অর্থ প্রকাশ করতে সম্পূর্ণ ও স্বাভাবিক ইংরেজি বাক্য লেখো।";
  }
  if (issue === "misspelling" || rule.includes("MORFOLOGIK")) {
    return "শব্দটির বানান সম্ভবত ভুল হয়েছে। সঠিক বানানটি ব্যবহার করো।";
  }
  if (rule.includes("AGREEMENT")) {
    return "Subject এবং Verb-এর মধ্যে মিল নেই।";
  }
  if (/grammar/i.test(category)) {
    return "বাক্যের Grammar ঠিক নেই। Subject, Verb এবং Sentence Structure পরীক্ষা করো।";
  }
  if (/punctuation/i.test(category)) {
    return "বাক্যের punctuation সংশোধন প্রয়োজন।";
  }
  if (/typography/i.test(category)) {
    return "লেখার formatting অথবা punctuation সংশোধন প্রয়োজন।";
  }
  return "এই অংশে একটি সম্ভাব্য ভাষাগত ভুল পাওয়া গেছে। Suggestion দেখে সংশোধন করো।";
}

export const COMMUNITY_XP_RULES = {
  POST_CREATED: 10,
  COMMENT_CREATED: 5,
  LIKE_GIVEN: 2,
  LIKE_RECEIVED: 3,
};

export const COMMUNITY_LEVEL_TIERS = [
  { level: 1, title: "Starter Writer", minXp: 0 },
  { level: 2, title: "Active Contributor", minXp: 50 },
  { level: 3, title: "Fluency Builder", minXp: 150 },
  { level: 4, title: "Grammar Mentor", minXp: 350 },
  { level: 5, title: "Community Champion", minXp: 700 },
];

export function computeCommunityXp({
  postsCount = 0,
  commentsCount = 0,
  likesGivenCount = 0,
  likesReceivedCount = 0,
} = {}) {
  const posts = Math.max(0, Number(postsCount || 0));
  const comments = Math.max(0, Number(commentsCount || 0));
  const likesGiven = Math.max(0, Number(likesGivenCount || 0));
  const likesReceived = Math.max(0, Number(likesReceivedCount || 0));

  return Math.max(
    0,
    posts * COMMUNITY_XP_RULES.POST_CREATED +
      comments * COMMUNITY_XP_RULES.COMMENT_CREATED +
      likesGiven * COMMUNITY_XP_RULES.LIKE_GIVEN +
      likesReceived * COMMUNITY_XP_RULES.LIKE_RECEIVED
  );
}

export function getCommunityLevelInfo(rawXp = 0) {
  const xp = Math.max(0, Math.floor(Number(rawXp || 0)));
  let currentIdx = 0;
  for (let i = 0; i < COMMUNITY_LEVEL_TIERS.length; i += 1) {
    if (xp >= COMMUNITY_LEVEL_TIERS[i].minXp) {
      currentIdx = i;
    }
  }
  const currentTier = COMMUNITY_LEVEL_TIERS[currentIdx];
  const nextTier = COMMUNITY_LEVEL_TIERS[currentIdx + 1] || null;
  if (!nextTier) {
    return {
      level: currentTier.level,
      title: currentTier.title,
      xp,
      currentFloor: currentTier.minXp,
      nextThreshold: null,
      nextTitle: null,
      xpToNext: 0,
      progressPercent: 100,
    };
  }
  const span = Math.max(1, nextTier.minXp - currentTier.minXp);
  const progressPercent = Math.min(
    100,
    Math.max(0, Math.round(((xp - currentTier.minXp) / span) * 100))
  );
  return {
    level: currentTier.level,
    title: currentTier.title,
    xp,
    currentFloor: currentTier.minXp,
    nextThreshold: nextTier.minXp,
    nextTitle: nextTier.title,
    xpToNext: Math.max(0, nextTier.minXp - xp),
    progressPercent,
  };
}

export const USERNAME_MIN_LENGTH = 3;
export const USERNAME_MAX_LENGTH = 24;

export const RESERVED_USERNAMES = new Set([
  "admin",
  "api",
  "auth",
  "community",
  "profile",
  "progress",
  "reading",
  "vocabulary",
  "patterns",
  "courses",
  "speaking",
  "chat",
  "calls",
  "sessions",
  "security",
  "daily-plan",
  "writing-assistant",
  "random-video-call",
  "login",
  "register",
  "forgot-password",
  "download",
  "pricing",
  "about",
  "contact",
  "terms",
  "privacy-policy",
  "u",
  "user",
  "users",
  "student",
  "students",
  "settings",
  "dashboard",
  "bornoza",
  "support",
  "help",
  "system",
]);

export function normalizeUsernameInput(raw) {
  return String(raw || "")
    .trim()
    .replace(/^@+/, "")
    .toLowerCase();
}

export function validateUsernameFormat(raw) {
  const username = normalizeUsernameInput(raw);
  if (!username) {
    throw new AppError(400, "INVALID_USERNAME", "Username is required.");
  }
  if (username.length < USERNAME_MIN_LENGTH || username.length > USERNAME_MAX_LENGTH) {
    throw new AppError(
      400,
      "INVALID_USERNAME",
      `Username must be between ${USERNAME_MIN_LENGTH} and ${USERNAME_MAX_LENGTH} characters.`
    );
  }
  if (!/^[a-z0-9][a-z0-9_]*$/.test(username) || /__/.test(username) || username.endsWith("_")) {
    throw new AppError(
      400,
      "INVALID_USERNAME",
      "Username must start with a letter or number and use only lowercase letters, numbers, or single underscores."
    );
  }
  if (RESERVED_USERNAMES.has(username)) {
    throw new AppError(400, "INVALID_USERNAME", "This username is reserved. Please choose another.");
  }
  return username;
}

export function buildUsernameBaseCandidate({ name = "", email = "" } = {}) {
  const fromName = String(name || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_");
  const fromEmail = String(email || "")
    .split("@")[0]
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .replace(/_{2,}/g, "_");

  let base = fromName || fromEmail || "learner";
  if (!/^[a-z0-9]/.test(base)) {
    base = `u_${base}`;
  }
  base = base.slice(0, 18).replace(/_+$/g, "");
  while (base.length < USERNAME_MIN_LENGTH) {
    base = `${base}1`;
  }
  if (RESERVED_USERNAMES.has(base)) {
    base = `${base}_learner`.slice(0, 18);
  }
  return base;
}

export function buildStudentProfilePath(username) {
  const clean = normalizeUsernameInput(username);
  return clean ? `/u/${encodeURIComponent(clean)}` : null;
}

