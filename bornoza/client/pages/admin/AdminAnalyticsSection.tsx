import React, { useCallback, useEffect, useState } from "react";
import { BarChart3, Download, RefreshCw } from "lucide-react";
import { ErrorCard, LoadingSkeleton } from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type { AdminAnalyticsRange, AdminAnalyticsResponse } from "../../types/admin";

export function AdminAnalyticsSection() {
  const [range, setRange] = useState<AdminAnalyticsRange>("daily");
  const [data, setData] = useState<AdminAnalyticsResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (selectedRange = range) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAnalytics(selectedRange);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load analytics.");
    } finally {
      setLoading(false);
    }
  }, [range]);

  useEffect(() => {
    load(range);
  }, [load, range]);

  const handleExportCsv = () => {
    if (!data) return;
    const headers = [
      "Period",
      "NewUsers",
      "ActiveLearners",
      "PaidOrders",
      "RevenueBDT",
      "AIRequests",
      "AITokens",
      "LearningEvents",
    ];
    const rows = data.series.map((s) =>
      [
        `"${s.label}"`,
        s.newUsers,
        s.activeLearners,
        s.paidOrders,
        s.revenueBdt,
        s.aiRequests,
        s.aiTokens,
        s.learningEvents,
      ].join(",")
    );
    const csv = [headers.join(","), ...rows].join("\n");
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `bornoza-analytics-${data.range}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorCard message={error} onRetry={() => load(range)} />;
  if (!data) return null;

  const maxEvents = Math.max(1, ...data.series.map((s) => s.learningEvents + s.newUsers * 5));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            Analytics &amp; Reports
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Daily, weekly, and monthly engagement, revenue, and AI usage breakdown.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="inline-flex rounded-2xl bg-slate-100 p-1 dark:bg-slate-900">
            {(["daily", "weekly", "monthly"] as AdminAnalyticsRange[]).map((r) => (
              <button
                key={r}
                type="button"
                onClick={() => setRange(r)}
                className={`rounded-xl px-3.5 py-1.5 text-xs font-bold capitalize transition ${
                  range === r
                    ? "bg-white text-[#0E6B3B] shadow-xs dark:bg-slate-800 dark:text-emerald-300"
                    : "text-slate-500"
                }`}
              >
                {r}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <Download className="h-3.5 w-3.5" /> Export CSV
          </button>
          <button
            type="button"
            onClick={() => load(range)}
            aria-label="Refresh analytics"
            className="rounded-2xl border border-slate-200 bg-white p-2 text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? "animate-spin" : ""}`} />
          </button>
        </div>
      </div>

      {/* Period Summary KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">New Signups</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{data.summary.newUsers}</p>
          <p className="text-[11px] text-slate-500">{data.summary.totalStudents} total students</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">Period Revenue</p>
          <p className="mt-1 font-display text-2xl font-extrabold text-emerald-600">
            ৳{data.summary.revenueBdt.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">{data.summary.paidOrders} paid orders</p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">Learning Events</p>
          <p className="mt-1 font-display text-2xl font-extrabold">
            {data.summary.learningEvents.toLocaleString()}
          </p>
          <p className="text-[11px] text-slate-500">
            {data.summary.publishedCourses} courses · {data.summary.publishedWords} words
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">AI Requests</p>
          <p className="mt-1 font-display text-2xl font-extrabold">{data.summary.aiRequests}</p>
          <p className="text-[11px] text-slate-500">${data.summary.aiCostUsd.toFixed(4)} est.</p>
        </div>
      </div>

      {/* Activity Chart */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <div className="mb-4 flex items-center justify-between">
          <h3 className="font-display text-base font-extrabold text-slate-900 dark:text-white">
            Engagement Trend ({data.range})
          </h3>
          <BarChart3 className="h-5 w-5 text-[#0E6B3B]" />
        </div>
        <div className="flex h-44 items-end gap-2 overflow-x-auto pb-2">
          {data.series.map((s) => {
            const score = s.learningEvents + s.newUsers * 5;
            const pct = Math.max(6, Math.round((score / maxEvents) * 100));
            return (
              <div key={s.key} className="flex min-w-[44px] flex-1 flex-col items-center gap-1.5">
                <span className="text-[10px] font-bold text-slate-600 dark:text-slate-300">
                  {s.learningEvents}
                </span>
                <div className="flex h-28 w-full items-end rounded-xl bg-slate-100 p-1 dark:bg-slate-800">
                  <div
                    className="w-full rounded-lg bg-gradient-to-t from-[#0E6B3B] to-emerald-400"
                    style={{ height: `${pct}%` }}
                  />
                </div>
                <span className="truncate text-[10px] font-semibold text-slate-500">{s.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Breakdown Table */}
      <div className="overflow-x-auto rounded-3xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-[#111827]">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-slate-200 bg-slate-50 text-[11px] font-bold uppercase text-slate-500 dark:border-slate-800 dark:bg-slate-900/50">
            <tr>
              <th className="px-4 py-3">Period</th>
              <th className="px-4 py-3">New Users</th>
              <th className="px-4 py-3">Active Learners</th>
              <th className="px-4 py-3">Learning Events</th>
              <th className="px-4 py-3">Paid Orders</th>
              <th className="px-4 py-3">Revenue (BDT)</th>
              <th className="px-4 py-3">AI Requests</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
            {data.series.map((s) => (
              <tr key={s.key} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/30">
                <td className="px-4 py-2.5 font-bold">{s.label}</td>
                <td className="px-4 py-2.5">{s.newUsers}</td>
                <td className="px-4 py-2.5">{s.activeLearners}</td>
                <td className="px-4 py-2.5">{s.learningEvents}</td>
                <td className="px-4 py-2.5">{s.paidOrders}</td>
                <td className="px-4 py-2.5 font-semibold text-emerald-600">
                  ৳{s.revenueBdt.toLocaleString()}
                </td>
                <td className="px-4 py-2.5">{s.aiRequests}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
