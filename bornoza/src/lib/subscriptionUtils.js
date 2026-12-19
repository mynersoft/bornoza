import crypto from "crypto";
import { AppError } from "./errors.js";

export const PAID_SUBSCRIPTION_PLAN_IDS = [
  "trial_weekly",
  "monthly",
  "half_yearly",
  "yearly",
];

export const ALL_SUBSCRIPTION_PLANS = [
  "free",
  "trial_weekly",
  "monthly",
  "half_yearly",
  "yearly",
  "lifetime",
];

export const DEFAULT_SUBSCRIPTION_PLANS = {
  trial_weekly: {
    id: "trial_weekly",
    label: "1-Week Paid Trial",
    shortLabel: "7 Days",
    badge: "Paid Trial",
    description: "Try all premium patterns, lessons, and courses for 7 full days before committing.",
    priceBdt: 49,
    durationDays: 7,
    enabled: true,
    isTrial: true,
    highlighted: false,
  },
  monthly: {
    id: "monthly",
    label: "1 Month Plan",
    shortLabel: "1 Month",
    badge: "Flexible",
    description: "Full monthly access to every premium pattern, lesson, and learning track.",
    priceBdt: 199,
    durationDays: 30,
    enabled: true,
    isTrial: false,
    highlighted: false,
  },
  half_yearly: {
    id: "half_yearly",
    label: "6 Months Plan",
    shortLabel: "6 Months",
    badge: "Most Popular",
    description: "Six months of uninterrupted fluency building across Web and Android.",
    priceBdt: 899,
    durationDays: 180,
    enabled: true,
    isTrial: false,
    highlighted: true,
  },
  yearly: {
    id: "yearly",
    label: "1 Year Plan",
    shortLabel: "1 Year",
    badge: "Best Value",
    description: "Complete year-round premium access for serious IELTS, BCS, and career learners.",
    priceBdt: 1499,
    durationDays: 365,
    enabled: true,
    isTrial: false,
    highlighted: false,
  },
};

export const DEFAULT_SUBSCRIPTION_CONFIG = {
  currency: "BDT",
  trialEnabled: true,
  plans: {
    trial_weekly: {
      enabled: DEFAULT_SUBSCRIPTION_PLANS.trial_weekly.enabled,
      priceBdt: DEFAULT_SUBSCRIPTION_PLANS.trial_weekly.priceBdt,
      durationDays: DEFAULT_SUBSCRIPTION_PLANS.trial_weekly.durationDays,
      label: DEFAULT_SUBSCRIPTION_PLANS.trial_weekly.label,
    },
    monthly: {
      enabled: DEFAULT_SUBSCRIPTION_PLANS.monthly.enabled,
      priceBdt: DEFAULT_SUBSCRIPTION_PLANS.monthly.priceBdt,
      durationDays: DEFAULT_SUBSCRIPTION_PLANS.monthly.durationDays,
      label: DEFAULT_SUBSCRIPTION_PLANS.monthly.label,
    },
    half_yearly: {
      enabled: DEFAULT_SUBSCRIPTION_PLANS.half_yearly.enabled,
      priceBdt: DEFAULT_SUBSCRIPTION_PLANS.half_yearly.priceBdt,
      durationDays: DEFAULT_SUBSCRIPTION_PLANS.half_yearly.durationDays,
      label: DEFAULT_SUBSCRIPTION_PLANS.half_yearly.label,
    },
    yearly: {
      enabled: DEFAULT_SUBSCRIPTION_PLANS.yearly.enabled,
      priceBdt: DEFAULT_SUBSCRIPTION_PLANS.yearly.priceBdt,
      durationDays: DEFAULT_SUBSCRIPTION_PLANS.yearly.durationDays,
      label: DEFAULT_SUBSCRIPTION_PLANS.yearly.label,
    },
  },
};

export function normalizePlanPrice(raw, fallback, label = "Plan") {
  if (raw === undefined || raw === null || raw === "") return fallback;
  const num = Number(raw);
  if (!Number.isFinite(num)) {
    throw new AppError(400, "VALIDATION_ERROR", `${label} fee must be a valid number.`);
  }
  const rounded = Math.round(num);
  if (rounded < 10 || rounded > 500000) {
    throw new AppError(
      400,
      "VALIDATION_ERROR",
      `${label} fee must be between ৳10 and ৳500,000.`
    );
  }
  return rounded;
}

