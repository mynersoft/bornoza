import React, { useCallback, useEffect, useState } from "react";
import { Bot, CheckCircle2, RotateCcw, Save, ShieldAlert } from "lucide-react";
import {
  ErrorCard,
  LoadingSkeleton,
  StatusBanner,
} from "../../components/common/UiPrimitives";
import { adminApi } from "../../lib/adminApi";
import type { AdminAiConfig, AdminAiOverviewResponse } from "../../types/admin";

export function AdminAiSettingsSection() {
  const [data, setData] = useState<AdminAiOverviewResponse | null>(null);
  const [form, setForm] = useState<AdminAiConfig | null>(null);
  const [windowDays, setWindowDays] = useState<number>(7);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [banner, setBanner] = useState<{ tone: "success" | "error"; message: string } | null>(null);

  const load = useCallback(async (win = windowDays) => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminApi.getAiOverview(win);
      setData(res);
      setForm(res.config);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Failed to load AI settings.");
    } finally {
      setLoading(false);
    }
  }, [windowDays]);

  useEffect(() => {
    load(windowDays);
  }, [load, windowDays]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    try {
      const res = await adminApi.updateAiConfig({
        windowDays,
        isEnabled: form.isEnabled,
        provider: form.provider,
        model: form.model,
        temperature: Number(form.temperature),
        maxOutputTokens: Number(form.maxOutputTokens),
        requestTimeoutMs: Number(form.requestTimeoutMs),
        instructions: form.instructions,
        conversation: form.conversation,
        limits: form.limits,
        pricing: form.pricing,
      });
      setData(res);
      setForm(res.config);
      setBanner({ tone: "success", message: "AI provider & quota configuration saved." });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to save AI settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  const handleReset = async (section: "all" | "model" | "instructions" | "conversation" | "limits") => {
    if (!window.confirm(`Reset "${section}" AI settings to defaults?`)) return;
    setSaving(true);
    try {
      const res = await adminApi.resetAiConfig(section, windowDays);
      setData(res);
      setForm(res.config);
      setBanner({ tone: "success", message: `Reset ${section} AI configuration.` });
    } catch (err) {
      setBanner({
        tone: "error",
        message: err instanceof Error ? err.message : "Failed to reset AI settings.",
      });
    } finally {
      setSaving(false);
    }
  };

  if (loading && !data) return <LoadingSkeleton rows={4} />;
  if (error && !data) return <ErrorCard message={error} onRetry={() => load(windowDays)} />;
  if (!data || !form) return null;

  const activeProvider =
    data.catalog.providers.find((p) => p.id === form.provider) || data.catalog.providers[0];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-extrabold text-slate-900 dark:text-white">
            AI Settings &amp; Usage
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Configure LLM provider, model, system prompts, token limits, and daily cost safeguards.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={windowDays}
            onChange={(e) => setWindowDays(Number(e.target.value))}
            aria-label="Usage analytics window"
            className="rounded-2xl border border-slate-200 bg-white px-3 py-2 text-xs font-bold dark:border-slate-700 dark:bg-slate-900"
          >
            <option value={1}>Today (24h)</option>
            <option value={7}>Last 7 Days</option>
            <option value={30}>Last 30 Days</option>
          </select>
          <button
            type="button"
            onClick={() => handleReset("all")}
            className="inline-flex items-center gap-1.5 rounded-2xl border border-slate-200 bg-white px-3.5 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
          >
            <RotateCcw className="h-3.5 w-3.5" /> Reset Defaults
          </button>
        </div>
      </div>

      {banner && (
        <StatusBanner
          tone={banner.tone}
          message={banner.message}
          onDismiss={() => setBanner(null)}
        />
      )}

      {/* Usage KPIs */}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">Today Calls</p>
          <p className="mt-1 font-display text-xl font-extrabold">{data.usage.today.requests}</p>
          <p className="text-[11px] text-slate-500">
            ${data.usage.today.estimatedCostUsd.toFixed(4)} est. cost
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">{windowDays}d Requests</p>
          <p className="mt-1 font-display text-xl font-extrabold">{data.usage.window.requests}</p>
          <p className="text-[11px] text-slate-500">
            {data.usage.window.totalTokens.toLocaleString()} tokens
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">Avg Latency</p>
          <p className="mt-1 font-display text-xl font-extrabold">{data.usage.window.avgLatencyMs}ms</p>
          <p className="text-[11px] text-slate-500">
            {data.usage.window.errorRatePercent}% error rate
          </p>
        </div>
        <div className="rounded-2xl border border-slate-200 bg-white p-4 dark:border-slate-800 dark:bg-[#111827]">
          <p className="text-[11px] font-bold uppercase text-slate-400">Server Key Status</p>
          <div className="mt-1.5 flex items-center gap-1.5 text-xs font-bold">
            {form.apiKeyConfigured ? (
              <span className="inline-flex items-center gap-1 text-emerald-600">
                <CheckCircle2 className="h-4 w-4" /> Configured ({form.activeKeyEnvVar})
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 text-amber-600">
                <ShieldAlert className="h-4 w-4" /> Missing {form.activeKeyEnvVar}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Config Form */}
      <form onSubmit={handleSave} className="space-y-6 text-xs">
        <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h3 className="flex items-center gap-2 font-display text-base font-extrabold text-slate-900 dark:text-white">
              <Bot className="h-4 w-4 text-[#0E6B3B]" /> Provider &amp; Model Configuration
            </h3>
            <label className="inline-flex items-center gap-2 font-bold">
              <input
                type="checkbox"
                checked={form.isEnabled}
                onChange={(e) => setForm({ ...form, isEnabled: e.target.checked })}
              />
              AI Features Enabled Globally
            </label>
          </div>

          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block font-bold">Provider</label>
              <select
                value={form.provider}
                onChange={(e) => {
                  const nextProv = data.catalog.providers.find((p) => p.id === e.target.value);
                  setForm({
                    ...form,
                    provider: e.target.value,
                    model: nextProv?.defaultModel || form.model,
                  });
                }}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {data.catalog.providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label} {p.keyConfigured ? "(Key Ready)" : "(No Key)"}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Model</label>
              <select
                value={form.model}
                onChange={(e) => setForm({ ...form, model: e.target.value })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              >
                {(activeProvider?.models || []).map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 block font-bold">Temperature ({form.temperature})</label>
              <input
                type="number"
                step="0.1"
                min={0}
                max={2}
                value={form.temperature}
                onChange={(e) => setForm({ ...form, temperature: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Max Output Tokens</label>
              <input
                type="number"
                min={64}
                max={8192}
                value={form.maxOutputTokens}
                onChange={(e) => setForm({ ...form, maxOutputTokens: Number(e.target.value) })}
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-4">
            <div>
              <label className="mb-1 block font-bold">RPM / User</label>
              <input
                type="number"
                min={1}
                value={form.limits.rpmPerUser}
                onChange={(e) =>
                  setForm({
                    ...form,
                    limits: { ...form.limits, rpmPerUser: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Free Daily Calls / User</label>
              <input
                type="number"
                min={1}
                value={form.limits.freeDailyCallsPerUser}
                onChange={(e) =>
                  setForm({
                    ...form,
                    limits: { ...form.limits, freeDailyCallsPerUser: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Pro Daily Calls / User</label>
              <input
                type="number"
                min={1}
                value={form.limits.premiumDailyCallsPerUser}
                onChange={(e) =>
                  setForm({
                    ...form,
                    limits: {
                      ...form.limits,
                      premiumDailyCallsPerUser: Number(e.target.value),
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Daily Cost Cap (USD)</label>
              <input
                type="number"
                step="0.5"
                min={0}
                value={form.limits.dailyCostCapUsd}
                onChange={(e) =>
                  setForm({
                    ...form,
                    limits: { ...form.limits, dailyCostCapUsd: Number(e.target.value) },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="mt-4 space-y-3">
            <div>
              <label className="mb-1 block font-bold">AI Speaking Partner Prompt</label>
              <textarea
                rows={3}
                value={form.instructions.speakingPartnerPrompt}
                onChange={(e) =>
                  setForm({
                    ...form,
                    instructions: {
                      ...form.instructions,
                      speakingPartnerPrompt: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
            <div>
              <label className="mb-1 block font-bold">Chat Grammar Coach Prompt</label>
              <textarea
                rows={2}
                value={form.instructions.chatGrammarPrompt}
                onChange={(e) =>
                  setForm({
                    ...form,
                    instructions: {
                      ...form.instructions,
                      chatGrammarPrompt: e.target.value,
                    },
                  })
                }
                className="w-full rounded-xl border border-slate-200 px-3 py-2 dark:border-slate-700 dark:bg-slate-900"
              />
            </div>
          </div>

          <div className="mt-5 flex justify-end">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-2xl bg-[#0E6B3B] px-5 py-2.5 text-xs font-bold text-white hover:bg-[#0B552F] disabled:opacity-50"
            >
              <Save className="h-4 w-4" />
              {saving ? "Saving..." : "Save AI Configuration"}
            </button>
          </div>
        </div>
      </form>

      {/* Recent Logs */}
      <div className="rounded-3xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-[#111827]">
        <h3 className="mb-3 font-display text-base font-extrabold text-slate-900 dark:text-white">
          Recent AI Usage Logs
        </h3>
        {data.usage.recentLogs.length === 0 ? (
          <p className="text-xs text-slate-500">No AI usage logs recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-slate-200 text-[11px] font-bold uppercase text-slate-400 dark:border-slate-800">
                <tr>
                  <th className="py-2 pr-3">Feature</th>
                  <th className="py-2 pr-3">Model</th>
                  <th className="py-2 pr-3">Tokens</th>
                  <th className="py-2 pr-3">Latency</th>
                  <th className="py-2">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.usage.recentLogs.map((l) => (
                  <tr key={l.id}>
                    <td className="py-2 pr-3 font-semibold">{l.featureLabel}</td>
                    <td className="py-2 pr-3 text-slate-500">
                      {l.provider}/{l.model}
                    </td>
                    <td className="py-2 pr-3">{l.totalTokens}</td>
                    <td className="py-2 pr-3">{l.latencyMs}ms</td>
                    <td className="py-2">
                      <span
                        className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${
                          l.status === "success"
                            ? "bg-emerald-100 text-emerald-700"
                            : "bg-rose-100 text-rose-700"
                        }`}
                      >
                        {l.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
