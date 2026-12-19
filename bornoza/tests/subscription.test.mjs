import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_SUBSCRIPTION_CONFIG,
  PAID_SUBSCRIPTION_PLAN_IDS,
  buildPublicSubscriptionPlans,
  computeNextSubscriptionExpiry,
  formatSubscriptionPlanLabel,
  generateSubscriptionTranId,
  hasActivePremiumSubscription,
  isSubscriptionTranId,
  normalizeSubscriptionConfig,
  sanitizeSafeNextPath,
} from "../src/lib/subscriptionUtils.js";
import {
  normalizeClientSubscriptionConfig,
  sanitizeSafeNextPath as clientSanitizeSafeNextPath,
} from "../src/lib/safeNav.js";

test("DEFAULT_SUBSCRIPTION_CONFIG defines paid weekly trial, 1 month, 6 months, and 1 year", () => {
  assert.deepEqual(PAID_SUBSCRIPTION_PLAN_IDS, [
    "trial_weekly",
    "monthly",
    "half_yearly",
    "yearly",
  ]);
  assert.equal(DEFAULT_SUBSCRIPTION_CONFIG.plans.trial_weekly.durationDays, 7);
  assert.equal(DEFAULT_SUBSCRIPTION_CONFIG.plans.monthly.durationDays, 30);
  assert.equal(DEFAULT_SUBSCRIPTION_CONFIG.plans.half_yearly.durationDays, 180);
  assert.equal(DEFAULT_SUBSCRIPTION_CONFIG.plans.yearly.durationDays, 365);
  assert.ok(DEFAULT_SUBSCRIPTION_CONFIG.plans.trial_weekly.priceBdt >= 10);
});

test("normalizeSubscriptionConfig enforces minimum ৳10 fee and keeps fixed durations", () => {
  const updated = normalizeSubscriptionConfig({
    trialEnabled: false,
    plans: {
      trial_weekly: { priceBdt: 79, durationDays: 999, label: "Weekly Trial" },
      monthly: { priceBdt: 249, enabled: true },
    },
  });
  assert.equal(updated.trialEnabled, false);
  assert.equal(updated.plans.trial_weekly.priceBdt, 79);
  assert.equal(updated.plans.trial_weekly.durationDays, 7);
  assert.equal(updated.plans.trial_weekly.label, "Weekly Trial");
  assert.equal(updated.plans.monthly.priceBdt, 249);

  assert.throws(() =>
    normalizeSubscriptionConfig({
      plans: { trial_weekly: { priceBdt: 5 } },
    })
  );
  assert.throws(() =>
    normalizeSubscriptionConfig({
      plans: { yearly: { priceBdt: "not-a-number" } },
    })
  );
});

test("normalizeClientSubscriptionConfig safely falls back on invalid fee", () => {
  const cfg = normalizeClientSubscriptionConfig({
    plans: { monthly: { priceBdt: 3 }, yearly: { priceBdt: 1599 } },
  });
  assert.equal(cfg.plans.monthly.priceBdt, 199);
  assert.equal(cfg.plans.yearly.priceBdt, 1599);
});

test("hasActivePremiumSubscription checks admin, lifetime, active, trial, expiry, and free", () => {
  const now = new Date("2026-06-15T00:00:00.000Z");
  assert.equal(hasActivePremiumSubscription(null, now), false);
  assert.equal(hasActivePremiumSubscription({ role: "admin" }, now), true);
  assert.equal(
    hasActivePremiumSubscription({ subscriptionStatus: "free", subscriptionPlan: "free" }, now),
    false
  );
  assert.equal(
    hasActivePremiumSubscription({ subscriptionStatus: "active", subscriptionPlan: "lifetime" }, now),
    true
  );
  assert.equal(
    hasActivePremiumSubscription(
      {
        subscriptionStatus: "trial",
        subscriptionPlan: "trial_weekly",
        subscriptionExpiresAt: "2026-06-20T00:00:00.000Z",
      },
      now
    ),
    true
  );
  assert.equal(
    hasActivePremiumSubscription(
      {
        subscriptionStatus: "active",
        subscriptionPlan: "monthly",
        subscriptionExpiresAt: "2026-06-01T00:00:00.000Z",
      },
      now
    ),
    false
  );
});

test("computeNextSubscriptionExpiry stacks future expiry and starts from now when expired", () => {
  const now = new Date("2026-06-15T00:00:00.000Z");
  const fromNow = computeNextSubscriptionExpiry("2026-06-01T00:00:00.000Z", 30, now);
  assert.equal(fromNow.toISOString(), "2026-07-15T00:00:00.000Z");

  const stacked = computeNextSubscriptionExpiry("2026-06-25T00:00:00.000Z", 180, now);
  assert.equal(stacked.toISOString(), "2026-12-22T00:00:00.000Z");
});

test("subscription transaction IDs use SUB_ prefix and formatSubscriptionPlanLabel handles all plans", () => {
  const tranId = generateSubscriptionTranId("half_yearly");
  assert.equal(isSubscriptionTranId(tranId), true);
  assert.equal(isSubscriptionTranId("COURSE_1234"), false);
  assert.ok(tranId.length <= 30);

  assert.equal(formatSubscriptionPlanLabel("trial_weekly"), "1-Week Trial");
  assert.equal(formatSubscriptionPlanLabel("monthly"), "1 Month");
  assert.equal(formatSubscriptionPlanLabel("half_yearly"), "6 Months");
  assert.equal(formatSubscriptionPlanLabel("yearly"), "1 Year");
  assert.equal(formatSubscriptionPlanLabel("lifetime"), "Lifetime");
  assert.equal(formatSubscriptionPlanLabel("free"), "Free");
});

test("sanitizeSafeNextPath blocks open redirects on both server and client helpers", () => {
  for (const fn of [sanitizeSafeNextPath, clientSanitizeSafeNextPath]) {
    assert.equal(fn("/patterns", "/"), "/patterns");
    assert.equal(fn("/subscription?reason=premium&from=/patterns", "/"), "/subscription?reason=premium&from=/patterns");
    assert.equal(fn("https://evil.com/steal", "/"), "/");
    assert.equal(fn("//evil.com/steal", "/"), "/");
    assert.equal(fn("/\\evil.com", "/"), "/");
    assert.equal(fn("", "/profile"), "/profile");
  }
});

test("buildPublicSubscriptionPlans disables repeat paid trial after use", () => {
  const freshPlans = buildPublicSubscriptionPlans(DEFAULT_SUBSCRIPTION_CONFIG, {
    hasUsedPaidTrial: false,
  });
  const usedPlans = buildPublicSubscriptionPlans(DEFAULT_SUBSCRIPTION_CONFIG, {
    hasUsedPaidTrial: true,
  });

  const freshTrial = freshPlans.find((p) => p.id === "trial_weekly");
  const usedTrial = usedPlans.find((p) => p.id === "trial_weekly");
  const usedMonthly = usedPlans.find((p) => p.id === "monthly");

  assert.equal(freshTrial.canBuy, true);
  assert.equal(usedTrial.canBuy, false);
  assert.equal(usedTrial.badge, "Used");
  assert.equal(usedMonthly.canBuy, true);
});