export function normalizePlanLabel(raw, fallback) {
  if (raw === undefined || raw === null) return fallback;
  if (typeof raw === "object") {
    throw new AppError(400, "VALIDATION_ERROR", "Plan label must be text.");
  }
  const clean = String(raw).replace(/[\u0000-\u001f\u007f]/g, " ").trim().slice(0, 60);
  return clean || fallback;
}

export function cloneDefaultSubscriptionConfig() {
  return {
    currency: "BDT",
    trialEnabled: true,
    plans: Object.fromEntries(
      PAID_SUBSCRIPTION_PLAN_IDS.map((id) => [id, { ...DEFAULT_SUBSCRIPTION_CONFIG.plans[id] }])
    ),
  };
}

export function normalizeSubscriptionConfig(raw = null, current = null) {
  const base = current && typeof current === "object" ? current : cloneDefaultSubscriptionConfig();
  const src = raw && typeof raw === "object" && !Array.isArray(raw) ? raw : {};

  if (raw !== null && raw !== undefined && (typeof raw !== "object" || Array.isArray(raw))) {
    throw new AppError(400, "VALIDATION_ERROR", "subscriptionConfig must be an object.");
  }

  const trialEnabled =
    src.trialEnabled !== undefined
      ? Boolean(src.trialEnabled)
      : base.trialEnabled !== false;

  const rawPlans = src.plans && typeof src.plans === "object" && !Array.isArray(src.plans)
    ? src.plans
    : {};

  const plans = {};
  for (const id of PAID_SUBSCRIPTION_PLAN_IDS) {
    const def = DEFAULT_SUBSCRIPTION_PLANS[id];
    const basePlan = base.plans?.[id] || DEFAULT_SUBSCRIPTION_CONFIG.plans[id];
    const patchPlan = rawPlans[id] && typeof rawPlans[id] === "object" && !Array.isArray(rawPlans[id])
      ? rawPlans[id]
      : {};

    plans[id] = {
      enabled:
        patchPlan.enabled !== undefined
          ? Boolean(patchPlan.enabled)
          : basePlan.enabled !== false,
      priceBdt: normalizePlanPrice(
        patchPlan.priceBdt,
        Number.isFinite(Number(basePlan.priceBdt)) && Number(basePlan.priceBdt) >= 10
          ? Math.round(Number(basePlan.priceBdt))
          : def.priceBdt,
        def.label
      ),
      durationDays: def.durationDays,
      label: normalizePlanLabel(patchPlan.label, basePlan.label || def.label),
    };
  }

  return {
    currency: "BDT",
    trialEnabled,
    plans,
  };
}

export function mapSubscriptionConfigFromDoc(rawConfig) {
  try {
    return normalizeSubscriptionConfig(rawConfig || {}, cloneDefaultSubscriptionConfig());
  } catch {
    return cloneDefaultSubscriptionConfig();
  }
}

export function hasActivePremiumSubscription(userDoc, now = new Date()) {
  if (!userDoc) return false;
  if (String(userDoc.role || "").toLowerCase() === "admin") return true;
  const subStatus = String(userDoc.subscriptionStatus || "free").toLowerCase();
  if (subStatus !== "active" && subStatus !== "trial") return false;
  const subPlan = String(userDoc.subscriptionPlan || "free").toLowerCase();
  if (subPlan === "lifetime") return true;
  if (userDoc.subscriptionExpiresAt) {
    const exp = new Date(userDoc.subscriptionExpiresAt);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() <= now.getTime()) {
      return false;
    }
  }
  return true;
}

export function computeNextSubscriptionExpiry(currentExpiry, durationDays, now = new Date()) {
  const safeDays = Math.max(1, Math.min(730, Math.round(Number(durationDays) || 30)));
  const nowMs = now instanceof Date ? now.getTime() : Date.now();
  let startMs = nowMs;
  if (currentExpiry) {
    const expDate = new Date(currentExpiry);
    if (!Number.isNaN(expDate.getTime()) && expDate.getTime() > nowMs) {
      startMs = expDate.getTime();
    }
  }
  return new Date(startMs + safeDays * 24 * 60 * 60 * 1000);
}

