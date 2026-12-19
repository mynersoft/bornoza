"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Crown,
  Loader2,
  Lock,
  RefreshCw,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import { AdBanner } from "@/components/ads/AdBanner";
import { ErrorCard, LoadingSkeleton, StatusBanner } from "@/components/common/UiPrimitives";
import { useAuth } from "@/components/providers/AuthContext";
import { apiRequest } from "@/lib/apiClient";
import { sanitizeSafeNextPath } from "@/lib/safeNav";
import { PublicFooter, PublicHeader } from "./PublicSeoPages";

function formatExpiryDate(iso) {
  if (!iso) return "Lifetime access";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "Active";
  return d.toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function isSafeGatewayUrl(url) {
  try {
    const parsed = new URL(String(url || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:";
  } catch {
    return false;
  }
}

function SubscriptionContent() {
  const router = useRouter();
  const { firebaseUser, backendUser, loading: authLoading, refreshProfile } = useAuth();

  const [reason, setReason] = useState("");
  const [fromPath, setFromPath] = useState("");
  const [tranId, setTranId] = useState("");

  useEffect(() => {
    if (typeof window === "undefined") return;
    const sp = new URLSearchParams(window.location.search);
    setReason(sp.get("reason") || "");
    setFromPath(sanitizeSafeNextPath(sp.get("from"), ""));
    setTranId((sp.get("tranId") || sp.get("tran_id") || "").trim());
  }, []);

  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [buyingPlanId, setBuyingPlanId] = useState(null);
  const [banner, setBanner] = useState(null);
  const [verifyingTran, setVerifyingTran] = useState(false);

  const loadPlans = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await apiRequest("/api/v1/subscriptions/plans", {
        skipAuth: !firebaseUser?.uid,
      });
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to load subscription plans.");
    } finally {
      setLoading(false);
    }
  }, [firebaseUser?.uid]);

  useEffect(() => {
    if (authLoading) return;
    void loadPlans();
  }, [authLoading, loadPlans]);

  // Verify SSLCOMMERZ callback transaction if ?tranId= is present.
  useEffect(() => {
    if (!tranId || authLoading || !firebaseUser?.uid) return;
    let cancelled = false;
    let attempts = 0;

    async function checkStatus() {
      setVerifyingTran(true);
      try {
        while (!cancelled && attempts < 3) {
          attempts += 1;
          const res = await apiRequest(
            `/api/payments/sslcommerz/subscription/status?tranId=${encodeURIComponent(tranId)}`
          );
          if (cancelled) return;
          if (res.status === "paid") {
            setBanner({
              tone: "success",
              message:
                res.message || "Payment verified! Your Bornoza premium subscription is now active.",
            });
            await Promise.all([refreshProfile?.(), loadPlans()]);
            return;
          }
          if (res.status !== "pending") {
            setBanner({
              tone: "error",
              message: res.message || "Payment was not completed. Please try again.",
            });
            return;
          }
          if (attempts < 3) {
            await new Promise((resolve) => setTimeout(resolve, 1800));
          } else {
            setBanner({
              tone: "info",
              message:
                "Your payment is still verifying with SSLCOMMERZ. Refresh in a moment to confirm activation.",
            });
          }
        }
      } catch (err) {
        if (!cancelled) {
          setBanner({
            tone: "error",
            message: err instanceof Error ? err.message : "Could not verify payment status.",
          });
        }
      } finally {
        if (!cancelled) setVerifyingTran(false);
      }
    }

    void checkStatus();
    return () => {
      cancelled = true;
    };
  }, [tranId, authLoading, firebaseUser?.uid, refreshProfile, loadPlans]);

  const handleCheckout = async (plan) => {
    if (!plan?.canBuy) return;
    if (!firebaseUser?.uid) {
      const nextUrl = fromPath
        ? `/subscription?reason=premium&from=${encodeURIComponent(fromPath)}`
        : "/subscription";
      router.push(`/login?next=${encodeURIComponent(nextUrl)}`);
      return;
    }

    setBuyingPlanId(plan.id);
    setBanner(null);
    try {
      const res = await apiRequest("/api/payments/sslcommerz/subscription/init", {
        method: "POST",
        body: { planId: plan.id },
      });
      if (!isSafeGatewayUrl(res?.gatewayUrl)) {
        throw new Error("Invalid payment gateway URL received from server.");
      }
      window.location.assign(res.gatewayUrl);
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Could not start subscription checkout.",
      });
      setBuyingPlanId(null);
    }
  };

  const plans = data?.plans || [];
  const subSummary = data?.subscription || {
    hasActiveSubscription: Boolean(backendUser?.hasActiveSubscription),
    planLabel: backendUser?.subscriptionPlanLabel || "Free",
    expiresAt: backendUser?.subscriptionExpiresAt || null,
    status: backendUser?.subscriptionStatus || "free",
  };
  const isAdmin = String(backendUser?.role || "").toLowerCase() === "admin";
  const hasPremium = isAdmin || Boolean(subSummary?.hasActiveSubscription);

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
      <div className="mx-auto max-w-2xl text-center">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EC] px-3.5 py-1 text-xs font-extrabold text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300">
          <Crown className="h-3.5 w-3.5" /> BORNOZA PREMIUM SUBSCRIPTION
        </span>
        <h1 className="mt-3 font-display text-3xl font-extrabold sm:text-4xl">
          Unlock Every Pattern, Lesson &amp; Bangla Explanation
        </h1>
        <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
          Start with a 1-week paid trial or choose a 1 month, 6 month, or 1 year plan. Pay securely via SSLCOMMERZ (bKash, Nagad, Rocket &amp; Cards).
        </p>
      </div>

      {reason === "premium" && !hasPremium && (
        <div className="mx-auto mt-6 flex max-w-3xl items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-100">
          <Lock className="mt-0.5 h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
          <div>
            <p className="font-bold">This lesson is part of Bornoza Premium.</p>
            <p className="mt-0.5 text-xs text-amber-800 dark:text-amber-200">
              Choose any plan below—including the 1-week paid trial—to unlock full Bangla explanations, examples, and premium learning modules immediately.
            </p>
          </div>
        </div>
      )}

      {banner && (
        <div className="mx-auto mt-5 max-w-3xl">
          <StatusBanner
            tone={banner.tone}
            message={banner.message}
            onDismiss={() => setBanner(null)}
          />
        </div>
      )}

      {verifyingTran && (
        <div className="mx-auto mt-4 flex max-w-3xl items-center justify-center gap-2 rounded-2xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-bold text-[#0E6B3B] dark:border-emerald-900/50 dark:bg-emerald-950/30 dark:text-emerald-300">
          <Loader2 className="h-4 w-4 animate-spin" />
          Confirming your payment with SSLCOMMERZ...
        </div>
      )}

      {firebaseUser && (
        <div className="mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-between gap-3 rounded-3xl border border-slate-200 bg-white px-5 py-4 shadow-2xs dark:border-slate-800 dark:bg-[#131C31]">
          <div className="flex items-center gap-3">
            <div
              className={`flex h-10 w-10 items-center justify-center rounded-2xl ${
                hasPremium
                  ? "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                  : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
              }`}
            >
              <Crown className="h-5 w-5" />
            </div>
            <div>
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Current Status
              </p>
              <p className="text-sm font-extrabold text-slate-900 dark:text-white">
                {isAdmin
                  ? "Admin · Full Access"
                  : hasPremium
                    ? `${subSummary.planLabel} · Active until ${formatExpiryDate(subSummary.expiresAt)}`
                    : "Free Plan · Upgrade anytime"}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {fromPath && hasPremium && (
              <Link
                href={fromPath}
                prefetch={false}
                className="inline-flex min-h-[44px] items-center gap-1.5 rounded-2xl bg-[#0E6B3B] px-4 py-2 text-xs font-bold text-white hover:bg-[#0B552F]"
              >
                Continue Learning <ArrowRight className="h-3.5 w-3.5" />
              </Link>
            )}
            <Link
              href="/profile"
              prefetch={false}
              className="inline-flex min-h-[44px] items-center rounded-2xl border border-slate-200 px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
            >
              Open Profile &amp; Progress
            </Link>
          </div>
        </div>
      )}

      {data && !data.paymentsEnabled && (
        <div className="mx-auto mt-5 flex max-w-3xl items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-semibold text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/30 dark:text-rose-200">
          <AlertCircle className="h-4 w-4 shrink-0" />
          Subscriptions are temporarily paused by the administrator. Please check back soon.
        </div>
      )}

      {loading && !data ? (
        <div className="mt-10">
          <LoadingSkeleton rows={4} />
        </div>
      ) : error && !data ? (
        <div className="mx-auto mt-10 max-w-xl">
          <ErrorCard message={error} onRetry={loadPlans} />
        </div>
      ) : (
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {plans.map((plan) => {
            const isBuying = buyingPlanId === plan.id;
            const disabled =
              !plan.canBuy ||
              !data?.paymentsEnabled ||
              Boolean(buyingPlanId);

            return (
              <article
                key={plan.id}
                className={`flex flex-col justify-between rounded-3xl border p-6 transition ${
                  plan.highlighted
                    ? "border-[#0E6B3B] bg-white shadow-xl shadow-emerald-950/10 ring-1 ring-[#0E6B3B]/20 dark:border-emerald-500 dark:bg-[#131C31]"
                    : "border-slate-200 bg-white dark:border-slate-800 dark:bg-[#131C31]"
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                        {plan.label}
                      </h2>
                      <p className="text-[11px] font-semibold text-slate-500">
                        {plan.durationDays} days access
                      </p>
                    </div>
                    <span
                      className={`shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wide ${
                        plan.highlighted
                          ? "bg-[#0E6B3B] text-white"
                          : plan.isTrial && !plan.canBuy
                            ? "bg-slate-200 text-slate-600 dark:bg-slate-800 dark:text-slate-400"
                            : "bg-[#E6F4EC] text-[#0E6B3B] dark:bg-emerald-950/60 dark:text-emerald-300"
                      }`}
                    >
                      {plan.badge}
                    </span>
                  </div>

                  <div className="mt-4 flex items-baseline gap-1.5 tabular-nums">
                    <span className="font-display text-3xl font-extrabold text-[#0E6B3B] dark:text-emerald-400">
                      ৳{Number(plan.priceBdt || 0).toLocaleString()}
                    </span>
                    <span className="text-xs font-semibold text-slate-500">
                      / {plan.shortLabel}
                    </span>
                  </div>

                  <p className="mt-2.5 text-xs leading-relaxed text-slate-600 dark:text-slate-400">
                    {plan.description}
                  </p>

                  <ul className="mt-4 space-y-2 text-xs text-slate-700 dark:text-slate-200">
                    {(plan.features || []).map((feat) => (
                      <li key={feat} className="flex items-start gap-2">
                        <CheckCircle2 className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
                        <span>{feat}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6">
                  {plan.unavailableReason && (
                    <p className="mb-2 text-center text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                      {plan.unavailableReason}
                    </p>
                  )}
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void handleCheckout(plan)}
                    className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-2xl px-4 text-xs font-extrabold transition disabled:cursor-not-allowed disabled:opacity-55 ${
                      plan.highlighted
                        ? "bg-[#0E6B3B] text-white hover:bg-[#0B552F]"
                        : "border border-[#0E6B3B]/30 bg-[#E6F4EC] text-[#0E6B3B] hover:bg-emerald-100 dark:border-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-300 dark:hover:bg-emerald-950/80"
                    }`}
                  >
                    {isBuying ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" /> Redirecting...
                      </>
                    ) : !firebaseUser ? (
                      <>
                        Sign In to Buy <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    ) : !plan.canBuy ? (
                      plan.isTrial ? "Trial Already Used" : "Unavailable"
                    ) : (
                      <>
                        {plan.isTrial ? "Start Paid Trial" : "Buy Now"}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      <div className="mx-auto mt-8 flex max-w-4xl flex-wrap items-center justify-between gap-4 rounded-3xl border border-slate-200 bg-white px-6 py-4 text-xs dark:border-slate-800 dark:bg-[#131C31]">
        <div className="flex items-center gap-2.5 text-slate-600 dark:text-slate-300">
          <ShieldCheck className="h-5 w-5 shrink-0 text-[#0E6B3B] dark:text-emerald-400" />
          <span>
            Verified server-side checkout powered by <strong>SSLCOMMERZ</strong>. Renewing stacks extra days onto your active plan.
          </span>
        </div>
        <button
          type="button"
          onClick={() => void loadPlans()}
          className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl border border-slate-200 px-3 py-1.5 font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh Prices
        </button>
      </div>

      {data && !data.gatewayConfigured && (
        <p className="mt-3 text-center text-[11px] font-semibold text-amber-700 dark:text-amber-300">
          Online gateway credentials are not configured yet on this server environment.
        </p>
      )}

      <div className="mx-auto mt-6 flex max-w-4xl flex-wrap items-center justify-center gap-3 text-xs font-semibold text-slate-500">
        <span className="inline-flex items-center gap-1">
          <Sparkles className="h-3.5 w-3.5 text-[#0E6B3B]" /> Free starter lessons stay open without a subscription
        </span>
        <Link
          href="/patterns"
          prefetch={false}
          className="font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
        >
          Browse Patterns →
        </Link>
      </div>

      <div className="mt-8">
        <AdBanner />
      </div>
    </main>
  );
}

export function SubscriptionPage() {
  return (
    <div className="min-h-screen bg-[#F8FAF9] text-slate-900 dark:bg-[#0B1120] dark:text-slate-100">
      <PublicHeader />
      <SubscriptionContent />
      <PublicFooter />
    </div>
  );
}
