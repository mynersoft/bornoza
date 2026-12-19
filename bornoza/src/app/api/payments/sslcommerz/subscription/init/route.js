import { loadOrCreateSettingsDoc } from "@/lib/adminSettings";
import { AppError } from "@/lib/errors";
import { handleRouteError, ok, readJson, requireStudent } from "@/lib/routeAuth";
import {
  buildPublicOrigin,
  getSslCommerzConfig,
  initiateSslCommerzSession,
} from "@/lib/sslcommerz";
import {
  DEFAULT_SUBSCRIPTION_PLANS,
  PAID_SUBSCRIPTION_PLAN_IDS,
  generateSubscriptionTranId,
  mapSubscriptionConfigFromDoc,
} from "@/lib/subscriptionUtils";
import SubscriptionPurchase from "@/models/SubscriptionPurchase";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

export async function POST(req) {
  try {
    const auth = await requireStudent(req, { limit: 20 });
    if (auth.error) return auth.error;
    const userDoc = auth.user;

    const body = await readJson(req);
    const planId = String(body?.planId || "").trim().toLowerCase();
    if (!PAID_SUBSCRIPTION_PLAN_IDS.includes(planId)) {
      throw new AppError(
        400,
        "INVALID_PLAN",
        `Choose a valid subscription plan: ${PAID_SUBSCRIPTION_PLAN_IDS.join(", ")}.`
      );
    }

    const settings = await loadOrCreateSettingsDoc();
    if (settings.features?.paymentsEnabled === false) {
      throw new AppError(503, "PAYMENTS_DISABLED", "Payments are temporarily disabled by admin.");
    }

    const subConfig = mapSubscriptionConfigFromDoc(settings.subscriptionConfig);
    const planMeta = DEFAULT_SUBSCRIPTION_PLANS[planId];
    const livePlan = subConfig.plans[planId];
    const isTrial = Boolean(planMeta.isTrial);

    if (isTrial && !subConfig.trialEnabled) {
      throw new AppError(400, "TRIAL_DISABLED", "The 1-week paid trial is currently unavailable.");
    }
    if (!livePlan || livePlan.enabled === false) {
      throw new AppError(400, "PLAN_DISABLED", "This subscription plan is currently unavailable.");
    }
    if (isTrial && userDoc.hasUsedPaidTrial) {
      throw new AppError(
        409,
        "TRIAL_ALREADY_USED",
        "You have already used the 1-week paid trial on this account. Please choose a 1 month, 6 month, or 1 year plan."
      );
    }

    const existingPaidTrial = isTrial
      ? await SubscriptionPurchase.exists({
          userId: userDoc.firebaseUid,
          planId: "trial_weekly",
          status: "paid",
        })
      : null;
    if (existingPaidTrial) {
      throw new AppError(
        409,
        "TRIAL_ALREADY_USED",
        "You have already used the 1-week paid trial on this account."
      );
    }

    const config = getSslCommerzConfig();
    if (!config.configured) {
      throw new AppError(
        503,
        "PAYMENT_GATEWAY_NOT_CONFIGURED",
        "SSLCOMMERZ payment gateway is not configured on the server. Set SSLCOMMERZ_STORE_ID and SSLCOMMERZ_STORE_PASSWORD."
      );
    }

    const origin = buildPublicOrigin(req);
    if (!origin) {
      throw new AppError(500, "ORIGIN_UNAVAILABLE", "Server callback URL could not be resolved.");
    }

    // Server-side authoritative pricing & duration — never trust client amount or days.
    const amount = Number(Number(livePlan.priceBdt || planMeta.priceBdt).toFixed(2));
    if (!Number.isFinite(amount) || amount < 10) {
      throw new AppError(400, "INVALID_PLAN_PRICE", "Configured plan fee must be at least ৳10.");
    }
    const durationDays = planMeta.durationDays;
    const planLabel = String(livePlan.label || planMeta.label).slice(0, 80);
    const currency = config.currency || "BDT";
    const tranId = generateSubscriptionTranId(planId);
    const cleanPhone = String(body?.cusPhone || "").replace(/[^0-9+]/g, "").slice(0, 20) || "01700000000";

    const purchase = await SubscriptionPurchase.create({
      userId: userDoc.firebaseUid,
      userObjectId: userDoc._id,
      planId,
      planLabel,
      durationDays,
      tranId,
      gateway: "sslcommerz",
      status: "pending",
      amount,
      currency,
    });

    const callbackBase = `${origin}/api/payments/sslcommerz/callback`;
    const successUrl = `${callbackBase}?outcome=success&tran_id=${encodeURIComponent(tranId)}`;
    const failUrl = `${callbackBase}?outcome=fail&tran_id=${encodeURIComponent(tranId)}`;
    const cancelUrl = `${callbackBase}?outcome=cancel&tran_id=${encodeURIComponent(tranId)}`;
    const ipnUrl = `${origin}/api/payments/sslcommerz/ipn`;

    try {
      const session = await initiateSslCommerzSession({
        config,
        payload: {
          store_id: config.storeId,
          store_passwd: config.storePassword,
          total_amount: amount.toFixed(2),
          currency,
          tran_id: tranId,
          success_url: successUrl,
          fail_url: failUrl,
          cancel_url: cancelUrl,
          ipn_url: ipnUrl,
          shipping_method: "NO",
          num_of_item: "1",
          product_name: `Bornoza ${planLabel}`.slice(0, 100),
          product_category: "Subscription",
          product_profile: "non-physical-goods",
          cus_name: String(userDoc.name || "Student").slice(0, 50),
          cus_email: String(userDoc.email || "student@bornoza.com").slice(0, 50),
          cus_add1: "Dhaka",
          cus_city: "Dhaka",
          cus_postcode: "1200",
          cus_country: "Bangladesh",
          cus_phone: cleanPhone,
          value_a: `sub:${planId}`,
          value_b: userDoc.firebaseUid,
        },
      });

      await SubscriptionPurchase.updateOne(
        { _id: purchase._id },
        { $set: { sessionKey: session.sessionKey, gatewayUrl: session.gatewayUrl } }
      );

      return ok(
        {
          purchaseId: String(purchase._id),
          tranId,
          planId,
          planLabel,
          durationDays,
          amount,
          currency,
          gatewayUrl: session.gatewayUrl,
          isSandbox: config.isSandbox,
        },
        201
      );
    } catch (err) {
      await SubscriptionPurchase.updateOne(
        { _id: purchase._id },
        {
          $set: {
            status: "failed",
            failureReason: String(err?.message || "Gateway init failed").slice(0, 350),
          },
        }
      );
      throw new AppError(
        502,
        "PAYMENT_INIT_FAILED",
        err?.message || "Unable to initiate SSLCOMMERZ subscription checkout."
      );
    }
  } catch (error) {
    return handleRouteError(
      "POST /api/payments/sslcommerz/subscription/init ERROR:",
      error,
      "Failed to start subscription checkout."
    );
  }
}
