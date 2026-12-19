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

export const SUBSCRIPTION_PLAN_ORDER = [
  "trial_weekly",
  "monthly",
  "half_yearly",
  "yearly",
];

export const CLIENT_DEFAULT_SUBSCRIPTION_CONFIG = {
  currency: "BDT",
  trialEnabled: true,
  plans: {
    trial_weekly: {
      enabled: true,
      priceBdt: 49,
      durationDays: 7,
      label: "1-Week Paid Trial",
    },
    monthly: {
      enabled: true,
      priceBdt: 199,
      durationDays: 30,
      label: "1 Month Plan",
    },
    half_yearly: {
      enabled: true,
      priceBdt: 899,
      durationDays: 180,
      label: "6 Months Plan",
    },
    yearly: {
      enabled: true,
      priceBdt: 1499,
      durationDays: 365,
      label: "1 Year Plan",
    },
  },
};

export function normalizeClientSubscriptionConfig(raw) {
  const src = raw && typeof raw === "object" ? raw : {};
  const rawPlans = src.plans && typeof src.plans === "object" ? src.plans : {};
  const plans = {};
  for (const id of SUBSCRIPTION_PLAN_ORDER) {
    const def = CLIENT_DEFAULT_SUBSCRIPTION_CONFIG.plans[id];
    const incoming = rawPlans[id] && typeof rawPlans[id] === "object" ? rawPlans[id] : {};
    const parsedPrice = Number(incoming.priceBdt);
    plans[id] = {
      enabled: incoming.enabled !== undefined ? Boolean(incoming.enabled) : def.enabled,
      priceBdt:
        Number.isFinite(parsedPrice) && parsedPrice >= 10 ? Math.round(parsedPrice) : def.priceBdt,
      durationDays: def.durationDays,
      label: String(incoming.label || def.label).trim() || def.label,
    };
  }
  return {
    currency: "BDT",
    trialEnabled: src.trialEnabled !== undefined ? Boolean(src.trialEnabled) : true,
    plans,
  };
}
