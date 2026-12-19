"use client";

import React, { useState } from "react";
import Link from "next/link";
import {
  Activity,
  Crown,
  Laptop,
  ShieldCheck,
  UserCircle2,
} from "lucide-react";
import { useAuth } from "@/components/providers/AuthContext";
import { ProfilePage } from "@/features/dashboard/AccountPages";
import { ProgressPage } from "@/features/dashboard/ProgressPage";

const TABS = [
  { id: "progress", label: "Progress", icon: Activity },
  { id: "profile", label: "Profile & Goal", icon: UserCircle2 },
  { id: "account", label: "Account", icon: ShieldCheck },
];

export function ProfileDashboardHub() {
  const { backendUser, isAdmin } = useAuth();
  const [activeTab, setActiveTab] = useState("progress");

  const hasSub = Boolean(backendUser?.hasActiveSubscription || isAdmin);
  const planLabel = isAdmin
    ? "Admin Access"
    : backendUser?.subscriptionPlanLabel || "Free Plan";
  const expiresLabel =
    !isAdmin && backendUser?.subscriptionExpiresAt
      ? new Date(backendUser.subscriptionExpiresAt).toLocaleDateString("en-GB", {
          day: "numeric",
          month: "short",
          year: "numeric",
        })
      : null;

  return (
    <div className="space-y-4">
      {/* Compact Subscription Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-4 py-3 dark:border-[#23304A] dark:bg-[#131C31]">
        <div className="flex items-center gap-2.5">
          <div
            className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-xl ${
              hasSub
                ? "bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300"
                : "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300"
            }`}
          >
            <Crown className="h-4 w-4" aria-hidden="true" />
          </div>
          <div>
            <p className="text-xs font-extrabold text-slate-900 dark:text-white">
              {hasSub ? `Active · ${planLabel}` : "Free Account"}
            </p>
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              {expiresLabel
                ? `Valid until ${expiresLabel}`
                : hasSub
                  ? "All premium patterns & lessons unlocked"
                  : "Upgrade to unlock premium patterns & courses"}
            </p>
          </div>
        </div>
        <Link
          href="/subscription"
          prefetch={false}
          className={`inline-flex min-h-[40px] items-center justify-center rounded-xl px-4 py-2 text-xs font-bold transition ${
            hasSub
              ? "border border-slate-200 bg-slate-50 text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              : "bg-[#0E6B3B] text-white hover:bg-[#0B552F]"
          }`}
        >
          {hasSub ? "Manage Plan" : "Upgrade Now"}
        </Link>
      </div>

      {/* Unified Dashboard Tabs */}
      <div
        role="tablist"
        aria-label="Student dashboard sections"
        className="flex gap-1.5 overflow-x-auto rounded-2xl border border-slate-200 bg-white p-1.5 dark:border-[#23304A] dark:bg-[#131C31]"
      >
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setActiveTab(tab.id)}
              className={`inline-flex min-h-[44px] flex-1 shrink-0 items-center justify-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition ${
                active
                  ? "bg-[#0E6B3B] text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950"
                  : "text-slate-600 hover:bg-slate-50 hover:text-slate-900 dark:text-slate-300 dark:hover:bg-slate-800/70 dark:hover:text-white"
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {activeTab === "progress" && <ProgressPage />}
      {activeTab === "profile" && <ProfilePage />}
      {activeTab === "account" && (
        <div className="grid gap-3 sm:grid-cols-2">
          <Link
            href="/subscription"
            prefetch={false}
            className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-amber-300 dark:border-[#23304A] dark:bg-[#131C31]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600 dark:bg-amber-950/50 dark:text-amber-300">
              <Crown className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Subscription &amp; Billing
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                1-Week Paid Trial, 1 Month, 6 Months, or 1 Year plans via SSLCOMMERZ.
              </p>
            </div>
          </Link>

          <Link
            href="/sessions"
            prefetch={false}
            className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-[#0E6B3B]/40 dark:border-[#23304A] dark:bg-[#131C31]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-emerald-50 text-[#0E6B3B] dark:bg-emerald-950/50 dark:text-emerald-300">
              <Laptop className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Devices &amp; Sessions
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Review active sign-ins across your web and Android devices.
              </p>
            </div>
          </Link>

          <Link
            href="/security"
            prefetch={false}
            className="flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-5 transition hover:border-[#0E6B3B]/40 dark:border-[#23304A] dark:bg-[#131C31]"
          >
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-indigo-50 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-300">
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <p className="font-display text-sm font-extrabold text-slate-900 dark:text-white">
                Security &amp; Password
              </p>
              <p className="mt-0.5 text-xs text-slate-500 dark:text-slate-400">
                Update password or manage account security settings.
              </p>
            </div>
          </Link>
        </div>
      )}
    </div>
  );
}
