import React, { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  Bot,
  CreditCard,
  RefreshCw,
  Server,
  ShieldCheck,
  TrendingUp,
  Users,
} from "lucide-react";
import { ErrorCard, LoadingSkeleton } from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type { AdminDashboardOverview, AdminSectionId } from "../../types/admin";

export function AdminOverviewSection({
  onNavigateSection,
}: {
  onNavigateSection: (section: AdminSectionId) => void;
}) {
  const [data, setData] = useState<AdminDashboardOverview | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getDashboardOverview();
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load admin overview.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorCard message={error} onRetry={load} />;
  if (!data) return null;

  const maxDau = Math.max(1, ...data.students.dailyActiveTrend.map((d) => d.activeUsers));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Platform Overview
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Live student activity, SSLCOMMERZ revenue, curriculum engagement, and backend health.
          </p>
        </div>
        <button
          type="button"
          onClick={load}
          disabled={loading}
          className="inline-flex items-center gap-2 rounded-2xl border border-slate-200 bg-white px-4 py-2 text-xs font-bold text-slate-700 transition hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
          Refresh
        </button>
      </div>

      {/* Top KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <button
          type="button"
          onClick={() => onNavigateSection("users")}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left transition hover:border-emerald-300 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Students
            </span>
            <Users className="h-4 w-4 text-[#0E6B3B] dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {data.students.totalRegistered.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.students.dailyActiveUsers} active today ({data.students.dauPercentOfActive}% DAU) · +{data.students.newLast7Days} this week
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("payments")}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left transition hover:border-emerald-300 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Revenue (BDT)
            </span>
            <CreditCard className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            ৳{data.purchases.totalRevenue.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            ৳{data.purchases.monthRevenue.toLocaleString()} this month · {data.purchases.paidCount} paid orders
          </p>
        </button>

        <button
          type="button"
          onClick={() => onNavigateSection("ai")}
          className="rounded-3xl border border-slate-200 bg-white p-5 text-left transition hover:border-emerald-300 dark:border-slate-800 dark:bg-[#111827]"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              AI Interactions
            </span>
            <Bot className="h-4 w-4 text-indigo-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {data.aiUsage.totalInteractions.toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.aiUsage.todayInteractions} today · {data.aiUsage.provider}/{data.aiUsage.model}
          </p>
        </button>

        <div className="rounded-3xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold uppercase tracking-wider text-slate-400">
              Subscriptions
            </span>
            <ShieldCheck className="h-4 w-4 text-amber-500" />
          </div>
          <p className="mt-2 font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {data.subscriptions.activeCount + data.subscriptions.trialCount}
          </p>
          <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
            {data.subscriptions.paidRatioPercent}% paid ratio · {data.subscriptions.expiringSoonCount} expiring in 7d
          </p>
        </div>
      </div>

      {/* 7-Day Activity Trend & Module Engagement */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                7-Day Active Learners
              </h3>
              <p className="text-xs text-slate-500">
                {data.students.activeLast7Days} weekly active students
              </p>
            </div>
            <TrendingUp className="h-5 w-5 text-[#0E6B3B] dark:text-emerald-400" />
          </div>

          <div className="mt-6 flex h-44 items-end gap-3">
            {data.students.dailyActiveTrend.map((d) => {
              const pct = Math.max(8, Math.round((d.activeUsers / maxDau) * 100));
              return (
                <div key={d.date} className="flex flex-1 flex-col items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                    {d.activeUsers}
                  </span>
                  <div className="flex h-28 w-full items-end rounded-2xl bg-slate-100 p-1 dark:bg-slate-800/70">
                    <div
                      className={`w-full rounded-xl transition-all ${
                        d.isToday
                          ? "bg-gradient-to-t from-[#0E6B3B] to-emerald-400"
                          : "bg-emerald-500/75 dark:bg-emerald-500/60"
                      }`}
                      style={{ height: `${pct}%` }}
                    />
                  </div>
                  <span className="text-[11px] font-bold text-slate-500">{d.dayShort}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                Learning Statistics
              </h3>
              <p className="text-xs text-slate-500">
                {data.courseCompletion.publishedWords} words · {data.courseCompletion.publishedPatterns} patterns · {data.courseCompletion.publishedPassages} passages
              </p>
            </div>
            <BookOpen className="h-5 w-5 text-[#0E6B3B] dark:text-emerald-400" />
          </div>

          <div className="mt-5 space-y-4">
            {data.courseCompletion.modules.map((mod) => (
              <div key={mod.key} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-bold">
                  <span className="text-slate-800 dark:text-slate-100">{mod.title}</span>
                  <span className="text-[#0E6B3B] dark:text-emerald-400">{mod.percent}%</span>
                </div>
                <div className="h-2.5 overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-[#0E6B3B] to-emerald-500"
                    style={{ width: `${Math.min(100, Math.max(2, mod.percent))}%` }}
                  />
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">{mod.summary}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Purchases & System Health */}
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center justify-between">
            <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
              Recent Orders
            </h3>
            <button
              type="button"
              onClick={() => onNavigateSection("payments")}
              className="text-xs font-bold text-[#0E6B3B] hover:underline dark:text-emerald-400"
            >
              View All →
            </button>
          </div>
          {data.purchases.recentPurchases.length === 0 ? (
            <p className="text-xs text-slate-500">No course orders recorded yet.</p>
          ) : (
            <div className="space-y-3">
              {data.purchases.recentPurchases.map((p) => (
                <div
                  key={p.purchaseId}
                  className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 px-3.5 py-2.5 dark:border-slate-800"
                >
                  <div className="min-w-0">
                    <p className="truncate text-xs font-bold text-slate-800 dark:text-slate-100">
                      {p.courseTitle}
                    </p>
                    <p className="truncate text-[11px] text-slate-500">
                      {p.studentName} · {p.tranId}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs font-extrabold text-slate-900 dark:text-white">
                      ৳{p.amount.toLocaleString()}
                    </p>
                    <span
                      className={`inline-block rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                        p.status === "paid"
                          ? "bg-emerald-100 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300"
                          : p.status === "pending"
                            ? "bg-amber-100 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300"
                            : "bg-rose-100 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300"
                      }`}
                    >
                      {p.status}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex items-center justify-between">
            <div>
              <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
                System Health
              </h3>
              <p className="text-xs text-slate-500">
                Status: {data.systemHealth.overallStatus.toUpperCase()} · RAM{" "}
                {Math.round(data.systemHealth.memoryUsedMb)}MB
              </p>
            </div>
            <Server className="h-5 w-5 text-slate-400" />
          </div>
          <div className="space-y-2.5">
            {data.systemHealth.checks.map((chk) => (
              <div
                key={chk.key}
                className="flex items-center justify-between gap-3 rounded-2xl border border-slate-100 px-3.5 py-2.5 dark:border-slate-800"
              >
                <div className="flex items-center gap-2.5">
                  <Activity
                    className={`h-4 w-4 ${
                      chk.status === "healthy" || chk.status === "ok"
                        ? "text-emerald-500"
                        : "text-amber-500"
                    }`}
                  />
                  <div>
                    <p className="text-xs font-bold text-slate-800 dark:text-slate-100">
                      {chk.label}
                    </p>
                    <p className="text-[11px] text-slate-500">{chk.detail}</p>
                  </div>
                </div>
                <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[10px] font-bold uppercase text-slate-700 dark:bg-slate-800 dark:text-slate-300">
                  {chk.status}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
