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
