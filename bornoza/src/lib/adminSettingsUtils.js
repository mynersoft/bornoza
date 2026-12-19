import { validateExternalMediaUrl } from "./courseUtils.js";
import { AppError } from "./errors.js";
import {
  DEFAULT_SUBSCRIPTION_CONFIG,
  normalizeSubscriptionConfig,
} from "./subscriptionUtils.js";

export const DEFAULT_SITE_SETTINGS = {
  siteName: "Bornoza",
  tagline: "Speak English Fluently with Bangla-Guided Practice",
  supportEmail: "support@bornoza.com",
  regionLabel: "Bangladesh & Global",
  announcementBanner: "",
  seoTitle: "Bornoza — English Learning Platform for Bangladesh & Global Learners",
  seoDescription:
    "Learn spoken English, SM-2 vocabulary, CEFR reading, listening practice, and live student calls with Bangla explanations on Web and Android.",
  seoKeywords:
    "Bornoza, English speaking course Bangladesh, IELTS vocabulary Bangla, spoken English practice, CEFR reading, listening practice",
  ogImageUrl: "/og-image.png",
  maintenanceMode: false,
  registrationEnabled: true,
  features: {
    coursesEnabled: true,
    vocabularyEnabled: true,
    readingEnabled: true,
    patternsEnabled: true,
    communityEnabled: true,
    paymentsEnabled: true,
    adsEnabled: true,
  },
  subscriptionConfig: DEFAULT_SUBSCRIPTION_CONFIG,
};

export const ANALYTICS_RANGES = ["daily", "weekly", "monthly"];

export function normalizeAnalyticsRange(raw) {
  const clean = String(raw || "daily").trim().toLowerCase();
  return ANALYTICS_RANGES.includes(clean) ? clean : "daily";
}

export function isValidAssetOrHttpUrl(raw) {
  const clean = String(raw || "").trim();
  if (!clean) return { ok: true, url: "" };
  if (clean.startsWith("/") && !clean.startsWith("//") && !clean.includes("..")) {
    return { ok: true, url: clean.slice(0, 400) };
  }
  const checked = validateExternalMediaUrl(clean);
  if (checked.error) {
    return { ok: false, error: checked.error };
  }
  return { ok: true, url: checked.url.slice(0, 400) };
}

function cleanStringField(val, maxLen, fallback = "") {
  if (val === undefined || val === null) return fallback;
  if (typeof val === "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Invalid string field value.");
  }
  return String(val)
    .replace(/[\u0000-\u001f\u007f]/g, " ")
    .trim()
    .slice(0, maxLen);
}