export function generateSubscriptionTranId(planId = "monthly") {
  const code =
    planId === "trial_weekly"
      ? "WEEK"
      : planId === "half_yearly"
        ? "6M"
        : planId === "yearly"
          ? "1Y"
          : "1M";
  const ts = Date.now().toString(36).toUpperCase();
  const rand = crypto.randomBytes(4).toString("hex").toUpperCase();
  return `SUB_${code}_${ts}_${rand}`.slice(0, 30);
}

export function isSubscriptionTranId(tranId = "") {
  return String(tranId || "").trim().toUpperCase().startsWith("SUB_");
}

export function formatSubscriptionPlanLabel(plan = "free") {
  switch (String(plan || "free").toLowerCase()) {
    case "trial_weekly":
      return "1-Week Trial";
    case "monthly":
      return "1 Month";
    case "half_yearly":
      return "6 Months";
    case "yearly":
      return "1 Year";
    case "lifetime":
      return "Lifetime";
    default:
      return "Free";
  }
}

export function sanitizeSafeNextPath(raw, fallback = "/") {
  const value = String(raw || "").trim();
  if (!value) return fallback;
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\")) {
    return fallback;
  }
  try {
    const parsed = new URL(value, "https://bornoza.local");
    if (parsed.origin !== "https://bornoza.local") return fallback;
    return `${parsed.pathname}${parsed.search}${parsed.hash}`;
  } catch {
    return fallback;
  }
}

export function buildPublicSubscriptionPlans(config, userDoc = null, now = new Date()) {
  const normalized = mapSubscriptionConfigFromDoc(config);
  const trialUsed = Boolean(userDoc?.hasUsedPaidTrial);

  return PAID_SUBSCRIPTION_PLAN_IDS.map((id) => {
    const meta = DEFAULT_SUBSCRIPTION_PLANS[id];
    const live = normalized.plans[id];
    const isTrial = Boolean(meta.isTrial);
    const enabled = isTrial
      ? normalized.trialEnabled && live.enabled !== false
      : live.enabled !== false;
    const trialEligible = !isTrial || !trialUsed;
    const features = isTrial
      ? [
          "7 days of full premium pattern access",
          "Unlock Bangla notes & all example sentences",
          "Premium reading & structured course previews",
          "One-time paid trial per student account",
        ]
      : [
          "All premium spoken sentence patterns unlocked",
          "Full A1–C2 Bangla explanations & audio examples",
          "All premium courses, lessons & PDF notes",
          "Synced across Web & Android with SSLCOMMERZ receipt",
        ];

    return {
      id,
      label: live.label || meta.label,
      shortLabel: meta.shortLabel,
      badge: isTrial && trialUsed ? "Used" : meta.badge,
      description: meta.description,
      priceBdt: live.priceBdt,
      currency: normalized.currency || "BDT",
      durationDays: meta.durationDays,
      enabled,
      isTrial,
      highlighted: Boolean(meta.highlighted),
      canBuy: enabled && trialEligible,
      unavailableReason: !enabled
        ? "Temporarily unavailable"
        : isTrial && trialUsed
          ? "Paid trial already used on this account"
          : "",
      features,
    };
  });
}

export function buildUserSubscriptionSummary(userDoc, now = new Date()) {
  const status = String(userDoc?.subscriptionStatus || "free").toLowerCase();
  const plan = String(userDoc?.subscriptionPlan || "free").toLowerCase();
  const expiresAt = userDoc?.subscriptionExpiresAt
    ? new Date(userDoc.subscriptionExpiresAt).toISOString()
    : null;
  const active = hasActivePremiumSubscription(userDoc, now);
  return {
    status: active ? status : status === "active" || status === "trial" ? "expired" : status,
    plan,
    planLabel: formatSubscriptionPlanLabel(plan),
    expiresAt,
    hasActiveSubscription: active,
    hasUsedPaidTrial: Boolean(userDoc?.hasUsedPaidTrial),
  };
}
