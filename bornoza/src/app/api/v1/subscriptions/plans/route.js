import { loadOrCreateSettingsDoc } from "@/lib/adminSettings";
import { handleRouteError, ok, requireRateLimit, resolveOptionalStudent } from "@/lib/routeAuth";
import { getSslCommerzConfig } from "@/lib/sslcommerz";
import {
  buildPublicSubscriptionPlans,
  buildUserSubscriptionSummary,
} from "@/lib/subscriptionUtils";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function GET(req) {
  try {
    const limited = requireRateLimit(req, 80);
    if (limited) return limited;

    const [settings, optionalAuth] = await Promise.all([
      loadOrCreateSettingsDoc(),
      resolveOptionalStudent(req),
    ]);
    const sslConfig = getSslCommerzConfig();
    const userDoc = optionalAuth.user || null;

    const plans = buildPublicSubscriptionPlans(settings.subscriptionConfig, userDoc);
    const paymentsEnabled = settings.features?.paymentsEnabled !== false;
    const subscription = userDoc ? buildUserSubscriptionSummary(userDoc) : null;

    return ok(
      {
        currency: settings.subscriptionConfig?.currency || "BDT",
        trialEnabled: settings.subscriptionConfig?.trialEnabled !== false,
        paymentsEnabled,
        gatewayConfigured: sslConfig.configured,
        isSandbox: sslConfig.isSandbox,
        plans,
        subscription,
      },
      200
    );
  } catch (error) {
    return handleRouteError("GET /api/v1/subscriptions/plans ERROR:", error, "Failed to load subscription plans.");
  }
}