export function normalizeSiteSettingsPatch(current = DEFAULT_SITE_SETTINGS, body = {}) {
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    throw new AppError(400, "VALIDATION_ERROR", "Settings payload must be an object.");
  }

  const next = {
    siteName: current.siteName || DEFAULT_SITE_SETTINGS.siteName,
    tagline: current.tagline || DEFAULT_SITE_SETTINGS.tagline,
    supportEmail: current.supportEmail || DEFAULT_SITE_SETTINGS.supportEmail,
    regionLabel: current.regionLabel || DEFAULT_SITE_SETTINGS.regionLabel,
    announcementBanner: current.announcementBanner || "",
    seoTitle: current.seoTitle || DEFAULT_SITE_SETTINGS.seoTitle,
    seoDescription: current.seoDescription || DEFAULT_SITE_SETTINGS.seoDescription,
    seoKeywords: current.seoKeywords || DEFAULT_SITE_SETTINGS.seoKeywords,
    ogImageUrl: current.ogImageUrl || DEFAULT_SITE_SETTINGS.ogImageUrl,
    maintenanceMode: Boolean(current.maintenanceMode),
    registrationEnabled: current.registrationEnabled !== false,
    features: {
      ...DEFAULT_SITE_SETTINGS.features,
      ...(current.features || {}),
    },
    subscriptionConfig: normalizeSubscriptionConfig(
      current.subscriptionConfig || DEFAULT_SUBSCRIPTION_CONFIG
    ),
  };

  if (body.siteName !== undefined) {
    const val = cleanStringField(body.siteName, 80);
    if (val.length < 2) {
      throw new AppError(400, "VALIDATION_ERROR", "Site name must be at least 2 characters.");
    }
    next.siteName = val;
  }
  if (body.tagline !== undefined) {
    next.tagline = cleanStringField(body.tagline, 180);
  }
  if (body.supportEmail !== undefined) {
    const email = cleanStringField(body.supportEmail, 140);
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      throw new AppError(400, "VALIDATION_ERROR", "Support email must be a valid email address.");
    }
    next.supportEmail = email;
  }
  if (body.regionLabel !== undefined) {
    next.regionLabel = cleanStringField(body.regionLabel, 80);
  }
  if (body.announcementBanner !== undefined) {
    next.announcementBanner = cleanStringField(body.announcementBanner, 280);
  }
  if (body.seoTitle !== undefined) {
    next.seoTitle = cleanStringField(body.seoTitle, 160);
  }
  if (body.seoDescription !== undefined) {
    next.seoDescription = cleanStringField(body.seoDescription, 360);
  }
  if (body.seoKeywords !== undefined) {
    next.seoKeywords = cleanStringField(body.seoKeywords, 400);
  }
  if (body.ogImageUrl !== undefined) {
    const checked = isValidAssetOrHttpUrl(body.ogImageUrl);
    if (!checked.ok) {
      throw new AppError(400, "VALIDATION_ERROR", `OG image URL: ${checked.error}`);
    }
    next.ogImageUrl = checked.url || "/og-image.png";
  }
  if (body.maintenanceMode !== undefined) {
    next.maintenanceMode = Boolean(body.maintenanceMode);
  }
  if (body.registrationEnabled !== undefined) {
    next.registrationEnabled = Boolean(body.registrationEnabled);
  }

  if (body.features !== undefined) {
    if (!body.features || typeof body.features !== "object" || Array.isArray(body.features)) {
      throw new AppError(400, "VALIDATION_ERROR", "features must be an object.");
    }
    for (const key of Object.keys(DEFAULT_SITE_SETTINGS.features)) {
      if (body.features[key] !== undefined) {
        next.features[key] = Boolean(body.features[key]);
      }
    }
  }

  if (body.subscriptionConfig !== undefined) {
    next.subscriptionConfig = normalizeSubscriptionConfig(
      body.subscriptionConfig,
      next.subscriptionConfig
    );
  }

  return next;
}

export function formatUtcDateKey(date) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  const dd = String(date.getUTCDate()).padStart(2, "0");
  return `${yyyy}-${mm}-${dd}`;
}

export function formatUtcMonthKey(date) {
  const yyyy = date.getUTCFullYear();
  const mm = String(date.getUTCMonth() + 1).padStart(2, "0");
  return `${yyyy}-${mm}`;
}

export function getUtcWeekStart(date) {
  const day = date.getUTCDay();
  const diffToMonday = day === 0 ? -6 : 1 - day;
  return new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate() + diffToMonday)
  );
}

export function buildAnalyticsBuckets({ range = "daily", now = new Date() } = {}) {
  const safeRange = normalizeAnalyticsRange(range);
  const buckets = [];

  if (safeRange === "monthly") {
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (let i = 5; i >= 0; i -= 1) {
      const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
      const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1));
      const key = formatUtcMonthKey(start);
      buckets.push({
        key,
        label: `${monthNames[start.getUTCMonth()]} ${start.getUTCFullYear()}`,
        start,
        end,
      });
    }
    return { range: safeRange, buckets };
  }

  if (safeRange === "weekly") {
    const currentWeekStart = getUtcWeekStart(now);
    const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    for (let i = 7; i >= 0; i -= 1) {
      const start = new Date(currentWeekStart.getTime() - i * 7 * 24 * 60 * 60 * 1000);
      const end = new Date(start.getTime() + 7 * 24 * 60 * 60 * 1000);
      const key = formatUtcDateKey(start);
      buckets.push({
        key,
        label: `${monthNames[start.getUTCMonth()]} ${start.getUTCDate()}`,
        start,
        end,
      });
    }
    return { range: safeRange, buckets };
  }

  const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  for (let i = 13; i >= 0; i -= 1) {
    const start = new Date(todayStart.getTime() - i * 24 * 60 * 60 * 1000);
    const end = new Date(start.getTime() + 24 * 60 * 60 * 1000);
    const key = formatUtcDateKey(start);
    buckets.push({
      key,
      label: `${monthNames[start.getUTCMonth()]} ${start.getUTCDate()}`,
      start,
      end,
    });
  }
  return { range: "daily", buckets };
}
